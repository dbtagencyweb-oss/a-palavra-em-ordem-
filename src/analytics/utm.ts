import { growthConsent } from './growth'
import { growthTags, type GrowthTags } from './growthTags'

const KEY = 'pao:utm'
type Utm = Pick<GrowthTags,'utm_source'|'utm_medium'|'utm_campaign'|'utm_content'|'utm_term'|'utm_id'>

/** Keep legacy admin filters on consented and validated first-touch labels only. */
export function captureUtm(search = typeof window !== 'undefined' ? window.location.search : ''): Utm | null {
  if (typeof document === 'undefined') return null
  const visitor = growthConsent()
  if (!visitor || visitor === 'off') return null
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const stored = JSON.parse(raw)
      if (stored.visitor===visitor) return growthTags(new URLSearchParams(stored.tags))
    }
    const tags = Object.fromEntries(Object.entries(growthTags(new URLSearchParams(search))).filter(([key])=>key.startsWith('utm_')))
    if (!Object.keys(tags).length) return null
    localStorage.setItem(KEY, JSON.stringify({visitor,tags}))
    return tags
  } catch { return null }
}

export function anonId(): string {
  try {
    const existing = localStorage.getItem('pao:anon-id')
    if (existing) return existing
    const id = crypto.randomUUID()
    localStorage.setItem('pao:anon-id', id)
    return id
  } catch { return crypto.randomUUID() }
}
