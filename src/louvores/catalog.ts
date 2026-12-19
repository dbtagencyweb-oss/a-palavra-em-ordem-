// The music library's public catalog: albums, genres and tracks from content/louvores.json.
// Audio and lyrics are not here: they live in the private "louvores" bucket (see access.ts).
import data from '../../content/louvores.json'
import { findBibleBook, leadingBibleBook, parsePassage, type PassageChapter } from '../content/readingLink'

export type TrackStatus = 'rascunho' | 'em_revisao' | 'publicado'
export type TrackAccess = 'livre' | 'semeador'

export interface Album { id: string; titulo: string; descricao: string | null; capa: string | null; destaque: boolean; ordem: number }
export interface Genre { id: string; nome: string }
export interface Track {
  id: string
  slug: string
  titulo: string
  album: string | null
  genero: string | null
  capa: string | null
  audio: string
  letra: string | null
  /** Real duration in seconds, measured from the file by the preparation script. */
  duracao: number | null
  referencias: string[]
  devocional: string | null
  ordem: number
  status: TrackStatus
  acesso: TrackAccess
}

export const texts = data
export const genres = data.generos as Genre[]
export const albums = [...(data.albuns as Album[])].sort((a, b) => a.ordem - b.ordem)
const allTracks = data.faixas as Track[]

/** Production shows only published tracks; development also lists drafts, marked as such. */
export function visibleTracks(list: Track[] = allTracks, dev = import.meta.env.DEV): Track[] {
  return list.filter((track) => dev || track.status === 'publicado')
}
export const tracks = visibleTracks()

export const trackById = (id: string | undefined) => tracks.find((track) => track.id === id || track.slug === id)
export const albumById = (id: string | null | undefined) => albums.find((album) => album.id === id)
export const genreById = (id: string | null | undefined) => genres.find((genre) => genre.id === id)

export function albumTracks(albumId: string, list = tracks) {
  return list.filter((track) => track.album === albumId).sort((a, b) => a.ordem - b.ordem || a.titulo.localeCompare(b.titulo))
}
export function genreTracks(genreId: string, list = tracks) {
  return list.filter((track) => track.genero === genreId)
}
/** Genres and albums with at least one visible track. */
export const usedGenres = (list = tracks) => genres.filter((genre) => list.some((track) => track.genero === genre.id))
export const usedAlbums = (list = tracks) => albums.filter((album) => list.some((track) => track.album === album.id))

// ---- Covers ----
/** Each cover ships as <name>.webp (up to 1200 px) and <name>-320.webp (lists and the mini player). */
export interface Cover { kind: 'album' | 'track'; name: string }
export function trackCover(track: Track): Cover | null {
  if (track.capa) return { kind: 'track', name: track.capa }
  const album = albumById(track.album)
  return album?.capa ? { kind: 'album', name: album.capa } : null
}
export function albumCover(album: Album): Cover | null {
  return album.capa ? { kind: 'album', name: album.capa } : null
}
export function coverUrl(cover: Cover, size: 'thumb' | 'full') {
  const folder = cover.kind === 'album' ? 'albuns' : 'capas'
  return `/louvores/${folder}/${cover.name}${size === 'thumb' ? '-320' : ''}.webp`
}

// ---- Bible references ----
export function trackPassages(track: Track): { reference: string; chapters: PassageChapter[] }[] {
  return track.referencias.flatMap((reference) => {
    const chapters = parsePassage(reference)
    return chapters ? [{ reference, chapters }] : []
  })
}
/** Tracks whose references touch a chapter (for the reader's "Louvor" chip). */
export function tracksForChapter(bookId: string, chapter: number, list = tracks) {
  return list.filter((track) => trackPassages(track).some(({ chapters }) =>
    chapters.some((item) => item.book.id === bookId && item.chapter === chapter)))
}

// ---- Search ----
export const normalize = (value: string) =>
  value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** A query like "Lucas", "lucas 24" or "Salmo 23:1": the book and, when given, the chapter. */
function referenceQuery(query: string): { bookId: string; chapter?: number } | null {
  const passage = parsePassage(query)
  if (passage) return { bookId: passage[0].book.id, chapter: passage[0].chapter }
  const book = findBibleBook(query) ?? (query.trim().length >= 3 ? leadingBibleBook(query) : undefined)
  return book && normalize(query).replace(/\d+$/, '').trim().length >= 2 ? { bookId: book.id } : null
}

export function searchTracks(query: string, list = tracks): Track[] {
  const q = normalize(query)
  if (!q) return []
  const reference = referenceQuery(query)
  return list.filter((track) => {
    const fields = [track.titulo, albumById(track.album)?.titulo ?? '', genreById(track.genero)?.nome ?? '', ...track.referencias]
    if (fields.some((field) => normalize(field).includes(q))) return true
    if (!reference) return false
    return trackPassages(track).some(({ chapters }) => chapters.some((item) =>
      item.book.id === reference.bookId && (reference.chapter === undefined || item.chapter === reference.chapter)))
  })
}

export function formatDuration(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(seconds)) return ''
  const total = Math.max(0, Math.round(seconds))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
