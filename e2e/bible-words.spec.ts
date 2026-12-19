import { expect, test, type Page } from '@playwright/test'

test.use({ reducedMotion: 'reduce' })

async function openReference(page: Page, reference: string) {
  await page.getByTestId('barra-inferior').getByRole('button', { name: 'Buscar na Bíblia' }).click()
  await page.getByLabel('Livro ou palavra', { exact: true }).fill(reference)
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  const text = page.getByRole('region', { name: 'Texto do capítulo' })
  await expect(text.locator('[data-verse-text]').first()).toBeVisible()
  return text
}

/** Selects from one word of a verse to another, the way a finger drag ends up. */
async function select(page: Page, from: [verse: number, word: string], to: [verse: number, word: string]) {
  await page.evaluate(([a, b]) => {
    const find = ([verse, word]: readonly [number, string], end: boolean): [Node, number] => {
      const walker = document.createTreeWalker(document.querySelector(`[data-verse="${verse}"] [data-verse-text]`)!, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const at = node.textContent!.indexOf(word)
        if (at >= 0) return [node, at + (end ? word.length : 0)]
      }
      throw new Error(`word not found: ${word}`)
    }
    const range = document.createRange()
    range.setStart(...find(a, false))
    range.setEnd(...find(b, true))
    const selection = window.getSelection()!
    selection.removeAllRanges()
    selection.addRange(range)
  }, [from, to] as const)
}

test('marca palavras selecionadas, atravessa versículos, anota e guarda no Diário', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*.supabase.co/**', (route) => route.abort())
  await page.addInitScript(() => {
    if (!localStorage.getItem('pao:progress:v1')) localStorage.setItem('pao:progress:v1', JSON.stringify({ version: 1, started: true, introSeen: true }))
  })
  await page.goto('/')
  const text = await openReference(page, 'Gênesis 1')
  const original = await text.locator('[data-verse="1"] [data-verse-text]').textContent()
  const bar = page.getByRole('toolbar', { name: 'Marcar o trecho selecionado' })

  await select(page, [1, 'criou'], [1, 'céus'])
  await expect(bar).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/barra.png` })
  await bar.getByRole('button', { name: /Marcar em azul/ }).click()
  await expect(bar).toBeHidden()
  const blue = text.locator('[data-verse="1"] .reader-span')
  await expect(blue).toHaveText(/^criou.*céus$/)
  expect(await text.locator('[data-verse="1"] [data-verse-text]').textContent()).toBe(original)

  // Across two verses: each one keeps its own part.
  await select(page, [3, 'luz'], [4, 'luz'])
  await bar.getByRole('button', { name: /Marcar em rosa/ }).click()
  await expect(text.locator('[data-verse="3"] .reader-span')).toHaveCount(1)
  await expect(text.locator('[data-verse="4"] .reader-span')).toHaveCount(1)

  // Tapping the marked words opens them; the note belongs to those words.
  await blue.click({ position: { x: 8, y: 8 } })
  const sheet = page.getByRole('dialog', { name: 'Destaque e nota de Gênesis 1:1' })
  await expect(sheet.getByRole('button', { name: 'Só um trecho' })).toHaveAttribute('aria-pressed', 'true')
  await expect(sheet.getByText(/^Trecho: “criou/)).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/folha.png` })
  await sheet.getByRole('button', { name: 'Anotar' }).click()
  await sheet.getByLabel('Nota no Diário').fill('Tudo começa aqui.')
  await sheet.getByRole('button', { name: 'Salvar nota' }).click()
  await expect(blue).toHaveAttribute('data-note', 'true')
  if (await sheet.isVisible()) await sheet.getByRole('button', { name: 'Fechar' }).click()

  // Without selecting: two taps in the verse tools.
  await text.getByRole('button', { name: 'Destacar versículo 5' }).click()
  const tools = page.getByRole('dialog', { name: 'Destaque e nota de Gênesis 1:5' })
  await tools.getByRole('button', { name: 'Só um trecho' }).click()
  const words = tools.getByRole('group', { name: 'Palavras do versículo' }).getByRole('button')
  await words.nth(1).click()
  await words.nth(3).click()
  await tools.getByRole('button', { name: 'Verde · Praticar' }).click()
  await tools.getByRole('button', { name: 'Fechar' }).click()
  await expect(text.locator('[data-verse="5"] .reader-span')).toHaveCount(1)

  // Taking the marking off.
  await select(page, [3, 'luz'], [3, 'luz'])
  await bar.getByRole('button', { name: 'Remover a marcação do trecho' }).click()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/trechos.png` })

  await page.getByRole('button', { name: 'Fechar leitor' }).click()
  await page.reload()
  await page.getByTestId('barra-inferior').getByRole('button', { name: 'Diário' }).click()
  await page.getByRole('tab', { name: 'Destaques' }).click()
  const diary = page.getByRole('tabpanel', { name: 'Destaques e notas da Bíblia' })
  await expect(diary.getByText('Tudo começa aqui.')).toBeVisible()
  await expect(diary.getByText(/^“criou.*céus”$/)).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/diario.png` })
  expect(errors).toEqual([])
})
