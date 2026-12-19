import { expect, test, type Page } from '@playwright/test'

async function openReference(page: Page, reference: string) {
  await page.getByTestId('barra-inferior').getByRole('button', { name: 'Buscar na Bíblia' }).click()
  await page.getByLabel('Livro ou palavra', { exact: true }).fill(reference)
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  return page.getByRole('region', { name: 'Texto do capítulo' })
}

test.use({ reducedMotion: 'reduce' })

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.route('**/*.supabase.co/**', (route) => route.abort())
  await page.addInitScript(() => {
    localStorage.setItem('pao:leitor:original', '1')
    if (!localStorage.getItem('pao:progress:v1')) {
      localStorage.setItem('pao:progress:v1', JSON.stringify({ version: 1, started: true, introSeen: true }))
    }
  })
  await page.goto('/')
  await expect(page.getByTestId('splash')).toBeHidden()
})

test('consulta grego e hebraico e salva os quatro destaques com notas no Diário', async ({ page }) => {
  const text = await openReference(page, 'João 1:1')
  await text.getByRole('button', { name: 'Ver Palavra no original' }).first().click()
  const word = page.getByRole('dialog', { name: 'Palavra no original: Palavra' })
  await expect(word.getByText('λόγος', { exact: true })).toBeVisible()
  await expect(word.getByText(/G3056/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(word).toBeHidden()
  await text.getByRole('button', { name: 'Destacar versículo 1' }).click()
  const tools = page.getByRole('dialog', { name: 'Destaque e nota de João 1:1' })
  for (const color of ['Amarelo', 'Verde', 'Rosa', 'Azul']) {
    const button = tools.getByRole('button', { name: new RegExp(`^${color} · `) })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
  }
  await tools.getByRole('button', { name: 'Anotar' }).click()
  await tools.getByLabel('Nota no Diário').fill('Quero reler este versículo amanhã.')
  await tools.getByRole('button', { name: 'Salvar nota' }).click()
  await expect(text.locator('[data-verse-color="azul"]')).toHaveCount(1)
  const markedAt = await page.evaluate(() => JSON.parse(localStorage.getItem('pao:progress:v1')!).verseMarks['jo:1:1'].color.updatedAt as string)
  await page.getByRole('button', { name: 'Marcar capítulo', exact: true }).click()
  await page.getByRole('button', { name: 'Fechar leitor' }).click()

  const genesis = await openReference(page, 'Gênesis 1:1')
  await genesis.getByRole('button', { name: 'Ver criou no original' }).click()
  const hebrew = page.getByRole('dialog', { name: 'Palavra no original: criou' })
  await expect(hebrew.locator('[lang="he"]')).toHaveText('בָּרָא')
  await page.keyboard.press('Escape')
  await genesis.getByRole('button', { name: 'Destacar versículo 1' }).click()
  const genesisTools = page.getByRole('dialog', { name: 'Destaque e nota de Gênesis 1:1' })
  await genesisTools.getByRole('button', { name: 'Rosa · Orar' }).click()
  await genesisTools.getByRole('button', { name: 'Anotar' }).click()
  await genesisTools.getByLabel('Nota no Diário').fill('Levar à oração hoje.')
  await genesisTools.getByRole('button', { name: 'Salvar nota' }).click()

  await page.reload()
  await expect(page.getByTestId('splash')).toBeHidden()
  await page.getByTestId('barra-inferior').getByRole('button', { name: 'Diário' }).click()
  await page.getByRole('tab', { name: 'Destaques' }).click()
  const diary = page.getByRole('tabpanel', { name: 'Destaques e notas da Bíblia' })
  const filter = diary.getByRole('group', { name: 'Filtrar por cor' })
  const layout = await filter.evaluate((element) => ({
    height: element.getBoundingClientRect().height,
    rows: new Set([...element.querySelectorAll('button')].map((button) => button.getBoundingClientRect().top)).size,
    colorEdge: element.getBoundingClientRect().right - element.querySelector('button:last-child')!.getBoundingClientRect().right,
  }))
  expect(layout.rows).toBe(1)
  expect(layout.height).toBeLessThanOrEqual(80)
  await filter.getByRole('button', { name: 'Verde · Praticar' }).click()
  await expect(diary.getByText('Nenhum versículo marcado com esta cor.')).toBeVisible()
  const pink = filter.getByRole('button', { name: 'Rosa · Orar' })
  await pink.click()
  await expect(pink).toContainText('Orar')
  await expect(diary.getByText('Levar à oração hoje.')).toBeVisible()
  await expect(diary.getByText('Quero reler este versículo amanhã.')).toBeHidden()
  const blue = filter.getByRole('button', { name: 'Azul · Estudar' })
  await blue.click()
  await expect(blue).toHaveAttribute('aria-pressed', 'true')
  await expect(filter.getByText('Estudar', { exact: true })).toBeVisible()
  await expect(blue).toContainText('Estudar')
  await expect(diary.getByRole('article').getByText('Estudar', { exact: true })).toBeVisible()
  await expect(diary.getByRole('article').getByText(/Azul/)).toBeHidden()
  expect(layout.colorEdge).toBeLessThanOrEqual(9)
  await expect(diary.getByText('Quero reler este versículo amanhã.')).toBeVisible()
  await expect(diary.getByText('Levar à oração hoje.')).toBeHidden()
  await expect(diary.locator('time')).toHaveAttribute('datetime', markedAt)
  await diary.getByRole('button', { name: 'Ler versículo' }).click()
  await expect(page.getByRole('region', { name: 'Texto do capítulo' }).locator('[data-verse-color="azul"]')).toHaveCount(1)
  await page.getByRole('button', { name: 'Voltar ao Diário' }).click()

  await diary.getByRole('button', { name: 'Editar nota' }).click()
  await tools.getByRole('button', { name: 'Remover destaque' }).click()
  await tools.getByLabel('Nota no Diário').fill('Nota editada.')
  await tools.getByRole('button', { name: 'Salvar nota' }).click()
  await filter.getByRole('button', { name: 'Todas' }).click()
  await expect(filter.getByRole('button', { name: 'Todas' })).toHaveAttribute('aria-pressed', 'true')
  await expect(diary.getByText('Nota editada.')).toBeVisible()
  await expect(diary.getByText(/Anotado em/)).toBeVisible()
  await expect(diary.getByRole('article').getByText('Estudar', { exact: true })).toBeHidden()

  await page.getByTestId('barra-inferior').getByRole('button', { name: 'Jornada', exact: true }).click()
  await page.getByRole('button', { name: 'Perfil', exact: true }).click()
  await page.getByRole('tab', { name: 'Salvos', exact: true }).click()
  await expect(page.getByText('Nota editada.', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Última leitura' })).toBeVisible()
  await page.getByText('Marcadores (1)', { exact: true }).click()
  await expect(page.getByRole('region', { name: 'Leituras salvas' }).getByRole('button', { name: 'João 1', exact: true }).last()).toBeVisible()
})

test('abre a consulta do original em capítulos fora da seleção inicial', async ({ page }) => {
  const ester = await openReference(page, 'Ester 1:2')
  await ester.getByRole('button', { name: 'Ver trono no original' }).click()
  const hebrew = page.getByRole('dialog', { name: 'Palavra no original: trono' })
  await expect(hebrew.locator('[lang="he"]')).toBeVisible()
  await expect(hebrew.getByText(/H3678/)).toBeVisible()
  await expect(hebrew.getByText(/Vínculo automático/)).toBeVisible()
  await hebrew.getByRole('button', { name: 'Fechar original' }).click()
  await page.getByRole('button', { name: 'Fechar leitor' }).click()

  const apocalypse = await openReference(page, 'Apocalipse 21:4')
  await apocalypse.getByRole('button', { name: 'Ver morte no original' }).click()
  const greek = page.getByRole('dialog', { name: 'Palavra no original: morte' })
  await expect(greek.locator('[lang="grc"]')).toHaveText('θάνατος')
  await expect(greek.getByText(/G2288/)).toBeVisible()
})
