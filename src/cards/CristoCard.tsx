import { motion, useReducedMotion } from 'framer-motion'
import { ParchmentRoll } from '../ui/ScrollReward'
import type { CardOf, CardProps } from './types'

export function CristoCard({ card }: CardProps<CardOf<'cristo'>>) {
  const reduced = useReducedMotion()

  return (
    <div className="relative mx-auto w-full max-w-[510px]" data-testid="pergaminho-licao">
      <ParchmentRoll />
      <motion.div className="relative -my-1.5 mx-3.5 overflow-hidden"
        initial={reduced ? false : { height: 0 }}
        animate={{ height: 'auto' }}
        transition={{ duration: reduced ? 0 : 0.85, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="parchment px-6 py-7 text-center text-[#3B2C16]">
          <motion.div initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.35, delay: reduced ? 0 : 0.28 }}>
            <div aria-hidden="true" className="mb-3 flex items-center justify-center gap-3 text-gold-ink">
              <span className="h-px w-8 bg-current opacity-40" />
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M12 3v18M6 9h12" strokeLinecap="round" />
              </svg>
              <span className="h-px w-8 bg-current opacity-40" />
            </div>
            <p className="lesson-parchment-text mx-auto max-w-[34ch] text-balance font-serif text-[22px] leading-relaxed">{card.texto}</p>
          </motion.div>
        </div>
      </motion.div>
      <ParchmentRoll />
    </div>
  )
}
