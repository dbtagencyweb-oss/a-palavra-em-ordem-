// Draws the single Bible world map with WebGL 2: picture tiles by zoom level over real relief.
// No library: one shader and one small grid, so it opens fast on a phone.
import world from '../../../content/atlas/mundo.json'
import { exaggeration, groundAt, WORLD_HEIGHT, type View } from './worldCamera'

const ROOT = '/media/atlas/mundo'
const GRID = 24
const KEEP = 72
const METRES = 5000
const SEA = 430
/** Metres to world units at the latitude of Jerusalem. */
const METRE = 1 / ((world.leste - world.oeste) * 94_500)
const levels = world.niveis as [number, number, number, number][]

const VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec3 at;
uniform mat4 view; uniform vec4 tile; uniform float lift; uniform highp sampler2D relief;
out vec2 uv; out vec2 ground; out float depth;
float metres(vec2 p) { return max(textureLod(relief, p, 0.).r * ${METRES}. - ${SEA}., 0.); }
void main() {
  uv = at.xy;
  ground = tile.xy + at.xy * tile.zw;
  float z = metres(vec2(ground.x, ground.y / ${WORLD_HEIGHT.toFixed(6)})) * lift - at.z * tile.z * .06;
  gl_Position = view * vec4(ground.x, -ground.y, z, 1.);
  depth = gl_Position.w;
}`
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv; in vec2 ground; in float depth;
uniform sampler2D picture; uniform highp sampler2D relief; uniform vec4 crop; uniform vec3 haze; uniform float shade; uniform float reach;
out vec4 color;
void main() {
  vec3 c = texture(picture, crop.xy + uv * crop.zw).rgb;
  vec2 p = vec2(ground.x, ground.y / ${WORLD_HEIGHT.toFixed(6)}), s = vec2(1.6 / 2048., 1.6 / 1152.);
  float dx = texture(relief, p + vec2(s.x, 0.)).r - texture(relief, p - vec2(s.x, 0.)).r;
  float dy = texture(relief, p + vec2(0., s.y)).r - texture(relief, p - vec2(0., s.y)).r;
  // Light from the northwest, as in the paintings.
  float light = clamp(1. + (-dx - dy) * -shade, .74, 1.22);
  c *= light;
  vec2 b = min(p, 1. - p);
  float edge = smoothstep(0., .018, min(b.x, b.y));
  float far = smoothstep(reach * 1.35, reach * 3.4, depth);
  color = vec4(mix(haze, c, edge * (1. - far * .85)), 1.);
}`

type Tile = { texture: WebGLTexture | null; state: 'loading' | 'ready' | 'failed'; used: number; shown: number }
type Node = { z: number; x: number; y: number }

const exists = ({ z, x, y }: Node) => {
  const range = levels[z]
  return !!range && x >= range[0] && y >= range[1] && x < range[2] && y < range[3]
}

export class WorldRenderer {
  private gl: WebGL2RenderingContext
  private uniforms: Record<string, WebGLUniformLocation | null> = {}
  private count = 0
  private tiles = new Map<string, Tile>()
  private relief: WebGLTexture | null = null
  private heights: { data: Uint8ClampedArray; width: number; height: number } | null = null
  private frame = 0
  private loading = 0
  private waiting: { node: Node; priority: number }[] = []
  private disposed = false

