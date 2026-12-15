import { Meter } from './Glass'
import { BackIcon } from './icons'

/** Back button + two-step indicator used by the onboarding screens. */
export function OnboardingTop({ step, onBack }: { step: 1 | 2; onBack(): void }) {
  return (
    <div className="flex items-center gap-3 px-5 pb-1.5 pt-[14px]">
      <button type="button" onClick={onBack} aria-label="Voltar" className="kit-icon-btn">
        <BackIcon />
      </button>
      <div className="flex-1" role="img" aria-label={`Passo ${step} de 2`}>
        <Meter value={step / 2} from={(step - 1) / 2} />
      </div>
    </div>
  )
}
