// The Founder offer on the landing page, with real scarcity only (content/oferta.json):
//  - the number of seats taken comes from the database (public function fundadores_vendidos, just a
//    number), read on load and every 60 s; if it can't be read, the counter and the strip hide —
//    never a made-up number;
//  - when taken >= limit, the Founder offer closes by itself: the price becomes precoApos and the
//    checkout points to the normal annual offer.
// Development: ?vendidos=499 (or 500) simulates the count, to see both states.
import { useSyncExternalStore } from 'react'
import oferta from '../../content/oferta.json'
import { seatsLeft } from '../../supabase/functions/_shared/logic-access'

const brl = (value: number, cents = 0) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: oferta.moeda, minimumFractionDigits: cents, maximumFractionDigits: cents }).format(value).replace(/\u00a0/g, ' ')

const displayPrice = (value: number) => ({
  preco: `${brl(value)}/ano`,
  precoDia: `Equivale a ${brl(value / oferta.duracaoMeses, 2)} por mês, em pagamento anual.`,
})

export const OFERTA = {
  ...oferta,
  bloco: {
    ...oferta.bloco,
    ...displayPrice(oferta.fundadorPreco),
    botao: oferta.bloco.botao.replace('{preco}', brl(oferta.fundadorPreco)),
    recebe: [...oferta.bloco.recebe, oferta.bloco.recebeFundador, ...oferta.bloco.exclusivos],
    rodape: oferta.garantiaConfirmada
      ? `Garantia de ${oferta.garantiaDias} dias. Pagamento pela Hotmart.`
      : `Garantia prevista de ${oferta.garantiaDias} dias, sujeita à confirmação na Hotmart.`,
  },
  blocoFechado: { ...oferta.blocoFechado, ...displayPrice(oferta.precoApos), recebe: oferta.bloco.recebe },
}
const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const FOUNDER_CHECKOUT = import.meta.env.VITE_HOTMART_CHECKOUT_FUNDADOR_V1_URL || oferta.checkoutFundadorV1Url
const ANNUAL_CHECKOUT = import.meta.env.VITE_HOTMART_CHECKOUT_ANUAL_V1_URL as string | undefined
const publicCheckoutEnabled = oferta.checkoutV1Liberado && oferta.garantiaConfirmada &&
  (import.meta.env.DEV || import.meta.env.VITE_PURCHASE_ACCESS_VALIDATED === 'true')

export function checkoutEnabled(): boolean {
  if (import.meta.env.DEV) return new URLSearchParams(window.location.search).get('checkoutPreview') !== '0'
  return publicCheckoutEnabled
}

export function offerCheckoutBase(closed: boolean): string {
  if (!checkoutEnabled()) return ''
  if (import.meta.env.DEV && !closed) return FOUNDER_CHECKOUT
  if (!publicCheckoutEnabled || sold === null) return ''
  return (closed ? ANNUAL_CHECKOUT : FOUNDER_CHECKOUT) ?? ''
}

let sold: number | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())

async function readSold(): Promise<number | null> {
  if (import.meta.env.DEV) {
    const sim = new URLSearchParams(window.location.search).get('vendidos')
    if (sim !== null) return Number(sim)
  }
  if (!URL_ || !KEY) return null
  try {
    const res = await fetch(`${URL_.replace(/\/$/, '')}/rest/v1/rpc/fundadores_vendidos`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
    if (!res.ok) return null
    const n: unknown = await res.json()
    return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : null
  } catch {
    return null
  }
}

/** Starts reading the count (on load, then every atualizarACadaSegundos). */
export function startSeats() {
  let active = true
  const tick = async () => {
    const n = await readSold()
    // A failed read hides the counter instead of keeping an old number on screen.
    if (active && n !== sold) {
      sold = n
      emit()
    }
  }
  void tick()
  const interval = window.setInterval(tick, oferta.atualizarACadaSegundos * 1000)
  return () => {
    active = false
    window.clearInterval(interval)
  }
}

export interface OfferState {
  /** Seats taken, or null when the count is unknown (counter hidden). */
  vendidos: number | null
  restantes: number | null
  limite: number
  /** The Founder seats are gone: annual offer at precoApos. */
  fechada: boolean
  quaseEsgotada: boolean
  preco: number
}

function state(): OfferState {
  const restantes = seatsLeft(sold, oferta.fundadorLimite)
  const fechada = restantes === 0
  return {
    vendidos: oferta.exibirContador ? sold : null,
    restantes: oferta.exibirContador ? restantes : null,
    limite: oferta.fundadorLimite,
    fechada,
    quaseEsgotada: restantes !== null && restantes > 0 && restantes <= Math.ceil(oferta.fundadorLimite * 0.05),
    preco: fechada ? oferta.precoApos : oferta.fundadorPreco,
  }
}

let snapshot = state()
listeners.add(() => (snapshot = state()))

export const getOffer = () => snapshot

export function useOffer(): OfferState {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => snapshot,
  )
}

/**
 * The page's copy once the Founder seats are gone: "Acesso Semeador" becomes the annual access and
 * the Founder price the new one. While the offer is open, the copy is unchanged.
 */
export function offerText(s: string, o: OfferState = snapshot): string {
  const copy = s.replaceAll('{preco}', brl(o.preco)).replaceAll('{garantia}', String(oferta.garantiaDias))
  return o.fechada ? copy.replace(/Acesso Semeador/g, oferta.nomeApos) : copy
}

/** "{vendidos} de {limite}" style templates (singular when one seat is left). */
export function fill(tpl: string, o: OfferState): string {
  const out = offerText(tpl, o).replace('{vendidos}', String(o.vendidos ?? '')).replace('{limite}', String(o.limite)).replace('{restantes}', String(o.restantes ?? ''))
  return o.restantes === 1 ? out.replace('1 restantes', '1 restante').replace('1 vagas', '1 vaga') : out
}
