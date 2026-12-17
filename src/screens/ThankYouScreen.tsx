// /obrigado: where the payment platform sends the buyer after checkout. Finds what was bought
// (the person's live entitlements) and shows the next step for each item. Signed out: asks to
// sign in with the purchase e-mail, since that is how the purchase reaches the account.
import { useEffect } from 'react'
import { useAccess } from '../access/AccessContext'
import { canBuyPlan } from '../access/rules'
import { useAuth } from '../auth/AuthContext'
import { PremiumAccountForm } from '../auth/PremiumAccountForm'
import { ui } from '../content'
import { CheckIcon } from '../ui/icons'
import { Logo } from '../ui/Logo'

const t = ui.obrigado
const stepColors = {
  gold: { card: 'border-[#a38751]/60 bg-[linear-gradient(145deg,#4a3b26,#292731_80%)]', button: 'bg-[#ebca82] text-[#2b2114] hover:bg-[#f5dba5]' },
  olive: { card: 'border-[#829565]/60 bg-[linear-gradient(145deg,#39482e,#252c2d_80%)]', button: 'bg-[#c2d5a0] text-[#202b18] hover:bg-[#d4e1bd]' },
  ember: { card: 'border-[#bd785a]/60 bg-[linear-gradient(145deg,#51352f,#2f2934_80%)]', button: 'bg-[#efad8b] text-[#392018] hover:bg-[#f7c3a7]' },
} as const

interface Props {
  onEnter(): void
  onOpenJesus(): void
  onStudies(): void
  onDownloads(): void
  onSetPassword(): void
  onExpansion(id: 'guia-atlas' | `estudo-${string}`): void
}

