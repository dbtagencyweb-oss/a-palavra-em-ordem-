// Draws a verse as a 1080×1350 picture in the brand's look (midnight, copper, the open-page curve)
// for sharing. Plain canvas: no extra library. The text is the Bíblia Livre (open licence).

const W = 1080
const H = 1350
// The bottom edge of the nav and the Home map: the logo's open page (base-bottom-bar.svg, 493.22×89.4).
const PAGE = 'M0 0C15.83 59.34 173.8 40.98 228.58 70.31C238.05 75.38 243.5 80.22 245.6 88.61C245.71 89.08 246.12 89.4 246.61 89.4C247.1 89.4 247.51 89.08 247.62 88.61C249.72 80.22 255.17 75.38 264.64 70.31C319.42 40.98 477.39 59.34 493.22 0V89.4H0Z'

function cssFont(name: string, fallback: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = src
  })
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > width && line) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

export async function renderVerseCard({ text, label }: { text: string; label: string }): Promise<Blob> {
  const serif = cssFont('--font-literary', 'Georgia, serif')
  const sans = cssFont('--font-interface', 'system-ui, sans-serif')
  await Promise.all([document.fonts.load(`600 60px ${serif}`), document.fonts.load(`800 30px ${sans}`)]).catch(() => undefined)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')

  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#2a3046')
  sky.addColorStop(1, '#151927')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W * 0.2, 0, 0, W * 0.2, 0, W * 0.9)
  glow.addColorStop(0, 'rgba(214,165,143,0.28)')
  glow.addColorStop(1, 'rgba(214,165,143,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  // The open page rises from the bottom, in copper.
  ctx.save()
  ctx.translate(0, H - 262)
  ctx.scale(W / 493.22, 196 / 89.4)
  const page = new Path2D(PAGE)
  const copper = ctx.createLinearGradient(0, 0, 0, 89.4)
  copper.addColorStop(0, '#c48d72')
  copper.addColorStop(1, '#8e5a46')
  ctx.fillStyle = copper
  ctx.fill(page)
  ctx.fillRect(0, 89, 493.22, 40)
  ctx.restore()

  const logo = await loadImage('/media/ui/logo-cobre-160.png').catch(() => null)
  if (logo) ctx.drawImage(logo, W / 2 - 58, 92, 116, 114)

  // The verse: as large as fits, centered.
  let size = 64
  let lines: string[] = []
  for (; size >= 34; size -= 2) {
    ctx.font = `500 ${size}px ${serif}`
    lines = wrap(ctx, text, 860)
    if (lines.length * size * 1.36 <= 700) break
  }
  const leading = size * 1.36
  const blockTop = 300 + (700 - lines.length * leading) / 2
  ctx.fillStyle = '#d6a58f'
  ctx.font = `700 150px ${serif}`
  ctx.textAlign = 'center'
  ctx.fillText('“', W / 2, blockTop + 20)
  ctx.fillStyle = '#fff3ea'
  ctx.font = `500 ${size}px ${serif}`
  ctx.textBaseline = 'top'
  lines.forEach((line, index) => ctx.fillText(line, W / 2, blockTop + 40 + index * leading))

  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#d6a58f'
  ctx.font = `800 34px ${sans}`
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '6px'
  ctx.fillText(label.toUpperCase(), W / 2, Math.min(blockTop + 40 + lines.length * leading + 70, 1030))
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px'

  ctx.fillStyle = '#fff1e6'
  ctx.font = `700 26px ${sans}`
  ctx.fillText('A Palavra em Ordem · Bíblia Livre', W / 2, H - 24)

  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Empty image')), 'image/png'))
}

/** Shares the picture where the device can, otherwise downloads it. */
export async function shareVerseCard(verse: { text: string; label: string }) {
  const blob = await renderVerseCard(verse)
  const file = new File([blob], `${verse.label.replace(/[^\p{L}\d]+/gu, '-').toLowerCase()}.png`, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: verse.label })
      return 'shared'
    } catch {
      return 'cancelled'
    }
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return 'downloaded'
}
