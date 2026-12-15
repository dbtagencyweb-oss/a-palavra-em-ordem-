import { readAdsChoice } from './adsConsent'

const PIXEL_ID = '2270390756882015'
const SCRIPT = 'https://connect.facebook.net/en_US/fbevents.js'
const ORIGIN = 'https://apalavraemordem.com.br'
const COMMERCIAL_PATHS = new Set(['/', '/lp', '/lp/', '/lp/index.html'])
const SOCIAL_REFERRERS = new Set(['facebook.com', 'www.facebook.com', 'm.facebook.com',
  'l.facebook.com', 'lm.facebook.com', 'instagram.com', 'www.instagram.com', 'l.instagram.com'])
const CLICK_ID_KEY = 'pao:ads-click:v1'

type Fbq = ((...args: unknown[]) => void) & {
  queue: unknown[]; loaded: boolean; version: string; callMethod?: (...args: unknown[]) => void; push: Fbq
}

declare global {
  interface Window {
    fbq?: Fbq
    _fbq?: Fbq
  }
}

export const metaEvents = {
  PageView: true,
  ViewContent: false,
  Lead: false,
  CompleteRegistration: false,
  InitiateCheckout: false,
  Purchase: false,
} as const

export function isCommercialPage(url: URL) {
  return url.origin === ORIGIN && COMMERCIAL_PATHS.has(url.pathname)
}

export function adsAvailable() {
  return import.meta.env.PROD && import.meta.env.VITE_META_PAGEVIEW_ENABLED === 'true' &&
    isCommercialPage(new URL(window.location.href))
}

export function safeCommercialReferrer(referrer: string) {
  if (!referrer) return true
  try {
    const url = new URL(referrer)
    return !url.search && !url.hash && (isCommercialPage(url) ||
      (url.protocol === 'https:' && url.pathname === '/' && SOCIAL_REFERRERS.has(url.hostname)))
  } catch {
    return false
  }
}

const incomingClick = new URLSearchParams(window.location.search).get('fbclid')
let ownedPixel: Fbq | undefined
let granted = false
let pageViewSent = false

function updateClickAttribution(hasConsent: boolean) {
  try {
    if (!hasConsent || import.meta.env.VITE_CAPTURE_FBCLID !== 'true') {
      sessionStorage.removeItem(CLICK_ID_KEY)
    } else if (incomingClick && /^[A-Za-z0-9_-]{1,256}$/.test(incomingClick)) {
      sessionStorage.setItem(CLICK_ID_KEY, incomingClick)
    }
  } catch {
    // The checkout and consent controls still work when storage is unavailable.
  }
}

export function syncMetaConsent() {
  const allowed = adsAvailable() && readAdsChoice() === 'accepted'
  updateClickAttribution(allowed)
  if (!allowed) {
    if (ownedPixel && granted) ownedPixel('consent', 'revoke')
    granted = false
    return
  }
  if (!safeCommercialReferrer(document.referrer)) return

  if (!ownedPixel) {
    if (window.fbq || window._fbq || document.querySelector(`script[src="${SCRIPT}"]`)) return
    const url = new URL(window.location.href)
    // The SDK reads the document URL. Attribution stays in first-party storage and link builders.
    if (url.search || (url.hash && url.hash !== '#oferta')) {
      try {
        history.replaceState(history.state, '', url.pathname + (url.hash === '#oferta' ? url.hash : ''))
      } catch {
        return
      }
    }

    const fbq = ((...args: unknown[]) => {
      if (fbq.callMethod) fbq.callMethod(...args)
      else fbq.queue.push(args)
    }) as Fbq
    fbq.queue = []
    fbq.push = fbq
    fbq.loaded = true
    fbq.version = '2.0'
    window.fbq = window._fbq = ownedPixel = fbq
    fbq('consent', 'grant')
    fbq('set', 'autoConfig', false, PIXEL_ID)
    fbq('init', PIXEL_ID)
    granted = true

    const script = document.createElement('script')
    script.async = true
    script.referrerPolicy = 'no-referrer'
    script.src = SCRIPT
    document.head.appendChild(script)
  }

  if (!granted) {
    ownedPixel('consent', 'grant')
    granted = true
  }
  trackMetaEvent('PageView')
}

export function trackMetaEvent(event: keyof typeof metaEvents) {
  if (!metaEvents[event] || !ownedPixel || !granted || !adsAvailable() ||
      readAdsChoice() !== 'accepted' || (event === 'PageView' && pageViewSent)) return
  if (event === 'PageView') pageViewSent = true
  ownedPixel('trackSingle', PIXEL_ID, event)
}
