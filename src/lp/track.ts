// What the landing page reports.
//  - Our own events table (docs/07, Prompt 11, for /admin): lp_view on arrival and lp_click on
//    each button, with the first-touch utm and the same visitor id the app uses. Sent with a plain
//    request to Supabase (no client library on the landing page). Without Supabase, nothing is sent.
import { anonId, captureUtm } from '../analytics/utm'
import { growthCheckout } from '../analytics/growth'

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export function lpEvent(name: 'lp_view' | 'lp_click' | 'lp_scroll' | 'lp_offer_view' | 'lp_demo_complete' | 'lp_quiz_answer' | 'lp_checkout_start' | 'lp_video_progress', props: Record<string, unknown> = {}) {
  if (!URL_ || !KEY) return
  const utm = captureUtm()
  const body = JSON.stringify([{ name, props: { ...props, ...(utm ? { utm } : {}) }, anon_id: anonId(), user_id: null }])
  try {
    void fetch(`${URL_.replace(/\/$/, '')}/rest/v1/events`, {
      method: 'POST',
      keepalive: true, // still sent when the click leaves the page
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body,
    }).catch(() => {})
  } catch {
    /* analytics never gets in the way */
  }
}

export const onBuyClick = (origem: string, href: string) => {
  lpEvent('lp_click', { tipo: 'compra', origem })
  return growthCheckout(href)
}
export const onFreeClick = (origem: string) => {
  lpEvent('lp_click', { tipo: 'gratis', origem })
}

export function trackLandingScroll() {
  const remaining = new Set([25, 50, 75, 100])
  window.addEventListener('scroll', () => {
    const root = document.documentElement
    const height = root.scrollHeight - window.innerHeight
    if (height <= 0) return
    for (const percent of remaining) {
      if (window.scrollY + 2 < height * percent / 100) continue
      remaining.delete(percent)
      lpEvent('lp_scroll', { percent })
    }
  }, { passive: true })
}
