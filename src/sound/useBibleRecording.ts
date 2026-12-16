import { useCallback, useEffect, useRef, useState } from 'react'
import { soundManager } from './SoundManager'
import { estimatedWordStarts, wordAtTime } from './bibleWords'
import { readerAudio, type Cue, type NarrationRange } from './readerAudio'

type Recording = { file: string; cues: Cue[] }
type Catalog = Record<string, Recording>
type Status = 'idle' | 'playing' | 'paused'

const catalogs = import.meta.glob<Catalog>('../../content/bible-audio/*.json', { import: 'default' })
// Production streams the narration from the R2 bucket; dev serves the local files in public/.
const audioBase = (import.meta.env.VITE_BIBLE_AUDIO_BASE
  || (import.meta.env.PROD ? 'https://audio.apalavraemordem.com.br/audio/bible/2018' : '/audio/bible/2018')).replace(/\/+$/, '')

export function useBibleRecording(
  open: boolean,
  scope: string,
  book: string,
  chapter: number,
  verses: readonly (readonly [number, string])[] | undefined,
  firstVerse?: number,
  lastVerse?: number,
  onComplete?: () => void,
) {
  const load = catalogs[`../../content/bible-audio/${book}.json`]
  const [catalog, setCatalog] = useState<{ book: string; chapters: Catalog }>()
  const [status, setStatus] = useState<Status>('idle')
  const [active, setActive] = useState<{ verse: number; word: number }>()
  const [speed, setSpeed] = useState(1)
  const [error, setError] = useState<string | null>(null)
  const player = useRef<HTMLAudioElement | null>(null)
  const range = useRef<NarrationRange | null>(null)
  const wiring = useRef<AbortController | null>(null)
  const frame = useRef(0)
  const completed = useRef(onComplete)
  const textByVerse = useRef(new Map<number, string>())
  // Read by effect cleanups: they must know whether the reader closed or only the text changed.
  const openNow = useRef(open)
  openNow.current = open
  const unmounting = useRef(false)
  useEffect(() => { completed.current = onComplete }, [onComplete])
  useEffect(() => { textByVerse.current = new Map(verses) }, [verses])
  useEffect(() => {
    unmounting.current = false
    return () => { unmounting.current = true }
  }, [])

  useEffect(() => {
    if (!open || !load || catalog?.book === book) return
    let active = true
    void load().then(
      (chapters) => { if (active) setCatalog({ book, chapters }) },
      () => { if (active) setCatalog({ book, chapters: {} }) },
    )
    return () => { active = false }
  }, [open, book, load, catalog])

  const unwire = useCallback(() => {
    window.cancelAnimationFrame(frame.current)
    wiring.current?.abort()
    wiring.current = null
  }, [])

  const clear = useCallback(() => {
    unwire()
    const audio = player.current
    player.current = null
    range.current = null
    if (!audio) return
    readerAudio.narration.release(audio)
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }, [unwire])

  /** Follows the recording: current verse, current word, the end of the passage. */
  const wire = useCallback((media: HTMLAudioElement, { cues, first, start, end }: NarrationRange) => {
    unwire()
    const controller = new AbortController()
    wiring.current = controller
    const { signal } = controller
    let trackedVerse = -1
    let starts: number[] = []
    let trackedDuration = 0
    let currentWord = -1

    function finish() {
      if (player.current !== media) return
      clear()
      setStatus('idle')
      setActive(undefined)
      completed.current?.()
    }

    function sync() {
      if (player.current !== media || media.paused) return
      const time = media.currentTime
      if (time >= end) {
        finish()
        return
      }
      if (time < start) return
      for (let i = cues.length - 1; i >= first; i--) {
        if (time >= cues[i][1]) {
          const [verse, verseStart, measured] = cues[i]
          const duration = (cues[i + 1]?.[1] ?? media.duration) - verseStart
          const validDuration = Number.isFinite(duration) ? duration : 0
          if (trackedVerse !== i || trackedDuration !== validDuration) {
            starts = measured ?? estimatedWordStarts(textByVerse.current.get(verse) ?? '', Math.max(0, validDuration - 0.18))
            trackedVerse = i
            trackedDuration = validDuration
            currentWord = -2
          }
          const word = wordAtTime(starts, time - verseStart)
          if (word !== currentWord) {
            currentWord = word
            setActive({ verse, word })
          }
          return
        }
      }
    }

    function tick() {
      sync()
      if (player.current === media && !media.paused) frame.current = window.requestAnimationFrame(tick)
    }
    media.addEventListener('playing', () => {
      window.cancelAnimationFrame(frame.current)
      tick()
    }, { signal })
    media.addEventListener('play', () => setStatus('playing'), { signal })
    media.addEventListener('pause', () => {
      window.cancelAnimationFrame(frame.current)
      if (player.current === media && media.getAttribute('src')) setStatus('paused')
    }, { signal })
    media.addEventListener('timeupdate', sync, { signal })
    media.addEventListener('ended', finish, { signal })
    media.addEventListener('error', () => {
      if (player.current === media) fail()
    }, { signal })
    if (!media.paused) tick()
    // `fail` is declared below and only reads refs and setters.
  }, [clear, unwire])

  useEffect(() => {
    setStatus('idle')
    setActive(undefined)
    setError(null)
    // Opening on the chapter that kept playing after its reader closed: take it back.
    const adopted = open ? readerAudio.narration.adopt(book, chapter) : null
    if (adopted) {
      player.current = adopted.media
      range.current = adopted
      setSpeed(adopted.media.playbackRate)
      setStatus(adopted.media.paused ? 'paused' : 'playing')
      wire(adopted.media, adopted)
    }
    return () => {
      const audio = player.current
      const started = audio && range.current && (!audio.paused || audio.currentTime > range.current.start + 0.5)
      if (audio && started && (unmounting.current || !openNow.current)) {
        // The reader closed: the narration goes on, and the mini player shows it.
        unwire()
        player.current = null
        range.current = null
        readerAudio.narration.detach(audio)
        return
      }
      clear()
    }
    // book and chapter are part of scope.
  }, [open, scope, clear, wire, unwire])

  const loading = !!load && catalog?.book !== book
  const recording = catalog?.book === book ? catalog.chapters[chapter] : undefined

  function toggle() {
    if (!open) return
    let audio = player.current
    if (status === 'playing' && audio) {
      audio.pause()
      window.cancelAnimationFrame(frame.current)
      setStatus('paused')
      return
    }

    if (!audio) {
      if (!recording) return
      const cues = recording.cues
      const first = cues.findIndex(([number]) => number >= (firstVerse ?? 1))
      if (first < 0 || cues[first][0] > (lastVerse ?? Infinity)) return
      const start = cues[first][1]
      const end = cues.find(([number]) => number > (lastVerse ?? Infinity))?.[1] ?? Infinity
      const media = new Audio(`${audioBase}/${book}/${recording.file}`)
      const passage = { cues, first, start, end }
      audio = media
      player.current = media
      range.current = passage
      media.currentTime = start
      wire(media, passage)
      readerAudio.narration.claim(media, book, chapter, passage)
    }

    soundManager.stopNarration(0)
    soundManager.stopAmbient()
    audio.playbackRate = speed
    setError(null)
    setStatus('playing')
    const media = audio
    void media.play().catch((reason) => {
      if (player.current !== media || reason?.name === 'AbortError') return
      fail()
    })
  }

  function fail() {
    clear()
    setStatus('idle')
    setActive(undefined)
    setError('Não foi possível tocar a narração oficial. Tente novamente.')
  }

  function changeSpeed(rate: number) {
    setSpeed(rate)
    if (player.current) player.current.playbackRate = rate
  }

  const adoptedPlaying = !!player.current && !recording
  return { available: !!recording || adoptedPlaying, loading, status, verse: active?.verse, word: active?.word, speed, error, toggle, changeSpeed }
}
