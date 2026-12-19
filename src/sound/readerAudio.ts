// One audio session for the Bible reader, shared by the whole app.
// The reading soundtrack and the chapter narration live here instead of inside a reader,
// so closing the reader, changing chapters or moving between screens does not cut them off.
// While no reader is open, NowPlaying shows what is still playing.
import { useSyncExternalStore } from 'react'
import { soundManager } from './SoundManager'

export type Cue = [verse: number, seconds: number, wordStarts?: number[]]
export type NarrationRange = { cues: Cue[]; first: number; start: number; end: number }
export type SoundtrackTrack = { id: string; title: string; src: string; mood: string }

type Narration = NarrationRange & {
  media: HTMLAudioElement
  bookId: string
  chapter: number
  attached: boolean
  playing: boolean
  verse?: number
  listeners: AbortController
}

export type ReaderAudioState = {
  readersOpen: number
  /** The open reader is reading aloud, with the recording or the device voice. */
  speaking: boolean
  narration: { bookId: string; chapter: number; attached: boolean; playing: boolean; verse?: number } | null
  soundtrack: { track: SoundtrackTrack | null; playing: boolean; engaged: boolean; volume: number; continuous: boolean; error: boolean }
}

let state: ReaderAudioState = {
  readersOpen: 0,
  speaking: false,
  narration: null,
  soundtrack: { track: null, playing: false, engaged: false, volume: 25, continuous: false, error: false },
}
const listeners = new Set<() => void>()
let narration: Narration | null = null
let music: HTMLAudioElement | null = null
let queue: SoundtrackTrack[] = []
let inLesson = false
const holdListeners = new Set<() => void>()
let mediaSessionGuest = false

let notifying = false
function emit(next: Partial<ReaderAudioState>) {
  state = { ...state, ...next }
  applyVolume()
  updateMediaSession()
  // Tell React after the current task: a synchronous re-render here would run while the
  // reader is still inside its own effect (starting the next chapter) and replay it.
  if (notifying) return
  notifying = true
  queueMicrotask(() => {
    notifying = false
    listeners.forEach((listener) => listener())
  })
}
function setMusic(next: Partial<ReaderAudioState['soundtrack']>) {
  emit({ soundtrack: { ...state.soundtrack, ...next } })
}
function publishNarration() {
  emit({ narration: narration && {
    bookId: narration.bookId, chapter: narration.chapter, attached: narration.attached, playing: narration.playing, verse: narration.verse,
  } })
}

function applyVolume() {
  if (!music) return
  const voice = state.speaking || !!narration?.playing
  music.volume = state.soundtrack.volume / 100 * (voice ? 0.3 : 1)
}

// ---- Soundtrack ----
function musicElement() {
  if (music) return music
  const audio = new Audio()
  audio.preload = 'none'
  audio.addEventListener('play', () => setMusic({ playing: true, engaged: true, error: false }))
  audio.addEventListener('pause', () => setMusic({ playing: false }))
  audio.addEventListener('error', () => { if (audio.getAttribute('src')) setMusic({ playing: false, error: true }) })
  audio.addEventListener('ended', () => {
    setMusic({ playing: false })
    const current = state.soundtrack.track
    const next = current ? queue[queue.findIndex(({ id }) => id === current.id) + 1] : undefined
    if (state.soundtrack.continuous && next) playTrack(next, queue)
  })
  music = audio
  return audio
}

function loadTrack(track: SoundtrackTrack) {
  const audio = musicElement()
  if (state.soundtrack.track?.id === track.id) return audio
  audio.pause()
  audio.src = track.src
  audio.loop = !state.soundtrack.continuous
  setMusic({ track, playing: false, error: false })
  return audio
}

function playTrack(track: SoundtrackTrack, list: SoundtrackTrack[] = queue) {
  queue = list
  const audio = loadTrack(track)
  applyVolume()
  void audio.play().catch((reason) => {
    if (reason?.name !== 'AbortError') setMusic({ playing: false, error: true })
  })
}

// ---- Narration ----
function trackVerse(item: Narration) {
  const time = item.media.currentTime
  if (!item.attached && time >= item.end) {
    stopNarration()
    return
  }
  let verse: number | undefined
  for (let i = item.cues.length - 1; i >= item.first; i--) {
    if (time >= item.cues[i][1]) { verse = item.cues[i][0]; break }
  }
  if (verse !== item.verse) {
    item.verse = verse
    publishNarration()
  }
}

function stopNarration() {
  const item = narration
  if (!item) return
  narration = null
  item.listeners.abort()
  item.media.pause()
  item.media.removeAttribute('src')
  item.media.load()
  publishNarration()
}

