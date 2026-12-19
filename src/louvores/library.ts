// Favorites and personal playlists, kept in Progress so they sync with the account.
// Pure functions: the screen passes them to useProgress().update().
import type { Progress, SongPlaylist } from '../game/progress'

const now = () => new Date().toISOString()

export function isFavorite(progress: Progress, trackId: string) {
  return !!progress.songFavorites?.[trackId]?.on
}

/** Favorite ids, most recently added first. */
export function favoriteIds(progress: Progress) {
  return Object.entries(progress.songFavorites ?? {})
    .filter(([, mark]) => mark.on)
    .sort(([, a], [, b]) => (a.updatedAt < b.updatedAt ? 1 : -1))
    .map(([id]) => id)
}

export function toggleFavorite(trackId: string, at = now()) {
  return (progress: Progress): Progress => ({
    ...progress,
    songFavorites: { ...progress.songFavorites, [trackId]: { on: !isFavorite(progress, trackId), updatedAt: at } },
  })
}

export function playlists(progress: Progress): SongPlaylist[] {
  return Object.values(progress.songPlaylists ?? {})
    .filter((list) => !list.deleted)
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
}

function withPlaylist(id: string, change: (list: SongPlaylist) => SongPlaylist, at: string) {
  return (progress: Progress): Progress => {
    const list = progress.songPlaylists?.[id]
    if (!list || list.deleted) return progress
    return { ...progress, songPlaylists: { ...progress.songPlaylists, [id]: { ...change(list), updatedAt: at } } }
  }
}

export const cleanName = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, 40)

export function createPlaylist(id: string, name: string, firstTrack?: string, at = now()) {
  return (progress: Progress): Progress => ({
    ...progress,
    songPlaylists: {
      ...progress.songPlaylists,
      [id]: { id, nome: cleanName(name) || 'Minha playlist', faixas: firstTrack ? [firstTrack] : [], createdAt: at, updatedAt: at },
    },
  })
}

export const renamePlaylist = (id: string, name: string, at = now()) =>
  withPlaylist(id, (list) => ({ ...list, nome: cleanName(name) || list.nome }), at)

export const deletePlaylist = (id: string, at = now()) =>
  withPlaylist(id, (list) => ({ ...list, faixas: [], deleted: true }), at)

export const addToPlaylist = (id: string, trackId: string, at = now()) =>
  withPlaylist(id, (list) => list.faixas.includes(trackId) ? list : { ...list, faixas: [...list.faixas, trackId] }, at)

export const removeFromPlaylist = (id: string, trackId: string, at = now()) =>
  withPlaylist(id, (list) => ({ ...list, faixas: list.faixas.filter((track) => track !== trackId) }), at)

export function newPlaylistId() {
  return `pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}
