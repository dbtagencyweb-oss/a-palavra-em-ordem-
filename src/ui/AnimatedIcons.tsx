// Small icons that play a short Lottie-like animation when they mount, drawn and animated with
// Framer Motion (no extra library). MedalButton remounts them to play again. With reduced motion
// they appear already in their final state.
import { AnimatePresence, motion, useInView, useReducedMotion, type Transition } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const SPRINGY: Transition = { type: 'spring', stiffness: 320, damping: 14 }

function useStart() {
  return !useReducedMotion()
}

/** Collection: the star turns in, then the two sparks light one after the other. */
export function SparkleAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
      <motion.path
        d="M12 3.5c.7 4.6 3.4 7.3 8 8-4.6.7-7.3 3.4-8 8-.7-4.6-3.4-7.3-8-8 4.6-.7 7.3-3.4 8-8z"
        style={{ originX: '50%', originY: '50%' }}
        initial={play ? { scale: 0.2, rotate: -90, opacity: 0 } : false}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={SPRINGY}
      />
      {[{ cx: 19, cy: 4.5, r: 1.5, d: 0.35 }, { cx: 5, cy: 19.5, r: 1.1, d: 0.5 }].map((dot) => (
        <motion.circle key={dot.cx} cx={dot.cx} cy={dot.cy} r={dot.r}
          style={{ originX: '50%', originY: '50%' }}
          initial={play ? { scale: 0, opacity: 0 } : false}
          animate={play ? { scale: [0, 1.8, 1], opacity: [0, 1, 0.85] } : { scale: 1, opacity: 0.85 }}
          transition={{ duration: 0.5, delay: dot.d, ease: 'easeOut' }} />
      ))}
    </svg>
  )
}

/** Library: the book opens from its spine and one page turns over. */
export function BookOpenAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
      <motion.path d="M12 6.5C10.3 5.2 7.7 4.6 4 4.8v13c3.7-.2 6.3.4 8 1.7"
        style={{ originX: '100%', originY: '50%' }}
        initial={play ? { scaleX: 0.15 } : false} animate={{ scaleX: 1 }} transition={{ ...SPRINGY, delay: 0.05 }} />
      <motion.path d="M12 6.5c1.7-1.3 4.3-1.9 8-1.7v13c-3.7-.2-6.3.4-8 1.7"
        style={{ originX: '0%', originY: '50%' }}
        initial={play ? { scaleX: 0.15 } : false} animate={{ scaleX: 1 }} transition={{ ...SPRINGY, delay: 0.05 }} />
      <path d="M12 6.5v13" />
      {play && (
        <motion.path d="M12 6.5c1.4-1 3.2-1.4 5.5-1.4v12.6c-2.3 0-4.1.4-5.5 1.4"
          style={{ originX: '0%', originY: '50%' }}
          initial={{ scaleX: 1, opacity: 0.9 }}
          animate={{ scaleX: [1, 0, -1], opacity: [0.9, 0.9, 0] }}
          transition={{ duration: 0.7, delay: 0.45, ease: 'easeInOut' }} />
      )}
    </svg>
  )
}

/** Studies by book: a closed book, and its ribbon marker drops into place. */
export function BookmarkBookAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
      <motion.g initial={play ? { y: 3, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.35, ease: 'easeOut' }}>
        <path d="M5.5 5.5A2 2 0 0 1 7.5 3.5H19v14H7.5a2 2 0 0 0-2 2z" />
        <path d="M5.5 19.5a2 2 0 0 0 2 1H19v-3" />
      </motion.g>
      <motion.path d="M14 3.5v7l-2-1.4-2 1.4v-7" fill="currentColor" strokeWidth={1.2}
        style={{ originY: 0 }}
        initial={play ? { scaleY: 0 } : false} animate={{ scaleY: 1 }} transition={{ ...SPRINGY, delay: 0.35 }} />
    </svg>
  )
}

/** Songs: the note drops onto the staff and sways once. */
export function NoteAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
      <motion.g style={{ originX: '50%', originY: '0%' }}
        initial={play ? { y: -6, opacity: 0, rotate: 0 } : false}
        animate={play ? { y: 0, opacity: 1, rotate: [0, -10, 7, 0] } : { y: 0, opacity: 1 }}
        transition={{ duration: 0.8, ease: 'easeOut' }}>
        <path d="M9 17.5V5.8l10-2v11.7" />
        <path d="M9 9.3l10-2" />
        <ellipse cx="6.6" cy="17.6" rx="2.5" ry="2.1" fill="currentColor" />
        <ellipse cx="16.6" cy="15.6" rx="2.5" ry="2.1" fill="currentColor" />
      </motion.g>
    </svg>
  )
}

