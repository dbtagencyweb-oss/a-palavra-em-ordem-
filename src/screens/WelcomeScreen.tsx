import { ui } from '../content'
import { Logo } from '../ui/Logo'

interface Props {
  onStart(): void
  onHasAccount(): void
}

export function WelcomeScreen({ onStart, onHasAccount }: Props) {
  const t = ui.boasVindas
  return (
    <section className="screen welcome-layout welcome-bronze">
      <div className="welcome-art" aria-hidden="true">
        <img className="kit-settle" src="/media/ui/welcome-bronze.webp" alt="" width={900} height={1600} fetchPriority="high" />
      </div>
      <div className="welcome-copy kit-rise mt-auto px-7 pb-7 pt-2">
        <Logo background="dark" title={t.marca} className="mb-3 h-[68px] w-auto" />
        <h1 className="mb-3.5 mt-2.5 text-[34px]">{t.titulo}</h1>
        <p className="mb-7 font-serif text-[17px] leading-[1.55] text-ink-2">{t.texto}</p>
        <div className="welcome-actions">
          <button type="button" className="btn" onClick={onStart}>
            {t.botao}
          </button>
          <button type="button" className="btn btn-ghost mt-1.5" onClick={onHasAccount}>
            {t.botaoSecundario}
          </button>
        </div>
      </div>
    </section>
  )
}
