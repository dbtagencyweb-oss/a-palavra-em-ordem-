// Turns what the person selected on screen into word positions, verse by verse.
import type { WordRange } from '../game/verseMarks'
import { bibleWords } from '../sound/bibleWords'

export type VerseSelection = { verse: number; range: WordRange }

/** The words touched by a stretch of characters (half a word counts as the word). */
export function wordsBetween(text: string, from: number, to: number): WordRange | null {
  const words = bibleWords(text)
  const start = words.findIndex((word) => word.end > from && word.start < to)
  if (start < 0) return null
  let end = start + 1
  while (end < words.length && words[end].start < to) end++
  return { start, end }
}

export function selectedVerseWords(root: HTMLElement): VerseSelection[] {
  const selection = window.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed) return []
  const selected = selection.getRangeAt(0)
  if (!root.contains(selected.commonAncestorContainer)) return []
  return [...root.querySelectorAll<HTMLElement>('[data-verse] [data-verse-text]')].flatMap((element) => {
    if (!selected.intersectsNode(element)) return []
    const whole = document.createRange()
    whole.selectNodeContents(element)
    const part = whole.cloneRange()
    if (whole.compareBoundaryPoints(Range.START_TO_START, selected) < 0) part.setStart(selected.startContainer, selected.startOffset)
    if (whole.compareBoundaryPoints(Range.END_TO_END, selected) > 0) part.setEnd(selected.endContainer, selected.endOffset)
    const before = document.createRange()
    before.setStart(element, 0)
    before.setEnd(part.startContainer, part.startOffset)
    const from = before.toString().length
    const range = wordsBetween(whole.toString(), from, from + part.toString().length)
    return range ? [{ verse: Number(element.closest<HTMLElement>('[data-verse]')!.dataset.verse), range }] : []
  })
}
