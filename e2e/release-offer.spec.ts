import { expect, test } from '@playwright/test'
import oferta from '../content/oferta.json' with { type: 'json' }

test('apresenta a oferta Semeador no celular sem abrir checkout indisponível', async ({ page }) => {
  await page.goto('/lp/?vendidos=0&checkoutPreview=0#oferta')
  const offer = page.locator('#oferta')
  await expect(offer).toHaveAttribute('data-oferta', 'fundador')
  await expect(offer.getByRole('heading', { name: 'Seja um dos 500 Semeadores.' })).toBeVisible()
  await expect(offer.locator('.premium-offer-price')).toContainText(String(oferta.fundadorPreco))
  await expect(offer.getByText(/Equivale a R\$ 8,08 por mês/)).toBeVisible()
  await expect(offer.getByText(`R$ ${oferta.precoApos}/ano`)).toBeVisible()
  for (const item of oferta.bloco.exclusivos) await expect(offer.getByText(item)).toBeVisible()
  await expect(offer.getByRole('button', { name: 'Checkout em preparação' })).toBeDisabled()
  await expect(offer.locator('a[href*="hotmart"]')).toHaveCount(0)
  await expect(offer.getByText('0 de 500 vagas de Semeador preenchidas')).toBeVisible()
})

test('o contador de vagas some quando o número não carrega', async ({ page }) => {
  await page.route('**/rpc/fundadores_vendidos', (route) => route.abort())
  await page.goto('/lp/#oferta')
  await expect(page.locator('#oferta').getByRole('heading', { name: 'Seja um dos 500 Semeadores.' })).toBeVisible()
  await expect(page.getByTestId('contador-semeador')).toHaveCount(0)
})

