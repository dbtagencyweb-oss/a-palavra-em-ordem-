import { motion, useReducedMotion, type Transition } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { ui } from '../content'
import { Logo } from '../ui/Logo'

const HOLD_MS = 1900 // full animation, then the fade out
const REDUCED_HOLD_MS = 700
const ease: Transition['ease'] = [0.22, 1, 0.36, 1]

interface Props {
  onDone(): void
}

export function Splash({ onDone }: Props) {
  const reduced = useReducedMotion()
  const [leaving, setLeaving] = useState(false)
  const done = useRef(false)

  const finish = () => {
    if (done.current) return
    done.current = true
    setLeaving(true)
  }

  useEffect(() => {
    const t = window.setTimeout(finish, reduced ? REDUCED_HOLD_MS : HOLD_MS)
    return () => window.clearTimeout(t)
  }, [reduced])

  // Still logo for reduced motion; otherwise each part on its own beat.
  const at = (delay: number, duration = 0.45): Transition => (reduced ? { duration: 0 } : { delay, duration, ease })
  const hidden = reduced ? 1 : 0

  return (
    <motion.div
      role="presentation"
      data-testid="splash"
      className="absolute inset-0 z-[80] flex cursor-pointer flex-col items-center justify-center bg-ink px-10"
      initial={{ opacity: reduced ? 0 : 1 }}
      animate={{ opacity: leaving ? 0 : 1 }}
      transition={{ duration: reduced ? 0.15 : 0.35, ease: 'easeOut' }}
      onAnimationComplete={() => leaving && onDone()}
      onPointerDown={finish}
    >
      <motion.div
        className="relative w-full max-w-[245px]"
        initial={{ opacity: hidden, scale: reduced ? 1 : 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={at(0.08, 0.72)}
      >
        <motion.div
          aria-hidden="true"
          className="absolute -inset-12 bg-[radial-gradient(ellipse,rgba(229,180,151,.25),transparent_68%)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: reduced ? 0 : [0, 1, 0.48] }}
          transition={at(0, 1.25)}
        />
        <Logo className="relative w-full" />
      </motion.div>

      <motion.p
        className="mt-7 text-[13px] font-medium tracking-[0.08em] text-gold-soft/70"
        initial={{ opacity: hidden }}
        animate={{ opacity: 1 }}
        transition={at(1.35, 0.4)}
      >
        {ui.abertura.frase}
      </motion.p>
    </motion.div>
  )
}
