// /convite/<código>: two kinds of invite share this address.
//  - Semeador gift: 30 days of the whole journey for someone new. The person sees who gave it, accepts,
//    signs in by e-mail link (no password) and the gift opens.
//  - Acesso Família: the invited person has the same access as the owner, for as long as the owner has it.
// The code is kept on the device while the sign-in takes the person away and back.
import { useCallback, useEffect, useState } from 'react'
import { useAccess } from '../access/AccessContext'
import { devAccount, devSignedIn, devSignIn } from '../access/devAccount'
import { acceptInvite } from '../access/family'
import { formatDate } from '../access/MyPlan'
import { acceptSowerInvite, previewInvite, simulated, type AcceptResult, type InvitePreview } from '../access/sowerInvites'
import { useAuth } from '../auth/AuthContext'
import { SignInForm } from '../auth/SignInForm'
import { ui } from '../content'
import { CheckIcon, GiftIcon } from '../ui/icons'
import { Logo } from '../ui/Logo'

const t = ui.familia
const gift = ui.convites.tela
export const PENDING_INVITE = 'pao:convite-pendente'
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '')

function keepPending(code: string | null) {
  try {
    if (code) localStorage.setItem(PENDING_INVITE, code)
    else localStorage.removeItem(PENDING_INVITE)
  } catch {
    /* ignore */
  }
}
function pending(): string | null {
  try {
    return localStorage.getItem(PENDING_INVITE)
  } catch {
    return null
  }
}

interface Props {
  codigo: string
  /** The journey has begun on this device or account: "continue" instead of "start Day 1". */
  started: boolean
  /** After accepting: the next lesson of the Mapa. */
  onJourney(): void
  /** Into the app without the gift (free plan). */
  onStart(): void
  onOffer(origem: string): void
}

export function InviteScreen(props: Props) {
  const [preview, setPreview] = useState<InvitePreview | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { session } = useAuth()
  const uid = session?.user.id
  useEffect(() => {
    let alive = true
    setFailed(false)
    previewInvite(props.codigo).then((p) => alive && setPreview(p)).catch(() => alive && setFailed(true))
    return () => { alive = false }
  }, [props.codigo, attempt, uid])

  if (preview?.tipo === 'familia') return <FamilyInvite codigo={props.codigo} onStart={props.onStart} />
  return (
    <section className="screen w-full bg-ink bg-[radial-gradient(ellipse_at_50%_20%,#37313a,#22232e_70%)] text-paper" data-testid="convite">
      <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center px-6 py-10">
        <Logo className="mb-9 h-14 w-auto self-start text-paper" />
        {preview ? <SowerGift {...props} preview={preview} /> : failed ? (
          <>
            <p role="alert" className="text-[16px] leading-relaxed text-paper/85">{gift.falha}</p>
            <button type="button" className="btn mt-6" onClick={() => setAttempt((n) => n + 1)}>{gift.tentarDeNovo}</button>
          </>
        ) : <p role="status" className="text-[15px] text-paper/70">{gift.abrindo}</p>}
      </div>
    </section>
  )
}