test('a prévia aponta para a oferta Semeador validada e preserva a campanha', async ({ page }) => {
  await page.context().route('https://pay.hotmart.com/**', (route) => route.fulfill({ body: 'Checkout de teste' }))
  await page.context().route('**/*.supabase.co/**', (route) => route.abort())
  await page.goto('/lp/?vendidos=0&utm_source=lancamento&utm_medium=paid_social&utm_campaign=teste&utm_content=criativo01&utm_term=video&fbclid=ads-id&xcod=unknown#oferta')
  const buy = page.locator('#oferta').getByRole('link', { name: oferta.bloco.botao.replace('{preco}', `R$ ${oferta.fundadorPreco}`) })
  await expect(buy).not.toHaveAttribute('href', /utm_campaign=teste/)
  await page.getByText('Privacidade e preferências de anúncios', {exact: true}).click()
  await page.getByRole('button',{name:'Permitir medição comercial'}).click()
  await page.reload()
  await expect(buy).toHaveAttribute('href', /utm_campaign=teste/)
  await expect(buy).not.toHaveAttribute('href', /[?&](fbclid|xcod)=/)
  await page.goto('/lp/?vendidos=0#oferta')
  await buy.click()
  await expect(page).toHaveURL(/^https:\/\/pay\.hotmart\.com\//)
  const url = new URL(page.url())
  const expected = new URL(oferta.checkoutFundadorV1Url)
  expect(url.origin + url.pathname).toBe(expected.origin + expected.pathname)
  expect(url.searchParams.get('off')).toBe(expected.searchParams.get('off'))
  expect(url.searchParams.get('src')).toBe('lancamento')
  expect(url.searchParams.get('utm_medium')).toBe('paid_social')
  expect(url.searchParams.get('utm_campaign')).toBe('teste')
  expect(url.searchParams.get('utm_content')).toBe('criativo01')
  expect(url.searchParams.get('utm_term')).toBe('video')
  expect(url.searchParams.has('fbclid')).toBe(false)
  expect(url.searchParams.has('xcod')).toBe(false)
  expect(url.searchParams.get('sck')).toMatch(/^g[0-9a-f]{28}$/)
})

test('o botão do app abre a mesma oferta e identifica a origem na Jornada', async ({ page, context }) => {
  await context.route('https://pay.hotmart.com/**', (route) => route.fulfill({ body: 'Checkout de teste' }))
  await context.route('**/*.supabase.co/**', (route) => route.abort())
  await page.addInitScript(() => {
    if (location.hostname !== '127.0.0.1' && location.hostname !== 'localhost') return
    document.cookie = 'pao_growth=1234567890abcdef1234567890abcdef; Path=/'
    localStorage.setItem('pao:progress:v1', JSON.stringify({version:1,started:true,introSeen:true,completedDays:{}}))
  })
  await page.goto('/?vendidos=0&checkoutPreview=1&utm_source=instagram&utm_campaign=lancamento')
  await expect(page.getByTestId('splash')).toBeHidden()
  const opened = context.waitForEvent('page')
  await page.getByRole('button', { name: 'Disponível no Acesso Semeador' }).click()
  const checkout = await opened
  await expect(checkout).toHaveURL(/^https:\/\/pay\.hotmart\.com\//)

  const url = new URL(checkout.url())
  const expected = new URL(oferta.checkoutFundadorV1Url)
  expect(url.origin + url.pathname).toBe(expected.origin + expected.pathname)
  expect(url.searchParams.get('off')).toBe(expected.searchParams.get('off'))
  expect(url.searchParams.get('sck')).toMatch(/^g[0-9a-f]{28}$/)
  expect(url.searchParams.get('src')).toBe('instagram')
  expect(url.searchParams.get('utm_source')).toBe('instagram')
  expect(url.searchParams.get('utm_campaign')).toBe('lancamento')
})

test('depois do limite, a oferta anual apresenta os benefícios do plano regular', async ({ page }) => {
  await page.goto(`/lp/?vendidos=${oferta.fundadorLimite}&checkoutPreview=0#oferta`)
  const offer = page.locator('#oferta')
  await expect(offer).toHaveAttribute('data-oferta', 'anual')
  await expect(offer.locator('.premium-offer-price')).toContainText(String(oferta.precoApos))
  await expect(offer.getByText('Mapas imersivos e exploração regional', { exact: true })).toBeVisible()
  await expect(offer.getByText(oferta.bloco.exclusivos[0])).toHaveCount(0)
  await expect(page.getByTestId('contador-semeador')).toHaveCount(0)
  await expect(offer.locator('a[href*="hotmart"]')).toHaveCount(0)
})

test('medição consentida atravessa os domínios e a revogação interrompe a captura', async ({ page, context, baseURL }) => {
  const landing = 'https://apalavraemordem.com.br'
  const app = 'https://app.apalavraemordem.com.br'
  const captured: {p_kind:string;p_visitor:string;p_tags:Record<string,string>;p_checkout:string|null}[] = []
  await context.routeWebSocket('**/*',socket=>socket.close())
  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname.endsWith('/rpc/growth_capture')) {
      if (request.method()==='POST') captured.push(request.postDataJSON())
      return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST, OPTIONS'}})
    }
    if (['image','media','font'].includes(request.resourceType()) || ![landing,app].includes(url.origin)) return route.abort()
    const response = await route.fetch({url:new URL(url.pathname+url.search,baseURL).href})
    return route.fulfill({response})
  })
  await page.goto(landing + '/lp/?utm_source=homologacao&utm_medium=test&utm_campaign=apeo_growth_validation&utm_content=criativo_teste_001')
  const preferences = page.getByText('Privacidade e preferências de anúncios',{exact:true})
  await preferences.click()
  await page.getByRole('button',{name:'Recusar medição comercial'}).click()
  expect(captured).toHaveLength(0)
  await page.getByRole('button',{name:'Permitir medição comercial'}).click()
  await expect.poll(()=>captured.filter(e=>e.p_kind==='landing_view').length).toBe(1)
  expect(captured[0].p_tags).toEqual({utm_source:'homologacao',utm_medium:'test',utm_campaign:'apeo_growth_validation',utm_content:'criativo_teste_001'})
  await page.goto(app + '/?utm_source=youtube&utm_campaign=segunda')
  await expect.poll(()=>captured.filter(e=>e.p_kind==='touch').length).toBe(1)
  expect(captured[0].p_visitor).toBe(captured[1].p_visitor)
  expect(captured[1].p_tags.utm_source).toBe('youtube')
  await page.goto(landing + '/lp/')
  await preferences.click()
  await page.getByRole('button',{name:'Recusar medição comercial'}).click()
  const previous= captured.length
  await page.goto(app + '/?utm_source=whatsapp')
  await page.waitForLoadState('load')
  expect(captured).toHaveLength(previous)
})
