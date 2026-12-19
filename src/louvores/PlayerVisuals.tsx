// What moves with the music: the aura taken from the cover, the liquid waves, the seek wave and the drop.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { songPlayer } from '../sound/songPlayer'
import { coverUrl, formatDuration, type Cover } from './catalog'
import { levelsAt, waveBars, type SongWave } from './songWave'

/** Calls `draw` on every frame while `run`, and once more when something it depends on changes. */
function useFrame(run: boolean, draw: () => void) {
  const latest = useRef(draw)
  latest.current = draw
  useEffect(() => {
    if (!run) return
    let request = requestAnimationFrame(function frame() {
      latest.current()
      request = requestAnimationFrame(frame)
    })
    return () => cancelAnimationFrame(request)
  }, [run])
  useEffect(() => { if (!run) latest.current() })
}

/** Sharp canvas that follows its box; returns its context and size in CSS pixels. */
function surface(canvas: HTMLCanvasElement | null) {
  const context = canvas?.getContext('2d')
  if (!canvas || !context || !canvas.clientWidth) return null
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  const width = canvas.clientWidth, height = canvas.clientHeight
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.clearRect(0, 0, width, height)
  return { context, width, height }
}

// ---- Colours of the cover ----
export type Tint = [string, string]
const DEFAULT_TINT: Tint = ['214 165 143', '126 118 164']
const tints = new Map<string, Tint>()

/** The two strongest colours of the cover (a warm or vivid one, and a second one far from it), as "r g b". */
function readTint(image: HTMLImageElement): Tint {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 14
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return DEFAULT_TINT
  context.drawImage(image, 0, 0, 14, 14)
  const { data } = context.getImageData(0, 0, 14, 14)
  const colors = Array.from({ length: 196 }, (_, i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]])
  const strength = ([r, g, b]: number[]) => (Math.max(r, g, b) - Math.min(r, g, b)) * Math.min(1, Math.max(r, g, b) / 120)
  const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  const first = colors.reduce((best, color) => strength(color) > strength(best) ? color : best)
  const second = colors.reduce((best, color) => strength(color) + far(color, first) * .5 > strength(best) + far(best, first) * .5 ? color : best)
  // Bright enough to glow over the dark player.
  const lift = (color: number[]) => { const top = Math.max(...color, 1); return color.map((v) => Math.round(v * Math.max(1, 200 / top))).join(' ') }
  return [lift(first), lift(second)]
}

export function useCoverTint(cover: Cover | null): Tint {
  const url = cover ? coverUrl(cover, 'thumb') : ''
  const [, refresh] = useState(0)
  useEffect(() => {
    if (!url || tints.has(url)) return
    const image = new Image()
    image.onload = () => { tints.set(url, readTint(image)); refresh((n) => n + 1) }
    image.src = url
  }, [url])
  return tints.get(url) ?? DEFAULT_TINT
}

