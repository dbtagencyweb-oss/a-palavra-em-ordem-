import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))
const { livros } = readJson(join(root, 'content/livros.json'))
const normalize = (text) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, '')

function chapterRanges(chapters) {
  const ranges = []
  for (const chapter of chapters) {
    const last = ranges.at(-1)
    if (last && chapter === last[1] + 1) last[1] = chapter
    else ranges.push([chapter, chapter])
  }
  return ranges.map(([first, last]) => first === last ? String(first) : `${first}-${last}`)
}

function checkpoints(id) {
  const folder = join(root, 'private/audio/bible-work', id)
  const partial = new Map()
  if (!existsSync(folder)) return partial
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^\d+-[a-f0-9]+$/.test(entry.name)) continue
    const chapter = Number(entry.name.split('-')[0])
    const count = readdirSync(join(folder, entry.name)).filter((file) => /^\d+\.pcm$/.test(file)).length
    if (count > 0) partial.set(chapter, Math.max(count, partial.get(chapter) ?? 0))
  }
  return partial
}

function bookStatus({ id, nome }) {
  const text = readJson(join(root, 'public/biblia-livre/2018', `${id}.json`))
  const catalogPath = join(root, 'content/bible-audio', `${id}.json`)
  const catalog = existsSync(catalogPath) ? readJson(catalogPath) : {}
  const partial = checkpoints(id)
  const chapters = Object.keys(text).map(Number).sort((a, b) => a - b).map((number) => {
    const record = catalog[number]
    const file = record?.file && join(root, 'public/audio/bible/2018', id, record.file)
    const audio = Boolean(file && (statSync(file, { throwIfNoEntry: false })?.size ?? 0) > 0)
    const aligned = audio && record.cues?.length === text[number].length && record.cues.every((cue) => cue[2]?.length)
    return { number, audio, aligned, saved: partial.get(number) ?? 0, verses: text[number].length }
  })
  return { id, nome, chapters }
}

function printBook({ id, nome, chapters }) {
  const ready = chapters.filter((chapter) => chapter.audio)
  const pending = chapters.filter((chapter) => !chapter.audio)
  const sync = ready.filter((chapter) => !chapter.aligned)
  const partial = pending.filter((chapter) => chapter.saved)
  const list = (items) => chapterRanges(items.map((chapter) => chapter.number)).join(', ') || 'nenhum'
  console.log(`${nome} (${id}) · ${ready.length}/${chapters.length} com áudio`)
  console.log(`Com áudio: ${list(ready)}`)
  console.log(`Faltam: ${list(pending)}`)
  if (partial.length) {
    console.log(`Parciais salvos: ${partial.map(({ number, saved, verses }) => `${number} (${saved}/${verses} versículos)`).join(', ')}`)
  }
  if (sync.length) {
    console.log(`Pendentes de sincronia por palavra: ${list(sync)}`)
    console.log(`Para sincronizar: npm.cmd run audio:bible -- ${id} ${sync[0].number} --align-only`)
  }
  const start = partial[0]?.number ?? pending[0]?.number
  if (start !== undefined) {
    const next = pending.filter(({ number }) => number >= start && number < start + (partial.length ? 1 : 3))
    const selection = chapterRanges(next.map(({ number }) => number))[0]
    console.log(`${partial.length ? 'Para retomar' : 'Próximo lote'}: npm.cmd run audio:bible -- ${id} ${selection}`)
  }
}

const query = process.argv.slice(2).join(' ').trim()
const book = livros.find(({ id }) => id === query.toLowerCase())
  ?? livros.find(({ nome, sigla }) => [nome, sigla].some((value) => normalize(value) === normalize(query)))
if (book) {
  printBook(bookStatus(book))
} else if (!query || query === '--todos') {
  const books = livros.map(bookStatus)
  const all = books.flatMap(({ chapters }) => chapters)
  console.log(`Bíblia Livre 2018 · ${all.filter(({ audio }) => audio).length}/${all.length} capítulos com áudio · ${all.filter(({ aligned }) => aligned).length} com sincronia por palavra`)
  for (const { id, nome, chapters } of books) {
    const ready = chapters.filter(({ audio }) => audio).length
    const partial = chapters.filter(({ audio, saved }) => !audio && saved).length
    if (query || ready || partial) console.log(`${id.padEnd(4)} ${nome} · ${ready}/${chapters.length}${partial ? ` · ${partial} com geração parcial` : ''}`)
  }
  console.log('Para ver os capítulos e o próximo comando: npm.cmd run audio:bible:status -- jo')
  if (!query) console.log('Para listar os 66 livros e suas siglas: npm.cmd run audio:bible:status -- --todos')
} else {
  console.error(`Livro não encontrado: ${query}. Use o nome, a sigla ou --todos.`)
  process.exitCode = 1
}
