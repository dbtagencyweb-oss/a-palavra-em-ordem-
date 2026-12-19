import { expect, test, type Page } from '@playwright/test'
import day1 from '../content/trilhas/mapa-7-dias/dia-01.json' with { type: 'json' }

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

/** Chapter recordings that are playing now (they are plain audio elements; scenes use the SoundManager). */
const chaptersPlaying = (page: Page) => page.evaluate(() =>
  (window as unknown as { __media: HTMLMediaElement[] }).__media.filter((media) => media.src.includes('/audio/bible/') && !media.paused).length)
const voices = (page: Page) => page.evaluate(() => (window as unknown as { __voices: string[] }).__voices.length)

test.beforeEach(async ({ page }) => {
  await page.route('**/*.supabase.co/**', (route) => route.abort())
  await page.addInitScript(() => {
    localStorage.setItem('pao:progress:v1', JSON.stringify({ version: 1, introSeen: true, started: true, completedDays: {} }))
    const w = window as unknown as { __media: HTMLMediaElement[]; __voices: string[]; __sound?: { narrate(...args: unknown[]): number } }
    w.__media = []
    w.__voices = []
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      if (!w.__media.includes(this)) w.__media.push(this)
      return play.call(this)
    }
    window.addEventListener('pointerdown', () => {
      const sound = w.__sound
      if (!sound || Object.hasOwn(sound, 'narrate')) return
      const narrate = sound.narrate.bind(sound)
      sound.narrate = (...args) => {
        const ticket = narrate(...args)
        if (ticket) w.__voices.push(String(args[0]))
        return ticket
      }
    }, { capture: true })
  })
  await page.goto('/?mapa=classico')
  await expect(page.getByTestId('splash')).toBeHidden()
})

test('no celular a busca abre sem o teclado e só foca o campo ao toque', async ({ page }) => {
  await page.getByTestId('barra-inferior').getByRole('button', { name: 'Buscar na Bíblia' }).tap()
  const field = page.getByLabel('Livro ou palavra', { exact: true })
  await expect(field).toBeVisible()
  await page.waitForTimeout(800)
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('INPUT')
  await field.tap()
  await expect(field).toBeFocused()
})

test('o capítulo pausa quando a cena fala e ao fechar o leitor dentro da lição', async ({ page }) => {
  await page.getByTestId('barra-inferior').getByRole('button', { name: 'Buscar na Bíblia' }).tap()
  await page.getByLabel('Livro ou palavra', { exact: true }).fill('Gênesis 1')
  await page.getByRole('button', { name: 'Buscar', exact: true }).tap()
  await page.getByRole('button', { name: 'Ouvir capítulo' }).tap()
  await expect.poll(() => chaptersPlaying(page)).toBe(1)
  await page.getByRole('button', { name: 'Fechar leitor' }).tap()
  await expect.poll(() => chaptersPlaying(page)).toBe(1)

  await page.getByRole('button', { name: /^Dia 1: .*\(disponível\)/ }).click()
  await page.getByRole('button', { name: 'Começar o dia' }).click()
  await expect.poll(() => voices(page)).toBe(1)
  expect(await chaptersPlaying(page)).toBe(0)

  // Inside the lesson: listen to the passage and close the reader.
  await page.locator('button[aria-label*="Toque para seguir"]').click()
  for (const card of day1.cards.slice(1, 5)) {
    if (card.tipo === 'ordenar') for (const item of card.itens as string[]) await page.getByRole('button', { name: item, exact: true }).click()
    await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  }
  await page.locator('[data-card-type=palavra] button[aria-haspopup=dialog]').first().click()
  await page.getByRole('button', { name: /^Ouvir/ }).first().click()
  await expect.poll(() => chaptersPlaying(page)).toBe(1)
  await page.getByRole('button', { name: 'Voltar à lição' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect.poll(() => chaptersPlaying(page)).toBe(0)

  // It stays paused, and the mini player offers it again outside the lesson.
  await page.getByRole('button', { name: 'Fechar a lição' }).click()
  await page.getByRole('region', { name: 'Tocando agora' }).getByRole('button', { name: 'Continuar' }).click()
  await expect.poll(() => chaptersPlaying(page)).toBe(1)
})