/** The cover melted into light behind the glass. */
export function Aura({ cover, tint }: { cover: Cover | null; tint: Tint }) {
  const url = cover ? coverUrl(cover, 'thumb') : undefined
  return (
    <div className="lv-aura" aria-hidden="true">
      <AnimatePresence initial={false}>
        <motion.div key={url ?? 'none'} className="lv-aura-layer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .9 }}>
          {url && <img src={url} alt="" onError={(event) => { event.currentTarget.hidden = true }} />}
          <i style={{ background: `radial-gradient(circle, rgb(${tint[0]} / .55), transparent 68%)` }} />
          <i style={{ background: `radial-gradient(circle, rgb(${tint[1]} / .5), transparent 68%)` }} />
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

/** Three layers of water: the voice raises them, the bass pushes them. */
export function LiquidWaves({ wave, tint, playing, className = '' }: { wave: SongWave | null; tint: Tint; playing: boolean; className?: string }) {
  const reduced = !!useReducedMotion()
  const canvas = useRef<HTMLCanvasElement>(null)
  const motionState = useRef({ phase: 0, height: .12, last: 0, rest: 0 })
  // After a pause the water keeps settling for a moment before the loop stops.
  const [settled, setSettled] = useState(!playing)
  useEffect(() => {
    if (playing) return setSettled(false)
    const timer = window.setTimeout(() => setSettled(true), 1400)
    return () => window.clearTimeout(timer)
  }, [playing])

  useFrame((playing || !settled) && !reduced, () => {
    const view = surface(canvas.current)
    if (!view) return
    const { context, width, height } = view
    const now = performance.now()
    const state = motionState.current
    const passed = Math.min(50, now - state.last)
    state.last = now
    const { bass, voice } = playing ? levelsAt(wave, songPlayer.now()) : { bass: 0, voice: 0 }
    const target = playing ? .16 + voice * .5 + bass * .3 : .07
    state.height += (target - state.height) * Math.min(1, passed / (target > state.height ? 90 : 320))
    state.phase += passed * (.0011 + bass * .0022)
    for (const [index, color] of [tint[1], tint[0], '255 236 220'].entries()) {
      const size = height * state.height * (1 - index * .22)
      const base = height * (.62 + index * .1)
      context.beginPath()
      context.moveTo(0, height)
      for (let x = 0; x <= width + 6; x += 6) {
        const u = x / width
        const y = Math.sin(u * (5 + index * 1.7) + state.phase * (1.4 + index * .5) + index * 2) * .6 + Math.sin(u * (11 - index * 2) - state.phase * (1.9 - index * .3)) * .4
        context.lineTo(x, base - y * size)
      }
      context.lineTo(width, height)
      const fill = context.createLinearGradient(0, base - size, 0, height)
      fill.addColorStop(0, `rgb(${color} / ${index === 2 ? .2 : .42})`)
      fill.addColorStop(1, `rgb(${color} / .02)`)
      context.fillStyle = fill
      context.fill()
    }
  })
  return <canvas ref={canvas} className={`lv-waves ${className}`} aria-hidden="true" />
}

/** Anything marked with data-beat breathes with the bass. */
export function useBeat(root: RefObject<HTMLElement | null>, wave: SongWave | null, run: boolean) {
  const reduced = !!useReducedMotion()
  const level = useRef(0)
  useFrame(run && !reduced, () => {
    const { bass } = levelsAt(wave, songPlayer.now())
    level.current += (bass - level.current) * (bass > level.current ? .45 : .12)
    for (const el of root.current?.querySelectorAll<HTMLElement>('[data-beat]') ?? []) el.style.scale = String(1 + level.current * Number(el.dataset.beat))
  })
}

/** The song drawn as its own wave: played in copper, with a drop of water running along it. */
export function SeekWave({ wave, time, duration, playing }: { wave: SongWave | null; time: number; duration: number; playing: boolean }) {
  const reduced = !!useReducedMotion()
  const canvas = useRef<HTMLCanvasElement>(null)
  const drop = useRef<HTMLElement>(null)
  const [held, setHeld] = useState<number>()
  const pressing = useRef(false)
  const shown = useRef({ x: 0, speed: 0 })
  const cache = useRef<{ wave: SongWave | null; bars: number[] }>({ wave: null, bars: [] })
  const value = held ?? time

  useFrame((playing || held !== undefined) && !reduced, () => {
    const view = surface(canvas.current)
    if (!view) return
    const { context, width, height } = view
    const count = Math.max(24, Math.floor(width / 5.5))
    if (cache.current.wave !== wave || cache.current.bars.length !== count) cache.current = { wave, bars: waveBars(wave, count) }
    const part = duration ? Math.min(1, (held ?? (reduced ? time : songPlayer.now())) / duration) : 0
    const target = part * width
    const state = shown.current
    const before = state.x
    state.x = reduced || Math.abs(target - state.x) < .4 ? target : state.x + (target - state.x) * .3
    state.speed += (Math.abs(state.x - before) - state.speed) * .3
    const gap = width / count
    cache.current.bars.forEach((bar, i) => {
      const x = (i + .5) * gap
      // Bars near the drop rise a little, as if it displaced them.
      const near = Math.max(0, 1 - Math.abs(x - state.x) / 26)
      const size = Math.max(3, height * (.1 + bar * .62) * (1 + near * .3))
      context.fillStyle = x <= state.x ? `rgb(240 ${Math.round(205 - 30 * (x / width))} ${Math.round(182 - 50 * (x / width))})` : 'rgb(255 255 255 / .24)'
      context.beginPath()
      context.roundRect(x - 1.6, (height - size) / 2, 3.2, size, 1.6)
      context.fill()
    })
    if (drop.current) {
      const stretch = Math.min(.7, state.speed * .05)
      drop.current.style.transform = `translate(${state.x}px, -50%) scale(${1 + stretch}, ${1 - stretch * .45})`
    }
  })

  const commit = () => {
    pressing.current = false
    if (held !== undefined) songPlayer.seek(held)
    setHeld(undefined)
  }
  const max = Math.max(1, Math.round(duration))
  return (
    <div className="lv-seek" data-held={held !== undefined || undefined}>
      <div className="lv-seek-track">
        <canvas ref={canvas} aria-hidden="true" />
        <i ref={drop} className="lv-seek-drop" aria-hidden="true" />
        <input type="range" min={0} max={max} step={1} value={Math.min(Math.round(value), max)}
          aria-label="Posição na canção" aria-valuetext={`${formatDuration(value)} de ${formatDuration(duration)}`}
          onPointerDown={() => { pressing.current = true }} onPointerUp={commit} onPointerCancel={commit}
          onChange={(event) => pressing.current ? setHeld(Number(event.target.value)) : songPlayer.seek(Number(event.target.value))} />
      </div>
      <span>{formatDuration(value)}</span><span>{formatDuration(duration) || '–:––'}</span>
    </div>
  )
}

/** Drops thrown by the play button; the filter melts them into it as they leave. */
export function Splash({ run }: { run: number }) {
  const reduced = useReducedMotion()
  const drops = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const angle = (i + .5 * (run % 2)) / 7 * Math.PI * 2
    return { x: Math.cos(angle) * (50 + i % 3 * 9), y: Math.sin(angle) * (50 + i % 3 * 9), size: 10 + i % 3 * 5 }
  }), [run])
  if (!run || reduced) return null
  return <>{drops.map(({ x, y, size }, i) => (
    <motion.i key={`${run}-${i}`} className="lv-splash" style={{ width: size, height: size, margin: -size / 2 }}
      initial={{ x: 0, y: 0, scale: 1.6 }} animate={{ x: [0, x, x * .9], y: [0, y, y * .9], scale: [1.6, 1, 0] }} transition={{ duration: .75, times: [0, .55, 1], ease: 'easeOut' }} />
  ))}</>
}

/** Melts shapes that touch each other, like drops of water. */
export const GooFilter = () => (
  <svg width="0" height="0" className="absolute" aria-hidden="true">
    <filter id="lv-goo" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="soft" />
      <feColorMatrix in="soft" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9" result="goo" />
      <feComposite in="SourceGraphic" in2="goo" operator="atop" />
    </filter>
  </svg>
)
