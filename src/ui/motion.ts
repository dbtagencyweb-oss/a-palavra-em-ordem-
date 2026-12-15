import { useReducedMotion, type MotionProps, type Transition, type Variants } from 'framer-motion'

// Timings from the "Movimento" table in docs/02-design-som-midia.md.
export const EASE_OUT: Transition['ease'] = [0.22, 1, 0.36, 1]
/** The app's one spring: glass morphs, sliding pills, menus. Same feel as the reader's Aa panel. */
export const SPRING: Transition = { type: 'spring', stiffness: 430, damping: 33, mass: .9 }
/** Bottom sheets rising and settling, iOS-like. */
export const SHEET_SPRING: Transition = { type: 'spring', stiffness: 380, damping: 38, mass: .9 }
const REDUCED: Transition = { duration: 0.15 }
const fade: Variants = { enter: { opacity: 0 }, center: { opacity: 1 }, exit: { opacity: 0 } }

/** Card change: current leaves left with scale .98, next enters from the right (inverse when going back). */
export function useCardMotion() {
  const reduced = useReducedMotion()
  if (reduced) return { variants: fade, transition: REDUCED }
  const variants: Variants = {
    enter: (dir: number) => ({ opacity: 0, x: dir >= 0 ? 56 : -56, scale: 1 }),
    center: { opacity: 1, x: 0, scale: 1 },
    exit: (dir: number) => ({ opacity: 0, x: dir >= 0 ? -56 : 56, scale: 0.98 }),
  }
  return { variants, transition: { duration: 0.32, ease: EASE_OUT } as Transition }
}

/** Entering a scene: crossfade with a slight zoom from 1.04 to 1. */
export function useSceneMotion() {
  const reduced = useReducedMotion()
  if (reduced) return { variants: fade, transition: REDUCED }
  const variants: Variants = {
    enter: { opacity: 0, scale: 1.04 },
    center: { opacity: 1, scale: 1 },
    exit: { opacity: 0 },
  }
  return { variants, transition: { duration: 0.6, ease: EASE_OUT } as Transition }
}

/** A short fade with a restrained spring so adjacent screens feel connected. */
export function useScreenMotion() {
  const reduced = useReducedMotion()
  if (reduced) return { variants: fade, transition: REDUCED }
  const variants: Variants = {
    enter: { opacity: 0, y: 8, scale: .992 },
    center: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, scale: .997 },
  }
  const transition: Transition = {
    default: { type: 'spring', stiffness: 360, damping: 34, mass: .8 },
    opacity: { duration: .19, ease: 'easeOut' },
  }
  return { variants, transition }
}

/** List items enter one by one, 70 ms apart, 250 ms each. */
export const STAGGER_S = 0.07
export function useListItemMotion(index: number, baseDelay = 0.15) {
  const reduced = useReducedMotion()
  if (reduced) return { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: REDUCED }
  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: baseDelay + index * STAGGER_S, duration: 0.25, ease: EASE_OUT } as Transition,
  }
}

/** A tab panel or section swapping in place: soft blur and a short rise. Use with AnimatePresence mode="wait". */
export function usePanelMotion(): MotionProps {
  const reduced = useReducedMotion()
  if (reduced) return { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: REDUCED }
  return {
    initial: { opacity: 0, y: 10, filter: 'blur(4px)' },
    animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
    exit: { opacity: 0, y: -6, filter: 'blur(3px)' },
    transition: { duration: .22, ease: EASE_OUT },
  }
}