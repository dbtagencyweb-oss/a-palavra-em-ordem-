// "Seus convites" in the Semeador's Profile: 3 gifts of 30 days, sent by link, WhatsApp or e-mail.
// About who accepted it shows the first name and today's lamp, and nothing else.
import { useState } from 'react'
import { sowerInviteMessage } from '../../supabase/functions/_shared/logic-invites'
import checkout from '../../config/checkout.json'
import { useAuth } from '../auth/AuthContext'
import { checkoutUrl } from '../auth/useFounder'
import { ui } from '../content'
import { now } from '../store/clock'
import { CopyIcon, GiftIcon, LampIcon, MailIcon, WhatsAppIcon } from '../ui/icons'
import { useToast } from '../ui/Toast'
import { inviteLink } from './family'
import { useOwnFirstName, useSowerInvites, type MyInvite } from './sowerInvites'

const t = ui.convites
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''))
const day = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')

function statusText(i: MyInvite): string {
  const data = day(i.expira_convite_em)
  if (i.status === 'aceito') return i.convidado_nome ? fill(t.status.aceito, { nome: i.convidado_nome }) : t.status.aceitoSemNome
  if (i.status === 'enviado' && i.email_enviado) return fill(t.status.enviadoEmail, { email: i.email_enviado, data })
  return fill(t.status[i.status], { data })
}

