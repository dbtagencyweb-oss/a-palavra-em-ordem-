import { describe, expect, it } from 'vitest'
import { createProgress } from '../game/progress'
import { mergeProgress } from '../game/merge'
import { activeLine, parseLyrics } from './access'
import { formatDuration, searchTracks, tracksForChapter, visibleTracks, type Track } from './catalog'
import { addToPlaylist, createPlaylist, deletePlaylist, favoriteIds, isFavorite, playlists, removeFromPlaylist, toggleFavorite } from './library'
import { levelsAt, waveBars } from './songWave'
import { createQueue, currentId, nextPos, nextRepeat, prevPos, setShuffle } from './queue'

const track = (id: string, extra: Partial<Track> = {}): Track => ({
  id, slug: id, titulo: id, album: null, genero: null, capa: null, audio: `semeador/${id}.m4a`, letra: null,
  duracao: null, referencias: [], devocional: null, ordem: 1, status: 'publicado', acesso: 'semeador', ...extra,
})

describe('queue', () => {
  const ids = ['a', 'b', 'c', 'd']
  it('plays in order and stops at the end without repeat', () => {
    const q = createQueue(ids, 'c')
    expect(currentId(q)).toBe('c')
    expect(nextPos(q, true)).toBe(3)
    expect(nextPos({ ...q, pos: 3 }, true)).toBeNull()
  })
  it('wraps with repeat all and stays with repeat one only when the song ends', () => {
    const q = createQueue(ids, 'd', false, 'all')
    expect(nextPos(q, true)).toBe(0)
    expect(prevPos({ ...q, pos: 0 })).toBe(3)
    const one = { ...q, repeat: 'one' as const }
    expect(nextPos(one, true)).toBe(q.pos)
    expect(nextPos(one, false)).toBe(0)
    expect(nextRepeat('off')).toBe('all')
    expect(nextRepeat('one')).toBe('off')
  })
  it('shuffles with the current song first and unshuffles back to it', () => {
    let seed = 0.3
    const random = () => (seed = (seed * 9301 + 0.49297) % 1)
    const q = createQueue(ids, 'b', true, 'off', random)
    expect(currentId(q)).toBe('b')
    expect(q.pos).toBe(0)
    expect([...q.order].sort()).toEqual([0, 1, 2, 3])
    const plain = setShuffle({ ...q, pos: 2 }, false)
    expect(currentId(plain)).toBe(currentId({ ...q, pos: 2 }))
    expect(plain.order).toEqual([0, 1, 2, 3])
  })
})

describe('catalog', () => {
  const list = [
    track('ardia', { titulo: 'Ardia o nosso coração', referencias: ['Lucas 24:13-35'] }),
    track('pastor', { titulo: 'Meu Pastor', genero: 'acustico', referencias: ['Salmos 23'] }),
    track('rascunho', { status: 'rascunho', referencias: ['Lucas 1'] }),
  ]
  it('hides drafts outside development', () => {
    expect(visibleTracks(list, false).map(({ id }) => id)).toEqual(['ardia', 'pastor'])
    expect(visibleTracks(list, true)).toHaveLength(3)
  })
  it('finds by title without accents, by genre and by Bible reference', () => {
    expect(searchTracks('coracao', list).map(({ id }) => id)).toEqual(['ardia'])
    expect(searchTracks('acústico', list).map(({ id }) => id)).toEqual(['pastor'])
    expect(searchTracks('Lucas 24', list).map(({ id }) => id)).toEqual(['ardia'])
    expect(searchTracks('lucas', list).map(({ id }) => id)).toEqual(['ardia', 'rascunho'])
    expect(searchTracks('Salmo 23:4', list).map(({ id }) => id)).toEqual(['pastor'])
    expect(searchTracks('Lucas 3', list)).toEqual([])
  })
  it('lists the songs of a chapter', () => {
    expect(tracksForChapter('lc', 24, list).map(({ id }) => id)).toEqual(['ardia'])
    expect(tracksForChapter('sl', 23, list).map(({ id }) => id)).toEqual(['pastor'])
  })
  it('formats durations', () => {
    expect(formatDuration(245.6)).toBe('4:06')
    expect(formatDuration(null)).toBe('')
  })
})

describe('lyrics', () => {
  it('reads synced and plain lyrics', () => {
    const synced = parseLyrics({ linhas: [{ t: 1, texto: 'um' }, { t: null, texto: '' }, { t: 5, texto: 'dois' }] })!
    expect(synced.sincronizada).toBe(true)
    expect(activeLine(synced, 0.5)).toBe(-1)
    expect(activeLine(synced, 3)).toBe(0)
    expect(activeLine(synced, 6)).toBe(2)
    const pause = parseLyrics({ linhas: [{ t: 1, texto: 'um' }, { t: 3, texto: '' }, { t: 12, texto: 'dois' }] })!
    expect(pause.sincronizada).toBe(true)
    expect(activeLine(pause, 5)).toBe(1)
    const plain = parseLyrics({ linhas: ['um', 'dois'] })!
    expect(plain.sincronizada).toBe(false)
    expect(activeLine(plain, 3)).toBe(-1)
    expect(parseLyrics({})).toBeNull()
  })
})

describe('sound wave', () => {
  it('reads the level at a time and sums the song up in bars', () => {
    const { onda } = parseLyrics({ linhas: [], onda: { grave: '0z', voz: '0z00' } })!
    expect(levelsAt(onda!, 0)).toEqual({ bass: 0, voice: 0 })
    expect(levelsAt(onda!, 0.05).bass).toBeCloseTo(0.5)
    expect(levelsAt(onda!, 99)).toEqual({ bass: 0, voice: 0 })
    const bars = waveBars(onda!, 2)
    expect(bars[0]).toBe(1)
    expect(bars[1]).toBe(0)
    expect(waveBars(null, 5)).toHaveLength(5)
  })
})

describe('favorites and playlists', () => {
  it('toggles favorites and keeps the latest change across devices', () => {
    const a = toggleFavorite('x', '2026-12-18T10:00:00Z')(createProgress())
    expect(isFavorite(a, 'x')).toBe(true)
    const b = toggleFavorite('x', '2026-12-18T11:00:00Z')(a)
    expect(favoriteIds(b)).toEqual([])
    for (const merged of [mergeProgress(a, b), mergeProgress(b, a)]) expect(isFavorite(merged, 'x')).toBe(false)
  })
  it('creates, fills and deletes playlists, and a deletion syncs', () => {
    let p = createPlaylist('p1', '  Manhã   de oração ', 'x', '2026-12-18T10:00:00Z')(createProgress())
    p = addToPlaylist('p1', 'y', '2026-12-18T10:01:00Z')(p)
    p = addToPlaylist('p1', 'y', '2026-12-18T10:02:00Z')(p)
    p = removeFromPlaylist('p1', 'x', '2026-12-18T10:03:00Z')(p)
    expect(playlists(p)).toMatchObject([{ nome: 'Manhã de oração', faixas: ['y'] }])
    const gone = deletePlaylist('p1', '2026-12-18T12:00:00Z')(p)
    expect(playlists(gone)).toEqual([])
    for (const merged of [mergeProgress(p, gone), mergeProgress(gone, p)]) expect(playlists(merged)).toEqual([])
  })
})
