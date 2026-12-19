import { expect, test, type Page } from '@playwright/test'

// Runs on the local simulator (no Supabase): the same rules the database enforces
// (supabase/functions/_shared/logic-invites.ts and supabase/tests/sower_invites.test.sql).
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const cloud = await page.evaluate(async () => (await import('/src/lib/supabase.ts' as string)).cloudEnabled)
  test.skip(cloud, 'needs the app without VITE_SUPABASE_URL (simulator)')
  await page.evaluate(() => localStorage.setItem('pao:pwa-install-prompt-seen', '1'))
})

/** Opens the app as someone who has already begun. */
async function begin(page: Page, email: string | null, completed: Record<number, string> = {}) {
  await page.evaluate(([who, done]) => {
    if (who) localStorage.setItem('pao:dev-account', who as string)
    const key = who && who !== 'voce@exemplo.dev' ? `pao:progress:v1:${who}` : 'pao:progress:v1'
    const saved = JSON.parse(localStorage.getItem(key) ?? '{"version":1}')
    localStorage.setItem(key, JSON.stringify({ ...saved, started: true, introSeen: true, completedDays: { ...saved.completedDays, ...(done as object) } }))
  }, [email, completed] as const)
  await page.goto('/')
  await expect(page.locator('.app-header')).toBeVisible()
}
async function dev(page: Page, ...buttons: string[]) {
  await page.getByRole('button', { name: 'Abrir painel de dev' }).click()
  for (const name of buttons) await page.getByRole('button', { name, exact: true }).click()
}
async function openAccount(page: Page) {
  await page.getByRole('button', { name: 'Perfil', exact: true }).first().click()
  await page.getByRole('tab', { name: 'Conta' }).click()
}
async function buySeat(page: Page) {
  await begin(page, 'voce@exemplo.dev')
  await dev(page, 'Simular pagamento', 'Compra: Acesso Semeador', 'Fechar painel de dev')
  await openAccount(page)
  await expect(page.getByTestId('seus-convites')).toBeVisible()
  return page.getByTestId('seus-convites').locator('li[data-codigo]').evaluateAll((items) => items.map((item) => item.getAttribute('data-codigo')!))
}
async function acceptAs(page: Page, code: string, email: string) {
  await page.evaluate(() => localStorage.removeItem('pao:dev-account'))
  await page.goto(`/convite/${code}`)
  await page.getByRole('button', { name: 'Aceitar meu presente' }).click()
  await page.getByPlaceholder('seu@email.com').fill(email)
  await page.getByRole('button', { name: 'Receber meu link de acesso' }).click()
  await page.waitForLoadState()
}

