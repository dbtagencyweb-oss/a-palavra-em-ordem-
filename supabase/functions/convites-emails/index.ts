// Supabase Edge Function (Deno): e-mails of the Semeador invites (the invitation, the welcome, 5 days
// left, the end, and the note to the Semeador). Runs every 5 minutes (pg_cron, see
// docs/10-teste-supabase-real.md). Who gets what: public.sower_emails_due; texts:
// ../_shared/logic-invite-emails.ts. Each e-mail goes out once per invite (table convite_avisos).
// Deploy:  npm run config:sync && npx supabase functions deploy convites-emails
// Secrets: RESEND_API_KEY and EMAIL_FROM (the same as renovacao-emails); ANUAL_V1_CHECKOUT_URL (the
//          Premium, once the Semeador seats are gone) and APP_URL are optional.
import { createClient } from 'npm:@supabase/supabase-js@2'
import checkout from '../_shared/checkout.json' with { type: 'json' }
import oferta from '../_shared/oferta.json' with { type: 'json' }
import { guestOffer, inviteEmail, type InviteEmailDue } from '../_shared/logic-invite-emails.ts'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? ''
const EMAIL_FROM = Deno.env.get('EMAIL_FROM') ?? ''
const APP = (Deno.env.get('APP_URL') || 'https://app.apalavraemordem.com.br').replace(/\/+$/, '')

Deno.serve(async (req) => {
  // Only the scheduler (service role) may run it.
  if (req.headers.get('authorization') !== `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`) return new Response('unauthorized', { status: 401 })

  const { data: expirados, error: expireError } = await admin.rpc('expire_sower_invites')
  if (expireError) return new Response(`expiração falhou: ${expireError.message}`, { status: 500 })
  if (!RESEND_API_KEY || !EMAIL_FROM) return new Response('e-mail não configurado (RESEND_API_KEY, EMAIL_FROM)', { status: 500 })

  const familia = checkout.familia.checkout
  const { data, error } = await admin.rpc('sower_emails_due', { p_family: familia !== '' })
  if (error) return new Response(`leitura falhou: ${error.message}`, { status: 500 })
  const due = (data ?? []) as InviteEmailDue[]
  if (!due.length) return Response.json({ ok: true, expirados, enviados: 0 })

  // Without the number of seats taken there is no way to know which offer is true: try again later.
  const { data: sold, error: soldError } = await admin.rpc('fundadores_vendidos')
  if (soldError || typeof sold !== 'number') return new Response(`vagas não lidas: ${soldError?.message ?? sold}`, { status: 500 })
  const offer = guestOffer(sold, oferta, {
    semeador: oferta.checkoutV1Liberado ? oferta.checkoutFundadorV1Url : '',
    premium: Deno.env.get('ANUAL_V1_CHECKOUT_URL') ?? '',
    app: APP,
  })

  let enviados = 0
  const falhas: string[] = []
  for (const d of due) {
    const key = { convite_id: d.convite_id, tipo: d.tipo }
    // Reserved before sending, so two runs at the same time never send it twice.
    const { error: taken } = await admin.from('convite_avisos').insert(key)
    if (taken) {
      if (taken.code !== '23505') falhas.push(`${d.convite_id}/${d.tipo}: ${taken.message}`)
      continue
    }
    let status = 0
    let detail = ''
    try {
      const mail = inviteEmail(d, { app: APP, oferta: offer, familia, now: new Date() })
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `convite/${d.convite_id}/${d.tipo}` },
        body: JSON.stringify({ from: EMAIL_FROM, to: d.email, subject: mail.subject, text: mail.text, html: mail.html }),
      })
      status = res.status
      detail = await res.text()
      if (res.ok) {
        enviados++
        continue
      }
    } catch (e) {
      detail = String(e)
    }
    falhas.push(`${d.convite_id}/${d.tipo}: ${status} ${detail}`)
    // A refused address stays marked; anything else (limit, key, sender, network) is tried on the next run.
    if ((status === 400 || status === 422) && detail.includes('`to`')) await admin.from('convite_avisos').update({ erro: `${status} ${detail}`.slice(0, 500) }).match(key)
    else await admin.from('convite_avisos').delete().match(key)
  }
  return Response.json({ ok: falhas.length === 0, expirados, enviados, falhas })
})