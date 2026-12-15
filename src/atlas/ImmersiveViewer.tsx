import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { MuseumHotspot } from '../content/museum'
import { AtlasControlIcon } from '../ui/icons'

type Controls = {
  reset(): void
  zoom(scale: number): void
  visit(index: number): void
  spin(on: boolean): void
}

const overviewDirection = new THREE.Vector3(.55, .72, 1).normalize()
const visitDirection = new THREE.Vector3(.35, .8, 1).normalize()
const easeInOut = (t: number) => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2

function disposeModel(model: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  model.traverse((node) => {
    if (!(node instanceof THREE.Mesh || node instanceof THREE.LineSegments)) return
    geometries.add(node.geometry)
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material)
  })
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value)
    material.dispose()
  }
  const images = new Set<ImageBitmap>()
  for (const texture of textures) {
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) images.add(texture.image)
    texture.dispose()
  }
  for (const image of images) image.close()
  for (const geometry of geometries) geometry.dispose()
}

/**
 * SketchUp exports arrive as thousands of tiny meshes, one draw call each. Bake them
 * into one mesh per material (and attribute layout): same picture, a fraction of the work.
 */
function mergeByMaterial(source: THREE.Object3D) {
  source.updateMatrixWorld(true)
  const groups = new Map<string, { kind: 'mesh' | 'line'; material: THREE.Material; parts: THREE.BufferGeometry[] }>()
  const merged = new THREE.Group()
  const originals: THREE.BufferGeometry[] = []
  source.traverse((node) => {
    const line = node instanceof THREE.LineSegments
    if (!(node instanceof THREE.Mesh) && !line) return
    const material = (node as THREE.Mesh).material
    if (Array.isArray(material) || (node as THREE.Mesh).geometry.morphAttributes.position) return
    const geometry = (node as THREE.Mesh).geometry
    originals.push(geometry)
    const part = geometry.clone().applyMatrix4(node.matrixWorld)
    const layout = Object.keys(part.attributes).sort().join(',')
    const key = `${line ? 'line' : 'mesh'}|${material.uuid}|${layout}|${part.index ? 'i' : 'n'}`
    const group = groups.get(key) ?? { kind: line ? 'line' : 'mesh', material, parts: [] }
    group.parts.push(part)
    groups.set(key, group)
  })
  for (const { kind, material, parts } of groups.values()) {
    const geometry = parts.length === 1 ? parts[0] : mergeGeometries(parts, false)
    if (!geometry) {
      merged.traverse((node) => { if (node instanceof THREE.Mesh || node instanceof THREE.LineSegments) node.geometry.dispose() })
      for (const group of groups.values()) for (const part of group.parts) part.dispose()
      return undefined
    }
    if (parts.length > 1) for (const part of parts) part.dispose()
    merged.add(kind === 'line' ? new THREE.LineSegments(geometry, material) : new THREE.Mesh(geometry, material))
  }
  for (const geometry of originals) geometry.dispose()
  return merged
}

