import data from '../../content/biblia-lemas.json'
import { verseKey, type VerseReference } from '../game/verseMarks'

type WordLinks = Record<string, string>
type Lemma = { lemma: string; reading: string; meaning: string }
type Language = 'hebraico' | 'aramaico' | 'grego'
export type OriginalTerm = Lemma & { strong: string; language: Language; automatic: boolean }
export type BookLexicon = {
  verses: Record<string, Record<number, string>>
  terms: Record<string, Lemma & { language: Language }>
}
const verses: Record<string, WordLinks> = data.verses
const terms: Record<string, Lemma> = data.terms

export const bibleLexiconSource = 'https://stepbible.github.io/STEPBible-Data/'
export const alignedLexiconSource = 'https://github.com/josafams/biblia-interlinear'

export const originalWords = (reference: VerseReference): WordLinks | undefined => verses[verseKey(reference)]

export function originalWord(links: WordLinks, word: string): OriginalTerm | null {
  const strong = links[word.normalize('NFC')]
  const term = strong && terms[strong]
  return term ? { ...term, strong, language: strong.startsWith('H') ? 'hebraico' : 'grego', automatic: false } : null
}

export async function loadBookLexicon(bookId: string, signal: AbortSignal): Promise<BookLexicon> {
  const response = await fetch(`/biblia-original/v1/${bookId}.json`, { signal })
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('Consulta indisponível')
  return response.json()
}