/** Church and community: one person, then a second arrives, and both give a small hop. */
export function GroupAnim() {
  const play = useStart()
  const hop = (delay: number) => (play ? { y: [0, -2.2, 0], transition: { duration: 0.35, delay } } : { y: 0 })
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
      <motion.g initial={play ? { opacity: 0, y: 3 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <motion.g animate={hop(0.75)}>
          <circle cx="9" cy="8" r="3" />
          <path d="M3.5 19v-1.5A4.5 4.5 0 0 1 8 13h2a4.5 4.5 0 0 1 4.5 4.5V19" />
        </motion.g>
      </motion.g>
      <motion.g initial={play ? { opacity: 0, x: 4 } : false} animate={{ opacity: 1, x: 0 }} transition={{ ...SPRINGY, delay: 0.3 }}>
        <motion.g animate={hop(0.85)}>
          <path d="M16.5 5a3 3 0 0 1 0 6m.5 2a4 4 0 0 1 3.5 4v2" />
        </motion.g>
      </motion.g>
    </svg>
  )
}

/**
 * Plays an icon once when its host scrolls into view, and again (at most every 1.2 s) through `replay`,
 * which hosts call on hover or touch.
 */
export function useIconReplay(host: RefObject<Element | null>) {
  const inView = useInView(host, { once: true, amount: 0.6 })
  const [run, setRun] = useState(0)
  const last = useRef(0)
  useEffect(() => {
    if (inView) setRun((n) => (n === 0 ? 1 : n))
  }, [inView])
  function replay() {
    const now = Date.now()
    if (now - last.current < 1200) return
    last.current = now
    setRun((n) => n + 1)
  }
  return { run, replay }
}

/** Mounts the icon anew on every run. Its own presence: a screen's AnimatePresence initial={false} would block the entrance. */
export function IconRun({ run, children }: { run: number; children: ReactNode }) {
  return <AnimatePresence>{run > 0 && <span key={run} className="contents">{children}</span>}</AnimatePresence>
}

const draw = (play: boolean, delay = 0, duration = 0.55) => ({
  initial: play ? { pathLength: 0, opacity: 0 } : false as const,
  animate: { pathLength: 1, opacity: 1 },
  transition: { pathLength: { duration, delay, ease: 'easeInOut' as const }, opacity: { duration: 0.01, delay } },
})

/** Characters: a figure rises into place and the outline of the shoulders draws itself. */
export function PersonAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
      <motion.circle cx="12" cy="8" r="3.6" style={{ originX: '50%', originY: '50%' }}
        initial={play ? { scale: 0, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={SPRINGY} />
      <motion.path d="M4.8 20.2c.6-3.9 3.5-6.2 7.2-6.2s6.6 2.3 7.2 6.2" {...draw(play, 0.2)} />
    </svg>
  )
}

/** Peoples and civilisations: the columns of a temple rise one by one under the pediment. */
export function ColumnsAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
      <motion.path d="M3.5 9 12 4l8.5 5z" initial={play ? { y: -4, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }} transition={{ ...SPRINGY, delay: 0.45 }} />
      {[6.5, 12, 17.5].map((x, index) => (
        <motion.path key={x} d={`M${x} 18.5V10.5`} style={{ originY: '100%' }}
          initial={play ? { scaleY: 0 } : false} animate={{ scaleY: 1 }} transition={{ ...SPRINGY, delay: 0.08 + index * 0.1 }} />
      ))}
      <path d="M3.5 20.5h17" />
    </svg>
  )
}

/** Cities and regions: a pin drops onto the map, bounces, and a ring spreads from where it landed. */
export function PinAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
      {play && (
        <motion.ellipse cx="12" cy="20" rx="6" ry="1.6" style={{ originX: '50%', originY: '50%' }}
          initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: [0.2, 1.25], opacity: [0, 0.9, 0] }} transition={{ duration: 0.7, delay: 0.32, ease: 'easeOut' }} />
      )}
      <motion.g initial={play ? { y: -9, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 12 }}>
        <path d="M12 20s-6-5.4-6-10.2a6 6 0 0 1 12 0C18 14.6 12 20 12 20z" />
        <circle cx="12" cy="9.8" r="2" />
      </motion.g>
    </svg>
  )
}