export const readerAudio = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  },
  getState: () => state,

  /** A reader on screen hides the mini player; returns the matching "closed" call. */
  readerOpened() {
    emit({ readersOpen: state.readersOpen + 1 })
    return () => {
      emit({ speaking: false, readersOpen: Math.max(0, state.readersOpen - 1) })
      // Lessons have no mini player to stop it with, so nothing plays on after the reader closes.
      if (inLesson && !state.readersOpen) readerAudio.pauseAll()
    }
  },
  /** The reader's device voice also talks over the music. */
  setReaderDuck(on: boolean) {
    if (state.speaking !== on) emit({ speaking: on })
  },

  soundtrack: {
    load: loadTrack,
    play: playTrack,
    toggle(track: SoundtrackTrack, list: SoundtrackTrack[]) {
      if (state.soundtrack.track?.id === track.id && state.soundtrack.playing) {
        music?.pause()
        return
      }
      playTrack(track, list)
    },
    pause() {
      music?.pause()
      setMusic({ playing: false })
    },
    resume() {
      const track = state.soundtrack.track
      if (track) playTrack(track)
    },
    stop() {
      music?.pause()
      setMusic({ playing: false, engaged: false })
    },
    setVolume(volume: number) { setMusic({ volume }) },
    setContinuous(continuous: boolean) {
      if (music) music.loop = !continuous
      setMusic({ continuous })
    },
  },

  narration: {
    /** The reader started a recording: the session follows it for ducking, lock screen and hand-off. */
    claim(media: HTMLAudioElement, bookId: string, chapter: number, range: NarrationRange) {
      if (narration?.media === media) return
      if (narration) stopNarration()
      const controller = new AbortController()
      const item: Narration = { ...range, media, bookId, chapter, attached: true, playing: !media.paused, listeners: controller }
      narration = item
      const { signal } = controller
      media.addEventListener('play', () => { item.playing = true; publishNarration() }, { signal })
      media.addEventListener('pause', () => { item.playing = false; publishNarration() }, { signal })
      media.addEventListener('timeupdate', () => { if (!item.attached) trackVerse(item) }, { signal })
      media.addEventListener('ended', () => { if (!item.attached) stopNarration() }, { signal })
      media.addEventListener('error', () => { if (!item.attached) stopNarration() }, { signal })
      publishNarration()
    },
    /** The reader stopped its recording itself. */
    release(media: HTMLAudioElement) {
      if (narration?.media !== media) return
      narration.listeners.abort()
      narration = null
      publishNarration()
    },
    /** The reader closed while the recording was going: keep it playing on its own. */
    detach(media: HTMLAudioElement) {
      if (narration?.media !== media) return
      narration.attached = false
      trackVerse(narration)
      publishNarration()
    },
    /** A reader opened on the chapter being narrated takes the recording back. */
    adopt(bookId: string, chapter: number) {
      const item = narration
      if (!item || item.attached || item.bookId !== bookId || item.chapter !== chapter) return null
      item.attached = true
      publishNarration()
      return item
    },
    toggle() {
      const item = narration
      if (!item) return
      if (item.media.paused) void item.media.play().catch(() => stopNarration())
      else item.media.pause()
    },
    stop: stopNarration,
  },

  /** Lessons have their own audio: entering one holds the reader's sounds. */
  setInLesson(on: boolean) {
    inLesson = on
    if (on) readerAudio.pauseAll()
  },
  /** Holds the reader's sounds without forgetting them. */
  pauseAll() {
    narration?.media.pause()
    music?.pause()
    setMusic({ playing: false })
    holdListeners.forEach((listener) => listener())
  },
  /** Other players (the song library) hold too whenever the reader's sounds are held. */
  onHold(listener: () => void) {
    holdListeners.add(listener)
    return () => { holdListeners.delete(listener) }
  },
  /** While another player owns the lock screen, an idle reader session leaves it alone. */
  setMediaSessionGuest(on: boolean) {
    mediaSessionGuest = on
    if (!on) updateMediaSession()
  },
  stopAll() {
    stopNarration()
    music?.pause()
    setMusic({ playing: false, engaged: false })
  },
}

// One voice at a time: a scene that starts speaking (or its ambience) pauses the chapter and the music.
soundManager.onTakeover(() => readerAudio.pauseAll())

export function useReaderAudio() {
  return useSyncExternalStore(readerAudio.subscribe, readerAudio.getState)
}

// ---- Lock screen and headphone controls ----
let sessionKey = ''
function updateMediaSession() {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
  const session = navigator.mediaSession
  const voice = state.narration
  const track = state.soundtrack.engaged ? state.soundtrack.track : null
  const key = voice ? `n:${voice.bookId}:${voice.chapter}` : track ? `m:${track.id}` : ''
  if (!key && mediaSessionGuest) {
    sessionKey = ''
    return
  }
  session.playbackState = voice ? (voice.playing ? 'playing' : 'paused') : track ? (state.soundtrack.playing ? 'playing' : 'paused') : 'none'
  if (key === sessionKey) return
  sessionKey = key
  const actions: MediaSessionAction[] = ['play', 'pause', 'stop']
  if (!key) {
    session.metadata = null
    for (const action of actions) session.setActionHandler(action, null)
    return
  }
  session.metadata = new MediaMetadata({
    title: voice ? `${bookName(voice.bookId)} ${voice.chapter}` : track!.title,
    artist: voice ? 'Narração da Bíblia' : 'Trilha de leitura',
    album: 'A Palavra em Ordem',
    artwork: [{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
  })
  const primary = () => voice ? narration?.media : music
  session.setActionHandler('play', () => void primary()?.play())
  session.setActionHandler('pause', () => primary()?.pause())
  session.setActionHandler('stop', () => readerAudio.stopAll())
}

let names: Record<string, string> = {}
/** NowPlaying hands over the book names so this module stays free of content imports. */
export function registerBookNames(next: Record<string, string>) { names = next }
function bookName(id: string) { return names[id] ?? id }
