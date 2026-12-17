// The balloon shared by the quick menu, the Bible search and the header's tips: frosted ink glass,
// no outline, that leaps out of what opened it and is sucked back in on close (balloonShape.ts).
// Its host sets, in CSS, --balloon-side (bottom, left or top) and --balloon-tail (in px), and keeps
// the tail's room free with padding.
import { animate, useMotionValue, usePresence } from 'framer-motion'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, type RefObject } from 'react'
import { balloonPath, type BalloonBox, type TailSide } from './balloonShape'
import './Balloon.css'

/** How far the glass reaches past the panel, so the spring's overshoot is not cut (Balloon.css). */
const GLASS_PAD = 16

interface Options {
  /** What the tail points at. */
  anchor(): Element | null
  reduced: boolean
  shield?: boolean
}

/** Draws the balloon around `panel` and plays the leap. Use it in a child of AnimatePresence. */
export function useBalloon({ anchor, reduced, shield }: Options) {
  const [isPresent, safeToRemove] = usePresence()
  const panel = useRef<HTMLDivElement>(null)
  const glass = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  /** Optional: what the drop carries from its origin (the flame). It fades as the balloon opens. */
  const seed = useRef<HTMLDivElement>(null)
  const box = useRef<BalloonBox | null>(null)
  const target = useRef(anchor)
  target.current = anchor
  const rise = useMotionValue(reduced ? 1 : 0)
  const spread = useMotionValue(reduced ? 1 : 0)

  const draw = useCallback(() => {
    if (!box.current || !content.current || !glass.current) return
    const outer = balloonPath(box.current, rise.get(), spread.get(), GLASS_PAD)
    glass.current.style.clipPath = `path("${outer}")`
    glass.current.querySelector('path')?.setAttribute('d', outer)
    content.current.style.clipPath = `path("${balloonPath(box.current, rise.get(), spread.get())}")`
    content.current.style.opacity = String(Math.min(1, Math.max(0, (spread.get() - .4) / .4)))
    if (seed.current) seed.current.style.opacity = String(Math.min(1, Math.max(0, 1 - spread.get() / .45)))
  }, [rise, spread])

  useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    const measure = () => {
      const css = getComputedStyle(el)
      const side = (css.getPropertyValue('--balloon-side').trim() || 'bottom') as TailSide
      const tail = parseFloat(css.getPropertyValue('--balloon-tail')) || 34
      const own = el.getBoundingClientRect()
      const from = target.current()?.getBoundingClientRect()
      const length = side === 'left' ? el.offsetHeight : el.offsetWidth
      const tip = !from ? length / 2 : side === 'left' ? from.top + from.height / 2 - own.top : from.left + from.width / 2 - own.left
      box.current = { width: el.offsetWidth, height: el.offsetHeight, side, tail, shield, tip: Math.min(length - tail, Math.max(tail, tip)) }
      draw()
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    window.addEventListener('resize', measure)
    const stops = [rise.on('change', draw), spread.on('change', draw)]
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
      stops.forEach((stop) => stop())
    }
  }, [draw, rise, spread, shield])

  useEffect(() => {
    if (reduced) {
      if (isPresent) return
      const done = window.setTimeout(safeToRemove, 150)
      return () => window.clearTimeout(done)
    }
    // In: it leaps up first, then opens sideways. Out: it narrows, then drops back where it came from.
    const runs = isPresent
      ? [
          animate(rise, 1, { type: 'spring', stiffness: 300, damping: 19, mass: .8 }),
          animate(spread, 1, { type: 'spring', stiffness: 230, damping: 18, mass: .8, delay: .09 }),
        ]
      : [
          animate(spread, 0, { duration: .2, ease: [.5, 0, .8, .5] }),
          animate(rise, 0, { duration: .22, delay: .07, ease: [.5, 0, .9, .6], onComplete: safeToRemove }),
        ]
    return () => runs.forEach((run) => run.stop())
  }, [isPresent, safeToRemove, reduced, rise, spread])

  return { panel, glass, content, seed, isPresent }
}

/** The glass itself, with a single hairline of light along the edge, strongest at the top. */
export function BalloonGlass({ glass }: { glass: RefObject<HTMLDivElement> }) {
  const light = useId()
  return (
    <div ref={glass} className="balloon-glass" aria-hidden="true">
      <svg>
        <defs>
          <linearGradient id={light} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" />
            <stop offset=".45" stopColor="#fff" stopOpacity=".35" />
            <stop offset="1" stopColor="#fff" stopOpacity=".6" />
          </linearGradient>
        </defs>
        <path fill="none" stroke={`url(#${light})`} strokeWidth="2" strokeOpacity=".24" />
      </svg>
    </div>
  )
}