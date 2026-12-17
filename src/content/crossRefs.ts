// Bible cross-references (OpenBible.info, CC BY 4.0, from the Treasury of Scripture Knowledge),
// one file per book in public/xref/<version>/, built by scripts/xref/build.mjs. Loaded on demand;
// the service worker keeps the books already opened for offline reading.
import about from '../../content/xref.json'
import { livros } from './index'
import type { Livro } from './types'

export const CROSS_REF_CREDIT = 'Referências cruzadas: OpenBible.info (CC BY 4.0), a partir do Treasury of Scripture Knowledge.'
/** How many links each verse shows without the full access. */
export const FREE_CROSS_REFS = 3

export interface CrossRef {
  book: Livro
  chapter: number
  firstVerse: number
  lastVerse: number
  /** Set when the passage runs into a later chapter. */
  endChapter?: number
  /** "Romanos 5:8", "1 João 4:9–10". */
  label: string
}

type BookRefs = Record<string, string[]>
const loaded = new Map<string, Promise<BookRefs>>()
const byId = new Map(livros.map((book) => [book.id, book]))

function loadBook(bookId: string): Promise<BookRefs> {
  let request = loaded.get(bookId)
  if (!request) {
    request = fetch(`/xref/${about.versao}/${bookId}.json`).then((response) => {
      if (!response.ok) throw new Error('Conexões indisponíveis')
      return response.json() as Promise<BookRefs>
    })
    request.catch(() => loaded.delete(bookId))
    loaded.set(bookId, request)
  }
  return request
}

/** "rm 5:8", "1jo 4:9-10" or "cl 1:16-2:3" (the build script's format) as a passage. */
export function parseCrossRef(value: string): CrossRef | null {
  const match = /^(\S+) (\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/.exec(value)
  const book = match && byId.get(match[1])
  if (!match || !book) return null
  const chapter = Number(match[2])
  const firstVerse = Number(match[3])
  const endChapter = match[4] ? Number(match[4]) : undefined
  const lastVerse = match[5] ? Number(match[5]) : firstVerse
  const range = endChapter ? `–${endChapter}:${lastVerse}` : lastVerse !== firstVerse ? `–${lastVerse}` : ''
  return { book, chapter, firstVerse, lastVerse, endChapter, label: `${book.nome} ${chapter}:${firstVerse}${range}` }
}

/** The passages linked to one verse, strongest first. Empty when the verse has none. */
export async function crossRefsFor(bookId: string, chapter: number, verse: number): Promise<CrossRef[]> {
  const refs = (await loadBook(bookId))[`${chapter}:${verse}`] ?? []
  return refs.map(parseCrossRef).filter((ref): ref is CrossRef => ref !== null)
}

/** A reference the reader can open ("Romanos 5:8-10" style, the same one parsePassage reads). */
export const crossRefPassage = (ref: CrossRef) =>
  `${ref.book.nome} ${ref.chapter}:${ref.firstVerse}${ref.endChapter ? `-${ref.endChapter}:${ref.lastVerse}` : ref.lastVerse !== ref.firstVerse ? `-${ref.lastVerse}` : ''}`
