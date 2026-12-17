// Builds the Bible cross-references the reader shows (public/xref/v1/<book>.json) from the
// OpenBible.info dataset (CC BY 4.0, mostly from the public-domain Treasury of Scripture Knowledge).
//
//   1. Download https://a.openbible.info/data/cross-references.zip and unzip it.
//   2. node scripts/xref/build.mjs path/to/cross_references.txt
//
// Each file maps "chapter:verse" to the linked passages, strongest first (by OpenBible votes), as
// "<book id> <chapter>:<verse>[-<verse> | -<chapter>:<verse>]" with the app's book ids.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const source = process.argv[2]
if (!source) throw new Error('Usage: node scripts/xref/build.mjs path/to/cross_references.txt')

/** Links with at least this many votes; verses left without any get a few weaker ones. */
const MIN_VOTES = 5
const FALLBACK_VOTES = 2
const FALLBACK_LIMIT = 3
const PER_VERSE = 12
const VERSION = 'v1'

const counts = JSON.parse(fs.readFileSync(path.join(root, 'content/bible-verse-counts.json'), 'utf8'))
const appIds = Object.keys(counts)
const OSIS = 'Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev'.split(' ')
if (appIds.length !== OSIS.length) throw new Error('Book lists differ')
const bookOf = Object.fromEntries(OSIS.map((osis, index) => [osis, appIds[index]]))

/** "John.3.16" -> { book, chapter, verse } in the app's numbering, or null if the verse does not exist there. */
function verse(osis) {
  const [name, c, v] = osis.split('.')
  const book = bookOf[name]
  const chapter = Number(c)
  let number = Number(v)
  const total = counts[book]?.[chapter - 1]
  if (!total) return null
  // 3 John 1:15 in English Bibles is the end of 1:14 in the Portuguese numbering.
  if (book === '3jo' && chapter === 1 && number === 15) number = 14
  return number >= 1 && number <= total ? { book, chapter, verse: number } : null
}

function target(osis) {
  const [startText, endText] = osis.split('-')
  const start = verse(startText)
  const end = endText ? verse(endText) : start
  if (!start || !end || end.book !== start.book) return null
  if (end.chapter === start.chapter && end.verse === start.verse) return `${start.book} ${start.chapter}:${start.verse}`
  if (end.chapter === start.chapter) return end.verse > start.verse ? `${start.book} ${start.chapter}:${start.verse}-${end.verse}` : null
  return end.chapter > start.chapter ? `${start.book} ${start.chapter}:${start.verse}-${end.chapter}:${end.verse}` : null
}

const rows = fs.readFileSync(source, 'utf8').trim().split(/\r?\n/).slice(1).map((line) => {
  const [from, to, votes] = line.split('\t')
  return { from, to, votes: Number(votes) }
})

const byVerse = new Map()
let dropped = 0
for (const row of rows) {
  if (row.votes < FALLBACK_VOTES) continue
  const from = verse(row.from)
  const to = target(row.to)
  if (!from || !to) { dropped++; continue }
  const key = `${from.book}|${from.chapter}:${from.verse}`
  if (to.startsWith(`${from.book} ${from.chapter}:${from.verse}`)) continue
  const list = byVerse.get(key) ?? []
  list.push({ to, votes: row.votes })
  byVerse.set(key, list)
}

const books = Object.fromEntries(appIds.map((id) => [id, {}]))
let links = 0
let verses = 0
for (const [key, list] of byVerse) {
  list.sort((a, b) => b.votes - a.votes)
  const strong = list.filter((link) => link.votes >= MIN_VOTES)
  const chosen = (strong.length ? strong : list.slice(0, FALLBACK_LIMIT)).slice(0, PER_VERSE)
  const unique = [...new Set(chosen.map((link) => link.to))]
  const [book, ref] = key.split('|')
  books[book][ref] = unique
  links += unique.length
  verses++
}

const out = path.join(root, 'public/xref', VERSION)
fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(out, { recursive: true })
let bytes = 0
for (const [id, map] of Object.entries(books)) {
  const json = JSON.stringify(map)
  bytes += json.length
  fs.writeFileSync(path.join(out, `${id}.json`), json)
}
// The connections map: every pair of chapters linked by at least one verse, with how many links
// join them. Chapters are numbered in Bible order (0 = Gênesis 1); pairs go as a flat list of
// [gap from the previous pair's first chapter, distance to the second chapter, links], sorted.
const chapterStart = new Map()
let chapterTotal = 0
for (const id of appIds) { chapterStart.set(id, chapterTotal); chapterTotal += counts[id].length }
const pairs = new Map()
for (const [id, map] of Object.entries(books)) {
  for (const [ref, targets] of Object.entries(map)) {
    const a = chapterStart.get(id) + Number(ref.split(':')[0]) - 1
    for (const to of targets) {
      const [book, place] = to.split(' ')
      const b = chapterStart.get(book) + Number(place.split(':')[0]) - 1
      if (a === b) continue
      const key = Math.min(a, b) * 4096 + Math.max(a, b)
      pairs.set(key, (pairs.get(key) ?? 0) + 1)
    }
  }
}
const flat = []
let previous = 0
for (const key of [...pairs.keys()].sort((x, y) => x - y)) {
  const a = Math.floor(key / 4096)
  const b = key % 4096
  flat.push(a - previous, b - a, pairs.get(key))
  previous = a
}
fs.mkdirSync(path.join(out, 'mapa'), { recursive: true })
const mapJson = JSON.stringify({ livros: appIds.map((id) => [id, counts[id].length]), pares: flat })
fs.writeFileSync(path.join(out, 'mapa', 'capitulos.json'), mapJson)
console.log(`Map: ${pairs.size} chapter pairs, ${(mapJson.length / 1024).toFixed(0)} KB.`)

const about = {
  _sobre: 'Gerado por scripts/xref/build.mjs. Não edite à mão.',
  fonte: 'OpenBible.info, Cross References (https://www.openbible.info/labs/cross-references/)',
  licenca: 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)',
  base: 'Treasury of Scripture Knowledge (domínio público), com votos dos usuários do OpenBible.info',
  versao: VERSION,
  conexoes: links,
  versiculos: verses,
  paresDeCapitulos: pairs.size,
}
fs.writeFileSync(path.join(root, 'content/xref.json'), JSON.stringify(about, null, 2) + '\n')
console.log(`${links} links for ${verses} verses, ${(bytes / 1024 / 1024).toFixed(2)} MB in ${appIds.length} files; ${dropped} rows dropped (verse not in the app's Bible).`)
