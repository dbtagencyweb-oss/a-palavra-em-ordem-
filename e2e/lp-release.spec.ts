import { expect, test } from '@playwright/test'

test('celebra os desafios da LP sem exibir pontos', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/lp/#jogo')
  const game = page.locator('#jogo')
  for (const era of ['Criação', 'Queda', 'Redenção', 'Restauração']) {
    await game.getByRole('button', { name: era, exact: true }).click()
  }
  const modal = page.getByRole('dialog', { name: 'Você acendeu a primeira lâmpada.' })
  await expect(modal.getByText('A história começa a fazer sentido.')).toBeVisible()
  await expect(modal.getByRole('link', { name: 'Começar minha jornada grátis' })).toHaveAttribute('href', /start=1/)
  await expect(game).not.toContainText(/\+\d+ passos/)
  await modal.getByRole('button', { name: 'Próximo desafio' }).click()
  const match = page.getByRole('dialog', { name: 'Ligue cada personagem à sua época.' })
  for (const [person, era] of [['Abraão', 'Patriarcas'], ['Moisés', 'Êxodo'], ['Davi', 'Reis'], ['Daniel', 'Exílio']]) {
    await match.getByRole('button', { name: person, exact: true }).click()
    await match.getByRole('button', { name: era, exact: true }).click()
  }
  const done = page.getByRole('dialog', { name: 'Você acendeu outra lâmpada.' })
  await expect(done.getByRole('link', { name: 'Começar minha jornada grátis' })).toHaveAttribute('href', /start=1/)
  await expect(done.getByRole('link', { name: /Ver a oferta/ })).toHaveAttribute('href', '#oferta')
  await expect(done).not.toContainText(/\+\d+ passos/)
})

for (const { name, width, height } of [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 1000 },
]) {
  test.describe(name, () => {
  test.use({ isMobile: name === 'mobile', hasTouch: name === 'mobile', deviceScaleFactor: 1 })
    test(`LP de lançamento em ${name}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript(() => {
        const vitals = { lcp: 0, cls: 0 }
        Object.assign(window, { lpVitals: vitals })
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) vitals.lcp = entry.startTime
        }).observe({ type: 'largest-contentful-paint', buffered: true })
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
            if (!entry.hadRecentInput) vitals.cls += entry.value
          }
        }).observe({ type: 'layout-shift', buffered: true })
      })
      await page.goto('/lp/?vendidos=0&checkoutPreview=0')
      const hero = page.locator('#hero')
      await expect(hero.getByRole('heading', { name: /A Bíblia não é um labirinto/ })).toBeVisible()
      await expect(hero.getByRole('link', { name: 'Experimentar a jornada inicial' })).toHaveAttribute('href', /start=1/)
      await expect(hero.getByRole('link', { name: /Quero ser um dos 500 Semeadores/ })).toHaveAttribute('href', '#oferta')
      await expect(hero).not.toContainText('R$')
      await expect(page.locator('.pl-mark')).toHaveCount(0)
      await page.screenshot({ path: info.outputPath(`lp-${name}-inicio.png`), animations: 'disabled' })
      const vitals = await page.evaluate(() => ({
        ...Reflect.get(window, 'lpVitals'),
        transferKb: Math.round(performance.getEntriesByType('resource').reduce((size, entry) => size + (entry as PerformanceResourceTiming).transferSize, 0) / 1024),
      }))
      console.log(`${name} ${JSON.stringify(vitals)}`)

      await hero.getByRole('link', { name: /Quero ser um dos 500 Semeadores/ }).click()
      await expect(page).toHaveURL(/#oferta$/)
      const offer = page.locator('#oferta')
      await expect(offer.getByRole('heading', { name: '12 meses de acesso' })).toBeVisible()
      await expect(offer.getByText('97', { exact: true })).toBeVisible()
      await expect(offer.getByText('Garantia de 30 dias', { exact: true })).toBeVisible()
      await expect(offer).not.toContainText('Adicionais opcionais no checkout')
      await expect(offer.locator('a[href*="hotmart"]')).toHaveCount(0)
      await offer.screenshot({ path: info.outputPath(`lp-${name}-oferta.png`), animations: 'disabled' })
      const atlas = page.locator('#atlas-premium')
      await expect(atlas.getByRole('tab')).toHaveCount(4)
      const peoples = atlas.getByRole('tab', { name: 'Povos' })
      await peoples.click()
      await expect(peoples).toHaveAttribute('aria-selected', 'true')
      await expect(atlas.getByRole('heading', { name: 'Povos' })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    })
  })
}