test('compra, 3 convites, aceite, 30 dias e volta ao gratuito com o progresso salvo', async ({ page }) => {
  // The purchase gives 3 invites, and buying again gives none.
  const codes = await buySeat(page)
  expect(codes).toHaveLength(3)
  const section = page.getByTestId('seus-convites')
  await expect(section.getByRole('heading', { name: 'Leve a Palavra adiante.' })).toBeVisible()
  await expect(section).toContainText('Você tem 3 convites.')

  // Sending: WhatsApp opens with the message ready, and the invite shows as sent.
  await page.evaluate(() => { window.open = (url) => { (window as unknown as { opened: string }).opened = String(url); return null } })
  await section.getByRole('button', { name: 'Convidar: Convite 1' }).click()
  await section.getByRole('button', { name: 'WhatsApp' }).click()
  const message = await page.evaluate(() => new URL((window as unknown as { opened: string }).opened).searchParams.get('text'))
  expect(message).toBe(`Marta te convidou para 30 dias da jornada completa do A Palavra em Ordem: a Bíblia inteira em ordem, 5 minutos por dia. Seu convite: ${new URL(page.url()).origin}/convite/${codes[0]}`)
  await expect(section.locator(`[data-codigo="${codes[0]}"]`)).toHaveAttribute('data-status', 'enviado')
  await expect(section).toContainText('Você tem 2 convites.')

  // The guest: who gave it, what they will see, accept, sign in, Day 1.
  await page.evaluate(() => localStorage.removeItem('pao:dev-account'))
  await page.goto(`/convite/${codes[0]}`)
  await expect(page.getByRole('heading', { name: 'Marta te deu um presente: 30 dias da jornada completa.' })).toBeVisible()
  await expect(page.getByTestId('convite-privacidade')).toContainText('apenas seu primeiro nome e se a sua lâmpada está acesa hoje')
  await acceptAs(page, codes[0], 'ana@exemplo.dev')
  await expect(page.getByRole('heading', { name: 'Seu presente está aberto.' })).toBeVisible()
  await page.getByRole('button', { name: 'Começar o Dia 1' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('.map-lesson-content')).toBeVisible()

  // Guest Home, plan, 3 lessons of the Mapa on the same day, and the exclusives closed.
  await page.goto('/')
  await expect(page.getByTestId('presente')).toContainText('Presente de Marta: faltam 30 dias da jornada completa.')
  await dev(page)
  for (const day of [1, 2, 3]) {
    await page.getByRole('button', { name: 'Concluir o dia liberado' }).click()
    await expect(page.getByText(`Próximo: Dia ${day + 1} ${day < 3 ? '(liberado)' : '(amanhã)'}`)).toBeVisible()
  }
  await page.getByRole('button', { name: 'Fechar painel de dev' }).click()
  await openAccount(page)
  await expect(page.getByTestId('meu-plano')).toHaveAttribute('data-plano', 'convidado')
  await expect(page.getByTestId('meu-plano')).toContainText('Presente de 30 dias')
  await expect(page.getByTestId('seus-convites')).toHaveCount(0)
  await page.locator('[data-tab="menu"]').click()
  await page.getByRole('button', { name: 'Louvores' }).click()
  await expect(page.getByTestId('louvores-bloqueado')).toContainText('Exclusiva para Semeadores')

  // What the Semeador sees: first name and today's lamp.
  await begin(page, 'voce@exemplo.dev')
  await openAccount(page)
  await expect(page.getByTestId('sementes')).toContainText('Ana · lâmpada acesa hoje')
  await expect(page.getByTestId('sementes')).not.toContainText(/exemplo\.dev|Dia \d|\d de 7/)
  await page.locator('[data-tab="menu"]').click()
  await page.getByRole('button', { name: 'Louvores' }).click()
  await expect(page.getByRole('tab', { name: 'Faixas' })).toBeVisible()

  // 27 days later: the notice with a way to continue. 30 days: free plan, progress kept.
  await page.evaluate(() => localStorage.setItem('pao:dev-day-offset', '27'))
  await begin(page, 'ana@exemplo.dev')
  await expect(page.getByTestId('presente')).toHaveAttribute('data-estado', 'acabando')
  await expect(page.getByTestId('presente')).toContainText('faltam 3 dias')
  await page.evaluate(() => localStorage.setItem('pao:dev-day-offset', '31'))
  await begin(page, 'ana@exemplo.dev')
  await expect(page.getByTestId('presente')).toContainText('Seu presente terminou. Seu progresso continua salvo.')
  await expect(page.getByTestId('trilha-2')).toHaveAttribute('data-locked', 'true')
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('pao:progress:v1:ana@exemplo.dev')!).completedDays))).toEqual(['1', '2', '3'])
  await page.getByRole('button', { name: 'Continuar no plano gratuito' }).click()
  await expect(page.getByTestId('presente')).toHaveCount(0)
  await openAccount(page)
  await expect(page.getByTestId('meu-plano')).toHaveAttribute('data-plano', 'gratuito')
  await page.getByRole('tab', { name: 'Jornada' }).click()
  await expect(page.getByText('3 de 7')).toBeVisible()

  // Buying continues from the same point, and the old lamp and lessons are still there.
  await dev(page, 'Simular pagamento', 'Compra: Acesso Semeador', 'Fechar painel de dev')
  await page.getByRole('tab', { name: 'Conta' }).click()
  await expect(page.getByTestId('meu-plano')).toHaveAttribute('data-plano', 'fundador')
  await expect(page.getByTestId('seus-convites').locator('li[data-codigo]')).toHaveCount(3)
})

test('recusas: convite reutilizado, e-mail que já recebeu, que já pagou, expirado, próprio e inexistente', async ({ page }) => {
  const codes = await buySeat(page)
  const refused = page.getByTestId('convite-recusado')
  await acceptAs(page, codes[0], 'ana@exemplo.dev')
  await expect(page.getByTestId('convite-aceito')).toBeVisible()

  // The link again: the same person just continues; anyone else is told it was used.
  await page.goto(`/convite/${codes[0]}`)
  await expect(page.getByTestId('convite-aceito')).toBeVisible()
  await page.evaluate(() => localStorage.setItem('pao:dev-account', 'bia@exemplo.dev'))
  await page.goto(`/convite/${codes[0]}`)
  await expect(refused).toHaveAttribute('data-motivo', 'usado')
  await refused.getByRole('button', { name: 'Começar grátis' }).click()
  await expect(page).toHaveURL(/\/$/)

  // Already had a gift.
  await acceptAs(page, codes[1], 'ana@exemplo.dev')
  await expect(refused).toContainText('Este e-mail já recebeu um convite. Você pode continuar pelo plano gratuito ou conhecer o Acesso Semeador.')

  // Already paid, even if refunded later.
  await begin(page, 'carlos@exemplo.dev')
  await dev(page, 'Simular pagamento', 'Compra: Acesso Semeador', 'Reembolso do Semeador')
  await acceptAs(page, codes[1], 'carlos@exemplo.dev')
  await expect(refused).toHaveAttribute('data-motivo', 'ja_teve')

  // Their own, unknown, and past the 60 days.
  await page.evaluate(() => localStorage.setItem('pao:dev-account', 'voce@exemplo.dev'))
  await page.goto(`/convite/${codes[1]}`)
  await page.getByRole('button', { name: 'Aceitar meu presente' }).click()
  await expect(refused).toHaveAttribute('data-motivo', 'proprio')
  await page.goto('/convite/zzzzzzzz')
  await expect(refused).toHaveAttribute('data-motivo', 'inexistente')
  await page.evaluate(() => localStorage.setItem('pao:dev-day-offset', '60'))
  await page.goto(`/convite/${codes[1]}`)
  await expect(refused).toHaveAttribute('data-motivo', 'expirado')
  await begin(page, 'voce@exemplo.dev')
  await openAccount(page)
  await expect(page.getByTestId('seus-convites').locator('[data-status="expirado"]')).toHaveCount(2)
  await expect(page.getByTestId('seus-convites')).toContainText('Seus 3 convites já foram usados.')
})
