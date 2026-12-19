import { expect, test, type Page } from '@playwright/test'

const map = (page: Page) => page.getByTestId('pilgrimage-map')
const nav = (page: Page) => page.getByTestId('barra-inferior')
const viewport = (page: Page) => map(page).getByRole('region', { name: /^Mapa interativo/ })
const pin = (page: Page, n: number) => map(page).getByRole('button', { name: new RegExp(`^Dia ${n} ·`) })
const stage = (page: Page) => viewport(page).locator('.pilgrimage-stage').first()
const cssTransform = (page: Page) => stage(page).evaluate((element) => (element as HTMLElement).style.transform)

async function openMap(page: Page, completed = 0, checkoutPreview = true) {
  const completedDays = Object.fromEntries(Array.from({ length: completed }, (_, i) => [i + 1, '2020-01-01']))
  await page.addInitScript((days) => localStorage.setItem('pao:progress:v1', JSON.stringify({
    version: 1, started: true, introSeen: true, completedDays: days,
  })), completedDays)
  await page.goto(checkoutPreview ? '/?mapa=v2' : '/?mapa=v2&checkoutPreview=0')
  await expect(map(page)).toHaveAttribute('data-level', 'world')
  await expect(page.getByTestId('splash')).toBeHidden()
  await expect(stage(page).locator('.pilgrimage-image img[data-loaded=true]')).toBeVisible()
}

async function selectDay(page: Page, n: number) {
  await viewport(page).focus()
  await page.keyboard.press('Tab')
  await pin(page, n).focus()
  await expect(pin(page, n)).toHaveAttribute('aria-pressed', 'true')
}

