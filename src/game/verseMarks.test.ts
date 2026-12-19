import { describe, expect, it } from 'vitest'
import { editVerseMark, editVerseSpan, mergeVerseMarks, removeVerseSpan, spanAt, verseSpans } from './verseMarks'

const ref = { bookId: 'jo', chapter: 3, verse: 16 }
const key = 'jo:3:16'
const t = (n: number) => `2026-12-19T10:00:0${n}.000Z`
const brief = (marks: ReturnType<typeof editVerseSpan>) => verseSpans(marks[key]?.spans).map(({ start, end, color, note }) => [start, end, color, note])

describe('marcação de palavras e trechos', () => {
  it('marks a stretch without touching the marking of the whole verse', () => {
    const whole = editVerseMark({}, ref, { color: 'azul' }, t(1))
    const marks = editVerseSpan(whole, ref, { start: 2, end: 5 }, { color: 'rosa' }, t(2))
    expect(marks[key].color?.value).toBe('azul')
    expect(brief(marks)).toEqual([[2, 5, 'rosa', '']])
  })
  it('splits an older stretch around the new one', () => {
    let marks = editVerseSpan({}, ref, { start: 0, end: 10 }, { color: 'verde' }, t(1))
    marks = editVerseSpan(marks, ref, { start: 3, end: 5 }, { color: 'amarelo' }, t(2))
    expect(brief(marks)).toEqual([[0, 3, 'verde', ''], [3, 5, 'amarelo', ''], [5, 10, 'verde', '']])
  })
  it('keeps a note under a new color, and the color under a new note', () => {
    let marks = editVerseSpan({}, ref, { start: 1, end: 3 }, { note: ' Reler ' }, t(1))
    marks = editVerseSpan(marks, ref, { start: 0, end: 6 }, { color: 'azul' }, t(2))
    expect(brief(marks)).toEqual([[0, 6, 'azul', 'Reler']])
    marks = editVerseSpan(marks, ref, { start: 0, end: 6 }, { note: 'Outra' }, t(3))
    expect(brief(marks)).toEqual([[0, 6, 'azul', 'Outra']])
  })
  it('removes only the chosen words and ignores an empty range', () => {
    const marks = editVerseSpan({}, ref, { start: 0, end: 4 }, { color: 'rosa' }, t(1))
    expect(brief(removeVerseSpan(marks, ref, { start: 0, end: 2 }, t(2)))).toEqual([[2, 4, 'rosa', '']])
    expect(editVerseSpan(marks, ref, { start: 2, end: 2 }, { color: 'azul' }, t(2))).toBe(marks)
    expect(spanAt(marks[key].spans, { start: 1, end: 2 })?.end).toBe(4)
  })
  it('merges two devices: unions, removals and overlaps agree in both directions', () => {
    const first = editVerseSpan({}, ref, { start: 0, end: 2 }, { color: 'rosa' }, t(1))
    const other = editVerseSpan({}, ref, { start: 4, end: 6 }, { color: 'azul' }, t(1))
    expect(brief(mergeVerseMarks(first, other))).toHaveLength(2)
    const removed = removeVerseSpan(first, ref, { start: 0, end: 2 }, t(3))
    expect(brief(mergeVerseMarks(first, removed))).toEqual([])
    expect(brief(mergeVerseMarks(removed, first))).toEqual([])
    for (const clash of [t(1), t(5)].map((at) => editVerseSpan({}, ref, { start: 1, end: 5 }, { color: 'verde' }, at))) {
      expect(brief(mergeVerseMarks(first, clash))).toHaveLength(1)
      expect(brief(mergeVerseMarks(first, clash))).toEqual(brief(mergeVerseMarks(clash, first)))
    }
  })
})
