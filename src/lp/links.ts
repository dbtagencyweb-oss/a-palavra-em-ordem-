// Outgoing links of the landing page. Purchase buttons go to the checkout, free buttons to the app.
// Share campaign labels with the app and checkout. Advertising IDs stay on this origin.

import { getOffer, offerCheckoutBase } from './oferta'
import { getPublico } from './publico'
import { captureUtm } from '../analytics/utm'
import { growthConsent } from '../analytics/growth'
import { growthTags } from '../analytics/growthTags'

const defaultAppUrl = window.location.hostname === 'apalavraemordem.com.br'
  ? 'https://app.apalavraemordem.com.br'
  : window.location.origin
const APP_URL = ((import.meta.env.VITE_APP_URL as string | undefined) || defaultAppUrl).replace(/\/$/, '')

const KEEP = /^(utm_(source|medium|campaign|content|term)|src|sck)$/
const entrySearch = window.location.search

/** Campaign params from the current address. */
export function campaignParams(search = entrySearch): URLSearchParams {
  const out = new URLSearchParams()
  const consent = growthConsent()
  if (!consent || consent === 'off') return out
  const params = new URLSearchParams(search)
  // A returning visit can have a clean URL after the consent flow removed tracking parameters.
  for (const [key, value] of Object.entries(captureUtm(search) ?? {})) {
    if (!params.has(key)) params.set(key, value)
  }
  for (const [key, value] of Object.entries(growthTags(params))) {
    if (KEEP.test(key)) out.set(key, value)
  }
  for (const key of ['src', 'sck']) {
    const raw = params.get(key)
    if (raw && /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(raw)) out.set(key, raw)
  }
  return out
}

function withParams(base: string, extra: Record<string, string> = {}): string {
  if (!base) return '#oferta'
  const url = new URL(base, window.location.origin)
  for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v)
  campaignParams().forEach((v, k) => {
    if (!url.searchParams.has(k)) url.searchParams.set(k, v)
  })
  return url.toString()
}

/**
 * Checkout for the Acesso Fundador. Without VITE_HOTMART_CHECKOUT_URL it points at the offer.
 * The platforms only send back `src` (not utm_*), so src carries the campaign source: that's how
 * /admin shows sales by UTM.
 */
export const checkoutHref = () => {
  const source = campaignParams().get('utm_source')
  return withParams(offerCheckoutBase(getOffer().fechada), source && !campaignParams().has('src') ? { src: source } : {})
}
/**
 * The free 7 days: the app, straight into the journey. The chosen audience goes along so the app's
 * diagnosis opens pre-selected: as publico=, and as utm_content=publico-<id> when the visitor's own
 * campaign doesn't already use utm_content (the app reads either).
 */
export const freeHref = () => {
  const p = getPublico()
  const extra: Record<string, string> = { start: '1' }
  if (p) extra.publico = p
  return withParams(`${APP_URL}/`, extra)
}
/** The 3D Templo de Salomão inside the app (the Guide opens with the temple viewer). */
export const templeHref = () => withParams(`${APP_URL}/imersivo/templo`)
export const hasCheckout =() => Boolean(offerCheckoutBase(getOffer().fechada))
