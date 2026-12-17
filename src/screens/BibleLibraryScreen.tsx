import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import biblioteca from '../../content/biblioteca.json'
import { BookSheet } from '../cards/BookCard'
import { ConnectionsMapCard } from '../ui/ConnectionsMapCard'
import { livros } from '../content'
import { parseBibleLookup } from '../content/readingLink'
import type { Livro } from '../content/types'
import { AlphabetIndex, initialOf, letterAnchors } from '../ui/AlphabetIndex'
import { BackIcon, ChevronIcon, CloseIcon } from '../ui/icons'
import { BibleReader } from '../ui/BibleReader'
import { PageEdge } from '../ui/PageEdge'
import { ReadingBookmarks } from '../ui/ReadingBookmarks'
import { Sheet } from '../ui/Sheet'
import { BibliaScreen } from './BibliaScreen'
import { ReadingOrder } from './ReadingOrder'
import './library.css'

interface Props {
  initialTab?: 'ordem' | 'progresso'
  onBack(): void
  onOpenDay(n: number): void
  onOffer(origem: string): void
}

type Tab = 'ordem' | 'mapa' | 'livros' | 'progresso'
type Testament = 'todos' | 'AT' | 'NT'
type Order = 'biblica' | 'az'
type Group = (typeof biblioteca.grupos)[number]

const BOOKS_KEY = 'pao:biblioteca:livros-explorados'
const GROUPS_KEY = 'pao:biblioteca:grupos-explorados'
const HERO = '#1f2233'
const TESTAMENT_COLOR = { AT: '#a96845', NT: '#3f5f93' } as const

/** Group positions on the map, clockwise from the Law: the Old Testament fills the top, the New the bottom. */
const MAP_POSITION = [
  { left: 16, top: 25 },
  { left: 50, top: 8 },
  { left: 84, top: 25 },
  { left: 88, top: 50 },
  { left: 84, top: 75 },
  { left: 50, top: 92 },
  { left: 16, top: 75 },
  { left: 12, top: 50 },
] as const

const TABS: { id: Tab; label: string }[] = [
  { id: 'ordem', label: 'Ordem de leitura' },
  { id: 'livros', label: 'Livros' },
  { id: 'mapa', label: 'Mapa' },
  { id: 'progresso', label: 'Lições' },
]

function loadSet(key: string) {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '[]')
    return new Set<string>(Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [])
  } catch {
    return new Set<string>()
  }
}

function saveSet(key: string, value: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify([...value]))
  } catch {
    /* Local progress is optional. */
  }
}

const booksFor = (group: Group) => livros.filter((book) => group.blocos.includes(book.bloco))
const groupOf = (book: Livro) => biblioteca.grupos.find((group) => group.blocos.includes(book.bloco)) ?? biblioteca.grupos[0]
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
const chaptersIn = (books: Livro[]) => books.reduce((sum, book) => sum + book.capitulos, 0)
const totalChapters = chaptersIn(livros)
/** Name used by the A–Z index: numbered books file under their name, as in a printed index ("1 Samuel" under S). */
const indexName = (book: Livro) => book.nome.replace(/^(\d)\s+(.+)$/, '$2 $1')

function normalized(value: string) {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR')
}

/** Points along the map's ellipse between two nodes, clockwise: the testament arcs. */
function arc(from: { left: number; top: number }, to: { left: number; top: number }) {
  const rx = 37
  const ry = 42
  const angle = ({ left, top }: { left: number; top: number }) => Math.atan2((top - 50) / ry, (left - 50) / rx)
  const start = angle(from)
  let end = angle(to)
  if (end < start) end += Math.PI * 2
  const steps = 32
  return Array.from({ length: steps + 1 }, (_, step) => {
    const t = start + (end - start) * step / steps
    return `${(50 + rx * Math.cos(t)).toFixed(2)},${(50 + ry * Math.sin(t)).toFixed(2)}`
  }).join(' ')
}