export function ThankYouScreen({ onEnter, onOpenJesus, onStudies, onDownloads, onSetPassword, onExpansion }: Props) {
  const auth = useAuth()
  const { plano, extras, refresh, ready, podeAcessar } = useAccess()
  const needsSignIn = auth.enabled && !auth.session
  const hasMain = !canBuyPlan(plano)
  const showAtlas = hasMain && podeAcessar('guia-atlas')
  const showStudies = hasMain && podeAcessar('estudo-romanos') && podeAcessar('estudo-salmos')
  const items = extras.filter(({ product_code }) =>
    product_code in t.passos &&
    !(showAtlas && product_code === 'guia-atlas') &&
    !(showStudies && (product_code === 'estudo-romanos' || product_code === 'estudo-salmos')),
  )
  const found = hasMain || items.length > 0

  useEffect(() => {
    if (!auth.session || found) return
    const interval = window.setInterval(refresh, 4000)
    const stop = window.setTimeout(() => window.clearInterval(interval), 40000)
    return () => {
      window.clearInterval(interval)
      window.clearTimeout(stop)
    }
  }, [auth.session, found, refresh])

  return (
    <section className="screen w-full bg-ink bg-[radial-gradient(ellipse_at_47%_45%,#37313a,#22232e_78%)] text-paper" data-testid="obrigado">
      <div className={`mx-auto w-full px-6 pb-10 pt-12 ${hasMain ? 'max-w-[960px]' : 'max-w-[640px]'}`}>
        <div className="flex items-center justify-between gap-4">
          <Logo className="h-14 w-auto text-paper" />
          {ready && found && <span className="grid size-12 place-items-center rounded-full border border-gold/40 bg-gold/15 text-gold-soft">
            <CheckIcon size={24} />
          </span>}
        </div>
        <h1 className="mt-5 text-[28px] leading-tight">{hasMain ? 'Seu acesso está ativo' : t.titulo}</h1>

        {!auth.ready ? (
          <p role="status" className="mt-4 text-sm text-paper/75">Verificando seu acesso…</p>
        ) : needsSignIn ? (
          <div className="mt-4">
            <h2 className="text-lg text-gold-soft">{t.entrarTitulo}</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-paper/75">{t.entrarTexto}</p>
            <details className="mt-5 rounded-btn border border-white/15 px-4">
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-gold-soft">Não recebi o e-mail</summary>
              <div className="pb-4 pt-1">
                <PremiumAccountForm origem="obrigado" initialMode="activation" dark />
              </div>
            </details>
          </div>
        ) : !found ? (
          <div className="mt-4" aria-live="polite">
            <p className="text-[15px] leading-relaxed text-paper/75">{ready ? t.aguardando : '…'}</p>
            <button type="button" onClick={refresh} className="btn btn-night btn-sm mt-5 min-h-11 w-auto py-2">
              {t.verificar}
            </button>
            {auth.session && (
              <button type="button" className="mt-2 block min-h-11 text-sm text-gold-soft underline underline-offset-2" onClick={() => void auth.signOut()}>
                Usar outro e-mail
              </button>
            )}
          </div>
        ) : (
          <>
            <p className="mt-2 text-[15px] leading-relaxed text-paper/75">
              {hasMain ? 'Continue de onde parou no Mapa da Bíblia ou explore os recursos incluídos no seu plano.' : t.texto}
            </p>
            {hasMain && (
              <button type="button" className="btn mt-5 sm:max-w-[290px]" onClick={onEnter}>
                Continuar minha jornada
              </button>
            )}
            {auth.session && (
              <button type="button" className="mt-2 block min-h-11 text-sm font-semibold text-gold-soft underline underline-offset-2" onClick={onSetPassword}>
                Definir senha da conta (opcional)
              </button>
            )}
            {hasMain && <h2 className="mt-7 text-lg">Recursos do seu plano</h2>}
            <ul className={hasMain ? 'mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3' : 'mt-6 space-y-3'}>
              {showAtlas && <Step tone="gold" step={t.passos['guia-atlas']} onClick={() => onExpansion('guia-atlas')} />}
              {showStudies && <Step tone="olive" step={{ titulo: 'Estudos por livro', texto: 'Explore as lições disponíveis de Romanos e Salmos.', botao: 'Ver estudos' }} onClick={onStudies} />}
              {hasMain && <Step tone="ember" step={{ titulo: 'Jesus em Ordem', texto: 'Acompanhe os quatro Evangelhos após concluir os 7 dias do Mapa da Bíblia.', botao: 'Ir para a jornada' }} onClick={onOpenJesus} />}
              {items.map((e) => {
                const key = e.product_code as keyof typeof t.passos
                const step = t.passos[key]
                const action = key === 'guia-atlas' || key === 'estudo-romanos' || key === 'estudo-salmos' || key === 'estudo-apocalipse'
                  ? () => onExpansion(key) : key === 'audio' ? onEnter : key === 'mapa-impresso' ? onDownloads : undefined
                return <Step key={key} step={step} onClick={action} />
              })}
            </ul>
          </>
        )}
      </div>
    </section>
  )
}

function Step({ step, onClick, tone = 'gold' }: { step: { titulo: string; texto: string; botao: string; emBreve?: string }; onClick?: () => void; tone?: keyof typeof stepColors }) {
  const colors = stepColors[tone]
  return (
    <li className={`flex flex-col items-start rounded-card border p-5 shadow-[0_10px_22px_rgba(8,9,15,0.50)] ${colors.card}`}>
      <strong className="block font-display text-lg font-semibold">{step.titulo}</strong>
      <span className="mb-3 mt-0.5 block flex-1 text-[14px] text-paper/70">{step.texto}</span>
      {onClick ? (
        <button type="button" onClick={onClick} className={`min-h-11 rounded-btn bg-[linear-gradient(to_bottom,#ffffff55,transparent_45%,#00000020)] px-4 text-sm font-bold shadow-[inset_0_1px_0_#ffffff88,inset_0_-2px_0_#00000022,0_4px_8px_#090a10a0] transition-[background-color,transform] active:translate-y-px ${colors.button}`}>
          {step.botao}
        </button>
      ) : (
        <span className="block text-[13px] text-gold-soft/80">{step.emBreve}</span>
      )}
    </li>
  )
}
