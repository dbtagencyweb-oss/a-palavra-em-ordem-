// Audio and lyrics come from the private "louvores" bucket. Storage policies decide who may sign
// a link (livre/ for any visitor, semeador/ only where can_access('louvores') is true, rascunho/ for
// nobody), so the check below only spares a request that the backend would refuse anyway.
// In development the files are served from private/audio/louvores/ by the localLouvores() Vite plugin;
// set VITE_LOUVORES_REMOTO=1 to test against the bucket instead.
import { getSupabase } from '../lib/supabase'
import type { Track } from './catalog'
import { parseWave, type SongWave } from './songWave'

const LINK_SECONDS = 60 * 60
const local = import.meta.env.DEV && import.meta.env.VITE_LOUVORES_REMOTO !== '1'
const signed = new Map<string, { url: string; until: number }>()

export function canPlay(track: Track, sowerAccess: boolean) {
  return track.acesso === 'livre' || sowerAccess
}

export async function signedUrl(path: string): Promise<string | null> {
  if (local) return `/__louvores/${path}`
  const cached = signed.get(path)
  if (cached && cached.until > Date.now()) return cached.url
  const sb = getSupabase()
  if (!sb) return null
  const { data, error } = await (await sb).storage.from('louvores').createSignedUrl(path, LINK_SECONDS)
  if (error || !data) return null
  // Re-sign five minutes before the link expires.
  signed.set(path, { url: data.signedUrl, until: Date.now() + (LINK_SECONDS - 300) * 1000 })
  return data.signedUrl
}

export interface LyricLine {
  /** Start time in seconds, when the lyrics are synced; null for plain lyrics. An empty texto is a stanza break or, with a time, where the instruments play alone. */
  t: number | null
  texto: string
}
export interface Lyrics { linhas: LyricLine[]; sincronizada: boolean; /** The real sound wave; a file may carry it before the lyrics are ready. */ onda?: SongWave }

const lyricsCache = new Map<string, Promise<Lyrics | null>>()

export function loadLyrics(track: Track): Promise<Lyrics | null> {
  if (!track.letra) return Promise.resolve(null)
  const path = track.letra
  let pending = lyricsCache.get(path)
  if (!pending) {
    pending = (async () => {
      const url = await signedUrl(path)
      if (!url) return null
      const response = await fetch(url)
      if (!response.ok) return null
      return parseLyrics(await response.json())
    })().catch(() => null)
    pending.then((value) => { if (!value) lyricsCache.delete(path) })
    lyricsCache.set(path, pending)
  }
  return pending
}

export function parseLyrics(raw: unknown): Lyrics | null {
  const lines = (raw as { linhas?: unknown })?.linhas
  if (!Array.isArray(lines)) return null
  const linhas: LyricLine[] = lines.flatMap((line) => {
    if (typeof line === 'string') return [{ t: null, texto: line }]
    if (!line || typeof (line as LyricLine).texto !== 'string') return []
    const t = (line as LyricLine).t
    return [{ t: typeof t === 'number' && Number.isFinite(t) ? t : null, texto: (line as LyricLine).texto }]
  })
  const onda = parseWave((raw as { onda?: unknown }).onda) ?? undefined
  if (!linhas.length && !onda) return null
  const timed = linhas.filter((line) => line.texto && line.t !== null)
  return { linhas, sincronizada: timed.length > 0 && timed.length === linhas.filter((line) => line.texto).length, onda }
}

/** The lyric line (or instrumental pause) playing at a given time: the last one that has started, or -1. */
export function activeLine(lyrics: Lyrics, time: number) {
  if (!lyrics.sincronizada) return -1
  let found = -1
  lyrics.linhas.forEach((line, index) => { if (line.t !== null && line.t <= time + 0.15) found = index })
  return found
}
