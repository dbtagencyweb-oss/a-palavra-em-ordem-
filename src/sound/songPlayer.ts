// The song library's player, shared by the whole app so music keeps going between screens.
// One voice at a time: starting a song stops the reader's narration and soundtrack; the reader
// starting either of them, a lesson, or a scene that takes over the sound pauses the song.
// Audio is never preloaded: each file is signed and fetched only when it is played.
import { useSyncExternalStore } from 'react'
import { coverUrl, trackById, trackCover, type Track } from '../louvores/catalog'
import { signedUrl } from '../louvores/access'
import { createQueue, currentId, moveTo, nextPos, nextRepeat, prevPos, setShuffle, type Queue, type Repeat } from '../louvores/queue'
import { readerAudio } from './readerAudio'
import { soundManager } from './SoundManager'

export type SongPlayerState = {
  trackId: string | null
  /** Ids in play order, for the "next up" list. */
  upNext: string[]
  playing: boolean
  loading: boolean
  error: boolean
  time: number
  duration: number
  shuffle: boolean
  repeat: Repeat
  /** Something was played and not closed: the mini player shows. */
  engaged: boolean
  /** The full player sheet is open. */
  expanded: boolean
  volume: number
}

let state: SongPlayerState = {
  trackId: null, upNext: [], playing: false, loading: false, error: false, time: 0, duration: 0,
  shuffle: false, repeat: 'off', engaged: false, expanded: false, volume: 0.9,
}
let queue: Queue | null = null
let audio: HTMLAudioElement | null = null
let loadToken = 0
const listeners = new Set<() => void>()

function emit(next: Partial<SongPlayerState>) {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

function upNext(q: Queue | null) {
  return q ? q.order.slice(q.pos + 1).map((index) => q.ids[index]) : []
}

function element() {
  if (audio) return audio
  const media = new Audio()
  media.preload = 'none'
  media.volume = state.volume
  media.addEventListener('play', () => { emit({ playing: true, error: false }); claimSession() })
  media.addEventListener('pause', () => { emit({ playing: false }); sessionState() })
  media.addEventListener('waiting', () => emit({ loading: true }))
  media.addEventListener('playing', () => emit({ loading: false }))
  media.addEventListener('loadedmetadata', () => emit({ duration: Number.isFinite(media.duration) ? media.duration : state.duration }))
  media.addEventListener('timeupdate', () => {
    // A few updates a second is enough for the bar and the lyrics.
    if (Math.abs(media.currentTime - state.time) >= 0.2 || media.currentTime < state.time) emit({ time: media.currentTime })
  })
  media.addEventListener('ended', () => advance(true))
  media.addEventListener('error', () => { if (media.getAttribute('src')) emit({ playing: false, loading: false, error: true }) })
  audio = media
  return media
}

async function start(track: Track) {
  const token = ++loadToken
  const media = element()
  media.pause()
  emit({ trackId: track.id, upNext: upNext(queue), engaged: true, loading: true, error: false, time: 0, duration: track.duracao ?? 0 })
  readerAudio.stopAll()
  const src = await signedUrl(track.audio).catch(() => null)
  if (token !== loadToken) return
  if (!src) {
    emit({ loading: false, playing: false, error: true })
    return
  }
  media.src = src
  void media.play().catch((reason) => {
    if (token === loadToken && reason?.name !== 'AbortError') emit({ playing: false, loading: false, error: true })
  })
  // Sign (not download) the next song, so it starts without waiting.
  const following = queue && nextPos(queue, false)
  const nextTrack = queue && following !== null ? trackById(queue.ids[queue.order[following]]) : undefined
  if (nextTrack && nextTrack.id !== track.id) void signedUrl(nextTrack.audio).catch(() => null)
}

function playAt(pos: number) {
  if (!queue) return
  queue = moveTo(queue, pos)
  const track = trackById(currentId(queue))
  if (track) void start(track)
}

function advance(auto: boolean) {
  if (!queue) return
  const pos = nextPos(queue, auto)
  if (pos === null) {
    emit({ playing: false, time: 0 })
    if (audio) audio.currentTime = 0
    return
  }
  if (auto && pos === queue.pos && audio) {
    audio.currentTime = 0
    void audio.play().catch(() => undefined)
    return
  }
  playAt(pos)
}

export const songPlayer = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  },
  getState: () => state,
  /** The exact playing time, for what moves on every frame (state.time changes a few times a second). */
  now: () => audio && !state.loading ? audio.currentTime : state.time,

  /** Plays `startId` with `ids` as the queue (an album, a playlist, the search results...). */
  playList(ids: string[], startId: string, options: { shuffle?: boolean } = {}) {
    const shuffle = options.shuffle ?? state.shuffle
    queue = createQueue(ids, startId, shuffle, state.repeat)
    emit({ shuffle })
    playAt(queue.pos)
  },
  toggle() {
    if (state.playing) songPlayer.pause()
    else songPlayer.resume()
  },
  pause() { audio?.pause() },
  resume() {
    if (!queue) return
    if (!audio?.getAttribute('src') || state.error) return playAt(queue.pos)
    readerAudio.stopAll()
    void audio.play().catch(() => emit({ error: true }))
  },
  next() { advance(false) },
  prev() {
    if (!queue) return
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0
      emit({ time: 0 })
      return
    }
    playAt(prevPos(queue))
  },
  /** Plays a song already in the queue. */
  jumpTo(trackId: string) {
    if (!queue) return
    const pos = queue.order.findIndex((index) => queue!.ids[index] === trackId)
    if (pos >= 0) playAt(pos)
  },
  seek(seconds: number) {
    if (!audio) return
    const end = state.duration || audio.duration || 0
    audio.currentTime = Math.max(0, end ? Math.min(seconds, end - 0.25) : seconds)
    emit({ time: audio.currentTime })
  },
  toggleShuffle() {
    const shuffle = !state.shuffle
    if (queue) queue = setShuffle(queue, shuffle)
    emit({ shuffle, upNext: upNext(queue) })
  },
  cycleRepeat() {
    const repeat = nextRepeat(state.repeat)
    if (queue) queue = { ...queue, repeat }
    emit({ repeat, upNext: upNext(queue) })
  },
  setVolume(volume: number) {
    if (audio) audio.volume = volume
    emit({ volume })
  },
  setExpanded(expanded: boolean) { emit({ expanded }) },
  /** Closes the player: stops the song and hides the mini player. */
  stop() {
    loadToken++
    audio?.pause()
    audio?.removeAttribute('src')
    audio?.load()
    queue = null
    emit({ trackId: null, upNext: [], playing: false, loading: false, error: false, time: 0, duration: 0, engaged: false, expanded: false })
    releaseSession()
  },
}

