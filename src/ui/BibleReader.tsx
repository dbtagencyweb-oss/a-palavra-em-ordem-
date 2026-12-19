import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'framer-motion'
import { Fragment, lazy, memo, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { livros, trilha } from '../content'
import { downloadBibleText, loadBibleText, offlineBookCount, type BibleText } from '../content/bibleText'
import { alignedLexiconSource, bibleLexiconSource, loadBookLexicon, originalWord, originalWords, type BookLexicon, type OriginalTerm } from '../content/bibleLexicon'
import { buildReadingLink, parseBibleLookup, type PassageChapter } from '../content/readingLink'
import { crossRefPassage, type CrossRef } from '../content/crossRefs'
import { readBibleChapters, setBibleChapterRead } from '../content/readingOrder'
import type { Livro } from '../content/types'
import { useBibleSpeech } from '../sound/useBibleSpeech'
import { useBibleRecording } from '../sound/useBibleRecording'
import { readerAudio } from '../sound/readerAudio'
import { bibleWords } from '../sound/bibleWords'
import { editVerseSpan, highlightColors, removeVerseSpan, spanAt, verseKey, verseSpans, type HighlightColor, type VerseMark, type VerseReference, type VerseSpan, type WordRange } from '../game/verseMarks'
import { selectedVerseWords, type VerseSelection } from './verseSelection'
import { useProgress } from '../store/ProgressContext'
import { BookmarkIcon, CheckIcon, ChevronIcon, CloseIcon, PauseIcon, PlayIcon, RepeatIcon, ShareIcon } from './icons'
import { Sheet } from './Sheet'
import { VerseAnnotationSheet, verseHighlightPalette } from './VerseAnnotationSheet'
import { ExploreScriptureContext, ScriptureMapLinks, useAtlasIntegration, type AtlasReaderNavigation } from '../atlas/AtlasIntegration'
import { entityKey, collections, type AtlasIndex, type AtlasKey } from '../content/atlasKnowledge'
import { ReadingSoundtrack } from './ReadingSoundtrack'
import { AaIcon, GlassPanel, GlassTrigger, ReaderSettings, revealChange, useReaderPrefs } from './ReaderChrome'
import './BibleReader.css'
import { GlassSelect } from './Glass'
import { ChapterSongs } from '../louvores/ChapterSongs'

const ShareSheet = lazy(() => import('./ShareSheet').then((module) => ({ default: module.ShareSheet })))

const SPEECH_SPEEDS = [0.8, 1, 1.25, 1.5]
const NO_MENTIONS: ReturnType<AtlasIndex['mentions']> = []
const mentionKind: Partial<Record<keyof typeof collections, string>> = { character: 'Personagem', people: 'Povo', place: 'Lugar', event: 'Acontecimento' }
/** One chip per record, however many times the verse names it. */
function uniqueMentions(mentions: ReturnType<AtlasIndex['mentions']>) {
  return [...new Map(mentions.map(({ record }) => [entityKey(record), record])).values()]
}
const SETTLE = [0.22, 1, 0.36, 1] as const

const NO_SELECTION: VerseSelection[] = []
type SelectedWord = { translated: string; reference: string; term: OriginalTerm }
type SelectedVerse = { reference: VerseReference; label: string; text: string; range?: WordRange }
type LookupWord = (word: string, index: number) => OriginalTerm | null
const languageTag = { hebraico: 'he', aramaico: 'arc', grego: 'grc' }

function verseText(text: string, wordIndex: number | undefined, lookup: LookupWord | undefined, onWord: (word: string, term: OriginalTerm) => void,
  mentions: ReturnType<AtlasIndex['mentions']>, onEntity: (key: AtlasKey) => void, spans: VerseSpan[], onSpan: (span: VerseSpan) => void) {
  if (!spans.length && !mentions.length && !lookup && (wordIndex === undefined || wordIndex < 0)) return text
  const words = bibleWords(text)
  if (!words.length) return text
  const highlighted = words[wordIndex ?? -1]
  // A name of several words is one button: marking part of it paints the whole name.
  const spanOf = (index: number) => {
    const name = mentions.find((item) => words[index].start >= item.start && words[index].start < item.end)
    return spans.find((span) => name
      ? words[span.start]?.start < name.end && words[Math.min(span.end, words.length) - 1].end > name.start
      : index >= span.start && index < span.end)
  }
  const pieces = words.map(({ word, start }, index) => {
    const mention = mentions.find((item) => start >= item.start && start < item.end)
    if (mention) {
      if (start !== mention.start) return null
      const name = text.slice(start, mention.end)
      const spoken = highlighted && highlighted.start >= start && highlighted.end <= mention.end
      return <Fragment key={start}>
        <button type="button" aria-label={`Abrir ${name} no Atlas · ${collections[mention.record.type]}`} aria-haspopup="dialog"
          className="reader-mention" onClick={() => onEntity(entityKey(mention.record))}>
          {spoken ? <>{text.slice(start, highlighted.start)}<mark data-current-word className="reader-mark">{highlighted.word}</mark>{text.slice(highlighted.end, mention.end)}</> : name}
        </button>
      </Fragment>
    }
    const term = lookup?.(word, index)
    const spoken = wordIndex === index ? <mark data-current-word className="reader-mark">{word}</mark> : word
    return <Fragment key={start}>
      {term ? <button type="button" onClick={() => onWord(word, term)} aria-haspopup="dialog"
        aria-label={`Ver ${word} no original`} className="reader-original">{spoken}</button> : spoken}
    </Fragment>
  })
  // Neighbouring words of one marked stretch share a single element, so the color runs under the spaces too.
  const out: JSX.Element[] = []
  // A name of several words is one piece, drawn on its first word: the gaps inside it are already there.
  const covered = (index: number) => mentions.some((mention) => words[index].start > mention.start && words[index].start < mention.end)
  const gap = (index: number) => covered(index) ? '' : text.slice(words[index - 1]?.end ?? 0, words[index].start)
  for (let index = 0; index < words.length;) {
    const span = spanOf(index)
    let next = index + 1
    if (span) while (next < words.length && spanOf(next) === span) next++
    const run = Array.from({ length: next - index }, (_, offset) => index + offset).map((at) => <Fragment key={at}>
      {at > index && gap(at)}{pieces[at]}
    </Fragment>)
    out.push(<Fragment key={index}>{gap(index)}{span ? <mark className="reader-span" data-note={span.note ? true : undefined} data-color={span.color ?? undefined}
      style={span.color ? { '--hl': verseHighlightPalette[span.color].fill } as CSSProperties : undefined} onClick={(event) => {
        // A tap opens the marking; names and original words inside it keep their own tap, and so does selecting.
        if (!(event.target as Element).closest('button') && window.getSelection()?.isCollapsed !== false) onSpan(span)
      }}>{run}</mark> : run}</Fragment>)
    index = next
  }
  return <>{out}{text.slice(words.at(-1)!.end)}</>
}

const TIP_KEY = 'pao:dica-conexoes'
function readTipSeen() {
  try { return localStorage.getItem(TIP_KEY) === '1' } catch { return true }
}
function markTipSeen() {
  try { localStorage.setItem(TIP_KEY, '1') } catch { /* private mode: the tip just shows again */ }
}

const VerseLine = memo(function VerseLine({ book, chapter, number, text, color, spans, lexicon, showOriginal, current, wordIndex, onWord, onAnnotation, mentions, onEntity, hint = false }: {
  /** Pulses the verse number: the first-time tip that it opens the verse's tools and connections. */
  hint?: boolean
  book: Livro
  chapter: number
  number: number
  text: string
  color?: HighlightColor | null
  spans?: VerseMark['spans']
  lexicon: BookLexicon | null
  showOriginal: boolean
  current: boolean
  wordIndex?: number
  onWord(word: SelectedWord): void
  onAnnotation(verse: SelectedVerse): void
  mentions: ReturnType<AtlasIndex['mentions']>
  onEntity(key: AtlasKey): void
}) {
  const reference = { bookId: book.id, chapter, verse: number }
  const label = `${book.nome} ${chapter}:${number}`
  const curated = showOriginal ? originalWords(reference) : undefined
  const aligned = showOriginal ? lexicon?.verses[`${chapter}:${number}`] : undefined
  const lookup: LookupWord | undefined = curated || aligned ? (word, index) => {
    const checked = curated && originalWord(curated, word)
    if (checked) return checked
    const strong = aligned?.[index]
    const term = strong && lexicon?.terms[strong]
    return term && strong ? { ...term, strong, automatic: true } : null
  } : undefined

  return <p aria-current={current || undefined} data-current-verse={current || undefined} data-verse={number}
    data-verse-color={color || undefined} className="reader-verse"
    style={color ? { '--hl': verseHighlightPalette[color].fill } as CSSProperties : undefined}>
    <sup className="reader-num" data-hint={hint || undefined}>
      <button type="button" aria-label={`Destacar versículo ${number}`} aria-haspopup="dialog"
        onClick={() => onAnnotation({ reference, label, text })}>{number}</button>
    </sup>
    <span data-verse-text>{verseText(text, wordIndex, lookup, (translated, term) => onWord({ translated, reference: label, term }), mentions, onEntity,
      verseSpans(spans), ({ start, end }) => onAnnotation({ reference, label, text, range: { start, end } }))}</span>
  </p>
})

interface Props {
  book: Livro
  open: boolean
  onClose(): void
  embedded?: boolean
  initialChapter?: number
  closeLabel?: string
  passageBackLabel?: string
  onBackToSearch?(): void
  /** The back button of a passage reader, when it differs from closing (e.g. back to the verse a connection came from). */
  onBackToPassage?(): void
  guided?: { chapter: number; last: boolean; onAdvance(): void }
  passage?: { reference: string; chapters: PassageChapter[] }
  atlas?: AtlasReaderNavigation
}

export function BibleReader({ book: initialBook, open, onClose, embedded = false, initialChapter = 1, closeLabel = 'Fechar leitor', passageBackLabel = 'Voltar à lição', onBackToSearch, onBackToPassage, guided, passage, atlas }: Props) {
  const present = useIsPresent()
  const reduced = !!useReducedMotion()
  const prefs = useReaderPrefs()
  const { index: atlasIndex, launch: launchAtlas } = useAtlasIntegration(open && present, atlas?.index)
  const [atlasLinks, setAtlasLinks] = useState(true)
  const { progress, update } = useProgress()
  const [continuous, setContinuous] = useState(false)
  const [autoNext, setAutoNext] = useState<{ scope: string; voice: boolean } | null>(null)
  const [continuousMessage, setContinuousMessage] = useState('')
  const [browsedBook, setBrowsedBook] = useState<Livro>()
  const [continuedVerse, setContinuedVerse] = useState<number>()
  const [selectedWord, setSelectedWord] = useState<SelectedWord | null>(null)
  const [annotation, setAnnotation] = useState<SelectedVerse | null>(null)
  // First-time tip for the verse connections: shown until the person opens a verse or closes it.
  const [connectionsTip, setConnectionsTip] = useState(() => !onBackToPassage && !readTipSeen())
  const dismissConnectionsTip = useCallback(() => { setConnectionsTip(false); markTipSeen() }, [])
  useEffect(() => { if (annotation && connectionsTip) dismissConnectionsTip() }, [annotation, connectionsTip, dismissConnectionsTip])
  const [connection, setConnection] = useState<{ ref: CrossRef; passage: NonNullable<ReturnType<typeof parseBibleLookup>>; from: SelectedVerse } | null>(null)
  const [selectedChapter, setSelectedChapter] = useState<number | null>(null)
  const [passageIndex, setPassageIndex] = useState(0)
  const [panel, setPanel] = useState<'settings' | 'chapters' | null>(null)
  const [headerHidden, setHeaderHidden] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [single, setSingle] = useState({ index: 0, direction: 1 })
  const passageChapter = passage?.chapters[passageIndex]
  const book = browsedBook ?? passageChapter?.book ?? initialBook
  const originalPassage = browsedBook ? undefined : passageChapter
  const excerpt = originalPassage?.firstVerse !== undefined || originalPassage?.lastVerse !== undefined
  const multiPassage = (passage?.chapters.length ?? 0) > 1
  const canBrowse = !guided && (!passage || (!!onBackToSearch && !multiPassage && !excerpt))
  const chapter = (canBrowse ? selectedChapter : null) ?? passageChapter?.chapter ?? guided?.chapter ?? initialChapter
  const [loaded, setLoaded] = useState<{ bookId: string; text: BibleText } | null>(null)
  const [loadedLexicon, setLoadedLexicon] = useState<{ bookId: string; data: BookLexicon } | null>(null)
  const [failedBook, setFailedBook] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [downloaded, setDownloaded] = useState<number | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [downloadFailed, setDownloadFailed] = useState(false)
  const [offlineOpen, setOfflineOpen] = useState(false)
  const [fallbackScope, setFallbackScope] = useState<string>()
  const body = useRef<HTMLDivElement>(null)
  const lastScroll = useRef(0)
  const closeButton = useRef<HTMLButtonElement>(null)
  const morph = useId()
  const offlineId = useId()
  const external = buildReadingLink(`${book.nome} ${chapter}`, trilha.linkLeitura.modelo)
  const text = loaded?.bookId === book.id ? loaded.text : null
  const lexicon = loadedLexicon?.bookId === book.id ? loadedLexicon.data : null
  const loadFailed = failedBook === book.id
  const verses = text?.[chapter]
  const firstVerse = continuedVerse ?? originalPassage?.firstVerse
  const lastVerse = originalPassage?.lastVerse
  const visibleVerses = firstVerse !== undefined || lastVerse !== undefined ? verses?.filter(([number]) =>
    number >= (firstVerse ?? 1) && number <= (lastVerse ?? Infinity),
  ) : verses
  const mentionsByVerse = useMemo(() => new Map(atlasIndex && verses ? verses.map(([number, text]) => [
    number, atlasIndex.mentions(text, { bookId: book.id, testament: book.testamento, chapter, firstVerse: number, lastVerse: number }),
  ] as const) : []), [atlasIndex, verses, book.id, book.testamento, chapter])
  const hasAtlasMentions = !!visibleVerses?.some(([number]) => mentionsByVerse.get(number)?.length)
  const onAtlasEntity = useCallback((entity: AtlasKey) => {
    if (atlas) atlas.onEntity(entity)
    else launchAtlas?.({ entity })
  }, [atlas, launchAtlas])
  const scope = JSON.stringify([book.id, chapter, passageIndex, passage?.reference, continuedVerse])
  const bookmarkKey = `${book.id}:${chapter}`
  const soundtrackKey = excerpt ? `${bookmarkKey}:${originalPassage?.firstVerse ?? ''}-${originalPassage?.lastVerse ?? ''}` : bookmarkKey
  const bookmarked = !!progress.bibleBookmarks?.[bookmarkKey]?.saved
  const chapterRead = useMemo(() => readBibleChapters(progress).has(bookmarkKey), [progress, bookmarkKey])
  const fallback = fallbackScope === scope
  const nextBook = chapter < book.capitulos ? book : livros[livros.findIndex((item) => item.id === book.id) + 1]
  const nextChapter = nextBook === book ? chapter + 1 : 1
  const speech = useBibleSpeech(open && present, scope, visibleVerses, () => advanceAudio(true))
  const recording = useBibleRecording(open && present && !fallback, scope, book.id, chapter, verses, firstVerse, lastVerse, () => advanceAudio(false))
  const official = recording.available && !fallback
  const playback = official ? recording : speech
  const singleVerse = originalPassage?.firstVerse !== undefined && originalPassage.firstVerse === lastVerse
  const canContinue = canBrowse || (!!onBackToSearch && singleVerse)
  const listenLabel = singleVerse ? 'Ouvir versículo' : excerpt ? 'Ouvir trecho' : 'Ouvir capítulo'

  function advanceAudio(voice: boolean) {
    if (!open || !present || !continuous || !canContinue) return
    const verse = singleVerse && lastVerse !== undefined ? verses?.find(([number]) => number > lastVerse)?.[0] : undefined
    const destinationBook = verse === undefined ? nextBook : book
    if (!destinationBook) return
    const destinationChapter = verse === undefined ? nextChapter : chapter
    const nextScope = JSON.stringify([destinationBook.id, destinationChapter, passageIndex, passage?.reference, verse])
    setAutoNext({ scope: nextScope, voice })
    if (voice) setFallbackScope(nextScope)
    setBrowsedBook(destinationBook)
    setSelectedChapter(destinationChapter)
    setContinuedVerse(verse)
  }

  // Each request starts playback once, even if a re-render replays this effect before it clears.
  const startedAutoNext = useRef<typeof autoNext>(null)
  useEffect(() => {
    if (!open || !present || !continuous || autoNext?.scope !== scope) return
    if (!loadFailed && (!text || recording.loading && !autoNext.voice)) return
    if (startedAutoNext.current === autoNext) return
    startedAutoNext.current = autoNext
    setAutoNext(null)
    const nextPlayer = autoNext.voice ? speech : recording
    if (!visibleVerses?.length || !nextPlayer.available) {
      setContinuousMessage('Reprodução pausada. O áudio não está disponível para este capítulo.')
      return
    }
    nextPlayer.toggle()
  }, [open, present, continuous, autoNext, scope, loadFailed, text, visibleVerses, speech, recording])

  useEffect(() => {
    if (!open || !present || !visibleVerses?.length) return
    update((current) => {
      const last = current.lastBibleReading
      if (last?.bookId === book.id && last.chapter === chapter) return current
      return { ...current, lastBibleReading: { bookId: book.id, chapter, updatedAt: new Date().toISOString() } }
    })
  }, [open, present, book.id, chapter, visibleVerses?.length, update])

  // "Ouvir daqui": the reader moves its start to the chosen verse, then plays once that text is in place.
  const [playFrom, setPlayFrom] = useState<string | null>(null)
  const startedPlayFrom = useRef<string | null>(null)
  function listenFrom(verse: number) {
    setAnnotation(null)
    cancelAutoNext()
    if (playback.status === 'playing') playback.toggle()
    setContinuedVerse(verse)
    startedPlayFrom.current = null
    setPlayFrom(JSON.stringify([book.id, chapter, passageIndex, passage?.reference, verse]))
  }
  useEffect(() => {
    if (!playFrom || playFrom !== scope || !open || recording.loading || startedPlayFrom.current === playFrom) return
    startedPlayFrom.current = playFrom
    setPlayFrom(null)
    if (playback.available && playback.status !== 'playing') playback.toggle()
  }, [playFrom, scope, open, recording.loading, playback])

  // While a reader is on screen the app's mini player steps aside.
  useEffect(() => {
    if (open && present) return readerAudio.readerOpened()
  }, [open, present])

  function cancelAutoNext() {
    setAutoNext(null)
    setContinuousMessage('')
  }

  useEffect(() => {
    if (open) return
    setAutoNext(null)
    setContinuousMessage('')
    setFallbackScope(undefined)
    setPanel(null)
    if (browsedBook) {
      setBrowsedBook(undefined)
      setSelectedChapter(null)
      setContinuedVerse(undefined)
    }
  }, [open, browsedBook])

  function toggleBookmark() {
    update((current) => ({
      ...current,
      bibleBookmarks: {
        ...current.bibleBookmarks,
        [bookmarkKey]: { bookId: book.id, chapter, saved: !current.bibleBookmarks?.[bookmarkKey]?.saved, updatedAt: new Date().toISOString() },
      },
    }))
  }

  function toggleChapterRead() {
    update((current) => setBibleChapterRead(current, bookmarkKey, !chapterRead))
  }
  const playLabel = playback.status === 'playing' ? 'Pausar áudio' : playback.status === 'paused' ? 'Retomar áudio' : listenLabel
  const spokenVerse = official ? recording.verse : speech.verseIndex === null ? undefined : visibleVerses?.[speech.verseIndex]?.[0]
  const spokenWord = playback.word
  const hasLexicon = !!visibleVerses?.some(([verse]) =>
    lexicon?.verses[`${chapter}:${verse}`] || originalWords({ bookId: book.id, chapter, verse }),
  )

  useEffect(() => {
    if (!open || text) return
    const controller = new AbortController()
    loadBibleText(book.id, controller.signal).then((result) => {
      if (!controller.signal.aborted) {
        setLoaded({ bookId: book.id, text: result })
        setFailedBook(null)
      }
    }).catch(() => {
      if (!controller.signal.aborted) setFailedBook(book.id)
    })
    return () => controller.abort()
  }, [open, book.id, attempt, text])

  useEffect(() => {
    if (!open || lexicon) return
    const controller = new AbortController()
    void loadBookLexicon(book.id, controller.signal).then((data) => {
      if (!controller.signal.aborted) setLoadedLexicon({ bookId: book.id, data })
    }).catch(() => { /* The verse text and any reviewed entries remain available. */ })
    return () => controller.abort()
  }, [open, book.id, lexicon])

  useEffect(() => {
    if (open && !downloading && 'caches' in window) {
      void offlineBookCount().then(setDownloaded).catch(() => setDownloaded(null))
    }
  }, [open, downloading])

  useEffect(() => {
    if (body.current) body.current.scrollTop = 0
    lastScroll.current = 0
    setHeaderHidden(false)
    setSelectedWord(null)
    setAnnotation(null)
    setSingle({ index: 0, direction: 1 })
  }, [book.id, chapter, passageIndex, continuedVerse, open])

  useEffect(() => {
    if (spokenVerse === undefined) return
    if (prefs.mode === 'versiculo') {
      const index = visibleVerses?.findIndex(([number]) => number === spokenVerse) ?? -1
      if (index >= 0) setSingle((current) => current.index === index ? current : { index, direction: index > current.index ? 1 : -1 })
      return
    }
    const container = body.current
    const targetWord = container?.querySelector('[data-current-word]') ?? container?.querySelector('[data-current-verse]')
    if (!container || !targetWord) return
    const bounds = container.getBoundingClientRect()
    const target = targetWord.getBoundingClientRect()
    if (target.top < bounds.top + 84 || target.bottom > bounds.bottom - 24) {
      container.scrollTop += target.top - bounds.top - 96
    }
  }, [spokenVerse, spokenWord, prefs.mode, visibleVerses])

  useEffect(() => {
    if (embedded && open) closeButton.current?.focus()
  }, [embedded, open])

  async function download() {
    setDownloading(true)
    setDownloadFailed(false)
    try {
      await downloadBibleText(setDownloaded)
    } catch {
      setDownloadFailed(true)
    } finally {
      setDownloading(false)
    }
  }

  const backLabel = onBackToSearch ? 'Voltar à busca' : passageBackLabel
  const showBack = !!(onBackToSearch || passage)
  const showArrows = canBrowse || multiPassage || !!onBackToSearch
  const canMarkRead = (canBrowse || (!guided && chapterRead)) && !!visibleVerses?.length && continuedVerse === undefined
  const title = excerpt || multiPassage ? passage?.reference ?? `${book.nome} ${chapter}` : `${book.nome} ${chapter}`

  function changeChapter(step: number) {
    cancelAutoNext()
    setContinuedVerse(undefined)
    if (canBrowse) setSelectedChapter(chapter + step)
    else if (multiPassage) setPassageIndex(passageIndex + step)
  }

  function onBodyScroll() {
    const top = body.current?.scrollTop ?? 0
    const delta = top - lastScroll.current
    if (Math.abs(delta) < 6) return
    lastScroll.current = top
    setHeaderHidden(delta > 0 && top > 90)
  }

  function moveVerse(step: number) {
    if (!visibleVerses) return
    const index = Math.min(Math.max(single.index + step, 0), visibleVerses.length - 1)
    if (index !== single.index) setSingle({ index, direction: step })
  }

  // Words selected with the finger or the mouse. The bar keeps them while its own buttons are pressed.
  const [selection, setSelection] = useState(NO_SELECTION)
  const selectable = open && present && !annotation && !connection && !selectedWord && !!visibleVerses?.length
  useEffect(() => {
    setSelection(NO_SELECTION)
    if (!selectable) return
    let timer = 0
    const read = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setSelection(body.current ? selectedVerseWords(body.current) : NO_SELECTION), 180)
    }
    document.addEventListener('selectionchange', read)
    return () => { window.clearTimeout(timer); document.removeEventListener('selectionchange', read) }
  }, [selectable, book.id, chapter])
  const clearSelection = () => { window.getSelection()?.removeAllRanges(); setSelection(NO_SELECTION) }
  const selectionMarked = selection.some(({ verse, range }) => spanAt(progress.verseMarks[verseKey({ bookId: book.id, chapter, verse })]?.spans, range))
  function paintSelection(color: HighlightColor | null) {
    const updatedAt = new Date().toISOString()
    update((current) => ({ ...current, verseMarks: selection.reduce((marks, { verse, range }) => {
      const reference = { bookId: book.id, chapter, verse }
      return color ? editVerseSpan(marks, reference, range, { color }, updatedAt) : removeVerseSpan(marks, reference, range, updatedAt)
    }, current.verseMarks) }))
    clearSelection()
  }
  function annotateSelection() {
    const [{ verse, range }] = selection
    const text = visibleVerses?.find(([number]) => number === verse)?.[1]
    clearSelection()
    if (text) setAnnotation({ reference: { bookId: book.id, chapter, verse }, label: `${book.nome} ${chapter}:${verse}`, text, range })
  }

  const singleIndex = Math.min(single.index, (visibleVerses?.length ?? 1) - 1)
  const verseLine = (number: number, verse: string) => (
    <VerseLine key={number} book={book} chapter={chapter} number={number} text={verse}
      color={progress.verseMarks[verseKey({ bookId: book.id, chapter, verse: number })]?.color?.value}
      spans={progress.verseMarks[verseKey({ bookId: book.id, chapter, verse: number })]?.spans}
      lexicon={lexicon} showOriginal={prefs.original} current={spokenVerse === number} wordIndex={spokenVerse === number ? spokenWord : undefined}
      onWord={setSelectedWord} onAnnotation={setAnnotation} mentions={(atlasLinks && mentionsByVerse.get(number)) || NO_MENTIONS} onEntity={onAtlasEntity}
      hint={connectionsTip && number === visibleVerses?.[0]?.[0]} />
  )

  const content = (
    <div className="reader" data-theme={prefs.resolvedTheme} data-mode={prefs.mode}
      style={{ '--reader-size': `${prefs.fontSize}px`, '--reader-leading': prefs.leadingValue } as CSSProperties}>
      <header className="reader-header" data-hidden={(headerHidden && !panel) || undefined}>
        {showBack && <button type="button" aria-label={backLabel} title={backLabel} onClick={onBackToSearch ?? onBackToPassage ?? onClose} className="reader-icon reader-press">
          <ChevronIcon size={20} className="rotate-180" />
        </button>}
        {canBrowse ? (
          <GlassTrigger morphId={`${morph}-chapters`} open={panel === 'chapters'} aria-haspopup="dialog" aria-label={`Escolher capítulo · ${book.nome} ${chapter}`}
            onClick={() => setPanel(panel === 'chapters' ? null : 'chapters')} className="reader-title-chip">
            <span className="truncate">{book.nome} <span className="reader-chip-num">{chapter}</span></span>
            <ChevronIcon size={14} className="shrink-0 rotate-90 opacity-70" />
          </GlassTrigger>
        ) : (
          <p className="reader-title-chip reader-title-static" title={title}><span className="reader-glass" aria-hidden="true" /><span className="reader-trigger-content truncate">{title}</span></p>
        )}
        <span className="flex-1" />
        <button type="button" aria-label={bookmarked ? 'Remover marcador' : 'Marcar capítulo'} title={bookmarked ? 'Remover marcador' : 'Marcar capítulo'} aria-pressed={bookmarked}
          className="reader-icon reader-press" onClick={toggleBookmark}>
          <BookmarkIcon size={19} className={bookmarked ? 'fill-current' : undefined} />
        </button>
        <button type="button" aria-label="Compartilhar este trecho" title="Compartilhar" aria-haspopup="dialog" className="reader-icon reader-press" onClick={() => setSharing(true)}>
          <ShareIcon size={19} />
        </button>
        <GlassTrigger morphId={`${morph}-settings`} open={panel === 'settings'} aria-haspopup="dialog" aria-label="Aparência e leitura" title="Aparência e leitura"
          onClick={() => setPanel(panel === 'settings' ? null : 'settings')} className="reader-icon">
          <AaIcon />
        </GlassTrigger>
        <button ref={closeButton} type="button" data-autofocus onClick={onClose} aria-label={closeLabel} title={closeLabel} className="reader-icon reader-icon-solid reader-press">
          <CloseIcon size={17} />
        </button>
      </header>

      <GlassPanel morphId={`${morph}-settings`} open={panel === 'settings'} onClose={() => setPanel(null)} label="Aparência e leitura" side="right">
        <ReaderSettings prefs={prefs} showOriginal={hasLexicon} showAtlas={hasAtlasMentions} atlasLinks={atlasLinks} onAtlasLinks={setAtlasLinks}
          onTheme={(theme, origin) => revealChange(origin, reduced || theme === prefs.theme, () => prefs.setTheme(theme))}
          onOffline={() => {
            setPanel(null)
            setOfflineOpen(true)
            if (body.current) body.current.scrollTop = 0
          }} />
      </GlassPanel>
      {canBrowse && <GlassPanel morphId={`${morph}-chapters`} open={panel === 'chapters'} onClose={() => setPanel(null)} label={`Capítulos de ${book.nome}`} side="left">
        <p className="reader-panel-title">{book.nome}</p>
        <div className="reader-chapters">
          {Array.from({ length: book.capitulos }, (_, i) => i + 1).map((number) => (
            <button key={number} type="button" aria-label={`Capítulo ${number}`} aria-current={number === chapter || undefined}
              className="reader-press" onClick={() => {
                cancelAutoNext()
                setContinuedVerse(undefined)
                setSelectedChapter(number)
                setPanel(null)
              }}>{number}</button>
          ))}
        </div>
      </GlassPanel>}

      <div ref={body} role="region" aria-label="Texto do capítulo" tabIndex={0} onScroll={onBodyScroll} className="reader-body">
        <div id={offlineId} hidden={!offlineOpen} className="reader-offline">
          <div className="flex items-start justify-between gap-2">
            <h3>Versão e leitura offline</h3>
            <button type="button" aria-label="Fechar versão e offline" className="reader-icon reader-press -mr-2 -mt-2" onClick={() => setOfflineOpen(false)}><CloseIcon size={15} /></button>
          </div>
          <p>Bíblia Livre (BLIVRE), edição de fevereiro de 2018. © Diego Santos, Mario Sérgio e Marco Teles. <a href="https://ebible.org/bible/details.php?id=porbr2018" target="_blank" rel="noreferrer">Fonte</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>.</p>
          {external && <a href={external} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold">Ler na NVI no YouVersion</a>}
          {downloaded !== null && (
            <div>
              {downloaded === livros.length ? <p role="status">Bíblia disponível offline neste dispositivo.</p> : (
                <button type="button" onClick={() => void download()} disabled={downloading} className="min-h-11 text-left font-semibold underline disabled:no-underline">
                  {downloading ? `Baixando… ${downloaded} de ${livros.length} livros` : 'Baixar Bíblia para ler offline'}
                </button>
              )}
              {downloadFailed && <p role="status">Download interrompido. Tente novamente para baixar os livros restantes.</p>}
            </div>
          )}
        </div>

        <motion.div key={scope} className="reader-page"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? .15 : .42, ease: SETTLE }}>
          <p className="reader-eyebrow"><span>Livro {String(book.ordem).padStart(2, '0')}</span> · {book.nome}</p>
          <h2 className="reader-heading" aria-label={(excerpt || multiPassage) && passage ? passage.reference : `${book.nome} ${chapter}`} aria-live="polite">Capítulo {chapter}</h2>
          {(excerpt || multiPassage) && passage && <p className="reader-reference">{passage.reference}</p>}

          <div className="reader-soundtrack">
            <ReadingSoundtrack active={open && present} narrating={playback.status === 'playing' || !!autoNext}
              passageKey={soundtrackKey} savedTrack={progress.bibleSoundtracks?.[soundtrackKey]?.trackId}
              onSave={(trackId) => update((current) => ({
                ...current,
                bibleSoundtracks: { ...current.bibleSoundtracks, [soundtrackKey]: { trackId, updatedAt: new Date().toISOString() } },
              }))} />
          </div>
          <ChapterSongs bookId={book.id} chapter={chapter} />

          {!text && !loadFailed && <p role="status" className="reader-muted">Carregando capítulo…</p>}
          {(loadFailed || (text && !verses)) && (
            <div role="status" className="reader-muted">
              <p>Não foi possível abrir o capítulo. Confira sua conexão e tente de novo.</p>
              <button type="button" className="mt-2 min-h-11 font-semibold underline" onClick={() => {
                setLoaded(null)
                setFailedBook(null)
                setAttempt((value) => value + 1)
              }}>Tentar novamente</button>
            </div>
          )}
          {verses && visibleVerses?.length === 0 && <p role="status" className="reader-muted">Não encontrei esses versículos na Bíblia Livre. Confira a numeração ou consulte a NVI em Versão e leitura offline.</p>}
          {!!visibleVerses?.length && (
            <div className="reader-text">
              {open && <ExploreScriptureContext atlas={atlas} index={atlasIndex} launch={launchAtlas} scope={{ bookId: book.id, chapter, firstVerse, lastVerse }} />}
              {open && <ScriptureMapLinks passages={[{ book, chapter, firstVerse, lastVerse }]} onMap={atlas?.onMaps} />}
              {prefs.mode === 'versiculo' ? (
                <div className="reader-single">
                  <AnimatePresence mode="popLayout" initial={false} custom={single.direction}>
                    <motion.div key={visibleVerses[singleIndex][0]} custom={single.direction} className="reader-single-card"
                      variants={{
                        enter: (direction: number) => reduced ? { opacity: 0 } : { opacity: 0, x: direction * 60, filter: 'blur(4px)' },
                        center: { opacity: 1, x: 0, filter: 'blur(0px)' },
                        exit: (direction: number) => reduced ? { opacity: 0 } : { opacity: 0, x: direction * -60, filter: 'blur(4px)' },
                      }}
                      initial="enter" animate="center" exit="exit"
                      transition={reduced ? { duration: .15 } : { type: 'spring', stiffness: 380, damping: 36 }}
                      drag={reduced ? false : 'x'} dragConstraints={{ left: 0, right: 0 }} dragElastic={.22}
                      onDragEnd={(_, info) => {
                        if (info.offset.x < -56 || info.velocity.x < -420) moveVerse(1)
                        else if (info.offset.x > 56 || info.velocity.x > 420) moveVerse(-1)
                      }}>
                      {verseLine(...visibleVerses[singleIndex])}
                      <p className="reader-single-ref">{book.nome} {chapter}:{visibleVerses[singleIndex][0]}</p>
                    </motion.div>
                  </AnimatePresence>
                  <div className="reader-single-nav">
                    <button type="button" aria-label="Versículo anterior" disabled={singleIndex <= 0} onClick={() => moveVerse(-1)} className="reader-icon reader-press"><ChevronIcon size={18} className="rotate-180" /></button>
                    <span aria-live="polite">{singleIndex + 1} de {visibleVerses.length}</span>
                    <button type="button" aria-label="Próximo versículo" disabled={singleIndex >= visibleVerses.length - 1} onClick={() => moveVerse(1)} className="reader-icon reader-press"><ChevronIcon size={18} /></button>
                  </div>
                </div>
              ) : visibleVerses.map(([number, verse]) => verseLine(number, verse))}
            </div>
          )}
        </motion.div>
      </div>

      <div className="reader-dock">
        {selection.length > 0 && (
          <div className="reader-selection" role="toolbar" aria-label="Marcar o trecho selecionado" onPointerDown={(event) => event.preventDefault()}>
            {highlightColors.map((key) => <button type="button" key={key} aria-label={`Marcar em ${verseHighlightPalette[key].name.toLowerCase()} · ${verseHighlightPalette[key].purpose}`} onClick={() => paintSelection(key)}>
              <i aria-hidden="true" style={{ background: verseHighlightPalette[key].fill }} />{verseHighlightPalette[key].purpose}
            </button>)}
            <button type="button" aria-label="Anotar o trecho" onClick={annotateSelection}><i aria-hidden="true" className="reader-selection-note">✎</i>Nota</button>
            {selectionMarked && <button type="button" aria-label="Remover a marcação do trecho" onClick={() => paintSelection(null)}><i aria-hidden="true" className="reader-selection-note"><CloseIcon size={13} /></i>Tirar</button>}
          </div>
        )}
        <AnimatePresence>
          {connectionsTip && !!visibleVerses?.length && (
            <motion.div key="xref-tip" className="reader-tip" role="status"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
              transition={{ duration: .3, ease: [.22, 1, .36, 1] }}>
              <span className="reader-tip-badge" aria-hidden="true">Novo</span>
              <p><strong>Conexões na Bíblia.</strong> Toque no número de um versículo para ver onde a Bíblia volta a falar disso.</p>
              <button type="button" aria-label="Fechar dica" onClick={dismissConnectionsTip} className="reader-tip-close"><CloseIcon size={15} /></button>
            </motion.div>
          )}
        </AnimatePresence>
        {(playback.available || recording.loading) && (
          <div className="reader-player">
            <button type="button" aria-label={playLabel} title={playLabel} disabled={recording.loading || !visibleVerses?.length} onClick={playback.toggle} className="reader-play reader-press">
              {playback.status === 'playing' ? <PauseIcon size={17} /> : <PlayIcon size={18} className="reader-play-icon" />}
            </button>
            <div className="min-w-0 flex-1">
              <p className="reader-player-title">{playback.status === 'idle' ? listenLabel : `Ouvindo · ${book.nome} ${chapter}`}</p>
              <p className="reader-player-sub">{spokenVerse !== undefined ? `Versículo ${spokenVerse}` : recording.loading ? 'Preparando áudio…' : continuous ? 'Reprodução contínua ativa' : official ? 'Narração da Bíblia' : 'Voz do aparelho'}</p>
            </div>
            {playback.status !== 'idle' && <span className="reader-eq" data-playing={playback.status === 'playing'} aria-hidden="true"><i /><i /><i /><i /></span>}
            {canContinue && <button type="button" aria-label="Reprodução contínua" title="Reprodução contínua" aria-pressed={continuous} className="reader-player-btn reader-press" onClick={() => { cancelAutoNext(); setContinuous(!continuous) }}><RepeatIcon size={18} /></button>}
            <GlassSelect label="Velocidade da narração" tone="dark" className="reader-speed" value={String(playback.speed)}
              options={SPEECH_SPEEDS.map((speed) => ({ value: String(speed), label: `${speed.toLocaleString('pt-BR')}×` }))}
              onChange={(next) => {
                const speed = Number(next)
                recording.changeSpeed(speed)
                speech.changeSpeed(speed)
              }} />
          </div>
        )}
        {(playback.error || continuousMessage) && (
          <div className="reader-alert">
            {continuousMessage && <p role="status">{continuousMessage}</p>}
            {playback.error && <>
              <p role="status">{playback.error}</p>
              {official && speech.available && <button type="button" className="min-h-8 font-semibold underline" onClick={() => {
                setFallbackScope(scope)
                speech.toggle()
              }}>Usar voz do aparelho</button>}
            </>}
          </div>
        )}
        <nav aria-label="Navegação de capítulos" className="reader-nav" data-arrows={showArrows || undefined}>
          {showArrows && <button type="button" aria-label={multiPassage ? 'Trecho anterior' : 'Capítulo anterior'} disabled={canBrowse ? chapter <= 1 : passageIndex <= 0}
            onClick={() => changeChapter(-1)} className="reader-icon reader-icon-solid reader-press"><ChevronIcon size={19} className="rotate-180" /></button>}
          {guided ? (
            <button type="button" disabled={!verses} onClick={guided.onAdvance} className="btn reader-primary reader-press">
              {guided.last ? 'Marcar capítulo como lido' : 'Marcar como lido e avançar'}
            </button>
          ) : canMarkRead ? (
            <button type="button" aria-label={chapterRead ? 'Desmarcar capítulo lido' : 'Marcar capítulo como lido'} aria-pressed={chapterRead} onClick={toggleChapterRead} className={chapterRead ? 'btn btn-olive reader-primary reader-press' : 'btn reader-primary reader-press'}>
              <CheckIcon size={15} />{chapterRead ? 'Capítulo lido' : 'Marcar como lido'}
            </button>
          ) : <span className="flex-1" />}
          {showArrows && <button type="button" aria-label={multiPassage ? 'Próximo trecho' : 'Próximo capítulo'} disabled={canBrowse ? chapter >= book.capitulos : passageIndex >= (passage?.chapters.length ?? 0) - 1}
            onClick={() => changeChapter(1)} className="reader-icon reader-icon-solid reader-press"><ChevronIcon size={19} /></button>}
        </nav>
      </div>
      {open && annotation && <VerseAnnotationSheet key={annotation.range ? `${annotation.label}:${annotation.range.start}` : annotation.label} {...annotation} initialRange={annotation.range} onClose={() => setAnnotation(null)}
        mentions={uniqueMentions(mentionsByVerse.get(annotation.reference.verse) ?? NO_MENTIONS).map((record) => ({
          id: entityKey(record), name: record.name, kind: mentionKind[record.type] ?? collections[record.type], type: record.type, recordId: record.id,
          open: () => { setAnnotation(null); onAtlasEntity(entityKey(record)) },
        }))}
        original={hasLexicon && (lexicon?.verses[`${chapter}:${annotation.reference.verse}`] || originalWords(annotation.reference))
          ? { on: prefs.original, toggle: () => prefs.setOriginal(!prefs.original) } : undefined}
        onListen={playback.available ? () => listenFrom(annotation.reference.verse) : undefined}
        onOpenConnection={(ref) => {
          const linkedPassage = parseBibleLookup(crossRefPassage(ref))
          if (!linkedPassage) return
          setConnection({ ref, passage: linkedPassage, from: annotation })
          setAnnotation(null)
        }} />}
      {open && connection && (
        <Sheet open onClose={() => setConnection(null)} label={`Conexão: ${connection.ref.label}`} className="!flex h-[95%] flex-col !overflow-hidden !p-0">
          <BibleReader book={connection.ref.book} open onClose={() => setConnection(null)} embedded passage={connection.passage}
            passageBackLabel={`Voltar a ${connection.from.label}`} closeLabel="Fechar conexão"
            onBackToPassage={() => { setAnnotation(connection.from); setConnection(null) }} />
        </Sheet>
      )}
      {open && sharing && <Suspense fallback={null}>
        <ShareSheet open onClose={() => setSharing(false)} reference={excerpt && passage && !multiPassage ? passage.reference : `${book.nome} ${chapter}`} />
      </Suspense>}
      {open && selectedWord && (
        <Sheet open onClose={() => setSelectedWord(null)} label={`Palavra no original: ${selectedWord.translated}`} className="!px-5">
          <header className="flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow">{selectedWord.reference} · {selectedWord.term.language}</p>
              <h2 className="mt-1 text-[25px]">{selectedWord.translated}</h2>
            </div>
            <button type="button" data-autofocus onClick={() => setSelectedWord(null)} aria-label="Fechar original"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-paper-2"><CloseIcon size={18} /></button>
          </header>
          <div className="mt-3 rounded-card border border-line bg-card p-4">
            <p className="text-xs font-semibold text-ink-3">Forma de dicionário (lema)</p>
            <p className="mt-2 font-serif text-[34px] leading-none" lang={languageTag[selectedWord.term.language]} dir="auto">{selectedWord.term.lemma}</p>
            <p className="mt-1 text-sm font-semibold text-gold-ink">{selectedWord.term.reading} · Strong {selectedWord.term.strong}</p>
            <p className="mt-3 text-sm text-ink-2">{selectedWord.term.meaning}</p>
          </div>
          {selectedWord.term.automatic ? (
            <p className="mt-3 text-xs leading-relaxed text-ink-3">
              Vínculo automático. Dados adaptados da <a className="underline" href={alignedLexiconSource} target="_blank" rel="noreferrer">Bíblia Interlinear</a>, sob <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>.
            </p>
          ) : (
            <p className="mt-3 text-xs leading-relaxed text-ink-3">
              Dados lexicais de <a className="underline" href={bibleLexiconSource} target="_blank" rel="noreferrer">STEPBible.org (Tyndale House, Cambridge)</a>, CC BY 4.0. Glosas em português adaptadas para o app.
            </p>
          )}
        </Sheet>
      )}
    </div>
  )
  if (embedded) return content
  return (
    <Sheet open={open} onClose={onClose} label={`Leitor da Bíblia: ${book.nome}`} className="!flex h-[95%] flex-col !overflow-hidden !p-0">
      {content}
    </Sheet>
  )
}
