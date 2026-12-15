import { describe, expect, it } from 'vitest'
import { mergeProgress } from './merge'
import { createProgress, type Progress } from './progress'
import { editVerseMark, verseKey } from './verseMarks'

const p = (over: Partial<Progress>): Progress => ({ ...createProgress(), ...over })

describe('mergeProgress (device + account)', () => {
  it('keeps an explicit unread chapter when merging an older read record', () => {
    const id = 'gn:1'
    const change = { read: false, updatedAt: '2026-11-16T11:00:00Z' }
    const local = p({ chapterReadChanges: { [id]: change } })
    const remote = p({
      readChapters: [id],
      chapterReadChanges: { [id]: { read: true, updatedAt: '2026-11-16T10:00:00Z' } },
    })
    expect(mergeProgress(local, remote).chapterReadChanges?.[id]).toEqual(change)
    expect(mergeProgress(remote, local).chapterReadChanges?.[id]).toEqual(change)
  })

  it('keeps the latest reading and a more recent bookmark removal', () => {
    const chapter = { bookId: 'sl', chapter: 117, updatedAt: '2026-11-16T10:00:00Z' }
    const later = { ...chapter, updatedAt: '2026-11-16T11:00:00Z' }
    const local = p({ lastBibleReading: chapter, bibleBookmarks: { 'sl:117': { ...later, saved: false } } })
    const remote = p({ lastBibleReading: { ...later, chapter: 118 }, bibleBookmarks: { 'sl:117': { ...chapter, saved: true } } })
    for (const merged of [mergeProgress(local, remote), mergeProgress(remote, local)]) {
      expect(merged.lastBibleReading?.chapter).toBe(118)
      expect(merged.bibleBookmarks?.['sl:117'].saved).toBe(false)
    }
  })
  it('moves a device-only journey into an empty account', () => {
    const local = p({
      started: true,
      diagnosis: 'perco',
      completedDays: { 1: '2026-11-16' },
      streak: 1,
      lastStreakDate: '2026-11-16',
      steps: 60,
      symbols: ['lampada'],
      milestones: ['mapa-nas-maos'],
      diary: [{ id: 'a', createdAt: '2026-11-16T10:00:00Z', tag: 'Dia 1 · Reflexão', fields: { resposta: 'x' } }],
    })
    expect(mergeProgress(local, createProgress())).toEqual({ ...local })
  })

  it('unions days, symbols and diary, keeping the earliest completion date', () => {
    const local = p({
      completedDays: { 1: '2026-11-16', 2: '2026-11-18' },
      symbols: ['lampada', 'arvore'],
      diary: [{ id: 'b', createdAt: '2026-11-18T10:00:00Z', tag: 't', fields: {} }],
    })
    const remote = p({
      completedDays: { 1: '2026-11-15', 2: '2026-11-17', 3: '2026-11-18' },
      symbols: ['lampada', 'arvore', 'estrelas'],
      diary: [
        { id: 'a', createdAt: '2026-11-15T10:00:00Z', tag: 't', fields: {} },
        { id: 'b', createdAt: '2026-11-18T10:00:00Z', tag: 't', fields: {} },
      ],
    })
    const m = mergeProgress(local, remote)
    expect(m.completedDays).toEqual({ 1: '2026-11-15', 2: '2026-11-17', 3: '2026-11-18' })
    expect(m.symbols).toEqual(['lampada', 'arvore', 'estrelas'])
    expect(m.diary.map((e) => e.id)).toEqual(['b', 'a'])
  })

  it('takes the lamp from the side lit most recently and keeps the most steps', () => {
    const local = p({ streak: 2, lastStreakDate: '2026-11-18', steps: 120 })
    const remote = p({ streak: 5, lastStreakDate: '2026-11-17', steps: 300 })
    const m = mergeProgress(local, remote)
    expect(m.streak).toBe(2)
    expect(m.lastStreakDate).toBe('2026-11-18')
    expect(m.steps).toBe(300)
  })

  it('merges separately marked Bible chapters across devices', () => {
    const m = mergeProgress(p({ readChapters: ['gn:1', 'gn:2'] }), p({ readChapters: ['gn:2', 'gn:3'] }))
    expect(new Set(m.readChapters)).toEqual(new Set(['gn:1', 'gn:2', 'gn:3']))
  })

  it('keeps a verse note and color edited on different devices and honors later removals', () => {
    const reference = { bookId: 'jo', chapter: 1, verse: 1 }
    const earlier = '2026-11-18T12:00:00.000Z'
    const later = '2026-11-19T12:00:00.000Z'
    const local = p({ verseMarks: editVerseMark({}, reference, { note: ' Minha nota ' }, later) })
    const remote = p({ verseMarks: editVerseMark({}, reference, { color: 'azul' }, earlier) })
    const key = verseKey(reference)
    expect(mergeProgress(local, remote).verseMarks[key]).toMatchObject({ color: { value: 'azul' }, note: { value: 'Minha nota' } })

    const removed = p({ verseMarks: editVerseMark({}, reference, { color: null }, later) })
    expect(mergeProgress(removed, remote).verseMarks[key].color?.value).toBeNull()
    expect(mergeProgress(remote, removed).verseMarks[key].color?.value).toBeNull()
  })

  it('keeps a spent grace spent within the same week', () => {
    const local = p({ grace: 1, graceWeek: '2026-11-16' })
    const remote = p({ grace: 0, graceWeek: '2026-11-16' })
    expect(mergeProgress(local, remote).grace).toBe(0)
    expect(mergeProgress(p({ grace: 1, graceWeek: '2026-11-23' }), remote).grace).toBe(1)
  })
})
