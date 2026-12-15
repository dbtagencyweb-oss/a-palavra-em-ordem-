import { expect, test, type Page } from '@playwright/test'

async function simulateNativeInstallPrompt(page: Page) {
  await page.evaluate(() => {
    const installEvent = new Event('beforeinstallprompt', { cancelable: true })
    Object.assign(installEvent, {
      prompt: async () => { document.body.dataset.pwaPrompt = 'called' },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    })
    window.dispatchEvent(installEvent)
  })
}

test.beforeEach(async ({ page }) => {
  await page.route('**/*.supabase.co/**', (route) => route.abort())
  await page.addInitScript(() => {
    if (!localStorage.getItem('pao:progress:v1')) {
      localStorage.setItem('pao:progress:v1', JSON.stringify({ version: 1, started: true, introSeen: true }))
    }
  })
})

test('shows the iPhone install guide once and keeps it available from the profile', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'vendor', { value: 'Apple Computer, Inc.' }))
  const invite = page.getByRole('dialog', { name: 'Instale A Palavra em Ordem' })
  await page.goto('/')
  await expect(invite.locator('img')).toHaveAttribute('src', '/icons/brand-icon.svg')
  await invite.getByRole('button', { name: 'Ver como instalar' }).click()
  const guide = page.getByRole('dialog', { name: 'Adicione à tela inicial' })
  await expect(guide.getByText('Adicionar à Tela de Início', { exact: true })).toBeVisible()
  await guide.getByRole('button', { name: 'Entendi' }).click()

  await page.reload()
  await expect(page.getByTestId('splash')).toBeHidden()
  await expect(invite).toHaveCount(0)
  await page.getByRole('button', { name: 'Perfil', exact: true }).click()
  await page.getByRole('tab', { name: 'Conta', exact: true }).click()
  await page.getByRole('button', { name: /Instalar o app/ }).click()
  await expect(invite).toBeVisible()
})

test('calls the native install prompt from the opening card', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('splash')).toBeHidden()
  await simulateNativeInstallPrompt(page)
  const invite = page.getByRole('dialog', { name: 'Instale A Palavra em Ordem' })
  await invite.getByRole('button', { name: 'Instalar o app' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-pwa-prompt', 'called')
  await expect(invite).toHaveCount(0)
})

test('installs directly from the account card when the browser offers installation', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('splash')).toBeHidden()
  await page.getByRole('button', { name: 'Perfil', exact: true }).click()
  await page.getByRole('tab', { name: 'Conta', exact: true }).click()
  await simulateNativeInstallPrompt(page)
  await page.getByRole('button', { name: /Instalar o app/ }).click()
  await expect(page.locator('body')).toHaveAttribute('data-pwa-prompt', 'called')
  await expect(page.getByRole('dialog', { name: 'Instale A Palavra em Ordem' })).toHaveCount(0)
})

test('keeps install instructions in the account when there is no native prompt', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { value: 'Desktop browser' }))
  await page.goto('/')
  await expect(page.getByTestId('splash')).toBeHidden()
  await page.getByRole('button', { name: 'Perfil', exact: true }).click()
  await page.getByRole('tab', { name: 'Conta', exact: true }).click()
  await page.getByRole('button', { name: /Instalar o app/ }).click()
  await expect(page.getByRole('dialog', { name: 'Instale A Palavra em Ordem' }).getByText('Abra o menu do navegador', { exact: false })).toBeVisible()
})

test('does not offer installation in standalone mode', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'vendor', { value: 'Apple Computer, Inc.' })
    Object.defineProperty(navigator, 'standalone', { value: true })
  })
  await page.goto('/')
  await expect(page.getByTestId('splash')).toBeHidden()
  await page.getByRole('button', { name: 'Perfil', exact: true }).click()
  await page.getByRole('tab', { name: 'Conta', exact: true }).click()
  await expect(page.getByRole('button', { name: /Instalar o app/ })).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: 'Instale A Palavra em Ordem' })).toHaveCount(0)
})