// The reader starting its narration or soundtrack, a lesson or a scene: the song steps aside.
readerAudio.subscribe(() => {
  const reader = readerAudio.getState()
  if (state.playing && (reader.narration?.playing || reader.soundtrack.playing)) audio?.pause()
  // The reader took the lock screen: the next song play writes it again.
  if (reader.narration || reader.soundtrack.engaged) sessionTrack = null
})
readerAudio.onHold(() => audio?.pause())
soundManager.onTakeover(() => audio?.pause())

export function useSongPlayer() {
  return useSyncExternalStore(songPlayer.subscribe, songPlayer.getState)
}

// ---- Lock screen and headphone controls ----
let sessionTrack: string | null = null
function claimSession() {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
  const session = navigator.mediaSession
  readerAudio.setMediaSessionGuest(true)
  const track = trackById(state.trackId ?? undefined)
  if (track && sessionTrack !== track.id) {
    sessionTrack = track.id
    const cover = trackCover(track)
    session.metadata = new MediaMetadata({
      title: track.titulo,
      artist: 'A Palavra em Ordem',
      album: 'Louvores',
      artwork: cover
        ? [{ src: coverUrl(cover, 'thumb'), sizes: '320x320', type: 'image/webp' }, { src: coverUrl(cover, 'full'), sizes: '1200x1200', type: 'image/webp' }]
        : [{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
    })
  }
  session.setActionHandler('play', () => songPlayer.resume())
  session.setActionHandler('pause', () => songPlayer.pause())
  session.setActionHandler('stop', () => songPlayer.stop())
  session.setActionHandler('previoustrack', () => songPlayer.prev())
  session.setActionHandler('nexttrack', () => songPlayer.next())
  try {
    session.setActionHandler('seekto', (details) => { if (details.seekTime !== undefined) songPlayer.seek(details.seekTime) })
  } catch { /* older browsers */ }
  sessionState()
}
function sessionState() {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !sessionTrack) return
  navigator.mediaSession.playbackState = state.playing ? 'playing' : 'paused'
}
function releaseSession() {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !sessionTrack) return
  sessionTrack = null
  const session = navigator.mediaSession
  session.metadata = null
  session.playbackState = 'none'
  for (const action of ['play', 'pause', 'stop', 'previoustrack', 'nexttrack', 'seekto'] as MediaSessionAction[]) {
    try { session.setActionHandler(action, null) } catch { /* unsupported action */ }
  }
  readerAudio.setMediaSessionGuest(false)
}
