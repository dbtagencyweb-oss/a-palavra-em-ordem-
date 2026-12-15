import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { BookSheet } from '../cards/BookCard'
import { livros } from '../content'
import { readingSections } from '../content/readingOrder'
import { BLOCK_COLORS, bookSpineHeight } from '../media/Bookshelf'
import { BackIcon, NavStudies } from '../ui/icons'

const sections = [
  { key: 'AT', title: 'Antigo Testamento', label: 'Antigo' },
  { key: 'NT', title: 'Novo Testamento', label: 'Novo' },
  { key: 'history', title: 'Ordem histórica', label: 'Ordem histórica' },
] as const
type ShelfView = (typeof sections)[number]['key']
const historicalBooks = [...new Map(readingSections.flatMap(({ passages }) =>
  passages.map(({ book }) => [book.id, book] as const),
)).values()]
const booksByTestament = {
  AT: livros.filter((book) => book.testamento === 'AT'),
  NT: livros.filter((book) => book.testamento === 'NT'),
}

export function StudyBookshelf({ onLibrary }: { onLibrary(): void }) {
  const [view, setView] = useState<ShelfView>('AT')
  const [selected, setSelected] = useState<number | null>(null)
  const [edges, setEdges] = useState({ start: true, end: false })
  const [raisedBook, setRaisedBook] = useState<string | null>(null)
  const [pressedBook, setPressedBook] = useState<string | null>(null)
  const shelf = useRef<HTMLDivElement>(null)
  const scrollIdle = useRef<number | undefined>(undefined)
  const previousPositions = useRef<Map<string, number> | null>(null)
  const catalog = view === 'history' ? historicalBooks : livros
  const books = view === 'history' ? historicalBooks : booksByTestament[view]

  function measure() {
    const track = shelf.current
    if (!track) return
    const start = track.scrollLeft < 2
    const end = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2
    setEdges((current) => current.start === start && current.end === end ? current : { start, end })
  }

  function onShelfScroll() {
    measure()
    const track = shelf.current
    if (!track || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const center = track.scrollLeft + track.clientWidth / 2
    let nearest: HTMLElement | undefined
    let minDistance = Infinity
    track.querySelectorAll<HTMLElement>('[data-book]').forEach((book) => {
      const distance = Math.abs(book.offsetLeft + book.offsetWidth / 2 - center)
      if (distance < minDistance) {
        nearest = book
        minDistance = distance
      }
    })
    setRaisedBook(nearest?.dataset.book ?? null)
    window.clearTimeout(scrollIdle.current)
    scrollIdle.current = window.setTimeout(() => setRaisedBook(null), 200)
  }

  useLayoutEffect(() => {
    const track = shelf.current
    if (!track) return
    track.scrollLeft = 0
    setRaisedBook(null)
    measure()
    const positions = previousPositions.current
    previousPositions.current = null
    const animations: Animation[] = []
    if (positions && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const left = track.getBoundingClientRect().left
      // Keep the new DOM order while the visible spines travel from their previous positions.
      track.querySelectorAll<HTMLButtonElement>('[data-book]').forEach((book, index) => {
        if (book.offsetLeft >= track.clientWidth) return
        const previousLeft = positions.get(book.dataset.book!)
        const bookLeft = book.getBoundingClientRect().left - left
        const delta = previousLeft === undefined ? (index % 2 ? 32 : -20) : previousLeft - bookLeft
        const tilt = index % 2 ? 6 : -5
        animations.push(book.animate([
          { transform: `translateX(${delta}px)`, opacity: previousLeft === undefined ? 0 : 1 },
          { transform: `translate(${delta * 0.65}px, -7px) rotate(${tilt}deg)`, opacity: 1, offset: 0.34 },
          { transform: 'none', opacity: 1 },
        ], { duration: 500, delay: Math.min(index, 15) * 22, easing: 'cubic-bezier(.25, .55, .3, 1)', fill: 'backwards' }))
      })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(track)
    return () => {
      observer.disconnect()
      window.clearTimeout(scrollIdle.current)
      animations.forEach((animation) => animation.cancel())
    }
  }, [view])

  function changeView(nextView: ShelfView) {
    if (nextView === view) return
    const track = shelf.current
    if (track && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const { left, right } = track.getBoundingClientRect()
      const positions = new Map<string, number>()
      track.querySelectorAll<HTMLButtonElement>('[data-book]').forEach((book) => {
        const bounds = book.getBoundingClientRect()
        if (bounds.right > left && bounds.left < right) positions.set(book.dataset.book!, bounds.left - left)
      })
      previousPositions.current = positions
    }
    setView(nextView)
  }

  function move(direction: number) {
    const track = shelf.current
    if (!track) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const step = track.clientWidth * 0.85
    track.scrollBy({ left: direction * step, behavior: reduced ? 'instant' : 'smooth' })
  }

  function navigate(index: number) {
    const book = catalog[index]
    if (!book) return
    setSelected(index)
    if (view !== 'history') setView(book.testamento)
  }

  function close() {
    setSelected(null)
    if (selected === null) return
    const id = catalog[selected].id
    requestAnimationFrame(() => {
      const book = shelf.current?.querySelector<HTMLButtonElement>(`[data-book="${id}"]`)
      if (!book || !shelf.current) return
      shelf.current.scrollLeft = Math.max(0, book.offsetLeft - (shelf.current.clientWidth - book.offsetWidth) / 2)
      book.focus({ preventScroll: true })
    })
  }

  return (
    <section className="study-shelf" aria-labelledby="study-shelf-title">
      <header className="study-shelf-head">
        <h2 id="study-shelf-title">Biblioteca da Bíblia</h2>
        <span>{livros.length} livros</span>
      </header>
      <div className="study-shelf-controls">
        <div role="group" aria-label="Organização da estante">
          {sections.map(({ key, title, label }) => <button type="button" key={key} aria-label={title} aria-pressed={view === key}
            onClick={() => changeView(key)}><span>{label}</span></button>)}
        </div>
        <div role="group" aria-label="Percorrer estante" className="study-shelf-arrows">
          <button type="button" disabled={edges.start} aria-label="Livros anteriores na estante" onClick={() => move(-1)}><BackIcon size={16} /></button>
          <button type="button" disabled={edges.end} aria-label="Próximos livros na estante" onClick={() => move(1)}><BackIcon size={16} className="rotate-180" /></button>
        </div>
      </div>
      <div ref={shelf} className="study-shelf-scroll" onScroll={onShelfScroll}
        onPointerUp={() => setPressedBook(null)} onPointerCancel={() => setPressedBook(null)}
        role="group" aria-label="Livros na estante">
        {books.map((book) => <button type="button" key={book.id}
          data-book={book.id} data-raised={raisedBook === book.id || pressedBook === book.id || undefined}
          aria-label={book.nome} title={book.nome} aria-haspopup="dialog"
          onPointerDown={(event) => { if (event.pointerType === 'touch' && event.isPrimary) setPressedBook(book.id) }}
          onClick={() => setSelected(catalog.findIndex(({ id }) => id === book.id))}
          style={{ '--spine-tone': BLOCK_COLORS[book.bloco], '--spine-height': `${44 + bookSpineHeight(book.capitulos, 52)}px` } as CSSProperties}>
          <span>{book.sigla?.toLocaleUpperCase('pt-BR') ?? book.id.toUpperCase()}</span>
        </button>)}
      </div>
      <button type="button" className="study-shelf-library" onClick={onLibrary} data-testid="abrir-biblia-em-ordem">
        <NavStudies /> Abrir biblioteca completa <span aria-hidden="true">›</span>
      </button>
      <BookSheet livros={catalog} index={selected} onClose={close} onIndex={navigate} compact />
    </section>
  )
}
