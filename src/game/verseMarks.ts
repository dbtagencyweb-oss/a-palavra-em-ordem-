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
  /** Words and passages marked inside the verse (see editVerseSpan). */
  spans?: Record<string, VerseSpan>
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
    const spans = mergeSpans(mark.spans, other?.spans)
    merged[key] = other ? { ...mark, color: latest(mark.color, other.color), note: latest(mark.note, other.note), ...(spans ? { spans } : {}) } : mark
  }
  return merged
}

// ---- Words and passages inside a verse ----

/** A stretch of a verse, in word positions (end is the word after the last one). */
export type WordRange = { start: number; end: number }
/** A marked stretch. Without color and note it is a tombstone, kept so the removal syncs. */
export type VerseSpan = WordRange & { color: HighlightColor | null; note: string; updatedAt: string }

const spanKey = ({ start, end }: WordRange) => `${start}-${end}`
const overlaps = (a: WordRange, b: WordRange) => a.start < b.end && b.start < a.end

/** The stretches marked in a verse, in reading order. */
export function verseSpans(spans: VerseMark['spans']): VerseSpan[] {
  return Object.values(spans ?? {}).filter(({ color, note }) => color || note).sort((a, b) => a.start - b.start)
}

/** The marked stretch under a selection, if any. */
export function spanAt(spans: VerseMark['spans'], range: WordRange): VerseSpan | undefined {
  const live = verseSpans(spans)
  return live.find((span) => spanKey(span) === spanKey(range)) ?? live.find((span) => overlaps(span, range))
}

/**
 * Marks a stretch. Words never belong to two stretches: what the new one covers leaves the old one,
 * whose remaining words keep their color. A note under the new stretch is kept unless it is replaced.
 */
export function editVerseSpan(marks: VerseMarks, reference: VerseReference, range: WordRange, change: { color?: HighlightColor | null; note?: string }, updatedAt: string): VerseMarks {
  if (range.end <= range.start) return marks
  const { bookId, chapter, verse } = reference
  const key = verseKey(reference)
  const mark = marks[key] ?? { bookId, chapter, verse }
  const spans = { ...mark.spans }
  const covered = verseSpans(spans).filter((span) => overlaps(span, range))
  const put = (span: VerseSpan) => { spans[spanKey(span)] = span }
  for (const span of covered) {
    put({ ...span, color: null, note: '', updatedAt })
    for (const rest of [{ start: span.start, end: range.start }, { start: range.end, end: span.end }]) {
      if (rest.end > rest.start && span.color) put({ ...rest, color: span.color, note: '', updatedAt })
    }
  }
  const same = covered.find((span) => spanKey(span) === spanKey(range))
  put({
    start: range.start,
    end: range.end,
    color: change.color !== undefined ? change.color : (same ?? covered[0])?.color ?? null,
    note: change.note !== undefined ? change.note.trim() : [...new Set(covered.map(({ note }) => note).filter(Boolean))].join('\n'),
    updatedAt,
  })
  return { ...marks, [key]: { ...mark, spans } }
}

/** Takes the marking (color and note) off a stretch. */
export const removeVerseSpan = (marks: VerseMarks, reference: VerseReference, range: WordRange, updatedAt: string) =>
  editVerseSpan(marks, reference, range, { color: null, note: '' }, updatedAt)

function mergeSpans(local: VerseMark['spans'], remote: VerseMark['spans']): VerseMark['spans'] {
  if (!local || !remote) return local ?? remote
  const merged = { ...remote }
  for (const [key, span] of Object.entries(local)) if (!merged[key] || span.updatedAt >= merged[key].updatedAt) merged[key] = span
  // Two devices may have marked the same words differently while offline: the latest one keeps them.
  const latestFirst = verseSpans(merged).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || spanKey(a).localeCompare(spanKey(b)))
  const kept: VerseSpan[] = []
  for (const span of latestFirst) {
    const winner = kept.find((other) => overlaps(other, span))
    if (winner) merged[spanKey(span)] = { ...span, color: null, note: '', updatedAt: winner.updatedAt }
    else kept.push(span)
  }
  return merged
}