export function SowerInvitesSection() {
  const { invites, send } = useSowerInvites()
  const ownName = useOwnFirstName()
  const toast = useToast()
  const { session } = useAuth()
  if (!invites.length) return null
  const open = invites.filter((i) => i.status === 'disponivel').length
  const usable = invites.some((i) => i.status === 'disponivel' || i.status === 'enviado')
  const accepted = invites.filter((i) => i.status === 'aceito')
  const ended = accepted.filter((i) => i.acesso_ate && new Date(i.acesso_ate) <= now())
  const family = checkout.familia.checkout

  async function attempt(action: () => Promise<void>) {
    try {
      await action()
      return true
    } catch (e) {
      toast((e as Error).message)
      return false
    }
  }

  return (
    <>
      <section className="mx-5 mt-6" aria-labelledby="seus-convites" data-testid="seus-convites">
        <div className="rounded-card bg-ink p-4 text-paper shadow-card">
          <small className="text-[11px] font-bold uppercase tracking-[0.12em] text-gold-soft">{t.rotulo}</small>
          <h3 id="seus-convites" className="mt-1 text-[22px] leading-tight">{t.titulo}</h3>
          <p className="mt-1.5 text-[14px] leading-snug text-paper/80">
            {open > 1 ? fill(t.texto, { n: open }) : open === 1 ? t.textoUm : usable ? t.textoEnviados : t.textoZero}
          </p>
          <ol className="mt-4 space-y-2.5">
            {invites.map((i, k) => (
              <InviteRow key={i.id} invite={i} n={k + 1}
                onCopy={() => void attempt(async () => {
                  const link = inviteLink(i.codigo)
                  try {
                    await navigator.clipboard.writeText(link)
                    toast(t.copiado)
                  } catch {
                    toast(link)
                  }
                  await send(i.id)
                })}
                onWhatsApp={() => {
                  // Opened right on the tap (a later window.open would be blocked).
                  window.open(`https://wa.me/?text=${encodeURIComponent(sowerInviteMessage(ownName, inviteLink(i.codigo)))}`, '_blank', 'noopener')
                  void attempt(() => send(i.id))
                }}
                onEmail={async (email) => {
                  const ok = await attempt(() => send(i.id, email))
                  if (ok) toast(fill(t.emailEnviado, { email }))
                  return ok
                }} />
            ))}
          </ol>
          <p className="mt-3 text-[12px] leading-snug text-paper/65">{t.nota}</p>
        </div>

        {accepted.length > 0 && (
          <div className="mt-3 rounded-card bg-card p-4 shadow-card" data-testid="sementes">
            <h4 className="font-display text-[17px] font-semibold">{t.brotaram}</h4>
            <ul className="mt-2 space-y-2">
              {accepted.map((i) => (
                <li key={i.id} className="flex items-center gap-2.5 text-[14.5px]">
                  <LampIcon className={`h-5 w-5 flex-none ${i.lampada_hoje ? 'text-ember' : 'text-ink-3'}`} />
                  <span><strong>{i.convidado_nome ?? t.semNome}</strong> · {i.lampada_hoje ? t.lampadaAcesa : t.lampadaApagada}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2.5 text-[12px] leading-snug text-ink-3">{t.brotaramNota}</p>
          </div>
        )}
      </section>

      {/* A plan is mentioned only here, in its own block, and only while it can be bought. */}
      {family && ended.map((i) => (
        <section key={i.id} className="mx-5 mt-4 rounded-card border border-line bg-card p-4" data-testid="fim-do-convidado">
          <p className="text-[14.5px] leading-snug">{fill(t.fimDoConvidado, { nome: i.convidado_nome ?? t.semNome.toLowerCase() })}</p>
          <a href={checkoutUrl(family, session?.user.id ?? null, 'fim_do_convidado')} target="_blank" rel="noopener noreferrer" className="btn btn-soft mt-3 !min-h-11 !py-2 text-sm">
            {t.fimDoConvidadoBotao}
          </a>
        </section>
      ))}
    </>
  )
}

interface RowProps {
  invite: MyInvite
  n: number
  onCopy(): void
  onWhatsApp(): void
  onEmail(email: string): Promise<boolean>
}

function InviteRow({ invite, n, onCopy, onWhatsApp, onEmail }: RowProps) {
  const [open, setOpen] = useState(false)
  const [mailing, setMailing] = useState(false)
  const [email, setEmail] = useState('')
  const [error, setError] = useState(false)
  const usable = invite.status === 'disponivel' || invite.status === 'enviado'
  const action = 'flex min-h-11 items-center justify-center gap-2 rounded-btn bg-white/10 px-2 text-[13px] font-bold text-paper'
  const panel = `convite-${invite.codigo}`

  return (
    <li className="rounded-btn bg-white/[0.07] p-3" data-status={invite.status} data-codigo={invite.codigo}>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className={`grid size-10 flex-none place-items-center rounded-full ${usable ? 'bg-gold/20 text-gold-soft' : 'bg-white/10 text-paper/60'}`}><GiftIcon size={20} /></span>
        <span className="min-w-0 flex-1">
          <strong className="block text-[14.5px]">{fill(t.convite, { n })}</strong>
          <span className="block break-words text-[12.5px] leading-snug text-paper/70">{statusText(invite)}</span>
        </span>
        {usable && (
          <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)} aria-label={`${t.convidar}: ${fill(t.convite, { n })}`}
            className="btn-shine min-h-11 flex-none rounded-btn px-4 text-sm font-bold">
            {t.convidar}
          </button>
        )}
      </div>
      {usable && open && (
        <div id={panel} className="mt-3 grid gap-2">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={onWhatsApp} className={action}><WhatsAppIcon size={17} /> {t.whatsapp}</button>
            <button type="button" onClick={onCopy} className={action}><CopyIcon size={17} /> {t.copiar}</button>
          </div>
          {!invite.email_enviado && (mailing ? (
            <form noValidate className="flex flex-wrap gap-2" onSubmit={(e) => {
              e.preventDefault()
              if (!EMAIL_RE.test(email.trim())) return setError(true)
              void onEmail(email.trim()).then((ok) => ok && setMailing(false))
            }}>
              <label className="sr-only" htmlFor={`${panel}-email`}>{t.emailRotulo}</label>
              <input id={`${panel}-email`} type="email" inputMode="email" autoComplete="off" autoFocus placeholder={t.emailRotulo} value={email}
                aria-invalid={error} aria-describedby={error ? `${panel}-erro` : undefined}
                onChange={(e) => { setEmail(e.target.value); setError(false) }}
                className="min-h-11 min-w-0 flex-1 rounded-btn border border-white/20 bg-paper px-3 text-[16px] text-ink" />
              <button type="submit" className="btn-shine min-h-11 rounded-btn px-4 text-sm font-bold">{t.emailEnviar}</button>
              {error && <p id={`${panel}-erro`} role="alert" className="w-full text-[13px] text-ember-soft">{t.emailErro}</p>}
            </form>
          ) : (
            <button type="button" onClick={() => setMailing(true)} className={action}><MailIcon size={17} /> {t.email}</button>
          ))}
        </div>
      )}
    </li>
  )
}
