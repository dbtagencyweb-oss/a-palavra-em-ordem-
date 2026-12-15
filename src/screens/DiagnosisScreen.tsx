import { motion, useReducedMotion } from 'framer-motion'
import { useState } from 'react'
import { ui } from '../content'
import { SPRING, useListItemMotion } from '../ui/motion'
import { OnboardingTop } from '../ui/TopBar'

interface Props {
  initial: string | null
  onBack(): void
  onNext(optionId: string): void
}

export function DiagnosisScreen({ initial, onBack, onNext }: Props) {
  const [selected, setSelected] = useState<string | null>(initial)
  const t = ui.diagnostico
  return (
    <section className="screen onboarding-desktop">
      <OnboardingTop step={1} onBack={onBack} />
      <div className="px-6 pt-[18px]">
        <h2 className="mb-2 text-[27px]">{t.titulo}</h2>
        <p className="mb-[22px] text-[14.5px] text-ink-2">{t.texto}</p>
        <div role="radiogroup" aria-label={t.titulo}>
          {t.opcoes.map((o, i) => (
            <Option key={o.id} index={i} text={o.texto} selected={o.id === selected} onSelect={() => setSelected(o.id)} />
          ))}
        </div>
      </div>
      <div className="footer-fade sticky bottom-0 mt-auto px-6 pb-6 pt-4">
        <button
          type="button"
          className="btn desktop-action"
          disabled={!selected}
          onClick={() => selected && onNext(selected)}
        >
          Continuar
        </button>
      </div>
    </section>
  )
}

function Option({ index, text, selected, onSelect }: { index: number; text: string; selected: boolean; onSelect(): void }) {
  const reduced = useReducedMotion()
  return (
    <motion.button
      {...useListItemMotion(index, 0.08)}
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`kit-press-soft mb-2.5 flex w-full items-center gap-3.5 rounded-[18px] border-[1.5px] p-4 text-left text-[15px] font-medium transition-[border-color,background-color,box-shadow] duration-200 ${
        selected
          ? 'border-gold bg-[#fffaf6] shadow-[0_0_0_3px_rgba(201,138,99,.18),0_10px_24px_-14px_rgba(133,74,49,.55)]'
          : 'border-line bg-card shadow-[0_2px_7px_rgba(46,34,20,0.06)]'
      }`}
    >
      <span className={`grid h-[22px] w-[22px] flex-none place-items-center rounded-full border-[1.5px] transition-colors duration-200 ${selected ? 'border-gold bg-gold' : 'border-ink-3'}`}>
        {selected && (
          <motion.svg initial={reduced ? false : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={SPRING}
            width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fffaf6" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </motion.svg>
        )}
      </span>
      {text}
    </motion.button>
  )
}