test.use({ reducedMotion: 'reduce' })

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 900, height: 740 }]) {
  test(`abre a região e a lição em ${size.width} × ${size.height}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setViewportSize(size)
    await openMap(page)
    const labels = map(page).locator('.pilgrimage-pin-label')
    await expect(labels).toHaveCount(7)
    await expect(labels.first()).toContainText('A Bíblia não é um labirinto')
    await expect(map(page).getByRole('button', { name: 'Calibrar coordenadas' })).toHaveCount(0)
    await expect.poll(() => map(page).evaluate((element) => {
      const area = element.getBoundingClientRect()
      const device = element.closest('.device')!.getBoundingClientRect()
      const hud = element.querySelector('.pilgrimage-hud')!.getBoundingClientRect()
      const search = element.closest('.device')!.querySelector('.nav-flame')!.getBoundingClientRect()
      // On wide screens the navigation stands on the left side and the map fills the rest.
      if (search.right < hud.left) return area.width > 0 && search.right <= area.left
      return area.top === device.top && area.bottom === device.bottom &&
        area.left === device.left && area.right === device.right && hud.bottom < search.top
    })).toBe(true)
    await expect(pin(page, 1)).toHaveAttribute('data-state', 'open')
    await expect(pin(page, 2)).toHaveAttribute('data-state', 'locked')
    await selectDay(page, 2)
    await expect(map(page).getByRole('button', { name: 'Explorar região' })).toBeDisabled()
    await map(page).getByRole('button', { name: /Onde estou/ }).click()
    await pin(page, 1).click({ trial: true })
    const prior = await cssTransform(page)
    await map(page).getByRole('button', { name: 'Explorar região' }).click()
    await expect(map(page)).toHaveAttribute('data-level', 'region')
    await map(page).getByRole('button', { name: 'Voltar ao mapa' }).click()
    await expect(map(page)).toHaveAttribute('data-level', 'world')
    await expect.poll(() => cssTransform(page)).toBe(prior)

    await expect(map(page).getByRole('button', { name: 'Mais da jornada' })).toHaveCount(0)
    await nav(page).getByRole('button', { name: 'Mais da jornada' }).click()
    await expect(page.getByRole('heading', { level: 2, name: /Bom dia|Boa tarde|Boa noite/ })).toBeInViewport()
    const backToMap = nav(page).getByRole('button', { name: 'Voltar ao mapa' })
    await expect(backToMap.locator('svg')).toHaveCSS('rotate', '180deg')
    await backToMap.click()
    await expect(nav(page).getByRole('button', { name: 'Mais da jornada' })).toBeVisible()
    await map(page).getByRole('button', { name: 'Abrir a lição' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Visão do todo' })).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('a seta na barra leva a Jesus em Ordem com a jornada inicial concluída', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pao:dev-liberar-tudo', '1'))
  await openMap(page, 7)
  await page.getByTestId('barra-inferior').getByRole('button', { name: 'Ir para Jesus em Ordem' }).click()
  const heading = page.locator('#trilha-jesus-titulo')
  await expect(heading).toBeInViewport()
  await expect(heading).toBeFocused()
  await nav(page).getByRole('button', { name: 'Voltar ao mapa' }).click()
  await expect(nav(page).getByRole('button', { name: 'Ir para Jesus em Ordem' })).toBeVisible()
})

test('a seta mantém os atalhos da Jornada acessíveis no mapa clássico gratuito', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pao:progress:v1', JSON.stringify({
    version: 1, started: true, introSeen: true, completedDays: {},
  })))
  await page.goto('/?mapa=classico')
  await expect(page.getByTestId('splash')).toBeHidden()
  await page.getByTestId('barra-inferior').getByRole('button', { name: 'Mais da jornada' }).click()
  await expect(page.getByRole('heading', { name: 'Mais da jornada' })).toBeFocused()
  await expect(page.getByTestId('abrir-biblia-em-ordem')).toBeInViewport()
  await expect(page.getByTestId('abrir-loja-estudos')).toBeInViewport()
  await nav(page).getByRole('button', { name: 'Voltar ao mapa' }).click()
  await expect(nav(page).getByRole('button', { name: 'Mais da jornada' })).toBeVisible()
})

test('a seta também inverte quando a pessoa rola até os atalhos por conta própria', async ({ page }) => {
  await openMap(page)
  await page.getByTestId('abrir-loja-estudos').scrollIntoViewIfNeeded()
  await nav(page).getByRole('button', { name: 'Voltar ao mapa' }).click()
  await expect(map(page)).toBeInViewport({ ratio: 0.95 })
})

test('o cabeçalho abre o Perfil e Estudos leva à Biblioteca, com a busca rápida disponível', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await openMap(page)
  const header = page.locator('.app-header')
  const profile = header.getByRole('button', { name: 'Perfil', exact: true })
  await expect(profile).toBeInViewport({ ratio: 1 })
  await expect(nav(page).getByRole('button', { name: 'Perfil', exact: true })).toHaveCount(0)
  const layout = await header.evaluate((element) => {
    const logo = element.querySelector('[role="img"]')!.getBoundingClientRect()
    const first = element.querySelector('.header-marker')!.getBoundingClientRect()
    const last = element.querySelector('button[aria-label="Perfil"]')!.getBoundingClientRect()
    return logo.right < first.left && last.right <= element.getBoundingClientRect().right
  })
  expect(layout).toBe(true)
  await profile.click()
  await expect(page.getByRole('heading', { name: 'Meu perfil' })).toBeVisible()
  await page.getByRole('button', { name: 'Voltar à jornada' }).click()
  await expect(profile).toBeVisible()

  await expect(nav(page).getByRole('button', { name: 'Bíblia', exact: true })).toHaveCount(0)
  await nav(page).getByRole('button', { name: 'Estudos', exact: true }).click()
  await page.getByRole('button', { name: 'Abrir biblioteca completa' }).click()
  await expect(page.getByTestId('biblioteca-da-biblia')).toBeVisible()
  await nav(page).getByRole('button', { name: 'Buscar na Bíblia' }).click()
  await expect(page.getByLabel('Livro ou palavra', { exact: true })).toBeVisible()
})

test('a Home oferece entrada opcional com convite de igreja ou comunidade', async ({ page }) => {
  await page.route('**/*.supabase.co/**', (route) => route.abort())
  await openMap(page)
  await page.getByRole('button', { name: /^Igreja e comunidade/ }).click()
  const screen = page.getByTestId('minha-igreja')
  await expect(screen.getByRole('heading', { name: 'Minha igreja' })).toBeVisible()
  const invite = screen.getByLabel('Link ou código do convite')
  const next = screen.getByRole('button', { name: 'Entrar com o convite' })
  await next.click()
  await expect(screen.getByRole('alert')).toBeVisible()
  await invite.fill('https://a-palavra-em-ordem.pages.dev/igreja/celula-teste?mapa=v2')
  await next.click()
  await expect(page.getByTestId('entrar-grupo')).toBeVisible()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('pao:grupo-pendente'))).toBe('celula-teste')
  await page.getByRole('button', { name: 'Voltar à jornada' }).click()
  await expect(map(page)).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('pao:grupo-pendente'))).toBeNull()
})

test('o GuiaVerbo orienta a leitura e abre o trecho direto no app', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await openMap(page, 0, false)
  const menuTab = nav(page).getByRole('button', { name: 'Menu', exact: true })
  await expect(menuTab).toBeInViewport({ ratio: 1 })
  await menuTab.click()
  await expect(menuTab).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('dialog', { name: 'Menu' }).getByRole('button', { name: 'GuiaVerbo' }).click()
  await expect(menuTab).toHaveClass(/is-active/)
  const guide = page.getByTestId('guia-verbo')
  const start = guide.getByRole('button', { name: 'Por onde começo?' })
  await expect(start).toHaveAttribute('aria-expanded', 'true')

  const passage = guide.getByRole('button', { name: 'Como leio uma passagem no contexto?' })
  await passage.click()
  await expect(start).toHaveAttribute('aria-expanded', 'false')
  await guide.getByRole('button', { name: 'Ler Lucas 24:13–27' }).click()
  await expect(page.getByRole('region', { name: 'Texto do capítulo' }).locator('sup').first()).toHaveText('13')
  await page.getByRole('button', { name: 'Fechar leitor' }).click()

  await guide.getByRole('button', { name: 'Como acompanho a história em ordem?' }).click()
  await guide.getByRole('button', { name: 'Ver a ordem de leitura' }).click()
  const library = page.getByTestId('biblioteca-da-biblia')
  await expect(library.getByRole('tab', { name: 'Ordem de leitura' })).toHaveAttribute('aria-selected', 'true')
  await library.getByRole('button', { name: 'Voltar' }).click()
  await expect(guide).toBeVisible()
  await guide.getByRole('button', { name: 'Por que há quatro Evangelhos?' }).click()
  await guide.getByRole('button', { name: 'Abrir Jesus em Ordem' }).click()
  await expect(page.locator('#offer-title')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('#offer-title')).toBeHidden()
  await start.click()
  await guide.getByRole('button', { name: 'Abrir minha Jornada' }).click()
  await expect(map(page)).toBeVisible()
})

test('mostra os 66 livros e preenche a barra ao marcar um capítulo como lido', async ({ page }) => {
  await openMap(page, 0, false)
  await nav(page).getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('dialog', { name: 'Menu' }).getByRole('button', { name: 'GuiaVerbo' }).click()
  const guide = page.getByTestId('guia-verbo')
  await guide.getByRole('button', { name: 'Como acompanho a história em ordem?' }).click()
  await guide.getByRole('button', { name: 'Ver a ordem de leitura' }).click()
  const library = page.getByTestId('biblioteca-da-biblia')
  await library.getByText('Progresso por livro', { exact: true }).click()
  await expect(library.getByRole('button', { name: /capítulos lidos, \d+%/ })).toHaveCount(66)
  await library.getByRole('button', { name: 'Gênesis, 0 de 50 capítulos lidos, 0%' }).click()
  await expect(page.getByText('Livro 01', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Marcar como lido e avançar' }).click()
  await page.getByRole('button', { name: 'Fechar leitor' }).click()
  await expect(library.getByRole('button', { name: 'Gênesis, 1 de 50 capítulos lidos, 2%' })).toBeVisible()
  await library.getByRole('button', { name: 'Voltar', exact: true }).click()
  await nav(page).getByRole('button', { name: 'Diário', exact: true }).click()
  await page.getByRole('tab', { name: 'Meu progresso' }).click()
  const progress = page.getByRole('tabpanel', { name: 'Meu progresso' })
  await expect(progress.getByText('31 de 31.102 versículos', { exact: true })).toBeVisible()
  await progress.getByRole('radio', { name: 'Versículos', exact: true }).click()
  await expect(progress.getByRole('button', { name: 'Gênesis, 31 de 1533 versículos lidos, 2%' })).toBeVisible()
})

test('a candeia sobrepõe a borda direita da medalha, flutua e deixa o balão livre', async ({ page }) => {
  await openMap(page, 2)
  const lamp = map(page).getByTestId('pilgrimage-lamp').locator('.oil-lamp-map')
  const label = map(page).locator('.pilgrimage-pin-label[data-current="true"]')
  const c = (await lamp.boundingBox())!
  const medal = (await pin(page, 3).boundingBox())!
  const title = (await label.boundingBox())!
  const overlap = medal.x + medal.width - c.x
  expect(overlap).toBeGreaterThan(0)
  expect(overlap).toBeLessThan(medal.width / 4)
  expect(c.y + c.height).toBeGreaterThan(medal.y)
  expect(c.y + c.height).toBeLessThan(title.y)
  expect(await lamp.evaluate((el) => getComputedStyle(el, '::before').backgroundImage)).toContain('radial-gradient')

  const colors = await map(page).locator('.pilgrimage-medallion img').evaluateAll((images) =>
    images.map((image) => getComputedStyle(image.parentElement!).backgroundColor),
  )
  expect(new Set(colors).size).toBe(7)

  const burst = () => lamp.evaluate((el) => getComputedStyle(el, '::after').animationName)
  expect(await burst()).toBe('none')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(lamp).toHaveCSS('animation-name', 'oil-lamp-map-float')
  expect(await burst()).toBe('oil-lamp-map-burst')
  // Effects are switched off in Perfil; open maps follow the stored choice at once.
  await page.evaluate(() => { localStorage.setItem('pao:mapa-efeitos', '0'); window.dispatchEvent(new Event('pao:mapa-efeitos')) })
  await expect(lamp).toHaveCSS('animation-name', 'none')
  expect(await burst()).toBe('none')
})

test('revisita os sete territórios, enquadra Canaã e abre a cena do Mar Vermelho', async ({ page }) => {
  await openMap(page, 7)
  await expect(map(page).getByTestId('pilgrimage-red-sea-crossing')).toHaveCount(1)
  for (let day = 1; day <= 7; day++) {
    await selectDay(page, day)
    await expect(pin(page, day)).toHaveAttribute('data-state', 'done')
    await map(page).getByRole('button', { name: 'Explorar região' }).click()
    await expect(map(page)).toHaveAttribute('data-level', 'region')
    if (day === 3) {
      await expect(map(page).getByRole('button', { name: 'Acampamento de Abraão' })).toBeVisible()
    }
    if (day === 4) {
      await map(page).getByRole('button', { name: 'À beira do Mar Vermelho' }).click()
      await expect(page.getByRole('dialog', { name: 'À beira do Mar Vermelho' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Abrir a lição do Sinai' })).toBeVisible()
      await page.getByRole('button', { name: 'Fechar cena' }).click()
    }
    await expect(map(page).getByRole('button', { name: 'Revisar o dia' })).toBeEnabled()
    await map(page).getByRole('button', { name: 'Voltar ao mapa' }).click()
    await expect(map(page)).toHaveAttribute('data-level', 'world')
  }
})

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test(`a régua e o arrasto do cartão passeiam pelos dias em ${size.width} px`, async ({ page }) => {
    await page.setViewportSize(size)
    await openMap(page, 2)
    const card = map(page).locator('.pilgrimage-hud')
    const rail = map(page).getByRole('group', { name: 'Dias da jornada' })
    const stop = (n: number) => rail.getByRole('button', { name: new RegExp(`^Mostrar o dia ${n}:`) })
    await expect(stop(3)).toHaveAttribute('aria-pressed', 'true')
    for (const box of await rail.getByRole('button').evaluateAll((items) => items.map((el) => { const r = el.getBoundingClientRect(); return [r.width, r.height] }))) {
      expect(Math.min(...box)).toBeGreaterThanOrEqual(43.5)
    }

    const start = await cssTransform(page)
    await stop(6).click()
    await expect(stop(6)).toHaveAttribute('aria-pressed', 'true')
    await expect(card).toContainText('Dia 6 de 7')
    await expect.poll(() => cssTransform(page)).not.toBe(start)
    // Looking at a locked day opens nothing.
    await expect(page.getByRole('dialog')).toHaveCount(0)

    const swipe = async (dx: number) => {
      const box = (await card.boundingBox())!
      const x = box.x + box.width / 2, y = box.y + 30
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + dx / 2, y, { steps: 4 })
      await page.mouse.move(x + dx, y, { steps: 4 })
      await page.mouse.up()
    }
    await swipe(-110)
    await expect(card).toContainText('Dia 7 de 7')
    await swipe(-110)
    await expect(card).toContainText('Dia 7 de 7')
    await swipe(110)
    await expect(card).toContainText('Dia 6 de 7')
    await expect(page.getByRole('dialog')).toHaveCount(0)

    // A plain tap on the locked card still explains the wait.
    await map(page).getByRole('button', { name: 'Ver quando o dia 6 libera' }).click()
    await expect(page.getByRole('dialog', { name: 'Liberação do dia 6' })).toBeVisible()
  })
}

test('amplia por toque, teclado e botões sem exibir a travessia antes da conclusão', async ({ page, context }) => {
  await openMap(page, 3)
  await expect(pin(page, 4)).toHaveAttribute('data-state', 'open')
  await expect(map(page).getByTestId('pilgrimage-red-sea-crossing')).toHaveCount(0)
  const start = await cssTransform(page)
  await map(page).getByRole('button', { name: 'Aproximar mapa' }).click()
  await expect.poll(() => cssTransform(page)).not.toBe(start)

  await viewport(page).focus()
  const zoomed = await cssTransform(page)
  await page.keyboard.press('ArrowUp')
  await expect.poll(() => cssTransform(page)).not.toBe(zoomed)

  const client = await context.newCDPSession(page)
  const box = (await viewport(page).boundingBox())!
  const y = box.y + box.height * 0.4
  const position = (left: number, right: number) => [{ x: box.x + left, y, id: 1 }, { x: box.x + right, y, id: 2 }]
  const beforePinch = await cssTransform(page)
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: position(117, 220) })
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: position(85, 257) })
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(() => cssTransform(page)).not.toBe(beforePinch)
})

test('abre a mesma cena pelo mapa geral e pela região, com arte ampliada e fundo desfocado', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openMap(page, 2)
  const title = 'Acampamento de Abraão'
  const discovery = map(page).getByRole('button', { name: title })
  const dialog = page.getByRole('dialog', { name: title })

  await expect(discovery.locator('img')).toBeInViewport()
  await expect(discovery.getByText(title)).toBeHidden()
  await discovery.click()
  await expect(dialog.getByText('Gênesis 12:1–9')).toBeVisible()
  const layout = await dialog.evaluate((panel) => {
    const backdrop = panel.parentElement!
    const device = backdrop.getBoundingClientRect()
    const art = panel.querySelector('.pilgrimage-scene')!.getBoundingClientRect()
    return {
      heightFraction: art.height / device.height,
      centerOffset: Math.abs((art.left + art.right - device.left - device.right) / 2),
      blur: getComputedStyle(backdrop).backdropFilter,
    }
  })
  expect(layout.heightFraction).toBeGreaterThan(0.7)
  expect(layout.centerOffset).toBeLessThan(1)
  expect(layout.blur).toContain('blur')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  await map(page).getByRole('button', { name: 'Explorar região' }).click()
  await expect(map(page)).toHaveAttribute('data-level', 'region')
  await expect(discovery.getByText(title)).toBeInViewport()
  await expect(discovery.getByText('Gênesis 12:1–9')).toBeInViewport()
  await discovery.click()
  await expect(dialog.getByRole('img', { name: title })).toBeVisible()
})

test.describe('transições com movimento', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('sobrepõe a arte regional e restaura a câmera na transição inversa', async ({ page }) => {
    await openMap(page)
    await map(page).evaluate((element) => {
      const node = element as HTMLElement
      let overlays = 0
      new MutationObserver((mutations) => {
        for (const record of mutations) {
          for (const child of record.addedNodes) {
            if (child instanceof Element && child.matches('.pilgrimage-incoming')) overlays++
          }
        }
        node.dataset.observedOverlays = String(overlays)
      }).observe(node, { childList: true, subtree: true })
    })
    const prior = await cssTransform(page)
    await map(page).getByRole('button', { name: 'Explorar região' }).click()
    await expect(map(page)).toHaveAttribute('data-level', 'region')
    await map(page).getByRole('button', { name: 'Voltar ao mapa' }).click()
    await expect(map(page)).toHaveAttribute('data-level', 'world')
    await expect(map(page)).toHaveAttribute('data-observed-overlays', '2')
    await expect.poll(() => cssTransform(page)).toBe(prior)
  })
})

test('mantém o mapa-mestre aberto quando a arte da região falha', async ({ page }) => {
  await page.route(/(?:visao-do-todo-\d+|01_visao_do_todo)\.webp/, (route) => route.abort())
  await openMap(page)
  const prior = await cssTransform(page)
  await map(page).getByRole('button', { name: 'Explorar região' }).click()
  await expect(map(page).getByRole('status')).toContainText('Tente outra vez')
  await expect(map(page)).toHaveAttribute('data-level', 'world')
  await expect.poll(() => cssTransform(page)).toBe(prior)
})
