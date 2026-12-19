// Camera math for the single Bible world map. World: x to the east (0 to 1), y to the south (0 to 9/16 of it).
// The public API keeps the [0..1] points of the other maps: point[1] is a fraction of the map height.
import type { Camera, Point } from '../../pilgrimage/territories'
import type { Size } from '../../pilgrimage/camera'

export const RATIO = 16 / 9
export const WORLD_HEIGHT = 1 / RATIO
export const MAX_ZOOM = 44
const FOV = 34 * Math.PI / 180
const TILT_FLAT = 0
/** Lying flat when the whole map is seen, so nothing beyond its border shows. */
const TILT_FAR = 0
const TILT_NEAR = 47 * Math.PI / 180

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** World height seen at the target, the same meaning of zoom as the flat maps (1 = the map covers the frame). */
export function viewHeight(size: Size, zoom: number) {
  return Math.min(WORLD_HEIGHT, size.height / size.width) / zoom
}

/** Mountains are stretched more from afar, or they would not be seen at all. */
export const exaggeration = (height: number) => clamp(34 * Math.sqrt(height / WORLD_HEIGHT), 4, 34)

/** The map leans back as it gets closer. */
export function tiltFor(zoom: number, relief: boolean) {
  if (!relief) return TILT_FLAT
  const t = clamp(Math.log2(zoom) / 3.4, 0, 1)
  return mix(TILT_FAR, TILT_NEAR, t * t * (3 - 2 * t))
}

export function limitCamera(size: Size, camera: Camera): Camera {
  const zoom = clamp(camera.zoom, 1, MAX_ZOOM)
  const height = viewHeight(size, zoom)
  const halfX = height * size.width / size.height / 2
  const halfY = height / 2 / WORLD_HEIGHT
  return { zoom, point: [clamp(camera.point[0], Math.min(halfX, .5), Math.max(1 - halfX, .5)), clamp(camera.point[1], Math.min(halfY, .5), Math.max(1 - halfY, .5))] }
}

export type View = { matrix: Float32Array; eye: [number, number, number]; target: [number, number]; distance: number; height: number; tilt: number; size: Size }

/** Space used by the shader: X east, Y north (minus world y), Z up. */
export function buildView(size: Size, camera: Camera, tilt: number): View {
  const height = viewHeight(size, camera.zoom)
  const distance = height / 2 / Math.tan(FOV / 2)
  const tx = camera.point[0], ty = camera.point[1] * WORLD_HEIGHT
  const sin = Math.sin(tilt), cos = Math.cos(tilt)
  const eye: [number, number, number] = [tx, -ty - distance * sin, distance * cos]
  // Right is always east; up leans from north to the sky.
  const up = [0, cos, sin], back = [0, -sin, cos]
  const dot = (v: number[]) => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]
  const f = 1 / Math.tan(FOV / 2), aspect = size.width / size.height
  const near = distance * .08, far = distance * 12
  const a = (far + near) / (near - far), b = 2 * far * near / (near - far)
  // Column-major projection * view.
  const matrix = new Float32Array([
    f / aspect, 0, 0, 0,
    0, f * up[1], a * back[1], -back[1],
    0, f * up[2], a * back[2], -back[2],
    -f / aspect * eye[0], -f * dot(up), -a * dot(back) + b, dot(back),
  ])
  return { matrix, eye, target: [tx, ty], distance, height, tilt, size }
}

/** World position (and height) to a pixel of the frame; null when behind the camera. */
export function project(view: View, x: number, y: number, z = 0): Point | null {
  const m = view.matrix
  const w = m[7] * -y + m[11] * z + m[15]
  if (w <= 0) return null
  return [((m[0] * x + m[12]) / w + 1) / 2 * view.size.width, (1 - (m[5] * -y + m[9] * z + m[13]) / w) / 2 * view.size.height]
}

/** The ground under a pixel, on the plane of the sea. Pixels above the horizon give the far edge. */
export function groundAt(view: View, pixel: Point): Point {
  const { eye, size, tilt, distance } = view
  const t = Math.tan(FOV / 2)
  const nx = (pixel[0] / size.width * 2 - 1) * t * size.width / size.height, ny = (1 - pixel[1] / size.height * 2) * t
  const sin = Math.sin(tilt), cos = Math.cos(tilt)
  const dy = ny * cos + sin, dz = ny * sin - cos
  const k = dz < -.05 ? Math.min(-eye[2] / dz, distance * 8) : distance * 8
  return [eye[0] + nx * k, -(eye[1] + dy * k)]
}

/** Moves the camera so the ground that was under `from` ends up under `to`, at a new zoom. */
export function dragCamera(size: Size, camera: Camera, relief: boolean, from: Point, to: Point, zoom = camera.zoom): Camera {
  const before = groundAt(buildView(size, camera, tiltFor(camera.zoom, relief)), from)
  const target = clamp(zoom, 1, MAX_ZOOM)
  const after = groundAt(buildView(size, { ...camera, zoom: target }, tiltFor(target, relief)), to)
  return limitCamera(size, { zoom: target, point: [camera.point[0] + before[0] - after[0], camera.point[1] + (before[1] - after[1]) / WORLD_HEIGHT] })
}

/** The camera that shows a ground point under a pixel of the frame instead of its centre. */
export const cameraAt = (size: Size, point: Point, zoom: number, relief: boolean, pixel: Point) =>
  dragCamera(size, { point, zoom }, relief, [size.width / 2, size.height / 2], pixel)

/** The camera that shows a set of points with some air around them. */
export function frameFor(size: Size, points: readonly Point[], air = 1.5): Camera {
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const width = Math.max((x1 - x0) * air, .012), height = Math.max((y1 - y0) * WORLD_HEIGHT * air, .012)
  const needed = Math.max(height, width * size.height / size.width)
  return limitCamera(size, { point: [(x0 + x1) / 2, (y0 + y1) / 2], zoom: viewHeight(size, 1) / needed })
}

/** A flight that pulls back while it travels far, like leaving one city to land in another. */
export function flight(size: Size, from: Camera, to: Camera) {
  const distance = Math.hypot(to.point[0] - from.point[0], (to.point[1] - from.point[1]) * WORLD_HEIGHT)
  const seen = viewHeight(size, Math.min(from.zoom, to.zoom))
  const dip = Math.min(1.6, Math.max(0, Math.log2(Math.max(1e-6, distance / seen)) * .55))
  return (t: number): Camera => {
    const e = t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
    const zoom = 2 ** (mix(Math.log2(from.zoom), Math.log2(to.zoom), e) - dip * Math.sin(Math.PI * t))
    return limitCamera(size, { zoom, point: [mix(from.point[0], to.point[0], e), mix(from.point[1], to.point[1], e)] })
  }
}
