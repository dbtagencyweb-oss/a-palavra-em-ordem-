import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import type { Camera, Point } from '../../pilgrimage/territories'
import type { Size } from '../../pilgrimage/camera'
import type { WorldRoute, WorldStop } from '../../content/atlasWorld'
import { buildView, cameraAt, dragCamera, flight, frameFor, limitCamera, project, tiltFor, WORLD_HEIGHT, type View } from './worldCamera'
import { WorldRenderer } from './worldRenderer'
import './world-map.css'

export type WorldPin = { id: string; point: Point; name: string; color: string; rank: number; region?: boolean; /** Pixels above the ground, for a landmark over its city. */ raise?: number; minZoom?: number; icon?: ReactNode; label: string; controls?: string; active?: boolean; /** Shown in a balloon over the place. */ image?: string; /** Number of a tour stop. */ badge?: number; /** Only appears once the walk gets here. */ walk?: number }
export type WorldControls = {
  fly(camera: Camera, duration?: number): Promise<void>
  /** Shows all these points. */
  frame(points: readonly Point[], duration?: number): Promise<void>
  /** Goes to a place, a little below the centre, leaving room for its card. `at` picks another spot, as fractions of the frame. */
  visit(point: Point, zoom: number, duration?: number, at?: Point): Promise<void>
  zoom(multiplier: number): void
}

type Props = {
  pins: WorldPin[]
  routes: WorldRoute[]
  routeColor: string
  relief: boolean
  reduced: boolean
  /** The wheel zooms freely when the map takes the whole screen; inside a page it lets the page scroll. */
  expanded: boolean
  /** What to show when it opens. */
  start: { points: readonly Point[] } | { point: Point; zoom: number } | null
  onPin(id: string, button: HTMLButtonElement, keyboard: boolean): void
  onStop(stop: WorldStop, button: HTMLButtonElement, keyboard: boolean): void
  activeStop?: string
  /** Guided tour: walk only up to here (route number + part of it). */
  walkTo?: number
  names?: boolean
  onFailed(): void
}

const WALK_MS = 3400
const STEP_MS = 1700
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

