import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'

const source = process.argv[2] ?? 'public/persons'
const destination = 'public/media/personagens'
const aliases = {
  balaoo: 'balaao',
  'ebelde-meleque': 'ebede-meleque',
  efrain: 'efraim',
  'jose-de-nazare': 'jose-nazare',
  'jose-do-egito': 'jose-egito',
  maria: 'maria-mae-de-jesus',
  'marta-de-betania': 'marta',
  'paulo-de-tarso': 'paulo-perfil',
}
const sizes = [96, 256, 500]
const catalog = JSON.parse(await readFile('content/personagens.json', 'utf8'))
const characterIds = new Set(catalog.map(({ id }) => id))
const sources = new Map()

for (const item of (await readdir(source, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
  const match = /^([a-z0-9]+(?:-[a-z0-9]+)*)\.(png|webp|jpe?g)$/i.exec(item.name)
  if (!item.isFile() || !match) continue
  const key = match[1].toLowerCase()
  const id = Object.hasOwn(aliases, key) ? aliases[key] : key
  if (!characterIds.has(id.replace(/-perfil$/, ''))) throw new Error(`${item.name}: personagem ausente do catálogo (${id}).`)
  if (sources.has(id)) throw new Error(`Há mais de um retrato para ${id}.`)
  sources.set(id, item.name)
}

if (!sources.size) throw new Error(`Nenhum retrato encontrado em ${source}.`)
await mkdir(destination, { recursive: true })
for (const [id, filename] of sources) {
  const image = sharp(join(source, filename)).rotate()
  for (const size of sizes) {
    await image.clone().resize(size, size, { fit: 'contain', background: '#ede4d3' })
      .webp({ quality: size === 500 ? 84 : 80 })
      .toFile(join(destination, `${id}-${size}.webp`))
  }
}
const portraits = Object.fromEntries([...sources.keys()].sort().map((id) => [id, sizes]))
await writeFile('content/personagens-retratos.json', JSON.stringify(portraits, null, 2) + '\n')
console.log(`${Object.keys(portraits).length} retratos otimizados em ${destination}`)
