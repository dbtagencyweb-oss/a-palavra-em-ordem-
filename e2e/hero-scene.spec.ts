import { expect, test } from '@playwright/test'

for (const { mode, width, height } of [
  { mode: 'desktop', width: 1440, height: 850 },
  { mode: 'mobile', width: 390, height: 844 },
]) {
  test.describe(mode, () => {
    test.use({ isMobile: mode === 'mobile', hasTouch: mode === 'mobile', deviceScaleFactor: 1 })
    test('compõe o Hero com arquivos independentes', async ({ page }, info) => {
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript(() => {
        new PerformanceObserver((entries) => {
          const last = entries.getEntries().at(-1)
          if (last) Object.assign(window, { heroLcp: Math.round(last.startTime) })
        }).observe({ type: 'largest-contentful-paint', buffered: true })
      })
      if (mode === 'mobile' && process.env.PAO_HERO_THROTTLE === '1') {
        const cdp = await page.context().newCDPSession(page)
        await cdp.send('Network.enable')
        await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 100, downloadThroughput: 200_000, uploadThroughput: 93_750 })
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      }
      await page.goto('/lp/', { waitUntil: 'domcontentloaded' })
      const hero = page.locator('#hero')
      await expect(hero.getByRole('heading', { name: /Descubra como toda a Bíblia se conecta/ })).toBeVisible()
      await expect(hero.getByRole('link', { name: 'Começar minha jornada grátis' })).toHaveAttribute('href', /start=1/)
      await expect(hero.getByRole('link', { name: 'Conhecer o Acesso Semeador' })).toHaveAttribute('href', '#oferta')
      const scene = hero.locator('.hero-scene')
      await expect(scene).toHaveAttribute('data-view', mode)
      await expect.poll(() => scene.locator('img').evaluateAll((images) =>
        images.every((image) => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0),
      ), { timeout: 25_000 }).toBe(true)
      await scene.locator('img').evaluateAll((images) => Promise.all(images.map((image) => (image as HTMLImageElement).decode())))
      await hero.screenshot({ path: info.outputPath(`hero-${mode}.png`), animations: 'disabled' })
      const metrics = await page.evaluate(() => {
        const images = performance.getEntriesByType('resource').filter((entry) => entry.name.includes('/lp/hero/web/')) as PerformanceResourceTiming[]
        return { lcpMs: Reflect.get(window, 'heroLcp'), heroImageKb: Math.round(images.reduce((sum, entry) => sum + entry.transferSize, 0) / 1024) }
      })
      console.log(mode, metrics)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    })
  })
}

test('mantém o Hero anterior disponível', async ({ page }) => {
  await page.goto('/lp/?hero=legacy')
  await expect(page.locator('#hero.lp-hero')).toBeVisible()
  await expect(page.locator('.hero-scene')).toHaveCount(0)
})
