import { expect, test, type Page } from '@playwright/test'

// Headless browsers start without WebGL: ask for it.
const webgl = process.platform === 'win32' ? ['--use-angle=d3d11', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
test.use({ reducedMotion: 'reduce', launchOptions: { args: webgl } })

async function openMap(page: Page) {
  await page.route('**/*.supabase.co/**', (route) => route.abort())
  await page.addInitScript(() => {
    localStorage.setItem('pao:progress:v1', JSON.stringify({ version: 1, started: true, introSeen: true }))
    localStorage.setItem('pao:dev-liberar-tudo', '1')
  })
  await page.goto('/')
  await page.getByTestId('barra-inferior').getByRole('button', { name: 'Estudos' }).click()
  await page.getByRole('region', { name: 'Mapas bíblicos' }).getByRole('button', { name: 'Ver mais' }).click()
  return page.getByRole('dialog', { name: 'Mapa de lugares bíblicos' })
}

test('percorre o mapa único em tela inteira, lê uma parada do êxodo e volta', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const atlas = await openMap(page)
  const map = atlas.locator('.world-map')
  await expect(map).toHaveAttribute('data-ready', 'true')

  await atlas.getByRole('button', { name: 'Abrir mapa em tela inteira' }).click()
  const size = page.viewportSize()!
  await expect.poll(async () => (await map.boundingBox())!.height).toBe(size.height)
  const regions = atlas.getByRole('group', { name: 'Regiões no mapa' })
  await regions.getByRole('button', { name: 'Do Egito a Canaã' }).click()
  await expect(map.locator('.world-route')).toHaveCount(3)
  await expect(map.locator('.world-route').first()).toHaveAttribute('d', /^M.+L/)

  await expect(atlas.getByRole('button', { name: 'Sair da tela inteira' })).toBeVisible()
  // Every control stays clear of the others.
  const tools = (await atlas.getByRole('group', { name: 'Controles do mapa' }).boundingBox())!
  expect(tools.y + tools.height).toBeLessThanOrEqual((await regions.boundingBox())!.y)

  await map.getByRole('button', { name: 'Parada: Elim' }).click()
  const card = atlas.getByRole('complementary', { name: 'Prévia de Elim' })
  await expect(card).toBeVisible()

  // Escape leaves the full screen first, and the Atlas stays open.
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(atlas.getByRole('button', { name: 'Sair da tela inteira' })).toBeHidden()
  await expect(atlas).toBeVisible()

  await map.getByRole('button', { name: 'Parada: Elim' }).click()
  await card.getByRole('button', { name: 'Ler Êxodo 15:27' }).click()
  await expect(page.getByRole('region', { name: 'Texto do capítulo' }).locator('sup').first()).toHaveText('27')
  expect(errors).toEqual([])
})

test('percorre a jornada guiada do Egito a Canaã, parada por parada', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const atlas = await openMap(page)
  const map = atlas.locator('.world-map')
  await atlas.getByRole('group', { name: 'Regiões no mapa' }).getByRole('button', { name: 'Do Egito a Canaã' }).click()
  await atlas.getByRole('button', { name: /^Percorrer a jornada/ }).click()
  const tour = atlas.getByRole('region', { name: 'Jornada guiada: Do Egito a Canaã' })
  await expect(tour.getByRole('heading', { name: 'Ramessés' })).toBeVisible()
  await expect(tour.locator('blockquote')).toContainText('E partiram os filhos de Israel de Ramessés a Sucote')
  await expect(tour.getByRole('button', { name: 'Explorar Egípcios' })).toBeVisible()
  await expect(tour.getByRole('button', { name: 'Anterior' })).toBeDisabled()

  const next = tour.getByRole('button', { name: 'Próxima parada' })
  await next.click()
  await next.click()
  await expect(tour.getByRole('heading', { name: 'Travessia do mar' })).toBeVisible()
  // One balloon for each stop already visited, and the current one is clear of the card.
  const balloon = map.getByRole('button', { name: 'Parada 3: Travessia do mar' })
  await expect(balloon.locator('.world-balloon')).toBeVisible()
  await expect(map.locator('.world-pin[data-walk]')).toHaveCount(3)
  const picture = (await balloon.locator('.world-balloon').boundingBox())!
  const card = (await tour.boundingBox())!
  expect(picture.y + picture.height <= card.y || picture.x >= card.x + card.width).toBe(true)

  // Reading the chapter or a record leaves the map; coming back continues from the same stop.
  await tour.getByRole('button', { name: 'Ler Êxodo 14:22 no contexto' }).click()
  await expect(page.getByRole('region', { name: 'Texto do capítulo' }).locator('sup').first()).toHaveText('22')
  await page.getByRole('button', { name: 'Voltar ao Atlas' }).click()
  await expect(tour.getByRole('heading', { name: 'Travessia do mar' })).toBeVisible()

  while (await next.isVisible()) await next.click()
  await expect(tour.getByRole('heading', { name: 'Jericó' })).toBeVisible()
  await tour.getByRole('button', { name: 'Concluir' }).click()
  await expect(tour).toBeHidden()
  await expect(map.locator('.world-route')).toHaveCount(3)
  expect(errors).toEqual([])
})

test('visita os lugares de uma região sem rota e escolhe o que aparece no mapa', async ({ page }) => {
  const atlas = await openMap(page)
  const map = atlas.locator('.world-map')
  await atlas.getByRole('group', { name: 'Regiões no mapa' }).getByRole('button', { name: 'Mundo persa' }).click()
  await atlas.getByRole('button', { name: /^Visitar os lugares/ }).click()
  await expect(atlas.getByRole('region', { name: 'Jornada guiada: Mundo persa' }).getByRole('heading', { name: 'Susã' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(atlas.getByRole('region', { name: /^Jornada guiada/ })).toBeHidden()

  await atlas.getByRole('button', { name: 'Camadas do mapa' }).click()
  const layers = atlas.getByRole('group', { name: 'O que aparece no mapa' })
  await expect(map.getByRole('button', { name: 'Abrir Susã no mapa' })).toHaveCount(1)
  await layers.getByRole('switch', { name: 'Lugares', exact: true }).click()
  await expect(map.getByRole('button', { name: 'Abrir Susã no mapa' })).toHaveCount(0)
  await layers.getByRole('switch', { name: 'Lugares', exact: true }).click()
  await layers.getByRole('switch', { name: 'Imagens dos lugares' }).click()
  await expect(map.getByRole('button', { name: 'Abrir Susã no mapa' }).locator('.world-balloon')).toBeVisible()
})

test('sem WebGL o mapa ilustrado assume', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith('webgl') ? null : (original as (...args: unknown[]) => unknown).call(this, type, ...rest)
    } as typeof original
  })
  const atlas = await openMap(page)
  await expect(atlas.locator('.pilgrimage-viewport')).toBeVisible()
  await expect(atlas.getByRole('button', { name: 'Abrir Jerusalém no mapa', exact: true })).toBeVisible()
})
