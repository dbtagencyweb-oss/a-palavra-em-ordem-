import { useAccess } from '../access/AccessContext'
import { captureUtm } from '../analytics/utm'
import { growthCheckout } from '../analytics/growth'

/** True while the person has Founder-level access (fundador, vitalício, mensal or igreja). */
export function useFounder(): boolean {
  return useAccess().podeAcessar('trilha-jesus-em-ordem')
}

/**
 * Checkout link with the account id and where the purchase started, so the payment webhook can
 * link the purchase to the account even if another e-mail is used: `xcod` on Hotmart, `s1` on
 * Kiwify. `sck` records the app placement, while `src` keeps the campaign source for the webhook.
 */
export function checkoutUrl(base: string, userId: string | null, origem: string, clicked = false): string {
  const url = new URL(base)
  if (userId) url.searchParams.set(url.hostname.includes('kiwify') ? 's1' : 'xcod', userId)
  url.searchParams.set('sck', `app_${origem}`)
  const campaign = captureUtm()
  for (const field of ['utm_source', 'utm_campaign'] as const) {
    const value = campaign?.[field]
    if (value && !url.searchParams.has(field)) url.searchParams.set(field, value)
  }
  const source = url.searchParams.get('utm_source')
  if (source && !url.searchParams.has('src')) url.searchParams.set('src', source)
  return clicked ? growthCheckout(url.toString()) : url.toString()
}