/** A soft round shadow under the model, drawn once on a canvas. */
function groundShadow(radius: number) {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  gradient.addColorStop(0, 'rgba(18, 12, 20, .62)')
  gradient.addColorStop(.55, 'rgba(18, 12, 20, .28)')
  gradient.addColorStop(1, 'rgba(18, 12, 20, 0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, size, size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }))
  plane.rotation.x = -Math.PI / 2
  plane.renderOrder = -1
  return plane
}

export function ImmersiveViewer({ file, title, fallback, light = 2.2, hotspots = [], onHotspot }: {
  file: File
  title: string
  fallback?: string
  light?: number
  hotspots?: MuseumHotspot[]
  /** The visited point (index), or undefined back at the overview. */
  onHotspot?(index: number | undefined): void
}) {
  const surface = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pins = useRef<(HTMLButtonElement | null)[]>([])
  const controls = useRef<Controls>()
  const latest = useRef({ hotspots, onHotspot })
  latest.current = { hotspots, onHotspot }
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable' | 'error'>('loading')
  const [expanded, setExpanded] = useState(false)
  const [active, setActive] = useState<number>()
  const [touched, setTouched] = useState(false)
  const [spinning, setSpinning] = useState(false)
  const touchedRef = useRef(touched)
  touchedRef.current = touched

  useEffect(() => {
    const host = surface.current
    const element = canvas.current
    if (!host || !element) return
    setStatus('loading')
    setActive(undefined)
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas: element, antialias: true, alpha: true, powerPreference: 'low-power' })
    } catch {
      setStatus('unavailable')
      return
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
    renderer.setClearColor(0x000000, 0)

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const environment = pmrem.fromScene(new RoomEnvironment(), .04).texture
    scene.environment = environment
    scene.environmentIntensity = .55
    scene.add(new THREE.HemisphereLight('#fff2e5', '#8c7466', 1.25))
    const keyLight = new THREE.DirectionalLight('#ffe2c4', light)
    keyLight.position.set(5, 9, 7)
    scene.add(keyLight)
    const rimLight = new THREE.DirectionalLight('#b9c8ff', .55)
    rimLight.position.set(-6, 4, -8)
    scene.add(rimLight)

    const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 1000)
    const orbit = new OrbitControls(camera, element)
    orbit.enablePan = false
    orbit.enableDamping = !reduced
    orbit.dampingFactor = .085
    orbit.rotateSpeed = .75
    orbit.zoomSpeed = .9
    orbit.minPolarAngle = .12
    orbit.maxPolarAngle = Math.PI * .47
    orbit.autoRotateSpeed = .55

    let model: THREE.Object3D | undefined
    let shadow: THREE.Mesh | undefined
    let points: THREE.Vector3[] = []
    let frame = 0
    let disposed = false
    let lost = false
    let flight: { from: THREE.Vector3; to: THREE.Vector3; fromTarget: THREE.Vector3; toTarget: THREE.Vector3; start: number; duration: number } | undefined
    const projected = new THREE.Vector3()
    const raycaster = new THREE.Raycaster()
    let occlusionTimer = 0

    const placePins = () => {
      const width = host.clientWidth
      const height = host.clientHeight
      points.forEach((point, index) => {
        const pin = pins.current[index]
        if (!pin) return
        projected.copy(point).project(camera)
        const visible = projected.z < 1 && Math.abs(projected.x) <= 1.05 && Math.abs(projected.y) <= 1.05
        pin.style.transform = `translate3d(${(projected.x + 1) / 2 * width}px, ${(1 - projected.y) / 2 * height}px, 0) translate(-50%, -50%)`
        pin.dataset.offscreen = visible ? '' : 'true'
      })
    }
    // Points hidden behind walls fade, checked once the camera rests.
    const surfaces: THREE.Mesh[] = []
    const checkOcclusion = () => {
      if (!surfaces.length) return
      points.forEach((point, index) => {
        const pin = pins.current[index]
        if (!pin) return
        const direction = point.clone().sub(camera.position)
        const distance = direction.length()
        raycaster.set(camera.position, direction.normalize())
        raycaster.far = distance * .97
        pin.dataset.hidden = raycaster.intersectObjects(surfaces, false).length ? 'true' : ''
      })
    }

    const step = (now: number) => {
      let moving = false
      if (flight) {
        const t = Math.min(1, (now - flight.start) / flight.duration)
        const k = easeInOut(t)
        camera.position.lerpVectors(flight.from, flight.to, k)
        orbit.target.lerpVectors(flight.fromTarget, flight.toTarget, k)
        if (t >= 1) flight = undefined
        moving = true
      }
      if (orbit.update()) moving = true
      return moving || orbit.autoRotate
    }
    // `frame` stays set while a frame runs: orbit.update() fires 'change', and that
    // wake() must not schedule a second loop beside this one.
    const loop = (now: number) => {
      if (lost || disposed) {
        frame = 0
        return
      }
      const moving = step(now)
      renderer.render(scene, camera)
      placePins()
      frame = moving ? requestAnimationFrame(loop) : 0
      if (!moving) {
        window.clearTimeout(occlusionTimer)
        occlusionTimer = window.setTimeout(checkOcclusion, 90)
      }
    }
    const wake = () => {
      if (!frame && !lost && !disposed) frame = requestAnimationFrame(loop)
    }

    const fly = (to: THREE.Vector3, toTarget: THREE.Vector3, duration = 1100) => {
      if (reduced) {
        camera.position.copy(to)
        orbit.target.copy(toTarget)
        flight = undefined
        orbit.update()
      } else {
        flight = { from: camera.position.clone(), to, fromTarget: orbit.target.clone(), toTarget, start: performance.now(), duration }
      }
      wake()
    }

    const resize = () => {
      const width = Math.max(1, host.clientWidth)
      const height = Math.max(1, host.clientHeight)
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      wake()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    resize()
    orbit.addEventListener('change', wake)
    const interacted = () => {
      flight = undefined
      setTouched(true)
      if (orbit.autoRotate) {
        orbit.autoRotate = false
        setSpinning(false)
      }
    }
    orbit.addEventListener('start', interacted)
    const contextLost = (event: Event) => {
      event.preventDefault()
      lost = true
      cancelAnimationFrame(frame)
      setStatus('unavailable')
    }
    element.addEventListener('webglcontextlost', contextLost)

    const manager = new THREE.LoadingManager()
    manager.setURLModifier((url) => {
      if (url.startsWith('blob:') || url.startsWith('data:')) return url
      throw new Error('Use um GLB com texturas e buffers incorporados.')
    })
    const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder)
    void file.arrayBuffer().then(async (bytes) => {
      if (bytes.byteLength < 20 || new DataView(bytes).getUint32(0, true) !== 0x46546c67) throw new Error('GLB inválido.')
      const gltf = await loader.parseAsync(bytes, '')
      if (disposed) {
        disposeModel(gltf.scene)
        return
      }
      const box = new THREE.Box3().setFromObject(gltf.scene)
      if (box.isEmpty()) throw new Error('Modelo sem geometria enquadrável.')
      model = mergeByMaterial(gltf.scene) ?? gltf.scene
      if (model !== gltf.scene) gltf.scene.clear()
      scene.add(model)
      // Edge lines would make every occlusion ray test thousands of segments.
      model.traverse((node) => { if (node instanceof THREE.Mesh) surfaces.push(node) })
      const size = box.getSize(new THREE.Vector3())
      const center = box.getCenter(new THREE.Vector3())
      const radius = size.length() / 2
      shadow = groundShadow(Math.max(size.x, size.z) * .78)
      shadow.position.set(center.x, box.min.y - radius * .002, center.z)
      scene.add(shadow)
      points = latest.current.hotspots.map(({ posicao: [x, y, z] }) => new THREE.Vector3(
        box.min.x + size.x * x, box.min.y + size.y * y, box.min.z + size.z * z))

      camera.near = radius / 400
      camera.far = radius * 60
      camera.updateProjectionMatrix()
      orbit.minDistance = radius * .18
      orbit.maxDistance = radius * 5

      // Fit the box itself, not its sphere: long buildings fill the frame.
      const fitDistance = (direction: THREE.Vector3) => {
        const vertical = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
        const horizontal = vertical * camera.aspect
        const forward = direction.clone().negate()
        const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize()
        const up = new THREE.Vector3().crossVectors(right, forward)
        let distance = 0
        for (let corner = 0; corner < 8; corner++) {
          const offset = new THREE.Vector3(
            corner & 1 ? box.max.x : box.min.x, corner & 2 ? box.max.y : box.min.y, corner & 4 ? box.max.z : box.min.z).sub(center)
          const depth = offset.dot(direction)
          distance = Math.max(distance, depth + Math.abs(offset.dot(right)) / horizontal, depth + Math.abs(offset.dot(up)) / vertical)
        }
        return distance * 1.04
      }
      const overview = () => center.clone().addScaledVector(overviewDirection, fitDistance(overviewDirection))

      controls.current = {
        reset() {
          fly(overview(), center.clone())
        },
        zoom(scale) {
          flight = undefined
          const direction = camera.position.clone().sub(orbit.target)
          direction.setLength(THREE.MathUtils.clamp(direction.length() * scale, orbit.minDistance, orbit.maxDistance))
          fly(orbit.target.clone().add(direction), orbit.target.clone(), 420)
        },
        visit(index) {
          const point = points[index]
          const hotspot = latest.current.hotspots[index]
          if (!point || !hotspot) return
          orbit.autoRotate = false
          setSpinning(false)
          // Each point has its own vantage, outside the walls and above them.
          const direction = hotspot.vista ? new THREE.Vector3(...hotspot.vista).normalize() : visitDirection
          fly(point.clone().addScaledVector(direction, radius * (hotspot.distancia ?? .9)), point.clone(), 1300)
        },
        spin(on) {
          orbit.autoRotate = on && !reduced
          setSpinning(orbit.autoRotate)
          wake()
        },
      }

      // Arrive from above and glide into the overview, then turn slowly until touched.
      orbit.target.copy(center)
      const arrival = overview()
      if (reduced) camera.position.copy(arrival)
      else {
        camera.position.copy(center).addScaledVector(new THREE.Vector3(.95, 1.25, .35).normalize(), arrival.distanceTo(center) * 1.45)
        fly(arrival, center.clone(), 1700)
      }
      orbit.update()
      if (!lost) {
        setStatus('ready')
        if (!reduced) window.setTimeout(() => {
          if (!disposed && !flight && !orbit.autoRotate && !touchedRef.current) controls.current?.spin(true)
        }, 1900)
      }
      wake()
    }).catch(() => { if (!disposed && !lost) setStatus('error') })

    return () => {
      disposed = true
      controls.current = undefined
      cancelAnimationFrame(frame)
      window.clearTimeout(occlusionTimer)
      observer.disconnect()
      element.removeEventListener('webglcontextlost', contextLost)
      orbit.dispose()
      if (model) disposeModel(model)
      if (shadow) {
        shadow.geometry.dispose()
        const material = shadow.material as THREE.MeshBasicMaterial
        material.map?.dispose()
        material.dispose()
      }
      environment.dispose()
      pmrem.dispose()
      renderer.dispose()
    }
  }, [file, light])

  /** The tour works without WebGL too: the texts change, the camera follows only when there is one. */
  function visit(index: number) {
    setActive(index)
    setTouched(true)
    onHotspot?.(index)
    controls.current?.visit(index)
  }
  function overview() {
    setActive(undefined)
    onHotspot?.(undefined)
    controls.current?.reset()
  }

  const actions = [
    { label: 'Aproximar', kind: 'in', run: () => controls.current?.zoom(.75) },
    { label: 'Afastar', kind: 'out', run: () => controls.current?.zoom(1.33) },
    { label: 'Visão geral', kind: 'center', run: overview },
  ] as const
  const ready = status === 'ready'

  return <section aria-label={title} className={`immersive-viewer${expanded ? ' is-expanded' : ''}`} data-viewer-state={status}>
    <div ref={surface} className="immersive-stage">
      <canvas ref={canvas} aria-label={`Modelo 3D de ${title}. Arraste para girar e use os pontos numerados para visitar cada parte.`}
        className={`immersive-canvas${ready ? '' : ' is-waiting'}`} />
      {ready && hotspots.map((hotspot, index) => <button type="button" key={hotspot.id} ref={(node) => { pins.current[index] = node }}
        className="immersive-pin" aria-pressed={active === index} aria-label={`Ponto ${index + 1}: ${hotspot.titulo}`}
        onClick={() => visit(index)}>
        <span aria-hidden="true">{index + 1}</span>
      </button>)}
      {ready && !touched && <p className="immersive-hint" aria-hidden="true">Arraste para girar · pinça para aproximar</p>}
      {!ready && <div role="status" className="immersive-wait">
        {fallback && <img src={fallback} alt="" />}
        <p>{status === 'loading' ? 'Montando a cena…' : status === 'unavailable'
          ? 'A visualização 3D está indisponível neste dispositivo.'
          : 'Não foi possível abrir este modelo.'}</p>
      </div>}
    </div>
    <div className="immersive-controls" role="group" aria-label="Controles do modelo 3D">
      {actions.map(({ label, kind, run }) => <button type="button" key={kind} title={label} aria-label={label} disabled={!ready} onClick={run}>
        <AtlasControlIcon kind={kind} />
      </button>)}
      <button type="button" className="immersive-spin" title="Girar sozinho" aria-label="Girar sozinho" aria-pressed={spinning} disabled={!ready}
        onClick={() => controls.current?.spin(!spinning)}>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 12a8 8 0 1 1-2.34-5.66" /><path d="M20 4v4h-4" />
        </svg>
      </button>
      <button type="button" className="immersive-expand" title={expanded ? 'Reduzir' : 'Ampliar'} aria-label={expanded ? 'Reduzir' : 'Ampliar'} onClick={() => setExpanded(!expanded)}>
        <AtlasControlIcon kind={expanded ? 'collapse' : 'expand'} />
      </button>
    </div>
    {hotspots.length > 0 && <div className="immersive-tour" role="group" aria-label="Visita guiada">
      {active === undefined
        ? <button type="button" className="immersive-tour-start" disabled={status === 'loading'} onClick={() => visit(0)}>
          Começar a visita guiada <span aria-hidden="true">· {hotspots.length} pontos</span>
        </button>
        : <article className="immersive-stop" aria-live="polite" key={hotspots[active].id}>
          <p className="immersive-stop-count">Ponto {active + 1} de {hotspots.length}</p>
          <h3>{hotspots[active].titulo}</h3>
          <p>{hotspots[active].texto}</p>
          {hotspots[active].referencia && <p className="immersive-stop-reference">{hotspots[active].referencia}</p>}
          <div className="immersive-stop-nav">
            <button type="button" onClick={overview}>Visão geral</button>
            <button type="button" aria-label="Ponto anterior" disabled={active === 0} onClick={() => visit(active - 1)}>‹</button>
            <button type="button" aria-label="Próximo ponto" disabled={active === hotspots.length - 1} onClick={() => visit(active + 1)}>›</button>
          </div>
        </article>}
    </div>}
  </section>
}
