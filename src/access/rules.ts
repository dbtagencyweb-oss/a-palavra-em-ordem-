// What each piece of content requires. The single place for these rules in the app; the server
// has the same table in supabase/migrations/*_entitlements.sql (function can_access). Keep both in step.
import { FULL_ACCESS, isChurchProduct, isLive, isProductCode, type Entitlement, type ProductCode } from '../../supabase/functions/_shared/logic-access'

export type ContentKey =
  | 'trilha-mapa-7-dias'
  | 'trilha-jesus-em-ordem'
  | 'biblia-em-ordem'
  | 'download-mapa-impresso'
  | 'modo-audio-completo'
  | 'mapa-exploracao'
  /** The full list of cross-references per verse (the first few are free). Client-only: the data is open (CC BY). */
  | 'conexoes-biblicas'
  /** Declaring the church you attend ("Minha igreja"). The server checks it again in save_my_church. */
  | 'igreja-cadastro'
  /** Only for Semeadores: the songs, and new content 7 days before everyone else. */
  | 'louvores'
  | 'acesso-antecipado'
  | `guia-${string}`
  | `estudo-${string}`

/** The journey: every plan, and the 30-day gift of a Semeador. */
const JOURNEY: ProductCode[] = [...FULL_ACCESS, 'convidado']
/** Included for whoever holds a Founder seat (or lifetime), besides being sold or given apart. */
const inSowerBundle = (content: ContentKey) =>
  content === 'louvores' || content === 'acesso-antecipado' || content === 'download-mapa-impresso' || content === 'modo-audio-completo' ||
  ((content.startsWith('estudo-') || content.startsWith('guia-')) && isProductCode(content))

/** null = free for everyone; otherwise any one of these products (live) unlocks it. */
export function requiredProducts(content: ContentKey): ProductCode[] | null {
  switch (content) {
    case 'trilha-mapa-7-dias':
      return null
    case 'trilha-jesus-em-ordem':
    case 'biblia-em-ordem':
    case 'mapa-exploracao':
    case 'conexoes-biblicas':
      return JOURNEY
    case 'igreja-cadastro':
      return FULL_ACCESS
    case 'download-mapa-impresso':
      return ['mapa-impresso']
    case 'modo-audio-completo':
      return ['audio', 'convidado']
    case 'louvores':
    case 'acesso-antecipado':
      return []
    default:
      return isProductCode(content) ? [content, 'convidado'] : []
  }
}

export function canAccess(content: ContentKey, entitlements: Entitlement[], now = new Date()): boolean {
  const need = requiredProducts(content)
  if (!need) return true
  if (inSowerBundle(content) && entitlements.some((e) =>
    (e.product_code === 'fundador' || e.product_code === 'vitalicio') && isLive(e, now) &&
    (e.origem === 'compra' ? e.product_code === 'vitalicio' || e.preco_fundador !== false : e.origem === 'cortesia' && e.preco_fundador === true),
  )) return true
  return entitlements.some((e) => need.includes(e.product_code) && isLive(e, now))
}

/** The plan shown in the Profile: the strongest live access, with its expiry. */
export interface Plan {
  kind: 'gratuito' | 'fundador' | 'anual' | 'vitalicio' | 'mensal' | 'igreja' | 'convidado'
  /** null = no expiry. */
  expiresAt: string | null
  /** Monthly plan canceled: access until expiresAt, no renewal. */
  canceled: boolean
}

export function currentPlan(entitlements: Entitlement[], now = new Date()): Plan {
  const live = entitlements.filter((e) => isLive(e, now))
  const pick = (code: ProductCode) => live.filter((e) => e.product_code === code)
  if (pick('vitalicio').length) return { kind: 'vitalicio', expiresAt: null, canceled: false }
  // A Founder purchase sold past the seat limit (preco_fundador false) is normal annual access.
  const fund = pick('fundador').filter((e) => e.preco_fundador !== false)
  if (fund.length) {
    const lifetime = fund.some((e) => e.expires_at === null)
    return { kind: lifetime ? 'vitalicio' : 'fundador', expiresAt: lifetime ? null : latest(fund), canceled: false }
  }
  const anual = [...pick('anual'), ...pick('fundador').filter((e) => e.preco_fundador === false)]
  if (anual.length) return { kind: 'anual', expiresAt: latest(anual), canceled: false }
  const igreja = live.filter((e) => isChurchProduct(e.product_code))
  if (igreja.length) return { kind: 'igreja', expiresAt: latest(igreja), canceled: false }
  const mensal = pick('mensal')
  if (mensal.length) return { kind: 'mensal', expiresAt: latest(mensal), canceled: mensal.every((e) => e.status === 'cancelado') }
  const gift = pick('convidado')
  if (gift.length) return { kind: 'convidado', expiresAt: latest(gift), canceled: false }
  return { kind: 'gratuito', expiresAt: null, canceled: false }
}

/** Has no plan of their own: the free plan, or a gift that ends. These people can still buy. */
export const canBuyPlan = (plan: Plan) => plan.kind === 'gratuito' || plan.kind === 'convidado'

/**
 * Lessons a person can finish per day in a trail. Free: one. Every plan and the gift: the trail's own
 * limit (maxLicoesPorDia in its trilha.json). Semeadores keep the Mapa and the studies without a limit.
 */
export function lessonsPerDay(kind: Plan['kind'], trail: { id: string; maxPerDay: number }): number {
  if (kind === 'gratuito') return 1
  const open = trail.id === 'mapa-7-dias' || trail.id.startsWith('estudo-')
  return open && (kind === 'fundador' || kind === 'vitalicio') ? Infinity : trail.maxPerDay
}

const latest = (list: Entitlement[]) =>
  list.some((e) => e.expires_at === null) ? null : list.map((e) => e.expires_at!).sort().at(-1) ?? null

/** Live extras (bumps and studies) to list under the plan. */
export function extras(entitlements: Entitlement[], now = new Date()): Entitlement[] {
  const main: ProductCode[] = [...JOURNEY, 'free']
  const seen = new Set<string>()
  return entitlements.filter((e) => {
    if (main.includes(e.product_code) || !isLive(e, now) || seen.has(e.product_code)) return false
    seen.add(e.product_code)
    return true
  })
}

/** Holds one of the limited Founder seats (Founder medal and badge, Founder renewal price). */
export function isFounderSeat(entitlements: Entitlement[], now = new Date()): boolean {
  return entitlements.some(
    (e) => (e.product_code === 'fundador' || e.product_code === 'vitalicio') && e.origem === 'compra' && e.preco_fundador !== false && isLive(e, now),
  )
}