export const WorldMap = forwardRef<WorldControls, Props>(function WorldMap(props, ref) {
  const { pins, routes, routeColor, relief, reduced, start, onPin, onStop, activeStop, walkTo } = props
  const root = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const pinLayer = useRef<HTMLDivElement>(null)
  const paths = useRef<SVGSVGElement>(null)
  const renderer = useRef<WorldRenderer | null>(null)
  const size = useRef<Size>({ width: 1, height: 1 })
  const camera = useRef<Camera>({ point: [.5, .5], zoom: 1 })
  const tilt = useRef(0)
  const request = useRef(0)
  const flightRequest = useRef(0)
  const endFlight = useRef<(() => void) | null>(null)
  const walk = useRef({ key: '', started: 0, done: true, tour: false, from: 0, to: 0 })
  const pointers = useRef(new Map<number, Point>())
  const speed = useRef({ x: 0, y: 0, at: 0 })
  const placed = useRef(false)
  const latest = useRef(props)
  latest.current = props
  const [ready, setReady] = useState(false)

  function schedule() {
    if (!request.current) request.current = requestAnimationFrame(render)
  }

  function render(now: number) {
    request.current = 0
    if (!renderer.current || size.current.width < 2) return
    const target = tiltFor(camera.current.zoom, latest.current.relief)
    const gap = target - tilt.current
    // Leaning back or lying flat happens over a few frames; everything else follows the camera at once.
    tilt.current = latest.current.reduced || Math.abs(gap) < .004 ? target : tilt.current + gap * .16
    const view = buildView(size.current, camera.current, tilt.current)
    renderer.current.draw(view)
    const walking = drawRoutes(view, now)
    placePins(view)
    if (walking || tilt.current !== target) schedule()
  }

  const onGround = (view: View, [x, y]: Point) => project(view, x, y * WORLD_HEIGHT, renderer.current!.heightAt(view, x, y * WORLD_HEIGHT))

  function walkedAt(now: number) {
    const total = latest.current.routes.length
    const { tour, from, to, started } = walk.current
    if (tour) {
      const t = walk.current.done ? 1 : Math.max(0, Math.min(1, (now - started) / STEP_MS))
      if (t >= 1) walk.current.done = true
      return from + (to - from) * t * t * (3 - 2 * t)
    }
    if (walk.current.done || !total) return total
    const passed = (now - walk.current.started) / WALK_MS
    if (passed >= total) walk.current.done = true
    return Math.max(0, Math.min(total, passed))
  }

  /** Dotted paths, walked one after the other. Returns whether someone is still walking. */
  function drawRoutes(view: View, now: number) {
    const svg = paths.current
    if (!svg) return false
    const walked = walkedAt(now)
    latest.current.routes.forEach((route, index) => {
      const group = svg.querySelector<SVGGElement>(`[data-route="${route.id}"]`)
      if (!group) return
      const part = Math.max(0, Math.min(1, walked - index))
      const eased = part < 1 && !walk.current.tour ? part * part * (3 - 2 * part) : part
      const until = eased * (route.path.length - 1)
      let d = '', open = false
      let last: Point | null = null
      for (let i = 0; i <= Math.ceil(until) && part > 0; i++) {
        const at = i <= until ? route.path[i] : route.path[i - 1].map((v, axis) => v + (route.path[i][axis as 0 | 1] - v) * (until - i + 1)) as unknown as Point
        const pixel = onGround(view, at)
        if (!pixel) { open = false; continue }
        d += `${open ? 'L' : 'M'}${pixel[0].toFixed(1)} ${pixel[1].toFixed(1)}`
        open = true
        last = pixel
      }
      for (const path of group.querySelectorAll('path')) path.setAttribute('d', d)
      const walker = group.querySelector('circle')!
      const moving = part > 0 && part < 1 && last && !walk.current.done
      walker.style.display = moving ? '' : 'none'
      if (moving && last) { walker.setAttribute('cx', last[0].toFixed(1)); walker.setAttribute('cy', last[1].toFixed(1)) }
      for (const stop of route.stops) {
        const el = pinLayer.current?.querySelector<HTMLElement>(`[data-stop="${route.id}:${stop.key}"]`)
        if (el) el.dataset.reached = String(part >= 1 || (walked >= index && eased >= stop.at - .002))
      }
    })
    for (const el of pinLayer.current?.querySelectorAll<HTMLElement>('[data-walk]') ?? []) el.dataset.reached = String(walked >= Number(el.dataset.walk) - .002)
    return !walk.current.done
  }

  /** Puts each pin on its place and hides the names that would cover a more important one. */
  function placePins(view: View) {
    const layer = pinLayer.current
    if (!layer) return
    const taken: [number, number, number, number][] = []
    const free = (box: [number, number, number, number]) => !taken.some(([a, b, c, d]) => box[0] < c && box[2] > a && box[1] < d && box[3] > b)
    const items = [...layer.children] as HTMLElement[]
    const sorted = items.map((el) => ({ el, rank: Number(el.dataset.rank) - (el.dataset.active === 'true' ? 1000 : 0) })).sort((a, b) => a.rank - b.rank)
    for (const { el } of sorted) {
      const point: Point = [Number(el.dataset.x), Number(el.dataset.y)]
      const pixel = onGround(view, point)
      const active = el.dataset.active === 'true'
      const raise = Number(el.dataset.raise ?? 0)
      const inside = pixel && pixel[0] > -20 && pixel[0] < view.size.width + 20 && pixel[1] > -10 && pixel[1] < view.size.height + 30
      const far = !active && camera.current.zoom < Number(el.dataset.minZoom ?? 0)
      if (!inside || far || el.dataset.reached === 'false') { el.dataset.state = 'off'; continue }
      const x = pixel[0], y = pixel[1] - raise
      const dot: [number, number, number, number] = [x - 9, y - 9, x + 9, y + 9]
      if (!active && !free(dot)) { el.dataset.state = 'off'; continue }
      // A picture rises over the place when there is sky for it; otherwise the dot stays.
      if (el.dataset.image) {
        const half = active ? 34 : 27
        const picture: [number, number, number, number] = [x - half, y - half * 2 - 12, x + half, y - 8]
        const open = active || free(picture)
        el.dataset.balloon = String(open)
        if (open) taken.push(picture)
      }
      const wide = Number(el.dataset.letters) * 6.7 + 14
      // Names also stay out of the controls, at the top right.
      const left = x + 12 + wide > view.size.width - (y < 310 ? 62 : 0)
      const name: [number, number, number, number] = left ? [x - 12 - wide, y - 10, x - 10, y + 10] : [x + 10, y - 10, x + 12 + wide, y + 10]
      const named = active || (latest.current.names !== false && free(name))
      taken.push(dot)
      if (named) taken.push(name)
      el.dataset.state = named ? 'named' : 'dot'
      el.dataset.side = left ? 'left' : 'right'
      el.style.zIndex = String(active ? 2000 : Math.round(y) + 100)
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    }
  }

  function stopFlight() {
    cancelAnimationFrame(flightRequest.current)
    endFlight.current?.()
    endFlight.current = null
  }

  function animate(duration: number, step: (t: number) => void) {
    stopFlight()
    if (duration <= 0) { step(1); schedule(); return Promise.resolve() }
    return new Promise<void>((resolve) => {
      endFlight.current = resolve
      let began = 0
      const tick = (now: number) => {
        began ||= now
        const t = Math.min(1, (now - began) / duration)
        step(t)
        schedule()
        if (t < 1) flightRequest.current = requestAnimationFrame(tick)
        else { endFlight.current = null; resolve() }
      }
      flightRequest.current = requestAnimationFrame(tick)
    })
  }

  function fly(to: Camera, duration = 1300) {
    const path = flight(size.current, camera.current, limitCamera(size.current, to))
    return animate(latest.current.reduced ? 0 : duration, (t) => { camera.current = path(t) })
  }

  const visitCamera = (point: Point, zoom: number): Camera => {
    const height = Math.min(WORLD_HEIGHT, size.current.height / size.current.width) / zoom / WORLD_HEIGHT
    return { point: [point[0], point[1] - height * .1], zoom }
  }

  useImperativeHandle(ref, () => ({
    fly,
    frame: (points, duration) => fly(frameFor(size.current, points), duration),
    visit: (point, zoom, duration, at) => {
      const el = root.current
      // The frame may have just changed size (full screen).
      if (el && el.clientWidth > 1) size.current = { width: el.clientWidth, height: el.clientHeight }
      const { width, height } = size.current
      return fly(at ? cameraAt(size.current, point, zoom, latest.current.relief, [at[0] * width, at[1] * height]) : visitCamera(point, zoom), duration)
    },
    zoom: (multiplier) => {
      const from = camera.current
      const to = limitCamera(size.current, { ...from, zoom: from.zoom * multiplier })
      void animate(latest.current.reduced ? 0 : 240, (t) => {
        camera.current = limitCamera(size.current, { point: from.point, zoom: from.zoom * (to.zoom / from.zoom) ** (1 - (1 - t) ** 3) })
      })
    },
  }))

  // The picture. A lost context (phone in the background for long) is rebuilt from scratch.
  useEffect(() => {
    const holder = host.current
    if (!holder) return
    let canvas: HTMLCanvasElement
    let stopped = false
    const build = () => {
      canvas = document.createElement('canvas')
      canvas.setAttribute('aria-hidden', 'true')
      holder.replaceChildren(canvas)
      try {
        renderer.current = new WorldRenderer(canvas, schedule, () => setReady(true))
      } catch {
        latest.current.onFailed()
        return
      }
      canvas.addEventListener('webglcontextlost', () => {
        if (stopped) return
        renderer.current?.dispose()
        renderer.current = null
        window.setTimeout(() => { if (!stopped) build() }, 400)
      }, { once: true })
      schedule()
    }
    build()
    return () => {
      stopped = true
      stopFlight()
      cancelAnimationFrame(request.current)
      request.current = 0
      renderer.current?.dispose()
      renderer.current = null
    }
  }, [])

  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const resize = () => {
      if (el.clientWidth < 2 || el.clientHeight < 2) return
      size.current = { width: el.clientWidth, height: el.clientHeight }
      if (!placed.current) {
        placed.current = true
        camera.current = limitCamera(size.current, !start ? { point: [.6, .55], zoom: 1 }
          : 'points' in start ? frameFor(size.current, start.points) : visitCamera(start.point, start.zoom))
        tilt.current = tiltFor(camera.current.zoom, relief)
      }
      camera.current = limitCamera(size.current, camera.current)
      schedule()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    resize()
    return () => observer.disconnect()
  }, [])

  const routeKey = routes.map(({ id }) => id).join(' ')
  useLayoutEffect(() => {
    const now = performance.now()
    if (walkTo !== undefined) {
      if (!walk.current.tour || walk.current.to !== walkTo || walk.current.key !== routeKey) {
        const from = walk.current.tour && walk.current.key === routeKey ? walkedAt(now) : walkTo
        walk.current = { key: routeKey, started: now, done: reduced || from === walkTo, tour: true, from, to: walkTo }
      }
    }
    else if (walk.current.tour) walk.current = { key: routeKey, started: now, done: true, tour: false, from: 0, to: 0 }
    else if (routeKey !== walk.current.key) walk.current = { key: routeKey, started: now + (ready ? 900 : 0), done: reduced || !routeKey, tour: false, from: 0, to: 0 }
    // The walk waits for the map to be on screen.
    else if (ready && !walk.current.done) walk.current.started = Math.max(walk.current.started, performance.now() - 1)
    schedule()
  }, [routeKey, ready, reduced, walkTo])
  useLayoutEffect(schedule)

  useEffect(() => {
    const el = root.current
    if (!el) return
    const onWheel = (event: WheelEvent) => {
      if (!event.cancelable || !(latest.current.expanded || event.ctrlKey || event.metaKey)) return
      event.preventDefault()
      stopFlight()
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? size.current.height : 1
      const rect = el.getBoundingClientRect()
      const at: Point = [event.clientX - rect.left, event.clientY - rect.top]
      camera.current = dragCamera(size.current, camera.current, latest.current.relief, at, at, camera.current.zoom * Math.exp(-event.deltaY * unit * (event.ctrlKey ? .006 : .0018)))
      schedule()
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const relative = (event: PointerEvent): Point => {
    const rect = event.currentTarget.getBoundingClientRect()
    return [event.clientX - rect.left, event.clientY - rect.top]
  }
  function down(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || pointers.current.size >= 2 || (event.target instanceof Element && event.target.closest('button'))) return
    stopFlight()
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, relative(event))
    speed.current = { x: 0, y: 0, at: event.timeStamp }
    event.currentTarget.dataset.dragging = 'true'
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const before = pointers.current.get(event.pointerId)
    if (!before) return
    const now = relative(event)
    pointers.current.set(event.pointerId, now)
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1]
    if (other) {
      const zoom = camera.current.zoom * distance(now, other) / Math.max(1, distance(before, other))
      camera.current = dragCamera(size.current, camera.current, relief, middle(before, other), middle(now, other), zoom)
      speed.current = { x: 0, y: 0, at: event.timeStamp }
    } else {
      camera.current = dragCamera(size.current, camera.current, relief, before, now)
      const passed = Math.max(1, event.timeStamp - speed.current.at)
      const blend = Math.min(1, passed / 40)
      speed.current = { x: speed.current.x * (1 - blend) + (now[0] - before[0]) / passed * blend, y: speed.current.y * (1 - blend) + (now[1] - before[1]) / passed * blend, at: event.timeStamp }
    }
    schedule()
  }
  function up(event: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.delete(event.pointerId) || pointers.current.size) return
    delete event.currentTarget.dataset.dragging
    const { x, y, at } = speed.current
    if (reduced || event.timeStamp - at > 60 || Math.hypot(x, y) < .25) return
    // The map keeps gliding for a moment, like paper pushed over a table.
    const centre: Point = [size.current.width / 2, size.current.height / 2]
    let done = 0
    void animate(520, (t) => {
      const travel = (1 - (1 - t) ** 3) * 150
      const step = travel - done
      done = travel
      camera.current = dragCamera(size.current, camera.current, latest.current.relief, centre, [centre[0] + x * step, centre[1] + y * step])
    })
  }
  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    const step = 64, centre: Point = [size.current.width / 2, size.current.height / 2]
    const delta: Record<string, Point> = { ArrowUp: [0, step], ArrowDown: [0, -step], ArrowLeft: [step, 0], ArrowRight: [-step, 0] }
    const by = delta[event.key]
    const zoom = event.key === '+' || event.key === '=' ? 1.35 : event.key === '-' ? 1 / 1.35 : 0
    if (!by && !zoom) return
    event.preventDefault()
    stopFlight()
    camera.current = by ? dragCamera(size.current, camera.current, relief, centre, [centre[0] + by[0], centre[1] + by[1]])
      : limitCamera(size.current, { ...camera.current, zoom: camera.current.zoom * zoom })
    schedule()
  }

  // Stops already drawn as places are not repeated, and two routes may share one.
  const shown = new Set(pins.map(({ id }) => id))
  const seen = new Set<string>()
  // A tour brings its own balloons.
  const stops = walkTo !== undefined ? [] : routes.flatMap((route) => route.stops.filter((stop) => !(stop.place && shown.has(stop.place)) && stop.name && !seen.has(stop.name) && seen.add(stop.name)).map((stop) => ({ route, stop })))

  return (
    <div ref={root} role="region" tabIndex={0} className="world-map" data-ready={ready}
      aria-label="Mapa interativo. Use as setas para mover e mais ou menos para aproximar."
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onKeyDown={key}>
      <div ref={host} className="world-canvas" />
      <svg ref={paths} className="world-routes" aria-hidden="true" style={{ '--route': routeColor } as CSSProperties}>
        {routes.map(({ id }) => <g key={id} data-route={id}><path className="world-route-shadow" /><path className="world-route" /><circle className="world-walker" r="6" style={{ display: 'none' }} /></g>)}
      </svg>
      <div ref={pinLayer} className="world-pins">
        {pins.map((pin) => (
          <div key={pin.id} className="world-pin" data-state="off" data-rank={pin.rank} data-x={pin.point[0]} data-y={pin.point[1]} data-active={!!pin.active}
            data-image={pin.image ? true : undefined} data-walk={pin.walk} data-region={pin.region || undefined} data-raise={pin.raise} data-min-zoom={pin.minZoom} data-letters={pin.name.length} style={{ '--atlas-map-accent': pin.color } as CSSProperties}>
            <button type="button" aria-label={pin.label} aria-current={pin.active ? 'location' : undefined} aria-expanded={!!pin.active} aria-controls={pin.active ? pin.controls : undefined}
              style={{ '--atlas-map-accent': pin.color } as CSSProperties} onClick={(event) => onPin(pin.id, event.currentTarget, event.detail === 0)}>
              {pin.image && <span className="world-balloon" aria-hidden="true"><img src={pin.image} alt="" decoding="async" draggable={false} />{pin.badge && <b>{pin.badge}</b>}</span>}
              {pin.icon ? <span className="world-pin-icon" aria-hidden="true">{pin.icon}</span> : <i aria-hidden="true" />}
              <span className="world-pin-name" aria-hidden="true">{pin.name}</span>
            </button>
          </div>
        ))}
        {stops.map(({ route, stop }, i) => (
          <div key={`${route.id}:${stop.key}`} className="world-pin world-stop" data-state="off" data-stop={`${route.id}:${stop.key}`} data-rank={8 + i / 100}
            data-x={stop.point[0]} data-y={stop.point[1]} data-active={activeStop === stop.key} data-letters={stop.name!.length} style={{ '--atlas-map-accent': routeColor } as CSSProperties}>
            <button type="button" aria-label={`Parada: ${stop.name}`} aria-expanded={activeStop === stop.key} onClick={(event) => onStop(stop, event.currentTarget, event.detail === 0)}>
              <i aria-hidden="true" /><span className="world-pin-name" aria-hidden="true">{stop.name}</span>
            </button>
          </div>
        ))}
      </div>
      {!ready && <p className="world-loading" role="status">Desenrolando o mapa…</p>}
    </div>
  )
})