export function BibleLibraryScreen({ initialTab = 'ordem', onBack, onOpenDay, onOffer }: Props) {
  const reduced = useReducedMotion()
  const screen = useRef<HTMLElement>(null)
  const [tab, setTab] = useState<Tab>(initialTab)
  const [activeGroupId, setActiveGroupId] = useState(biblioteca.grupos[0].id)
  const [groupOpen, setGroupOpen] = useState(false)
  const [sheet, setSheet] = useState<{ list: Livro[]; index: number } | null>(null)
  const [query, setQuery] = useState('')
  const [passage, setPassage] = useState<ReturnType<typeof parseBibleLookup>>(null)
  const lookup = useMemo(() => parseBibleLookup(query), [query])
  const [testament, setTestament] = useState<Testament>('todos')
  const [order, setOrder] = useState<Order>('biblica')
  const [groupFilter, setGroupFilter] = useState<string>()
  const [exploredBooks, setExploredBooks] = useState<Set<string>>(() => loadSet(BOOKS_KEY))
  const [exploredGroups, setExploredGroups] = useState<Set<string>>(() => loadSet(GROUPS_KEY))

  const activeGroup = biblioteca.grupos.find((group) => group.id === activeGroupId) ?? biblioteca.grupos[0]

  // Books that match the search and the testament; the group chips count from here.
  const searched = useMemo(() => {
    const term = normalized(query.trim())
    return livros.filter((book) => {
      const matchesTestament = testament === 'todos' || book.testamento === testament
      const matchesQuery = !term || normalized(`${book.nome} ${book.sigla ?? ''} ${book.bloco}`).includes(term)
      return matchesTestament && matchesQuery
    })
  }, [query, testament])
  const visibleBooks = useMemo(() => {
    const group = biblioteca.grupos.find(({ id }) => id === groupFilter)
    const books = group ? searched.filter((book) => group.blocos.includes(book.bloco)) : searched
    return order === 'az' ? [...books].sort((a, b) => indexName(a).localeCompare(indexName(b), 'pt-BR')) : books
  }, [searched, groupFilter, order])
  const anchors = useMemo(() => letterAnchors(visibleBooks.map((book) => ({ id: book.id, nome: indexName(book) }))), [visibleBooks])
  const letters = useMemo(() => new Set(anchors.values()), [anchors])

  useEffect(() => saveSet(BOOKS_KEY, exploredBooks), [exploredBooks])
  useEffect(() => saveSet(GROUPS_KEY, exploredGroups), [exploredGroups])

  function openGroup(group: Group) {
    setActiveGroupId(group.id)
    setExploredGroups((current) => new Set(current).add(group.id))
    setGroupOpen(true)
  }

  function openBook(book: Livro, list: Livro[]) {
    const index = list.findIndex((item) => item.id === book.id)
    if (index < 0) return
    setExploredBooks((current) => new Set(current).add(book.id))
    setSheet({ list, index })
  }

  function moveBook(index: number) {
    const book = sheet?.list[index]
    if (!sheet || !book) return
    setExploredBooks((explored) => new Set(explored).add(book.id))
    setSheet({ ...sheet, index })
  }

  function showGroupInIndex(group: Group) {
    setGroupOpen(false)
    setGroupFilter(group.id)
    setTestament('todos')
    setOrder('biblica')
    setQuery('')
    setTab('livros')
  }

  const panel = { initial: reduced ? { opacity: 0 } : { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 }, transition: { duration: reduced ? .12 : .28, ease: [.22, 1, .36, 1] } } as const

  return (
    <section ref={screen} className="screen library-screen bg-paper pb-[calc(90px+env(safe-area-inset-bottom))]" data-testid="biblioteca-da-biblia">
      <header className="library-hero" style={{ '--library-hero': HERO } as CSSProperties}>
        <button type="button" onClick={onBack} aria-label="Voltar" className="library-hero-back"><BackIcon /></button>
        <p className="library-hero-eyebrow">A Grande Bíblia</p>
        <h2>{biblioteca.titulo}</h2>
        <p className="library-hero-lead">Siga a história capítulo por capítulo ou encontre um livro para consultar.</p>
        <dl className="library-hero-stats">
          <div><dt>Livros</dt><dd>{livros.length}</dd></div>
          <div><dt>Capítulos</dt><dd>{totalChapters.toLocaleString('pt-BR')}</dd></div>
          <div><dt>Explorados</dt><dd>{exploredBooks.size}<small>/{livros.length}</small></dd></div>
        </dl>
        <PageEdge color={HERO} className="library-hero-edge" />
      </header>

      <div className="library-resume px-5">
        <ReadingBookmarks />
        <ConnectionsMapCard />
      </div>

      <div className="library-tabs mx-5" role="tablist" aria-label="Seções da Biblioteca da Bíblia">
        {TABS.map(({ id, label }) => {
          const active = tab === id
          return <button key={id} type="button" role="tab" aria-selected={active} onClick={() => setTab(id)}>
            {active && <motion.span className="library-tab-pill" layoutId="library-tab-pill"
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 38 }} />}
            <span>{label}</span>
          </button>
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {tab === 'ordem' && <motion.div key="ordem" {...panel}><ReadingOrder /></motion.div>}

        {tab === 'mapa' && (
          <motion.div key="mapa" role="tabpanel" className="px-5 pb-6 pt-4" {...panel}>
            <BibleMap activeGroup={activeGroup} explored={exploredGroups} onGroup={openGroup} />
          </motion.div>
        )}

        {tab === 'livros' && (
          <motion.div key="livros" role="tabpanel" className="library-books px-5 pb-6 pt-4" {...panel}>
            <form className="library-search" onSubmit={(event) => {
              event.preventDefault()
              if (lookup) setPassage(lookup)
            }}>
              <label>
                <span className="sr-only">Buscar livro ou referência bíblica</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" />
                </svg>
                <input type="search" enterKeyHint="search" value={query} onChange={(event) => setQuery(event.target.value)}
                  placeholder="Livro ou referência, ex.: Êxodo 20:12" />
                {query && <button type="button" className="library-search-clear" aria-label="Limpar busca" onClick={() => setQuery('')}>
                  <CloseIcon size={14} />
                </button>}
              </label>
              {lookup && <button type="submit" className="btn mt-3">Abrir {lookup.reference}</button>}
            </form>

            {!lookup && <>
              <div className="library-controls">
                <Segmented<Testament> label="Filtrar por testamento" value={testament} onChange={setTestament}
                  options={[{ value: 'todos', label: 'Todos' }, { value: 'AT', label: 'Antigo', aria: 'Antigo Testamento' }, { value: 'NT', label: 'Novo', aria: 'Novo Testamento' }]} />
                <Segmented<Order> label="Ordenar livros" value={order} onChange={setOrder}
                  options={[{ value: 'biblica', label: 'Bíblica', aria: 'Ordem bíblica' }, { value: 'az', label: 'A–Z', aria: 'Ordem alfabética' }]} />
              </div>

              <div className="library-groups" role="group" aria-label="Filtrar por grupo">
                <button type="button" aria-pressed={!groupFilter} onClick={() => setGroupFilter(undefined)}>Todos os grupos</button>
                {biblioteca.grupos.map((group) => {
                  const count = searched.filter((book) => group.blocos.includes(book.bloco)).length
                  if (!count && groupFilter !== group.id) return null
                  return <button type="button" key={group.id} aria-pressed={groupFilter === group.id}
                    style={{ '--group-color': group.cor } as CSSProperties}
                    onClick={() => setGroupFilter(groupFilter === group.id ? undefined : group.id)}>
                    <i aria-hidden="true" />{group.nome}<small>{count}</small>
                  </button>
                })}
              </div>

              <p className="library-count" role="status">
                {order === 'az' ? 'De A a Z' : 'Ordem do índice'} · {plural(visibleBooks.length, 'livro', 'livros')}
              </p>

              {order === 'az' && letters.size > 1 && <AlphabetIndex letters={letters} scroller={screen} className="library-az" />}

              {visibleBooks.length > 0 && (order === 'az'
                ? <LetterSections books={visibleBooks} anchors={anchors} explored={exploredBooks} onOpen={(book) => openBook(book, visibleBooks)} />
                : <GroupSections books={visibleBooks} explored={exploredBooks} onOpen={(book) => openBook(book, visibleBooks)} />)}

              {visibleBooks.length === 0 && <p className="library-empty">
                Não encontrei esse livro ou referência. Tente “Êxodo”, “Êxodo 20” ou “Ex 20:12”.
              </p>}
            </>}
            {passage && <BibleReader book={passage.chapters[0].book} open passage={passage}
              onClose={() => setPassage(null)} onBackToSearch={() => setPassage(null)} />}
          </motion.div>
        )}

        {tab === 'progresso' && (
          <motion.div key="progresso" role="tabpanel" className="pt-4" {...panel}>
            <BibliaScreen embedded onBack={onBack} onOpenDay={onOpenDay} onOffer={onOffer} />
          </motion.div>
        )}
      </AnimatePresence>

      <GroupDrawer open={groupOpen} group={activeGroup} explored={exploredBooks}
        onClose={() => setGroupOpen(false)} onGroup={openGroup} onIndex={showGroupInIndex}
        onBook={(book) => openBook(book, booksFor(activeGroup))} />
      <BookSheet livros={sheet?.list ?? livros} index={sheet?.index ?? null} onClose={() => setSheet(null)} onIndex={moveBook} />
    </section>
  )
}

function Segmented<T extends string>({ label, value, onChange, options }: {
  label: string; value: T; onChange(value: T): void; options: { value: T; label: string; aria?: string }[]
}) {
  return <div className="library-segmented" role="group" aria-label={label}>
    {options.map((option) => <button type="button" key={option.value} aria-pressed={value === option.value}
      aria-label={option.aria} onClick={() => onChange(option.value)}>{option.label}</button>)}
  </div>
}

function BookTile({ book, index, explored, onOpen }: { book: Livro; index: number; explored: boolean; onOpen(): void }) {
  const group = groupOf(book)
  return <button type="button" className="library-book" onClick={onOpen} data-explored={explored || undefined}
    aria-label={`${book.nome}, ${plural(book.capitulos, 'capítulo', 'capítulos')}${explored ? ', explorado' : ''}`}
    style={{ '--book-color': group.cor, '--i': Math.min(index, 14) } as CSSProperties}>
    {book.sigla && <span aria-hidden="true" className="library-book-abbreviation">{normalized(book.sigla).toUpperCase()}</span>}
    <span className="library-book-number" aria-hidden="true">{book.ordem}</span>
    <span className="library-book-text">
      <strong lang="pt-BR">{book.nome}</strong>
      <span>{plural(book.capitulos, 'capítulo', 'capítulos')}</span>
    </span>
    {explored && <span className="library-book-seen" aria-hidden="true" />}
  </button>
}

function GroupSections({ books, explored, onOpen }: { books: Livro[]; explored: Set<string>; onOpen(book: Livro): void }) {
  let counter = 0
  return <div className="library-sections">
    {biblioteca.grupos.map((group) => {
      const inGroup = books.filter((book) => group.blocos.includes(book.bloco))
      if (!inGroup.length) return null
      return <section key={group.id} className="library-section" style={{ '--group-color': group.cor } as CSSProperties} aria-label={group.nome}>
        <header>
          <h3>{group.nome}</h3>
          <span>{plural(inGroup.length, 'livro', 'livros')} · {plural(chaptersIn(inGroup), 'capítulo', 'capítulos')}</span>
        </header>
        <ul>
          {inGroup.map((book) => <li key={book.id}><BookTile book={book} index={counter++} explored={explored.has(book.id)} onOpen={() => onOpen(book)} /></li>)}
        </ul>
      </section>
    })}
  </div>
}

function LetterSections({ books, anchors, explored, onOpen }: {
  books: Livro[]; anchors: Map<string, string>; explored: Set<string>; onOpen(book: Livro): void
}) {
  const sections: { letter: string; books: Livro[] }[] = []
  for (const book of books) {
    const letter = initialOf(indexName(book))
    const last = sections.at(-1)
    if (last?.letter === letter) last.books.push(book)
    else sections.push({ letter, books: [book] })
  }
  let counter = 0
  return <div className="library-sections">
    {sections.map(({ letter, books: inLetter }) => <section key={letter} className="library-section library-letter"
      data-az-letter={anchors.get(inLetter[0].id)} aria-label={`Letra ${letter}`}>
      <header><h3 aria-hidden="true">{letter}</h3><span>{plural(inLetter.length, 'livro', 'livros')}</span></header>
      <ul>
        {inLetter.map((book) => <li key={book.id}><BookTile book={book} index={counter++} explored={explored.has(book.id)} onOpen={() => onOpen(book)} /></li>)}
      </ul>
    </section>)}
  </div>
}

function BibleMap({ activeGroup, explored, onGroup }: { activeGroup: Group; explored: Set<string>; onGroup(group: Group): void }) {
  const reduced = useReducedMotion()
  const groups = biblioteca.grupos
  const seen = explored.size / groups.length
  const atEnd = groups.findIndex(({ id }) => id === 'profetas')
  const ntStart = groups.findIndex(({ id }) => id === 'evangelhos')
  return <div className="library-map">
    <div className="library-map-head">
      <p><strong>{explored.size}</strong> de {groups.length} grupos explorados</p>
      <span className="library-map-meter" aria-hidden="true"><span style={{ transform: `scaleX(${seen})` }} /></span>
    </div>

    <div className="library-map-stage" aria-label="Mapa dos oito grupos de livros da Bíblia">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="library-map-lines" aria-hidden="true">
        <ellipse cx="50" cy="50" rx="37" ry="42" className="library-map-ring" />
        <polyline points={arc(MAP_POSITION[0], MAP_POSITION[atEnd])} stroke={TESTAMENT_COLOR.AT} className="library-map-arc" />
        <polyline points={arc(MAP_POSITION[ntStart], MAP_POSITION[groups.length - 1])} stroke={TESTAMENT_COLOR.NT} className="library-map-arc" />
        {groups.map((group, index) => {
          const position = MAP_POSITION[index]
          const active = group.id === activeGroup.id
          return <line key={group.id} x1="50" y1="50" x2={position.left} y2={position.top}
            className={active ? 'library-map-spoke is-active' : 'library-map-spoke'} stroke={active ? group.cor : '#CFC3AC'} />
        })}
      </svg>
      <svg viewBox="0 0 100 100" className="library-map-progress" aria-hidden="true">
        <circle cx="50" cy="50" r="19.5" pathLength="100" className="library-map-progress-track" />
        <circle cx="50" cy="50" r="19.5" pathLength="100" className="library-map-progress-fill" style={{ strokeDasharray: `${seen * 100} 100` }} />
      </svg>

      <div className="library-map-center">
        <strong>BÍBLIA</strong>
        <span>66 livros</span>
      </div>

      {groups.map((group, index) => {
        const position = MAP_POSITION[index]
        const active = group.id === activeGroup.id
        const visited = explored.has(group.id)
        const count = booksFor(group).length
        return <motion.button key={group.id} type="button" className="library-map-node" aria-pressed={active}
          aria-label={`${group.nome}, ${plural(count, 'livro', 'livros')}${visited ? ', explorado' : ''}. Abrir grupo`}
          whileTap={reduced ? undefined : { scale: .93 }}
          onClick={() => onGroup(group)}
          style={{ left: `${position.left}%`, top: `${position.top}%`, '--group-color': group.cor, '--i': index } as CSSProperties}>
          <span className="library-map-node-name">{group.nome}</span>
          <span className="library-map-node-count">{plural(count, 'livro', 'livros')}</span>
          {visited && <span className="library-map-node-seen" aria-hidden="true" />}
        </motion.button>
      })}
    </div>

    <ul className="library-map-legend" aria-label="Legenda">
      <li style={{ '--legend': TESTAMENT_COLOR.AT } as CSSProperties}>Antigo Testamento <b>{livros.filter((book) => book.testamento === 'AT').length}</b></li>
      <li style={{ '--legend': TESTAMENT_COLOR.NT } as CSSProperties}>Novo Testamento <b>{livros.filter((book) => book.testamento === 'NT').length}</b></li>
    </ul>
    <p className="library-map-hint">Toque num grupo para abrir os livros dele.</p>
  </div>
}

function GroupDrawer({ open, group, explored, onClose, onGroup, onIndex, onBook }: {
  open: boolean; group: Group; explored: Set<string>
  onClose(): void; onGroup(group: Group): void; onIndex(group: Group): void; onBook(book: Livro): void
}) {
  const titleId = useId()
  const groups = biblioteca.grupos
  const position = groups.findIndex(({ id }) => id === group.id)
  const previous = groups[position - 1]
  const next = groups[position + 1]
  const books = booksFor(group)
  const testament = books[0]?.testamento === 'NT' ? 'Novo Testamento' : 'Antigo Testamento'
  return <Sheet open={open} onClose={onClose} labelledBy={titleId} className="library-group-sheet">
    <div style={{ '--group-color': group.cor } as CSSProperties}>
      <p className="library-group-eyebrow">{group.rotulo} · {testament}</p>
      <h2 id={titleId}>{group.nome}</h2>
      <p className="library-group-role">{group.funcao}</p>
      <p className="library-group-stats">{plural(books.length, 'livro', 'livros')} · {plural(chaptersIn(books), 'capítulo', 'capítulos')}</p>
      <ul className="library-group-books">
        {books.map((book, index) => <li key={book.id}>
          <BookTile book={book} index={index} explored={explored.has(book.id)} onOpen={() => onBook(book)} />
        </li>)}
      </ul>
      <div className="library-group-nav">
        <GroupStep group={previous} direction="previous" onGroup={onGroup} />
        <button type="button" className="library-group-index" onClick={() => onIndex(group)}>Ver no índice</button>
        <GroupStep group={next} direction="next" onGroup={onGroup} />
      </div>
    </div>
  </Sheet>
}

function GroupStep({ group, direction, onGroup }: { group?: Group; direction: 'previous' | 'next'; onGroup(group: Group): void }): ReactNode {
  if (!group) return <span className="library-group-step" aria-hidden="true" />
  return <button type="button" className="library-group-step" data-direction={direction}
    aria-label={`${direction === 'next' ? 'Próximo grupo' : 'Grupo anterior'}: ${group.nome}`} onClick={() => onGroup(group)}>
    {direction === 'previous' && <ChevronIcon size={13} className="rotate-180" />}
    <span>{group.nome}</span>
    {direction === 'next' && <ChevronIcon size={13} />}
  </button>
}