/** Passages and accounts: two waves draw in and part to open a way through. */
export function WavesAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
      <motion.g initial={play ? { x: 2 } : false} animate={{ x: 0 }} transition={{ ...SPRINGY, delay: 0.55 }}>
        <motion.path d="M3 8.5c1.6-1.6 3.2-1.6 4.8 0 1-1 1.9-1.4 2.7-1.4M3 13.5c1.6-1.6 3.2-1.6 4.8 0 1-1 1.9-1.4 2.7-1.4" {...draw(play, 0, 0.5)} />
      </motion.g>
      <motion.g initial={play ? { x: -2 } : false} animate={{ x: 0 }} transition={{ ...SPRINGY, delay: 0.55 }}>
        <motion.path d="M21 10.5c-1.6 1.6-3.2 1.6-4.8 0-1 1-1.9 1.4-2.7 1.4M21 15.5c-1.6 1.6-3.2 1.6-4.8 0-1 1-1.9 1.4-2.7 1.4" {...draw(play, 0.12, 0.5)} />
      </motion.g>
      <motion.path d="M12 4.5v15" strokeDasharray="1.6 2.4" initial={play ? { opacity: 0 } : false} animate={{ opacity: 0.8 }} transition={{ delay: 0.75 }} />
    </svg>
  )
}

/** Maps: the three panels of a folded map open out, then a route is traced across them. */
export function MapAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
      {['M3.5 6.5 9 4.5v13l-5.5 2z', 'M9 4.5l6 2v13l-6-2z', 'M15 6.5l5.5-2v13l-5.5 2z'].map((d, index) => (
        <motion.path key={d} d={d} style={{ originX: '0%' }}
          initial={play ? { scaleX: 0, opacity: 0 } : false} animate={{ scaleX: 1, opacity: 1 }} transition={{ ...SPRINGY, delay: index * 0.09 }} />
      ))}
      <motion.path d="M5.5 15c2-1 3-4 6-3.5S15 9 18.5 8.5" strokeWidth={1.4} strokeDasharray="0.1 2.2" {...draw(play, 0.45, 0.6)} />
    </svg>
  )
}

/** Jesus em Ordem: a winding road is drawn from start to finish and its end point lights up. */
export function RoadAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
      <motion.path d="M5 20c0-4 3.5-4.6 6.5-5.4S17 12.4 17 9.5 14.5 5.8 12.5 6" {...draw(play, 0, 0.7)} />
      <circle cx="5" cy="20" r="1.3" fill="currentColor" stroke="none" />
      <motion.path d="M17.5 6.2 14 3.6l3.6-.4z" fill="currentColor" strokeWidth={1.2} style={{ originX: '50%', originY: '50%' }}
        initial={play ? { scale: 0, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ ...SPRINGY, delay: 0.65 }} />
    </svg>
  )
}

/** Messianic prophecies: a scroll unrolls downwards and its lines are written in. */
export function ScrollAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
      <path d="M6.5 4.5h11a2 2 0 0 1 0 4h-11a2 2 0 0 1 0-4z" />
      <motion.path d="M7 8.5v9a2 2 0 0 0 2 2h9.5a2 2 0 0 0 2-2" style={{ originY: '0%' }}
        initial={play ? { scaleY: 0 } : false} animate={{ scaleY: 1 }} transition={{ ...SPRINGY, delay: 0.05 }} />
      <motion.path d="M10 12h6" {...draw(play, 0.4, 0.3)} />
      <motion.path d="M10 15h4.5" {...draw(play, 0.55, 0.3)} />
    </svg>
  )
}

/** Timeline: a line is drawn across and three moments light up along it, one after another. */
export function TimelineAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
      <motion.path d="M3.5 12h17" {...draw(play, 0, 0.5)} />
      {[6, 12, 18].map((x, index) => (
        <motion.circle key={x} cx={x} cy="12" r="2.1" fill="currentColor" stroke="none" style={{ originX: '50%', originY: '50%' }}
          initial={play ? { scale: 0 } : false} animate={{ scale: 1 }} transition={{ ...SPRINGY, delay: 0.3 + index * 0.13 }} />
      ))}
      <motion.path d="M12 6.5v2.2M18 15.3v2.2M6 15.3v2.2" initial={play ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ delay: 0.75 }} />
    </svg>
  )
}

/** Family: the trunk grows, branches spread to both sides and each family member appears at a tip. */
export function TreeAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
      <motion.circle cx="12" cy="5" r="2.2" style={{ originX: '50%', originY: '50%' }}
        initial={play ? { scale: 0 } : false} animate={{ scale: 1 }} transition={SPRINGY} />
      <motion.path d="M12 7.2v5M6 17v-2.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2V17M12 12.2V17" {...draw(play, 0.15, 0.55)} />
      {[6, 12, 18].map((x, index) => (
        <motion.circle key={x} cx={x} cy="19" r="1.8" style={{ originX: '50%', originY: '50%' }}
          initial={play ? { scale: 0, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ ...SPRINGY, delay: 0.55 + index * 0.1 }} />
      ))}
    </svg>
  )
}