  /** `changed` is called when something arrived and the map should be drawn again. */
  constructor(private canvas: HTMLCanvasElement, private changed: () => void, private ready: () => void) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' })
    if (!gl) throw new Error('WebGL 2 unavailable')
    this.gl = gl
    this.setup()
    void this.loadRelief()
  }

  private setup() {
    const { gl } = this
    const program = gl.createProgram()!
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader')
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    gl.useProgram(program)
    for (const name of ['view', 'tile', 'lift', 'relief', 'picture', 'crop', 'haze', 'shade', 'reach']) this.uniforms[name] = gl.getUniformLocation(program, name)

    // A grid with a skirt hanging from its border: it hides the gaps between tiles of different levels.
    const points: number[] = [], faces: number[] = []
    const side = GRID + 3
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
      const inside = (v: number) => Math.max(0, Math.min(GRID, v - 1)) / GRID
      points.push(inside(i), inside(j), i === 0 || j === 0 || i === side - 1 || j === side - 1 ? 1 : 0)
      if (i < side - 1 && j < side - 1) {
        const a = j * side + i
        faces.push(a, a + side, a + 1, a + 1, a + side, a + side + 1)
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(faces), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
    this.count = faces.length
    gl.enable(gl.DEPTH_TEST)
    gl.uniform1i(this.uniforms.picture, 0)
    gl.uniform1i(this.uniforms.relief, 1)
    gl.uniform3f(this.uniforms.haze, .085, .155, .215)
    // Flat until the relief arrives.
    this.relief = this.texture(new ImageData(new Uint8ClampedArray([Math.round(SEA / METRES * 255), 0, 0, 255]), 1, 1), false)
  }

  private texture(image: TexImageSource, mipmaps: boolean) {
    const { gl } = this
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    if (mipmaps) {
      gl.generateMipmap(gl.TEXTURE_2D)
      const sharp = gl.getExtension('EXT_texture_filter_anisotropic')
      if (sharp) gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4)
    }
    return texture
  }

  private async loadRelief() {
    try {
      const image = await this.image(`${ROOT}/relevo.webp`)
      if (this.disposed) return
      this.relief = this.texture(image, false)
      // A smaller copy in memory, to rest pins and routes on the ground.
      const canvas = document.createElement('canvas')
      canvas.width = 1024; canvas.height = 576
      const context = canvas.getContext('2d', { willReadFrequently: true })!
      context.drawImage(image, 0, 0, 1024, 576)
      this.heights = { data: context.getImageData(0, 0, 1024, 576).data, width: 1024, height: 576 }
      this.changed()
    } catch { /* the map stays flat */ }
  }

  private async image(url: string) {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  }

  /** Height of the ground in world units, already stretched for this view. */
  heightAt(view: View, x: number, y: number) {
    if (!this.heights || !view.tilt) return 0
    const { data, width, height } = this.heights
    const i = Math.min(width - 1, Math.max(0, Math.round(x * width))), j = Math.min(height - 1, Math.max(0, Math.round(y / WORLD_HEIGHT * height)))
    return Math.max(0, data[(j * width + i) * 4] / 255 * METRES - SEA) * METRE * exaggeration(view.height)
  }

  private get(node: Node, priority: number) {
    const key = `${node.z}/${node.x}-${node.y}`
    let tile = this.tiles.get(key)
    if (!tile) {
      this.tiles.set(key, tile = { texture: null, state: 'loading', used: this.frame, shown: 0 })
      this.waiting.push({ node, priority })
    }
    tile.used = this.frame
    return tile
  }

  private pump() {
    this.waiting.sort((a, b) => a.priority - b.priority)
    while (this.loading < 6 && this.waiting.length) {
      const { node } = this.waiting.shift()!
      const key = `${node.z}/${node.x}-${node.y}`
      const tile = this.tiles.get(key)
      if (!tile) continue
      // Passed by while flying: forget it, it is asked for again if needed.
      if (node.z > 0 && this.frame - tile.used > 12) { this.tiles.delete(key); continue }
      this.loading++
      void this.image(`${ROOT}/${key}.webp`).then((image) => {
        if (this.disposed) return
        tile.texture = this.texture(image, true)
        tile.state = 'ready'
        if (node.z === 0 && [...this.tiles].every(([name, { state }]) => !name.startsWith('0/') || state !== 'loading')) this.ready()
      }, () => { tile.state = 'failed' }).finally(() => {
        this.loading--
        if (this.disposed) return
        this.changed()
        this.pump()
      })
    }
  }

  draw(view: View) {
    const { gl, canvas, uniforms } = this
    if (gl.isContextLost()) return
    this.frame++
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const width = Math.round(view.size.width * ratio), height = Math.round(view.size.height * ratio)
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height }
    gl.viewport(0, 0, width, height)
    gl.clearColor(.085, .155, .215, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.uniformMatrix4fv(uniforms.view, false, view.matrix)
    gl.uniform1f(uniforms.lift, view.tilt ? METRE * exaggeration(view.height) : 0)
    gl.uniform1f(uniforms.shade, 5.2)
    gl.uniform1f(uniforms.reach, view.distance)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.relief)
    gl.activeTexture(gl.TEXTURE0)

    // What the screen sees, as a box on the ground.
    const corners = ([[0, 0], [view.size.width, 0], [0, view.size.height], [view.size.width, view.size.height]] as const).map((pixel) => groundAt(view, pixel))
    const margin = view.height * .12
    const seen = [Math.min(...corners.map(([x]) => x)) - margin, Math.min(...corners.map(([, y]) => y)) - margin,
      Math.max(...corners.map(([x]) => x)) + margin, Math.max(...corners.map(([, y]) => y)) + margin * 2]
    const perPixel = view.height / height

    const visit = (node: Node, parent: { tile: Tile; node: Node } | null) => {
      const side = world.peca / (world.base * 2 ** node.z)
      const x = node.x * side, y = node.y * side
      if (x > seen[2] || y > seen[3] || x + side < seen[0] || y + side < seen[1]) return
      // The distance from the eye to the nearest part of the tile decides how much detail is worth it.
      const dx = Math.max(x - view.eye[0], 0, view.eye[0] - x - side), dy = Math.max(y + view.eye[1], 0, -view.eye[1] - y - side)
      const away = Math.hypot(dx, dy, view.eye[2])
      const pixel = perPixel * Math.max(1, away / view.distance)
      const tile = this.get(node, node.z * 2 + Math.hypot(x + side / 2 - view.target[0], y + side / 2 - view.target[1]) / view.height)
      const here = tile.state === 'ready' ? { tile, node } : parent
      const children = [0, 1, 2, 3].map((n) => ({ z: node.z + 1, x: node.x * 2 + (n & 1), y: node.y * 2 + (n >> 1) }))
      if (side / world.peca > pixel * 1.15 && children.some(exists)) {
        // A part without finer pictures keeps the picture it has.
        for (const child of children) if (exists(child)) visit(child, here)
          else if (here) this.paint(child, here)
        return
      }
      if (here) this.paint(node, here)
    }
    const [, , nx, ny] = levels[0]
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) visit({ z: 0, x, y }, null)
    this.pump()
    this.forget()
  }

  /** Draws a place of the world with its own picture, or with the part of a coarser one that covers it. */
  private paint(node: Node, source: { tile: Tile; node: Node }) {
    const { gl, uniforms } = this
    const side = world.peca / (world.base * 2 ** node.z)
    const times = 2 ** (node.z - source.node.z)
    const inset = .5 / world.peca
    gl.bindTexture(gl.TEXTURE_2D, source.tile.texture)
    gl.uniform4f(uniforms.tile, node.x * side, node.y * side, side, side)
    const u = node.x / times - source.node.x, v = node.y / times - source.node.y
    gl.uniform4f(uniforms.crop, u * (1 - 2 * inset) + inset, v * (1 - 2 * inset) + inset, (1 - 2 * inset) / times, (1 - 2 * inset) / times)
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0)
  }

  private forget() {
    if (this.tiles.size <= KEEP) return
    const old = [...this.tiles].filter(([key, { used, state }]) => !key.startsWith('0/') && state === 'ready' && used < this.frame).sort((a, b) => a[1].used - b[1].used)
    for (const [key, { texture }] of old.slice(0, this.tiles.size - KEEP)) {
      this.gl.deleteTexture(texture)
      this.tiles.delete(key)
    }
  }

  dispose() {
    this.disposed = true
    for (const { texture } of this.tiles.values()) this.gl.deleteTexture(texture)
    this.gl.deleteTexture(this.relief)
    this.tiles.clear()
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

let supported: boolean | undefined
/** Checked once; the small test context is given back right away. */
export function supportsWorldMap() {
  if (supported === undefined) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2')
      supported = !!gl && gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) > 0
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch { supported = false }
  }
  return supported
}
