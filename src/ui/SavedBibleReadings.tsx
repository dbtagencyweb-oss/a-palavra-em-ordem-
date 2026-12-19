import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { livros } from '../content'
import { loadBibleText, type BibleText } from '../content/bibleText'
import { highlightColors, verseKey, verseSpans, type HighlightColor, type VerseMark, type WordRange } from '../game/verseMarks'
import { bibleWords } from '../sound/bibleWords'
import { useProgress } from '../store/ProgressContext'
import { BibleReader } from './BibleReader'
import { ReadingBookmarks } from './ReadingBookmarks'
import { CheckIcon } from './icons'
import { VerseAnnotationSheet, verseHighlightPalette } from './VerseAnnotationSheet'
import './SavedReadings.css'

/** A saved card: a whole verse, or a stretch of one. */
type Saved = VerseMark & { range?: WordRange }

export function SavedBibleReadings({ backLabel }: { backLabel: string }) {
  const { progress } = useProgress()
  const reduced = useReducedMotion()
  const [color, setColor] = useState<HighlightColor | 'all'>('all')
  const [selected, setSelected] = useState<{ mark: Saved; action: 'read' | 'edit' } | null>(null)
  const all = useMemo(() => Object.values(progress.verseMarks)
    .flatMap((mark): Saved[] => [mark, ...verseSpans(mark.spans).map(({ start, end, color, note, updatedAt }) => ({
      bookId: mark.bookId, chapter: mark.chapter, verse: mark.verse, range: { start, end },
      color: { value: color, updatedAt }, note: { value: note, updatedAt },
    }))])
    .filter((mark) => mark.color?.value || mark.note?.value)
    .sort((a, b) => lastEdit(b).localeCompare(lastEdit(a))), [progress.verseMarks])
  const marks = all.filter((mark) => color === 'all' || mark.color?.value === color)
  const counts = Object.fromEntries(highlightColors.map((key) => [key, all.filter((mark) => mark.color?.value === key).length]))
  const notes = all.filter((mark) => mark.note?.value).length
  const bookIds = [...new Set(all.map((mark) => mark.bookId))].join(',')
  const texts = useBookTexts(bookIds)
  const verseOf = (mark: VerseMark) => texts[mark.bookId]?.[mark.chapter]?.find(([number]) => number === mark.verse)?.[1]
  const excerptOf = (mark: Saved) => {
    const verse = verseOf(mark)
    if (!verse || !mark.range) return verse
    const words = bibleWords(verse)
    return verse.slice(words[mark.range.start]?.start, words[mark.range.end - 1]?.end)
  }
  const selectedMark = selected?.mark
  const selectedBook = selectedMark && livros.find((book) => book.id === selectedMark.bookId)

  return (
    <div className="pb-6">
      <ReadingBookmarks />
      {all.length > 0 && <p className="saved-summary">
        <strong>{all.length}</strong> {all.length === 1 ? 'destaque guardado' : 'destaques guardados'}
        {notes > 0 && <> · <strong>{notes}</strong> {notes === 1 ? 'nota' : 'notas'}</>}
      </p>}
      <div className="saved-filter" role="group" aria-label="Filtrar por cor">
        <button type="button" onClick={() => setColor('all')} aria-pressed={color === 'all'} className="saved-filter-item">
          <span className="saved-filter-swatch saved-filter-all" aria-hidden="true">{all.length}</span>
          Todas
        </button>
        {highlightColors.map((key) => {
          const paint = verseHighlightPalette[key]
          const active = color === key
          return <button type="button" key={key} onClick={() => setColor(key)} aria-pressed={active} aria-label={`${paint.name} · ${paint.purpose}`}
            className="saved-filter-item">
            <span className="saved-filter-swatch" aria-hidden="true" style={{ background: paint.fill, '--ring': paint.border } as CSSProperties}>
              {active ? <CheckIcon size={13} /> : counts[key] || ''}
            </span>
            <span aria-hidden="true">{paint.purpose}</span>
          </button>
        })}
      </div>
      {marks.length === 0 ? (
        <div className="saved-empty">
          <img src="/media/ui/logo-cobre-160.png" alt="" width={52} height={51} loading="lazy" />
          <strong>{color === 'all' ? 'Seus destaques aparecem aqui' : `Nada marcado para ${verseHighlightPalette[color].purpose.toLowerCase()}`}</strong>
          <p>{color === 'all' ? 'No leitor, segure e arraste sobre as palavras, ou toque no número do versículo, para marcar ou escrever uma nota.' : 'Nenhum versículo marcado com esta cor.'}</p>
        </div>
      ) : (
        <ul className="saved-list">
          <AnimatePresence initial={false}>
          {marks.map((mark) => {
            const book = livros.find((entry) => entry.id === mark.bookId)
            if (!book) return null
            const paint = mark.color?.value && verseHighlightPalette[mark.color.value]
            const date = paint ? mark.color?.updatedAt : mark.note?.updatedAt
            const verse = excerptOf(mark)
            return <motion.li key={`${verseKey(mark)}${mark.range ? `:${mark.range.start}-${mark.range.end}` : ''}`} layout={!reduced} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <article className="saved-card" data-painted={paint ? true : undefined}
                style={paint ? { '--paint': paint.fill, '--paint-ring': paint.border } as CSSProperties : undefined}>
                <header>
                  <h3>{book.nome} {mark.chapter}:{mark.verse}{mark.range && <small className="saved-card-part"> · trecho</small>}</h3>
                  {paint && <span className="saved-card-purpose">{paint.purpose}</span>}
                </header>
                {verse && <p className="saved-card-verse"><span>{mark.range ? `“${verse}”` : verse}</span></p>}
                {mark.note?.value && <p className="saved-card-note">{mark.note.value}</p>}
                {date && <p className="saved-card-date">{paint ? 'Marcado em' : 'Anotado em'} <time dateTime={date}>{new Date(date).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '')}</time></p>}
                <footer>
                  <button type="button" className="saved-card-read" onClick={() => setSelected({ mark, action: 'read' })}>Ler versículo</button>
                  <button type="button" className="saved-card-link" onClick={() => setSelected({ mark, action: 'edit' })}>{mark.note?.value ? 'Editar nota' : 'Adicionar nota'}</button>
                </footer>
              </article>
            </motion.li>
          })}
          </AnimatePresence>
        </ul>
      )}
      {selected && selectedBook && selectedMark && (selected.action === 'edit' ? (
        <VerseAnnotationSheet reference={selectedMark} initialRange={selectedMark.range} startWithNote label={`${selectedBook.nome} ${selectedMark.chapter}:${selectedMark.verse}`}
          text={verseOf(selectedMark)} onClose={() => setSelected(null)} />
      ) : (
        <BibleReader book={selectedBook} open onClose={() => setSelected(null)} passageBackLabel={backLabel}
          passage={{ reference: `${selectedBook.nome} ${selectedMark.chapter}:${selectedMark.verse}`, chapters: [{ book: selectedBook, chapter: selectedMark.chapter, firstVerse: selectedMark.verse, lastVerse: selectedMark.verse }] }} />
      ))}
    </div>
  )
}

/** The text of each book with a saved verse (comma-separated ids), from the offline cache or the network. */
function useBookTexts(bookIds: string) {
  const [texts, setTexts] = useState<Record<string, BibleText>>({})
  const requested = useRef(new Set<string>())
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => {
    controller.current?.abort()
    controller.current = null
    requested.current.clear()
  }, [])
  useEffect(() => {
    controller.current ??= new AbortController()
    const { signal } = controller.current
    for (const id of bookIds.split(',')) {
      if (!id || requested.current.has(id)) continue
      requested.current.add(id)
      loadBibleText(id, signal)
        .then((text) => { if (!signal.aborted) setTexts((current) => ({ ...current, [id]: text })) })
        .catch(() => requested.current.delete(id)) // The card still shows the reference and the note.
    }
  }, [bookIds])
  return texts
}

function lastEdit(mark: VerseMark) {
  const note = mark.note?.updatedAt ?? ''
  const color = mark.color?.updatedAt ?? ''
  return note > color ? note : color
}