function SowerGift({ codigo, preview, started, onJourney, onStart, onOffer }: Props & { preview: InvitePreview }) {
  const auth = useAuth()
  const { refresh, entitlements } = useAccess()
  const signedIn = simulated ? devSignedIn() : Boolean(auth.session)
  const [signing, setSigning] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [result, setResult] = useState<AcceptResult | null>(null)
  const refusal = result && !result.ok ? result.motivo
    : !result && preview.estado !== 'valido' && preview.estado !== 'meu' ? preview.estado : null

  const accept = useCallback(async () => {
    setBusy(true)
    setFailed(false)
    try {
      const r = await acceptSowerInvite(codigo)
      keepPending(null)
      setResult(r)
      if (r.ok) refresh()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }, [codigo, refresh])

  // Back from the sign-in link the person asked for after tapping "Aceitar": finish it.
  useEffect(() => {
    if (signedIn && !refusal && (preview.estado === 'meu' || pending() === codigo)) void accept()
    if (refusal) keepPending(null)
    // Once per opening of the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn])

  if (result?.ok) {
    return (
      <div role="status" data-testid="convite-aceito">
        <span className="grid size-14 place-items-center rounded-full bg-gold/20 text-gold-soft"><CheckIcon size={28} /></span>
        <h1 className="mt-5 text-[30px] leading-tight">{gift.aceitoTitulo}</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-paper/80">{fill(gift.aceitoTexto, { data: formatDate(result.acesso_ate) })}</p>
        <button type="button" onClick={onJourney} className="btn mt-7">{started ? gift.continuar : gift.comecarDia1}</button>
      </div>
    )
  }
  if (refusal) {
    const text = gift.recusas[refusal]
    const hasAccess = entitlements.length > 0
    return (
      <div role="status" data-testid="convite-recusado" data-motivo={refusal}>
        <h1 className="text-[28px] leading-tight">{text.titulo}</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-paper/80">{text.texto}</p>
        <button type="button" onClick={onStart} className="btn mt-7">{started || hasAccess ? gift.continuar : gift.gratis}</button>
        {refusal === 'ja_teve' && <button type="button" onClick={() => onOffer('convite_recusado')} className="btn btn-night mt-2.5">{gift.conhecer}</button>}
      </div>
    )
  }
  return (
    <>
      <span className="grid size-14 place-items-center rounded-full bg-gold/20 text-gold-soft" aria-hidden="true"><GiftIcon size={28} /></span>
      <h1 className="mt-5 text-[30px] leading-tight">{preview.nome ? fill(gift.titulo, { nome: preview.nome }) : gift.tituloSemNome}</h1>
      <p className="mt-3 text-[16px] leading-relaxed text-paper/80">{gift.texto}</p>
      {signing ? (
        <div className="mt-6">
          <h2 className="mb-3 font-sans text-[15px] font-bold">{gift.entrar}</h2>
          {simulated ? <DevSignIn codigo={codigo} /> : <SignInForm origem="convite_semeador" tone="dark" />}
        </div>
      ) : (
        <button type="button" disabled={busy} className="btn mt-7" onClick={() => {
          keepPending(codigo)
          if (signedIn) void accept()
          else setSigning(true)
        }}>
          {busy ? gift.abrindo : gift.botao}
        </button>
      )}
      {failed && <p role="alert" className="mt-3 text-[14px] text-ember-soft">{gift.falha}</p>}
      <p className="mt-6 border-t border-white/10 pt-4 text-[13px] leading-relaxed text-paper/70" data-testid="convite-privacidade">{gift.privacidade}</p>
      <p className="mt-2 text-[13px] leading-relaxed text-paper/70">{gift.semCusto}</p>
    </>
  )
}

/** Development without Supabase: stands in for the sign-in link. */
function DevSignIn({ codigo }: { codigo: string }) {
  const [email, setEmail] = useState('')
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (email.includes('@')) devSignIn(email, `/convite/${codigo}`) }}>
      <label className="sr-only" htmlFor="dev-email">Seu e-mail</label>
      <input id="dev-email" type="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)}
        className="mb-2.5 min-h-[52px] w-full rounded-btn border-[1.5px] border-line bg-card px-4 text-[16px] text-ink" />
      <button type="submit" className="btn">Receber meu link de acesso</button>
      <p className="mt-2 text-center text-[12.5px] text-paper/60">Simulação (DEV): entra direto, sem e-mail. Agora: {devAccount()}</p>
    </form>
  )
}

function FamilyInvite({ codigo, onStart }: { codigo: string; onStart(): void }) {
  const auth = useAuth()
  const { refresh } = useAccess()
  const [state, setState] = useState<{ ok: true; dono: string } | { ok: false; motivo: string } | null>(null)
  const signedIn = Boolean(auth.session)

  useEffect(() => keepPending(codigo), [codigo])

  useEffect(() => {
    if (!signedIn && auth.enabled) return
    let alive = true
    acceptInvite(codigo)
      .then((dono) => {
        if (!alive) return
        keepPending(null)
        refresh()
        setState({ ok: true, dono })
      })
      .catch((e: Error) => alive && setState({ ok: false, motivo: e.message }))
    return () => {
      alive = false
    }
  }, [codigo, signedIn, auth.enabled, refresh])

  return (
    <section className="screen bg-ink text-paper" data-testid="convite">
      <div className="flex-none px-6 pb-10 pt-12">
        {state?.ok ? (
          <>
            <span className="grid h-14 w-14 place-items-center rounded-full bg-gold/20 text-gold-soft">
              <CheckIcon size={28} />
            </span>
            <h1 className="mt-5 text-[28px] leading-tight">{fill(t.conviteAceito, { dono: state.dono })}</h1>
            <button type="button" onClick={onStart} className="btn mt-6">
              {t.comecar}
            </button>
          </>
        ) : (
          <>
            <h1 className="text-[28px] leading-tight">{t.conviteTitulo}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-paper/75">{t.conviteTexto}</p>
            {state && !state.ok && <p className="mt-4 rounded-btn bg-ember/20 px-4 py-3 text-[14px]">{fill(t.conviteErro, { motivo: state.motivo })}</p>}
            {auth.enabled && !signedIn && (
              <div className="mt-6">
                <SignInForm origem="convite_familia" tone="dark" />
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}