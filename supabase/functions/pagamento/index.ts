// Supabase Edge Function (Deno): payment webhook for Hotmart and Kiwify → entitlements.
// URL: https://SEU-PROJETO.supabase.co/functions/v1/pagamento?plataforma=hotmart  (or =kiwify)
// Deploy:  npm run config:sync && npx supabase functions deploy pagamento --no-verify-jwt
// Secrets: npx supabase secrets set HOTMART_HOTTOK=... KIWIFY_TOKEN=...
// Product ids: config/produtos-plataforma.json (copied to ../_shared by `npm run config:sync`).
// See docs/04-conta-e-venda.md.
import { createClient } from 'npm:@supabase/supabase-js@2'
import map from '../_shared/produtos-plataforma.json' with { type: 'json' }
import oferta from '../_shared/oferta.json' with { type: 'json' }
import {
  applyPayment,
  founderSeatFor,
  kiwifySignatureOk,
  parseHotmart,
  parseKiwify,
  productFor,
  tokensMatch,
  type Entitlement,
  type ParseResult,
  type PlatformMap,
} from '../_shared/logic-access.ts'

const HOTMART_HOTTOK = Deno.env.get('HOTMART_HOTTOK') ?? ''
const KIWIFY_TOKEN = Deno.env.get('KIWIFY_TOKEN') ?? ''
const AUTO_ACCESS_EMAIL = Deno.env.get('PURCHASE_ACCESS_EMAIL_ENABLED') === 'true'
const ACCESS_EMAIL_REDIRECT = 'https://app.apalavraemordem.com.br/ativar-conta'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

async function log(provider: string, event: string | null, ok: boolean, detail: string, payload: unknown) {
  const { error } = await admin.from('webhook_log').insert({ provider, event, ok, detail, payload })
  if (error) console.error('webhook_log insert failed', error)
}

async function sendPurchaseAccessEmail(provider: string, orderId: string): Promise<'sent' | 'skip' | 'retry'> {
  const { data: claim, error: claimError } = await admin.rpc('claim_purchase_access_email', {
    p_provider: provider, p_order_id: orderId,
  })
  if (claimError || !claim || claim.state === 'busy') return 'retry'
  if (claim.state !== 'claimed') return 'skip'

  const { error: sendError } = await admin.auth.signInWithOtp({
    email: claim.email,
    options: { emailRedirectTo: ACCESS_EMAIL_REDIRECT, shouldCreateUser: true },
  })
  if (sendError) return 'retry'

  const { data, error } = await admin.from('purchase_access_emails')
    .update({ sent_at: new Date().toISOString() })
    .eq('provider', provider).eq('order_id', orderId).eq('claimed_at', claim.claimed_at)
    .select('sent_at').maybeSingle()
  return error || !data ? 'retry' : 'sent'
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })
  const url = new URL(req.url)
  const plataforma = url.searchParams.get('plataforma')
  if (plataforma !== 'hotmart' && plataforma !== 'kiwify') {
    return new Response('plataforma desconhecida', { status: 400 })
  }
  if (plataforma === 'hotmart' && !tokensMatch(req.headers.get('x-hotmart-hottok'), HOTMART_HOTTOK)) {
    return new Response('unauthorized', { status: 401 })
  }
  const raw = await req.text()
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return new Response('bad json', { status: 400 })
  }

  // Authenticity: each platform's own check.
  let parsed: ParseResult
  if (plataforma === 'hotmart') {
    parsed = parseHotmart(body)
  } else {
    if (!(await kiwifySignatureOk(raw, url.searchParams.get('signature'), KIWIFY_TOKEN))) {
      return new Response('unauthorized', { status: 401 })
    }
    parsed = parseKiwify(body)
  }

  // Anything not handled still gets 200, so the platform doesn't keep retrying it.
  if (!parsed.ok) {
    await log(plataforma, null, true, parsed.reason, {})
    return Response.json({ ok: true, ignorado: parsed.reason })
  }
  const ev = parsed.event
  const audit = { orderId: ev.orderId, productId: ev.platformProductId, offerCode: ev.offerCode }
  const product = productFor(ev, map as PlatformMap)
  if (!product) {
    const reason = `produto/oferta sem mapeamento: ${ev.platformProductId} / ${ev.offerCode ?? '-'}`
    await log(plataforma, ev.kind, true, reason, audit)
    return Response.json({ ok: true, ignorado: reason })
  }

  if (ev.kind === 'pending') {
    await log(plataforma, ev.kind, true, product, audit)
    return Response.json({ ok: true, produto: product, linhas: 0 })
  }

  // Attribution parameters can be edited in a checkout URL. Link only a verified account.
  if (ev.userId) {
    const { data, error } = await admin.auth.admin.getUserById(ev.userId)
    if (error && error.status !== 404) return new Response('account lookup failed', { status: 500 })
    if (!data?.user?.email_confirmed_at || data.user.email?.trim().toLowerCase() !== ev.email) {
      await log(plataforma, ev.kind, true, 'conta indicada sem e-mail confirmado correspondente; associação por e-mail', { orderId: ev.orderId })
      ev.userId = null
    }
  }

  const countSeats = product === 'fundador' && ev.kind === 'approved'
  const { data: snapshot, error: readError } = await admin.rpc('payment_webhook_snapshot', {
    p_email: ev.email,
    p_count_seats: countSeats,
  })
  if (readError || !snapshot) {
    await log(plataforma, ev.kind, false, 'leitura de permiss?es falhou', audit)
    return new Response('db error', { status: 500 })
  }
  const existing = snapshot.rows as Entitlement[]
  const seat = !countSeats || founderSeatFor(existing, snapshot.sold, oferta.fundadorLimite)
  const rows = applyPayment(ev, product, existing, new Date(), seat)
  const { data: result, error } = await admin.rpc('commit_payment_with_receipt', {
    p_event: { ...ev, product, at: ev.at.toISOString() },
    p_snapshot: snapshot,
    p_rows: rows,
    p_seat_limit: oferta.fundadorLimite,
  })
  if (error || result === 'retry' || !result) {
    await log(plataforma, ev.kind, false, 'grava??o de permiss?es precisa ser repetida', audit)
    return new Response('db error', { status: 500 })
  }
  await log(plataforma, ev.kind, true, `${product}: ${result}`, audit)
  if (AUTO_ACCESS_EMAIL && plataforma === 'hotmart' && ev.kind === 'approved' &&
      (product === 'fundador' || product === 'anual') && result !== 'superseded') {
    const delivery = await sendPurchaseAccessEmail(plataforma, ev.orderId).catch(() => 'retry' as const)
    if (delivery === 'retry') {
      await log(plataforma, ev.kind, false, 'compra registrada, envio do e-mail de acesso pendente', audit)
      return Response.json({ ok: false, compra_registrada: true, email_pendente: true }, { status: 503 })
    }
    if (delivery === 'sent') await log(plataforma, ev.kind, true, 'e-mail de primeiro acesso enviado', audit)
  }
  return Response.json({ ok: true, produto: product, linhas: result === 'applied' ? rows.length : 0 })
})
