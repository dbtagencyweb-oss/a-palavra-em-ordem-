// The connections map: every pair of chapters joined by cross-references (built by
// scripts/xref/build.mjs into public/xref/<version>/mapa/capitulos.json) and the summaries the
// "Mapa de conexões" shows for a book.
import about from '../../content/xref.json'
import { livros } from './index'
import type { Livro } from './types'
import { decodePairs } from '../ui/arcs'

export interface MapBook { book: Livro; index: number; start: number; chapters: number }
export interface ConnectionsMap {
  books: MapBook[]
  /** Total chapters (1.189). */
  chapters: number
  /** Pair i joins chapter a[i] and b[i] (a < b) with w[i] verse links. Sorted by a, then b. */
  a: Uint16Array
  b: Uint16Array
  w: Uint16Array
  /** The book index of every chapter. */
  bookOf: Uint8Array
}

interface RawMap { livros: [string, number][]; pares: number[] }

export function decodeConnectionsMap(raw: RawMap): ConnectionsMap {
  const byId = new Map(livros.map((book) => [book.id, book]))
  let start = 0
  const books = raw.livros.map(([id, chapters], index) => {
    const book = byId.get(id)
    if (!book) throw new Error(`Livro desconhecido no mapa: ${id}`)
    const entry = { book, index, start, chapters }
    start += chapters
    return entry
  })
  const bookOf = new Uint8Array(start)
  for (const entry of books) bookOf.fill(entry.index, entry.start, entry.start + entry.chapters)
  return { books, bookOf, ...decodePairs(raw.pares, start) }
}

let request: Promise<ConnectionsMap> | null = null
export function loadConnectionsMap(): Promise<ConnectionsMap> {
  request ??= fetch(`/xref/${about.versao}/mapa/capitulos.json`)
    .then((response) => {
      if (!response.ok) throw new Error('Mapa indisponível')
      return response.json() as Promise<RawMap>
    })
    .then(decodeConnectionsMap)
  request.catch(() => { request = null })
  return request
}

export interface Partner { book: MapBook; links: number }
export interface ChapterPair { from: { book: MapBook; chapter: number }; to: { book: MapBook; chapter: number }; links: number }

const chapterOf = (map: ConnectionsMap, index: number) => {
  const book = map.books[map.bookOf[index]]
  return { book, chapter: index - book.start + 1 }
}

/** The books one book links to, strongest first (links to itself left out). */
export function partnersOf(map: ConnectionsMap, bookIndex: number): Partner[] {
  const totals = new Map<number, number>()
  for (let i = 0; i < map.a.length; i++) {
    const left = map.bookOf[map.a[i]]
    const right = map.bookOf[map.b[i]]
    if (left === right) continue
    if (left === bookIndex) totals.set(right, (totals.get(right) ?? 0) + map.w[i])
    else if (right === bookIndex) totals.set(left, (totals.get(left) ?? 0) + map.w[i])
  }
  return [...totals].map(([index, links]) => ({ book: map.books[index], links }))
    .sort((x, y) => y.links - x.links || x.book.index - y.book.index)
}

/** The chapter pairs joining two books, strongest first, with the first book's chapter as "from". */
export function chapterPairs(map: ConnectionsMap, bookIndex: number, otherIndex: number, limit = 6): ChapterPair[] {
  const pairs: ChapterPair[] = []
  for (let i = 0; i < map.a.length; i++) {
    const left = map.bookOf[map.a[i]]
    const right = map.bookOf[map.b[i]]
    const forward = left === bookIndex && right === otherIndex
    if (!forward && !(right === bookIndex && left === otherIndex)) continue
    const from = chapterOf(map, forward ? map.a[i] : map.b[i])
    const to = chapterOf(map, forward ? map.b[i] : map.a[i])
    pairs.push({ from, to, links: map.w[i] })
  }
  return pairs.sort((x, y) => y.links - x.links || x.from.chapter - y.from.chapter).slice(0, limit)
}

/** Total verse links that touch a book (to other books). */
export const bookLinks = (partners: Partner[]) => partners.reduce((sum, partner) => sum + partner.links, 0)
