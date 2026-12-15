export const highlightColors = ['amarelo', 'verde', 'azul', 'rosa'] as const
export type HighlightColor = (typeof highlightColors)[number]

export interface VerseReference {
  bookId: string
  chapter: number
  verse: number
}

type Edit<T> = { value: T; updatedAt: string }
export type VerseMark = VerseReference & {
  color?: Edit<HighlightColor | null>
  note?: Edit<string>
}
export type VerseMarks = Record<string, VerseMark>

export const verseKey = ({ bookId, chapter, verse }: VerseReference) => `${bookId}:${chapter}:${verse}`

export function editVerseMark(marks: VerseMarks, reference: VerseReference, change: { color: HighlightColor | null } | { note: string }, updatedAt: string): VerseMarks {
  const key = verseKey(reference)
  const mark = marks[key] ?? reference
  const edited = 'color' in change ? { color: { value: change.color, updatedAt } } : { note: { value: change.note.trim(), updatedAt } }
  return { ...marks, [key]: { ...mark, ...edited } }
}

function latest<T>(local?: Edit<T>, remote?: Edit<T>) {
  return local && (!remote || local.updatedAt >= remote.updatedAt) ? local : remote
}

export function mergeVerseMarks(local: VerseMarks, remote: VerseMarks): VerseMarks {
  const merged = { ...remote }
  for (const [key, mark] of Object.entries(local)) {
    const other = remote[key]
    merged[key] = other ? { ...mark, color: latest(mark.color, other.color), note: latest(mark.note, other.note) } : mark
  }
  return merged
}
