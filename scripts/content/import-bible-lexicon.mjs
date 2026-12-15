import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [upstream] = process.argv.slice(2)
if (!upstream) throw new Error('Uso: node scripts/content/import-bible-lexicon.mjs <pasta da Bíblia Interlinear>')

const books = JSON.parse(readFileSync('content/livros.json', 'utf8')).livros
const upstreamBooks = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ')
if (books.length !== upstreamBooks.length) throw new Error('A lista de livros diverge da fonte.')

function parseWrapper(file, name) {
  const value = readFileSync(file, 'utf8').trim()
  const json = new RegExp(`^__${name}\\("[A-Z0-9.]+",([\\s\\S]+)\\);?$`).exec(value)?.[1]
  if (!json) throw new Error(`Formato inesperado em ${file}`)
  return JSON.parse(json)
}

function words(text) {
  return Array.from(text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:[-'’][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*/gu),
    ({ 0: word, index }) => ({ word: word.normalize('NFC').toLowerCase(), index, end: index + word.length }))
}

const ignored = new Set('de do da dos das no na nos nas num numa para por pelo pela pelos pelas ao aos que quem com uma umas uns seu seus sua suas teu teus tua tuas dele deles dela delas nele neles nela nelas este esta estes estas esse essa esses essas aquele aquela aqueles aquelas naquele naquela naqueles naquelas onde quando entre desde até nem não mais menos todo toda todos todas muito muita muitos muitas outro outra outros outras dois duas três quatro cinco seis sete oito nove dez onze doze vinte trinta quarenta cinquenta sessenta setenta oitenta noventa cem cento mil milhão primeiro primeira primeiros primeiras segundo segunda terceiro terceira quarto quarta quinto quinta sexto sexta sétimo sétima oitavo oitava nono nona décimo décima'.split(' '))
const lexicon = Object.assign({}, ...['H', 'G'].map((prefix) => parseWrapper(join(upstream, 'dados', 'lex', `${prefix}.js`), 'lex')))
const output = 'public/biblia-original/v1'
mkdirSync(output, { recursive: true })
let totalVerses = 0
let totalWords = 0

for (const [bookIndex, book] of books.entries()) {
  const code = upstreamBooks[bookIndex]
  const bible = JSON.parse(readFileSync(`public/biblia-livre/2018/${book.id}.json`, 'utf8'))
  const verses = {}
  const terms = {}

  for (const [chapter, localVerses] of Object.entries(bible)) {
    const source = parseWrapper(join(upstream, 'dados', 'cap', code, `${chapter}.js`), 'cap')
    if (source.book !== code || source.chapter !== Number(chapter)) throw new Error(`Capítulo inesperado: ${code} ${chapter}`)
    const byVerse = new Map(source.v.map((verse) => [verse.n, verse]))

    for (const [verse, localText] of localVerses) {
      const match = byVerse.get(verse)
      if (!match?.b || !match.a || !match.w) continue
      const local = words(localText)
      const other = words(match.b)
      // Keep only the same Portuguese token sequence and exact, unique alignment ranges.
      if (local.length !== other.length || local.some(({ word }, i) => word !== other[i].word)) continue
      const indices = new Map(other.map(({ index, end }, i) => [`${index}:${end}`, i]))
      const candidates = new Map()
      for (const [originalIndex, ...ranges] of match.a) {
        const token = match.w[originalIndex]
        const strong = token?.[1]
        for (let pos = 0; pos < ranges.length; pos += 2) {
          const index = indices.get(`${ranges[pos]}:${ranges[pos + 1]}`)
          if (index === undefined) continue
          const entries = candidates.get(index) ?? []
          entries.push({ strong, token })
          candidates.set(index, entries)
        }
      }
      const linked = {}
      for (const [index, entries] of candidates) {
        const word = local[index].word
        if (entries.length !== 1 || word.length < 3 || ignored.has(word) || !/^\p{L}/u.test(word)) continue
        const [{ strong, token }] = entries
        const term = lexicon[strong]
        if (!term?.l || !term?.s || !term?.x || token[3] || !/^[HG]\d+$/.test(strong)) continue
        if (!words(token[2].replaceAll('-', ' ')).some((gloss) => gloss.word === word)) continue
        linked[index] = strong
        terms[strong] = {
          lemma: term.l,
          reading: term.x,
          meaning: term.s,
          language: strong.startsWith('G') ? 'grego' : token[4]?.startsWith('A') || term.o?.startsWith('(aramaico)') ? 'aramaico' : 'hebraico',
        }
        totalWords++
      }
      if (Object.keys(linked).length) {
        verses[`${chapter}:${verse}`] = linked
        totalVerses++
      }
    }
  }
  writeFileSync(join(output, `${book.id}.json`), `${JSON.stringify({ verses, terms })}\n`)
}

console.log(`Consulta do original: ${books.length} livros, ${totalVerses} versículos, ${totalWords} ocorrências.`)
