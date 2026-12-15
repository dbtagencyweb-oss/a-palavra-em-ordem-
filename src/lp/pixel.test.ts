import { afterEach, describe, expect, it, vi } from 'vitest'
import { ADS_CONSENT_KEY, saveAdsChoice } from './adsConsent'

const commercial = 'https://apalavraemordem.com.br/lp/'

async function load(url = commercial, enabled = true, production = true) {
  vi.resetModules()
  vi.stubEnv('PROD', production)
  vi.stubEnv('VITE_META_PAGEVIEW_ENABLED', String(enabled))
  vi.stubEnv('VITE_CAPTURE_FBCLID', 'true')
  const location = new URL(url)
  const browser: { location: URL; fbq?: { queue: unknown[] } } = { location }
  vi.stubGlobal('window', browser)
  const replaceState = vi.spyOn(history, 'replaceState').mockImplementation((_, __, path) => {
    browser.location = new URL(String(path), browser.location)
  })
  return { browser, replaceState, ...await import('./pixel') }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
  document.head.querySelector('script[src*="fbevents"]')?.remove()
})

describe('Meta Pixel comercial', () => {
  it('does not load without a current affirmative consent', async () => {
    const pixel = await load()
    pixel.syncMetaConsent()
    saveAdsChoice('rejected')
    pixel.syncMetaConsent()
    localStorage.setItem(ADS_CONSENT_KEY, JSON.stringify({ choice: 'accepted', at: 0 }))
    pixel.syncMetaConsent()
    expect(pixel.browser.fbq).toBeUndefined()
    expect(document.head.querySelector('script[src*="fbevents"]')).toBeNull()
  })

  it.each([
    ['https://app.apalavraemordem.com.br/lp/', true, true],
    ['https://preview.pages.dev/lp/', true, true],
    ['http://localhost:5174/lp/', true, true],
    ['https://apalavraemordem.com.br/obrigado', true, true],
    [commercial, false, true],
    [commercial, true, false],
  ] as const)('blocks the script for %s with enabled=%s and production=%s', async (url, enabled, production) => {
    saveAdsChoice('accepted')
    const pixel = await load(url, enabled, production)
    pixel.syncMetaConsent()
    expect(pixel.browser.fbq).toBeUndefined()
  })

  it('keeps attribution local and emits exactly one PageView without parameters', async () => {
    const pixel = await load(commercial + '?utm_source=instagram&fbclid=test-click#oferta')
    pixel.syncMetaConsent()
    expect(sessionStorage.length).toBe(0)
    saveAdsChoice('accepted')
    pixel.syncMetaConsent()
    pixel.syncMetaConsent()
    for (const event of Object.keys(pixel.metaEvents) as (keyof typeof pixel.metaEvents)[]) {
      pixel.trackMetaEvent(event)
    }
    expect(pixel.replaceState).toHaveBeenCalledWith(history.state, '', '/lp/#oferta')
    expect(document.head.querySelectorAll('script[src*="fbevents"]')).toHaveLength(1)
    expect(pixel.browser.fbq?.queue).toEqual([
      ['consent', 'grant'],
      ['set', 'autoConfig', false, '2270390756882015'],
      ['init', '2270390756882015'],
      ['trackSingle', '2270390756882015', 'PageView'],
    ])
    expect(sessionStorage.getItem('pao:ads-click:v1')).toBe('test-click')
    saveAdsChoice('rejected')
    pixel.syncMetaConsent()
    expect(pixel.browser.fbq?.queue.at(-1)).toEqual(['consent', 'revoke'])
    expect(sessionStorage.getItem('pao:ads-click:v1')).toBeNull()
    saveAdsChoice('accepted')
    pixel.syncMetaConsent()
    expect(pixel.browser.fbq?.queue.filter((entry) => Array.isArray(entry) && entry[0] === 'trackSingle')).toHaveLength(1)
  })

  it('blocks the script when a referrer can expose private paths or parameters', async () => {
    saveAdsChoice('accepted')
    vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://app.apalavraemordem.com.br/privado')
    const pixel = await load()
    pixel.syncMetaConsent()
    expect(pixel.browser.fbq).toBeUndefined()
  })
})

