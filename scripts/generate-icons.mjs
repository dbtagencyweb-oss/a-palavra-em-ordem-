import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import sharp from 'sharp'

const DIR = 'public/icons'
const INK = '#222231'

function artwork(name) {
  const path = resolve('brand', name + '.svg')
  return readFileSync(path, 'utf8')
    .replace(/<!DOCTYPE[^>]*>/, '')
    .replace(/xlink:href="([^"#]+\.png)"/g, (_, reference) => {
      const image = readFileSync(resolve(dirname(path), reference.replaceAll('\\', '/')))
      return 'xlink:href="data:image/png;base64,' + image.toString('base64') + '"'
    })
}

mkdirSync(DIR, { recursive: true })
const horizontal = artwork('logo_h1-a-palavra-em-ordem')
const verticalDark = artwork('logo_v2-a-palavra-em-ordem')
const mark = artwork('icon2_fd_escuro-a-palavra-em-ordem')
const cleanIcon = artwork('icon1-a-palavra-em-ordem')

const logos = {
  'brand-horizontal': horizontal,
  'brand-horizontal-dark': artwork('logo-a-palavra-em-ordem_menu'),
  'brand-vertical': artwork('logo_v1-a-palavra-em-ordem'),
  'brand-vertical-dark': verticalDark,
  'brand-mark': mark,
  'brand-icon': cleanIcon,
}
for (const [name, svg] of Object.entries(logos)) writeFileSync(`${DIR}/${name}.svg`, svg)

const icons = [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['apple-touch-icon.png', 180],
  ['favicon-32.png', 32],
]
for (const [name, size] of icons) {
  await sharp(Buffer.from(cleanIcon), { density: 192 })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 }).toFile(`${DIR}/${name}`)
}
writeFileSync(`${DIR}/favicon.svg`, cleanIcon)

const emailLogo = await sharp(Buffer.from(verticalDark)).resize({ width: 222, height: 145, fit: 'inside' }).png().toBuffer()
const emailTile = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="222"><rect width="300" height="222" rx="24" fill="${INK}"/></svg>`)
await sharp(emailTile).composite([{ input: emailLogo, gravity: 'centre' }]).png().toFile(`${DIR}/logo-email.png`)
