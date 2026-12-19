// Finds any word or sentence in the whole Bible (Bíblia Livre), on the device: nothing typed leaves it.
// Accents, capitals and plurals do not matter ("fariseus" finds "fariseu"); quotes ask for the exact sentence.
import { livros } from '../content'
import { loadBibleText, type BibleText } from '../content/bibleText'

export interface VerseHit { bookId: string; chapter: number; verse: number; text: string }
export interface SearchResult {
  /** In Bible order. */
  hits: VerseHit[]
  /** How many times it appears (a verse can repeat it). */
  occurrences: number
  byBook: { bookId: string; verses: number }[]
}

interface IndexedVerse extends VerseHit { plain: string; singular: string }

const WORD = /[\p{L}\p{M}\p{N}]+/gu
const LITTLE = new Set(['a', 'o', 'as', 'os', 'e', 'de', 'da', 'do', 'das', 'dos', 'em', 'na', 'no', 'nas', 'nos', 'um', 'uma', 'que', 'com', 'por', 'para', 'ao', 'aos'])
/** Short words that end in -s without being plurals keep it; these short plurals lose it. */
const SHORT_PLURALS = new Set(['reis', 'leis', 'bois', 'dias', 'maos', 'pais', 'ceus', 'reus', 'avos', 'anos', 'rios', 'aves', 'peis'])

export const plainText = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function singular(word: string): string {
  if (word === 'maos') return 'mao'
  if (word.length < 5) return SHORT_PLURALS.has(word) ? word.slice(0, -1) : word
  return word
    .replace(/(?:oes|aes|aos)$/, 'ao')
    .replace(/([aeou])is$/, '$1l')
    .replace(/([rz])es$/, '$1')
    .replace(/ns$/, 'm')
    .replace(/s$/, '')
}

const plainWords = (value: string) => plainText(value).match(WORD) ?? []

export function parseQuery(input: string) {
  const exact = /^\s*["“”](.+?)["“”]\s*$/.exec(input)?.[1]
  if (exact) return { exact: true, words: plainWords(exact) }
  const words = plainWords(input)
  const strong = words.filter((word) => !LITTLE.has(word))
  return { exact: false, words: (strong.length ? strong : words).map(singular) }
}

export function indexBook(bookId: string, text: BibleText): IndexedVerse[] {
  return Object.entries(text).flatMap(([chapter, verses]) => verses.map(([verse, content]) => {
    const words = plainWords(content)
    return { bookId, chapter: Number(chapter), verse, text: content, plain: ` ${words.join(' ')} `, singular: ` ${words.map(singular).join(' ')} ` }
  }))
}

function count(haystack: string, needle: string) {
  let total = 0
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + needle.length - 1)) total++
  return total
}

export function searchVerses(verses: Iterable<IndexedVerse>, input: string): SearchResult {
  const { exact, words } = parseQuery(input)
  const hits: VerseHit[] = []
  const books = new Map<string, number>()
  let occurrences = 0
  if (!words.length) return { hits, occurrences, byBook: [] }
  const needles = exact ? [` ${words.join(' ')} `] : words.map((word) => ` ${word} `)
  for (const { plain, singular: single, ...hit } of verses) {
    const haystack = exact ? plain : single
    if (!needles.every((needle) => haystack.includes(needle))) continue
    hits.push(hit)
    occurrences += needles.length === 1 ? count(haystack, needles[0]) : 1
    books.set(hit.bookId, (books.get(hit.bookId) ?? 0) + 1)
  }
  return { hits, occurrences, byBook: [...books].map(([bookId, verses]) => ({ bookId, verses })) }
}

/** Splits a verse into plain and matched pieces, to highlight what was searched. */
export function highlight(text: string, input: string): { text: string; match: boolean }[] {
  const { exact, words } = parseQuery(input)
  const wanted = new Set(words)
  const pieces: { text: string; match: boolean }[] = []
  let end = 0
  for (const found of text.matchAll(WORD)) {
    const plain = plainText(found[0])
    if (!wanted.has(exact ? plain : singular(plain))) continue
    if (found.index > end) pieces.push({ text: text.slice(end, found.index), match: false })
    end = found.index + found[0].length
    pieces.push({ text: found[0], match: true })
  }
  if (end < text.length) pieces.push({ text: text.slice(end), match: false })
  return pieces
}

const indexed = new Map<string, IndexedVerse[]>()
export const searchReady = () => indexed.size === livros.length
export function allVerses() {
  return livros.flatMap(({ id }) => indexed.get(id) ?? [])
}

/** Loads the 66 books (about 1 MB compressed, once per visit), a few at a time so the phone keeps responding. */
export async function prepareSearch(signal: AbortSignal, onProgress: (books: number) => void) {
  const waiting = livros.filter(({ id }) => !indexed.has(id))
  onProgress(indexed.size)
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let book = waiting.shift(); book; book = waiting.shift()) {
      const text = await loadBibleText(book.id, signal)
      signal.throwIfAborted()
      indexed.set(book.id, indexBook(book.id, text))
      onProgress(indexed.size)
    }
  }))
}
