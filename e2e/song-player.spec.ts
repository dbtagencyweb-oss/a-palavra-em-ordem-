import { expect, test, type Page } from '@playwright/test'

// The songs are not in the repository (private/ is ignored): a silent recording and made-up lyrics stand in for them.
const SECONDS = 60, RATE = 8000
function silence() {
  const size = SECONDS * RATE
  const wav = Buffer.alloc(44 + size, 128)
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + size, 4); wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34)
  wav.write('data', 36); wav.writeUInt32LE(size, 40)
  return wav
}
const song = silence()
const lyrics = {
  linhas: [{ t: 0, texto: '' }, ...Array.from({ length: 20 }, (_, i) => ({ t: 10 + i * 2, texto: `Linha de teste ${i + 1}` }))],
  onda: { grave: '5'.repeat(SECONDS * 10), voz: '9'.repeat(SECONDS * 10) },
}

async function play(page: Page, title: string) {
  await page.route('**/*.supabase.co/**', (route) => route.abort())
  await page.route('**/__louvores/**', (route) => {
    if (route.request().url().includes('.letra.json')) return route.fulfill({ json: lyrics })
    const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? 'bytes=0-')!
    const start = Number(range[1]), end = range[2] ? Number(range[2]) : song.length - 1
    return route.fulfill({
      status: 206, body: song.subarray(start, end + 1),
      headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${song.length}` },
    })
  })
  await page.addInitScript(() => {
    localStorage.setItem('pao:progress:v1', JSON.stringify({ version: 1, started: true, introSeen: true }))
    localStorage.setItem('pao:dev-liberar-tudo', '1')
  })
  await page.goto('/')
  await page.getByTestId('barra-inferior').getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('dialog', { name: 'Menu' }).getByRole('button', { name: /Louvores/ }).click()
  await page.getByRole('tab', { name: 'Faixas' }).click()
  await page.getByRole('button', { name: `Tocar ${title}` }).click()
  await expect(page.getByRole('region', { name: 'Louvor tocando' }).getByRole('button', { name: 'Pausar' })).toBeVisible()
  await page.getByRole('button', { name: /Abrir o player/ }).click()
  return page.getByRole('dialog', { name: title })
}

for (const size of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
  test(`the lyrics follow the song and take it to a line (${size.width} px)`, async ({ page }) => {
    await page.setViewportSize(size)
    const player = await play(page, 'Enquanto há tempo')
    await player.getByRole('slider', { name: 'Posição na canção' }).fill('30')
    await player.getByRole('button', { name: 'Letra', exact: true }).click()

    // The line being sung is lit and inside the box.
    const now = player.locator('[aria-current="true"]')
    const box = player.getByRole('group', { name: 'Letra da canção' })
    const frame = await box.elementHandle()
    const placed = () => now.evaluate((line, outer) => {
      const a = line.getBoundingClientRect(), b = outer!.getBoundingClientRect()
      return a.top >= b.top && a.bottom <= b.bottom
    }, frame)
    await expect(now).toHaveText(/Linha de teste 1[1-9]/)
    await expect.poll(placed).toBe(true)

    // Tapping a line takes the song there.
    await player.getByRole('button', { name: 'Linha de teste 15', exact: true }).click()
    await expect(now).toHaveText(/Linha de teste 1[56]/)
    await expect.poll(placed).toBe(true)

    // Reading ahead by hand stops the following until asked again.
    await box.hover()
    await page.mouse.wheel(0, -900)
    await player.getByRole('button', { name: 'Acompanhar a canção' }).click()
    await expect.poll(placed).toBe(true)

    await player.getByRole('button', { name: 'Pausar' }).click()
    await expect(player.getByRole('button', { name: 'Tocar', exact: true })).toBeVisible()
  })
}
