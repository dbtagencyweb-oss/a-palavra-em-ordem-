import { useState } from 'react'
import { livros } from '../content'
import type { BibleReadingPosition } from '../game/progress'
import { useProgress } from '../store/ProgressContext'
import { BibleReader } from './BibleReader'
import { BookmarkIcon, ChevronIcon } from './icons'
import './SavedReadings.css'

/** Where the person stopped reading, and the chapters they bookmarked. */
export function ReadingBookmarks() {
  const { progress } = useProgress()
  const [selected, setSelected] = useState<BibleReadingPosition | null>(null)
  const last = progress.lastBibleReading
  const bookmarks = Object.values(progress.bibleBookmarks ?? {})
    .filter(({ saved }) => saved)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const book = livros.find(({ id }) => id === selected?.bookId)
  const lastBook = last && livros.find(({ id }) => id === last.bookId)
  const valid = (position: BibleReadingPosition) => {
    const entry = livros.find(({ id }) => id === position.bookId)
    return entry && position.chapter >= 1 && position.chapter <= entry.capitulos ? entry : null
  }

  if (!last && !bookmarks.length) return null
  return (
    <section aria-label="Leituras salvas" className="reading-resume">
      {last && lastBook && valid(last) && <div className="reading-resume-last">
        <span className="reading-resume-tile" aria-hidden="true"><BookGlyph /></span>
        <div className="min-w-0 flex-1">
          <h3>Última leitura</h3>
          <button type="button" onClick={() => setSelected(last)} className="reading-resume-book">{lastBook.nome} {last.chapter}</button>
        </div>
        <button type="button" onClick={() => setSelected(last)} className="reading-resume-go" aria-label={`Continuar ${lastBook.nome} ${last.chapter}`}>
          <ChevronIcon size={16} />
        </button>
      </div>}
      {!!bookmarks.length && <details className="reading-resume-marks">
        <summary><BookmarkIcon size={15} className="fill-current" />Marcadores ({bookmarks.length})<ChevronIcon size={14} className="reading-resume-caret" /></summary>
        <ul>
          {bookmarks.map((mark) => {
            const entry = valid(mark)
            return entry && <li key={`${mark.bookId}:${mark.chapter}`}>
              <button type="button" onClick={() => setSelected(mark)}>{entry.nome} {mark.chapter}</button>
            </li>
          })}
        </ul>
      </details>}
      {selected && book && <BibleReader book={book} initialChapter={selected.chapter} open onClose={() => setSelected(null)} />}
    </section>
  )
}

const BookGlyph = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d="M12 6.5C10.2 5 7.6 4.5 4 4.8v13.4c3.6-.3 6.2.2 8 1.8 1.8-1.6 4.4-2.1 8-1.8V4.8c-3.6-.3-6.2.2-8 1.7z" /><path d="M12 6.5V20" />
</svg>
