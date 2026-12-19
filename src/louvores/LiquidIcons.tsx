// The player's icons, each with its own short Lottie-like motion (Framer Motion, no extra library).
// `run` changes on every tap and plays the motion again; with reduced motion they just change state.
import { motion, useReducedMotion, type Transition } from 'framer-motion'
import { HeartIcon, RepeatIcon, ShuffleIcon, SkipIcon } from '../ui/icons'

const SPRING: Transition = { type: 'spring', stiffness: 420, damping: 16 }

/** The triangle opens into the two bars, and closes back. */
export function PlayPauseIcon({ playing, size = 28 }: { playing: boolean; size?: number }) {
  const reduced = useReducedMotion()
  const left = playing ? 'M6.5 5 L10.5 5 L10.5 19 L6.5 19 Z' : 'M7.5 5 L13.5 8.6 L13.5 15.4 L7.5 19 Z'
  const right = playing ? 'M13.5 5 L17.5 5 L17.5 19 L13.5 19 Z' : 'M13.4 8.5 L19.2 12 L19.2 12 L13.4 15.5 Z'
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      {[left, right].map((d, i) => <motion.path key={i} initial={false} animate={{ d }} transition={reduced ? { duration: 0 } : { duration: .28, ease: [.3, 1.2, .4, 1] }} />)}
    </svg>
  )
}

/** Guarding a song: the heart swells and small drops leave it. */
export function HeartPop({ on, run, size = 22 }: { on: boolean; run: number; size?: number }) {
  const reduced = useReducedMotion()
  const burst = on && run > 0 && !reduced
  return (
    <span className="lv-pop" aria-hidden="true">
      <motion.span key={run} initial={run && !reduced ? { scale: on ? .4 : 1.25 } : false} animate={{ scale: 1 }} transition={SPRING}><HeartIcon size={size} filled={on} /></motion.span>
      {burst && Array.from({ length: 6 }, (_, i) => {
        const angle = i / 6 * Math.PI * 2 - Math.PI / 2
        return <motion.i key={`${run}-${i}`} initial={{ x: 0, y: 0, scale: 1, opacity: 1 }} animate={{ x: Math.cos(angle) * 24, y: Math.sin(angle) * 24, scale: 0, opacity: .6 }} transition={{ duration: .55, ease: 'easeOut' }} />
      })}
    </span>
  )
}

/** The arrow leaves on one side and comes in from the other. */
export function SkipSlide({ back, run, size = 26 }: { back?: boolean; run: number; size?: number }) {
  const reduced = useReducedMotion()
  const way = back ? -1 : 1
  return (
    <span className="lv-pop lv-pop-clip" aria-hidden="true">
      <motion.span key={run} initial={run && !reduced ? { x: -14 * way, opacity: 0 } : false} animate={{ x: 0, opacity: 1 }} transition={SPRING}><SkipIcon back={back} size={size} /></motion.span>
    </span>
  )
}

export function RepeatSpin({ run }: { run: number }) {
  const reduced = useReducedMotion()
  return <motion.span className="lv-pop" aria-hidden="true" key={run} initial={run && !reduced ? { rotate: -180 } : false} animate={{ rotate: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 17 }}><RepeatIcon /></motion.span>
}

export function ShuffleCross({ run }: { run: number }) {
  const reduced = useReducedMotion()
  return <motion.span className="lv-pop" aria-hidden="true" key={run} initial={run && !reduced ? { scaleY: -1 } : false} animate={{ scaleY: 1 }} transition={SPRING}><ShuffleIcon /></motion.span>
}