/** 3D temple: the edges of a cube are drawn, then it settles with a small turn. */
export function CubeAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
      <motion.g style={{ originX: '50%', originY: '50%' }} initial={play ? { rotate: -14 } : false} animate={{ rotate: 0 }} transition={{ ...SPRINGY, delay: 0.6 }}>
        <motion.path d="M12 3.5 19.5 7.7v8.6L12 20.5l-7.5-4.2V7.7z" {...draw(play, 0, 0.6)} />
        <motion.path d="M4.5 7.7 12 12l7.5-4.3M12 12v8.5" {...draw(play, 0.35, 0.4)} />
      </motion.g>
    </svg>
  )
}

// ---- Home header markers: play once on mount and again each time the chip is tapped (remount). ----

/** Streak: the lamp settles and its flame catches, flickering twice before it stays lit. */
export function LampAnim({ lit = true }: { lit?: boolean }) {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
      <motion.path d="M18.6 3.6c-1.9 2.2-2.5 4-1.6 5.6.5.9 1.6 1.2 2.4.7 1.3-.8 1.4-2.9-.8-6.3z"
        style={{ originX: '50%', originY: '100%' }}
        initial={play ? { scale: 0, opacity: 0 } : false}
        animate={play && lit ? { scale: [0, 1.25, 0.85, 1.1, 1], opacity: 1 } : { scale: 1, opacity: lit ? 1 : 0.45 }}
        transition={{ duration: 0.9, delay: 0.18, ease: 'easeOut' }} />
      <motion.g initial={play ? { y: 3, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }} transition={SPRINGY}>
        <path d="M2.8 12.6h12.6c1.3 0 2.5-.3 3.6-.8l2.2-1-1.6 3c-1.4 2.6-4.4 4.6-8.6 4.6-4.6 0-7.6-2.2-8.2-5.8z" />
        <path d="M3.4 14.4c-1.9-.2-2.4-2.6-.6-3.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M8 21h6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </motion.g>
    </svg>
  )
}

/** Grace: the shield pops in and the olive sprig grows from its stem, one leaf after the other. */
export function GraceAnim() {
  const play = useStart()
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke} strokeWidth={1.9}>
      <motion.path d="M12 3.2l7 2.8v5.6c0 4.4-2.9 7.6-7 9.2-4.1-1.6-7-4.8-7-9.2V6z" fill="currentColor" fillOpacity={0.18}
        style={{ originX: '50%', originY: '50%' }}
        initial={play ? { scale: 0.4, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={SPRINGY} />
      <motion.path d="M12 16.5V9.5" {...draw(play, 0.2, 0.35)} />
      {['M12 12.6c-1.7 0-2.8-.9-3.1-2.6 1.7 0 2.8.9 3.1 2.6z', 'M12 11.4c1.7 0 2.8-.9 3.1-2.6-1.7 0-2.8.9-3.1 2.6z'].map((d, i) => (
        <motion.path key={d} d={d} fill="currentColor" stroke="none" style={{ originX: i ? '0%' : '100%', originY: '100%' }}
          initial={play ? { scale: 0 } : false} animate={{ scale: 1 }} transition={{ ...SPRINGY, delay: 0.42 + i * 0.14 }} />
      ))}
    </svg>
  )
}

/** Steps: the two sandal prints land one after the other, like a walk. */
export function StepsAnim() {
  const play = useStart()
  const print = (x: number, y: number, delay: number) => (
    <motion.g initial={play ? { opacity: 0, scale: 1.5, y: -2 } : false} animate={{ opacity: 1, scale: 1, y: 0 }}
      style={{ originX: `${x / 24 * 100}%`, originY: `${y / 24 * 100}%` }}
      transition={{ duration: 0.28, delay, ease: [0.3, 1.4, 0.5, 1] }}>
      <ellipse cx={x} cy={y} rx="2.6" ry="3.9" />
      <circle cx={x - 1.5} cy={y - 5.4} r="0.95" />
      <circle cx={x + 0.3} cy={y - 6} r="0.95" />
      <circle cx={x + 2} cy={y - 5.2} r="0.85" />
    </motion.g>
  )
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
      {print(16, 17, 0.05)}
      {print(8, 11, 0.32)}
    </svg>
  )
}