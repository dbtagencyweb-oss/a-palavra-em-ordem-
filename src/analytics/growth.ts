import { growthTags, hasGrowthSource } from './growthTags'

const COOKIE = 'pao_growth'
const DAY = 86_400
const API = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const entryQuery = typeof window === 'undefined' ? '' : window.location.search
const UUID = /^[a-f0-9]{32}$/
let captured = false

function cookieScope() {
  const commercial = ['apalavraemordem.com.br', 'app.apalavraemordem.com.br'].includes(location.hostname)
  return commercial ? '; Domain=apalavraemordem.com.br; Secure' : location.protocol === 'https:' ? '; Secure' : ''
}

export function growthConsent() {
  const value = document.cookie.split('; ').find((item) => item.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1)
  return value === 'off' || (value && UUID.test(value)) ? value : null
}

export function setGrowthConsent(accept: boolean) {
  const prior = growthConsent()
  const value = accept ? (prior && prior !== 'off' ? prior : crypto.randomUUID().replace(/-/g, '')) : 'off'
  if (prior === value) return true
  document.cookie = COOKIE + '=' + value + '; Path=/; SameSite=Lax; Max-Age=' + 30 * DAY + cookieScope()
  captured = false
  if (accept) captureGrowthLanding()
  else {
    try { localStorage.removeItem('pao:utm') } catch { /* storage may be unavailable */ }
  }
  return growthConsent() === value
}

type GrowthEvent = 'landing_view' | 'touch' | 'checkout_clicked' | 'signup_completed'

function record(event: GrowthEvent, tags = {}, checkout = '', token = '') {
  const visitor = growthConsent()
  if (!API || !KEY || !visitor || visitor === 'off') return
  void fetch(API.replace(/\/$/, '') + '/rest/v1/rpc/growth_capture', {
    method: 'POST',
    keepalive: true,
    headers: { apikey: KEY, Authorization: 'Bearer ' + (token || KEY), 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_kind: event, p_visitor: visitor, p_tags: tags, p_checkout: checkout || null }),
  }).catch(() => {})
}

export function captureGrowthLanding(landing = true) {
  if (!landing && location.pathname !== '/') return
  if (captured || !growthConsent() || growthConsent() === 'off') return
  captured = true
  const tags = growthTags(new URLSearchParams(entryQuery))
  if (landing || hasGrowthSource(tags)) record(landing ? 'landing_view' : 'touch', tags)
}

export function growthSignup(token: string) {
  record('signup_completed', {}, '', token)
}

export function growthCheckout(href: string) {
  const url = new URL(href, window.location.origin)
  if (url.origin !== 'https://pay.hotmart.com') return href
  // Paid access is resolved from the verified buyer email by the existing webhook and account RPC.
  for (const name of ['xcod', 'fbclid', 'gclid']) url.searchParams.delete(name)
  const visitor = growthConsent()
  if (!visitor || visitor === 'off' || !API || !KEY) return url.toString()
  const code = 'g' + crypto.randomUUID().replace(/-/g, '').slice(0, 28)
  record('checkout_clicked', {}, code)
  url.searchParams.set('sck', code)
  return url.toString()
}
