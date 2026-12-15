import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.route('**/*.supabase.co/**', (route) => route.abort())
  await page.addInitScript(() => localStorage.setItem('pao:progress:v1', JSON.stringify({
    version: 1, started: true, introSeen: true, completedDays: {},
  })))
  await page.goto('/')
  await expect(page.getByTestId('splash')).toBeHidden()
  await page.getByTestId('barra-inferior').getByRole('button', { name: 'Estudos' }).click()
})

test('consulta a estante de Estudos e abre o capítulo no leitor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const shelf = page.getByRole('group', { name: 'Livros na estante' })
  await expect(shelf.getByRole('button')).toHaveCount(39)
  await expect(shelf.getByRole('button', { name: 'Gênesis' })).toHaveText('GN')
  expect((await shelf.getByRole('button', { name: 'Gênesis' }).boundingBox())?.width).toBe(22)
  await page.getByRole('button', { name: 'Próximos livros na estante' }).click()
  await expect.poll(() => shelf.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
  const history = page.getByRole('button', { name: 'Ordem histórica' })
  await history.click()
  await expect(history).toHaveAttribute('aria-pressed', 'true')
  expect(await shelf.evaluate((track) => track.getAnimations({ subtree: true }).length)).toBe(0)
  await expect(shelf.getByRole('button')).toHaveCount(66)
  expect((await shelf.getByRole('button').evaluateAll((buttons) => buttons.slice(0, 3).map((book) => book.getAttribute('aria-label')))))
    .toEqual(['Gênesis', 'Jó', 'Êxodo'])
  const lastArrow = page.getByRole('button', { name: 'Próximos livros na estante' })
  await expect(lastArrow).toBeInViewport({ ratio: 1 })
  await shelf.getByRole('button', { name: 'Gênesis' }).click()
  await page.getByRole('dialog', { name: 'Ficha de Gênesis' }).getByRole('button', { name: 'Próximo livro' }).click()
  await page.getByRole('dialog', { name: 'Ficha de Jó' }).getByRole('button', { name: 'Fechar', exact: true }).click()
  await page.getByRole('button', { name: 'Novo Testamento' }).click()
  await expect(shelf.getByRole('button')).toHaveCount(27)
  await expect.poll(() => shelf.evaluate((element) => element.scrollLeft)).toBe(0)
  await shelf.getByRole('button', { name: 'Mateus' }).click()
  const factSheet = page.getByRole('dialog', { name: 'Ficha de Mateus' })
  await expect(factSheet.getByText(/28 capítulos/)).toBeVisible()
  await factSheet.getByRole('button', { name: 'Abrir o capítulo 1' }).click()
  const reader = page.getByRole('dialog', { name: 'Leitor da Bíblia: Mateus' })
  await expect(reader.getByRole('heading', { name: 'Mateus 1' })).toBeVisible()
  await expect(reader.getByRole('region', { name: 'Texto do capítulo' }).locator('sup').first()).toHaveText('1')
  await reader.getByRole('button', { name: 'Fechar leitor' }).click()
  await factSheet.getByRole('button', { name: 'Fechar', exact: true }).click()
  await expect(shelf.getByRole('button', { name: 'Mateus' })).toBeFocused()
  await page.getByRole('button', { name: 'Abrir biblioteca completa' }).click()
  await expect(page.getByTestId('biblioteca-da-biblia')).toBeVisible()
})

test('os livros deslizam para as novas posições ao trocar a ordem', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const shelf = page.getByRole('group', { name: 'Livros na estante' })
  const exodus = shelf.getByRole('button', { name: 'Êxodo' })
  const previousLeft = await exodus.evaluate((book) => book.offsetLeft)

  await page.getByRole('button', { name: 'Ordem histórica' }).click()
  const slide = await exodus.evaluate((book) => {
    const effect = book.getAnimations()[0]?.effect as KeyframeEffect | undefined
    return { left: book.offsetLeft, start: effect?.getKeyframes()[0].transform }
  })
  expect(slide.left).toBeGreaterThan(previousLeft)
  expect(slide.start).toBe(`translateX(${previousLeft - slide.left}px)`)
  await expect(exodus).toHaveCSS('transform', 'none')
})

test('a lombada sobe com o toque e durante a rolagem da estante', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const shelf = page.getByRole('group', { name: 'Livros na estante' })
  const genesis = shelf.getByRole('button', { name: 'Gênesis' })
  await genesis.scrollIntoViewIfNeeded()
  const bounds = (await genesis.boundingBox())!
  const touch = await page.context().newCDPSession(page)
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }],
  })
  await expect(genesis.locator('span')).toHaveCSS('translate', '0px -5px')
  await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  await expect(genesis.locator('span')).toHaveCSS('translate', 'none')

  await page.getByRole('button', { name: 'Próximos livros na estante' }).click()
  await expect(shelf.locator('[data-raised]')).toHaveCount(1)
  await expect(shelf.locator('[data-raised]')).toHaveCount(0)
})
