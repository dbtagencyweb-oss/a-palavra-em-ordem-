// "Mapa de conexões": every chapter of the Bible on one line and an arc for each pair of chapters
// joined by cross-references. Picking a book lights its arcs in its group colour and lists the books
// and chapters it talks to most. The overview is open to everyone; the full lists are paid access.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import biblioteca from '../../content/biblioteca.json'
import about from '../../content/xref.json'
import { useAccess } from '../access/AccessContext'
import { requestOffer } from '../access/requestOffer'
import { chapterPairs, loadConnectionsMap, partnersOf, bookLinks, type ChapterPair, type ConnectionsMap as MapData, type MapBook } from '../content/connectionsMap'
import { CROSS_REF_CREDIT, FREE_CROSS_REFS } from '../content/crossRefs'
import { parseBibleLookup } from '../content/readingLink'
import type { Livro } from '../content/types'
import { BibleReader } from './BibleReader'
import { GlassSelect } from './Glass'
import { CloseIcon } from './icons'
import { Sheet } from './Sheet'
import './ConnectionsMap.css'
import { BASE_ARC_COLOR as BASE_COLOR, arcGeometry as geometry, drawArcs as drawRange, lighten } from './arcs'

const NONE = '__todos'
/** Pairs drawn per frame in the opening sweep (about one second for the whole Bible). */
const SWEEP_PER_FRAME = 1000

const groups = biblioteca.grupos
const groupOf = (book: Livro) => groups.find((group) => group.blocos.includes(book.bloco)) ?? groups[0]
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`

export function ConnectionsMap({ open, onClose, initialBook }: {
  open: boolean
  onClose(): void
  /** Book id lit when the map opens (from a verse's connections). */
  initialBook?: string
}) {
  const reduced = useReducedMotion()
  const { podeAcessar } = useAccess()
  const full = podeAcessar('conexoes-biblicas')
  const [map, setMap] = useState<MapData | null>(null)
  const [failed, setFailed] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [partner, setPartner] = useState<number | null>(null)
  const [reading, setReading] = useState<NonNullable<ReturnType<typeof parseBibleLookup>> | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const figure = useRef<HTMLDivElement>(null)
  const baseLayer = useRef<HTMLCanvasElement | null>(null)
  const swept = useRef(false)
  const [size, setSize] = useState({ width: 0, height: 0 })

  useEffect(() => {
    if (!open || map) return
    let active = true
    setFailed(false)
    loadConnectionsMap().then((data) => { if (active) setMap(data) }, () => { if (active) setFailed(true) })
    return () => { active = false }
  }, [open, map])

  useEffect(() => {
    const element = figure.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width)
      setSize({ width, height: Math.round(Math.min(Math.max(width * .62, 200), 420)) })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [open])

  useEffect(() => {
    if (!map || !initialBook) return
    const index = map.books.findIndex((entry) => entry.book.id === initialBook)
    if (index >= 0) setSelected(index)
  }, [map, initialBook])

  const g = useMemo(() => (map && size.width ? geometry(size.width, size.height, map.chapters) : null), [map, size])

  // The whole Bible in copper, kept in an offscreen layer; the first time it sweeps in from Gênesis.
  useEffect(() => {
    const target = canvas.current
    if (!map || !g || !target) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const layer = document.createElement('canvas')
    layer.width = target.width = Math.round(g.width * dpr)
    layer.height = target.height = Math.round(g.height * dpr)
    const ctx = layer.getContext('2d')!
    ctx.scale(dpr, dpr)
    ctx.lineWidth = .6
    const all = Array.from({ length: map.a.length }, (_, i) => i)
    let frame = 0
    if (swept.current || reduced) {
      drawRange(ctx, map, g, all, BASE_COLOR)
      baseLayer.current = layer
      paint()
      return
    }
    let next = 0
    const step = () => {
      const chunk = all.slice(next, next + SWEEP_PER_FRAME)
      drawRange(ctx, map, g, chunk, BASE_COLOR)
      next += SWEEP_PER_FRAME
      baseLayer.current = layer
      paint()
      if (next < all.length) frame = requestAnimationFrame(step)
      else swept.current = true
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
    // paint reads the latest selection from refs; this effect only rebuilds the base layer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, g, reduced])

  const selection = useRef<{ book: number | null; partner: number | null }>({ book: null, partner: null })
  selection.current = { book: selected, partner }

  const paint = useCallback(() => {
    const target = canvas.current
    const layer = baseLayer.current
    if (!map || !g || !target || !layer) return
    const ctx = target.getContext('2d')!
    const dpr = target.width / g.width
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, target.width, target.height)
    const { book, partner: other } = selection.current
    ctx.globalAlpha = book === null ? 1 : .12
    ctx.drawImage(layer, 0, 0)
    ctx.globalAlpha = 1
    if (book === null) return
    ctx.scale(dpr, dpr)
    ctx.lineWidth = .8
    const picked: number[] = []
    for (let i = 0; i < map.a.length; i++) {
      const left = map.bookOf[map.a[i]]
      const right = map.bookOf[map.b[i]]
      if (other === null ? left === book || right === book : (left === book && right === other) || (left === other && right === book)) picked.push(i)
    }
    drawRange(ctx, map, g, picked, lighten(groupOf(map.books[book].book).cor), other === null ? 2.6 : 7)
  }, [map, g])

  useEffect(() => { paint() }, [paint, selected, partner])

  const partners = useMemo(() => (map && selected !== null ? partnersOf(map, selected) : []), [map, selected])
  const pairs = useMemo(() => (map && selected !== null && partner !== null ? chapterPairs(map, selected, partner) : []), [map, selected, partner])
  const selectedBook = map && selected !== null ? map.books[selected] : null
  const visiblePartners = full ? partners.slice(0, 12) : partners.slice(0, FREE_CROSS_REFS)

  function pick(index: number | null) {
    setSelected(index)
    setPartner(null)
  }

  function bookAt(event: PointerEvent<HTMLElement>) {
    if (!map || !g) return null
    const rect = event.currentTarget.getBoundingClientRect()
    const chapter = Math.floor((event.clientX - rect.left - g.pad) / g.step)
    return chapter < 0 || chapter >= map.chapters ? null : map.bookOf[chapter]
  }

  function scrub(event: PointerEvent<HTMLElement>) {
    if (event.type === 'pointermove' && !event.buttons) return
    const index = bookAt(event)
    if (index !== null && index !== selected) pick(index)
  }

  function openChapter(book: MapBook, chapter: number) {
    const passage = parseBibleLookup(`${book.book.nome} ${chapter}`)
    if (passage) setReading(passage)
  }

  return (
    <Sheet open={open} onClose={onClose} label="Mapa de conexões" tone="dark" className="cmap-sheet !px-0">
      <header className="cmap-head">
        <div>
          <p className="cmap-eyebrow">Estudo visual</p>
          <h2>Mapa de conexões</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Fechar mapa" data-autofocus className="cmap-close"><CloseIcon size={17} /></button>
      </header>
      <p className="cmap-lead">
        Cada arco liga dois capítulos que falam da mesma coisa: são {about.conexoes.toLocaleString('pt-BR')} conexões
        costurando a Bíblia do Gênesis ao Apocalipse. Toque num livro para ver com quem ele conversa.
      </p>

      <div ref={figure} className="cmap-figure" style={{ height: size.height || undefined }}
        onPointerDown={scrub} onPointerMove={scrub} role="img"
        aria-label={selectedBook ? `Arcos de ${selectedBook.book.nome} destacados` : `Arcos das ${about.conexoes.toLocaleString('pt-BR')} conexões entre os capítulos da Bíblia`}>
        <canvas ref={canvas} style={{ width: size.width, height: size.height }} />
        {!map && <p className="cmap-status" role="status">{failed ? 'Não foi possível carregar o mapa. Verifique a conexão.' : 'Desenhando as conexões…'}</p>}
        <AnimatePresence>
          {selectedBook && (
            <motion.p key={selectedBook.book.id} className="cmap-floating" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              style={{ '--group': groupOf(selectedBook.book).cor } as CSSProperties}>
              {selectedBook.book.nome}{partner !== null && map && <> ↔ {map.books[partner].book.nome}</>}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {map && g && (
        <div className="cmap-strip" onPointerDown={scrub} onPointerMove={scrub} aria-hidden="true" style={{ paddingInline: g.pad }}>
          {map.books.map((entry) => (
            <i key={entry.book.id} data-dim={(selected !== null && entry.index !== selected && entry.index !== partner) || undefined}
              style={{ flexGrow: entry.chapters, background: groupOf(entry.book).cor }} />
          ))}
        </div>
      )}
      <ul className="cmap-legend" aria-label="Grupos de livros">
        {groups.map((group) => <li key={group.id} style={{ '--group': group.cor } as CSSProperties}>{group.nome}</li>)}
      </ul>

      {map && (
        <div className="cmap-controls">
          <GlassSelect<string> label="Escolha um livro" tone="dark" className="cmap-select"
            value={selected === null ? NONE : String(selected)}
            options={[{ value: NONE, label: 'Toda a Bíblia' }, ...map.books.map((entry) => ({ value: String(entry.index), label: entry.book.nome }))]}
            onChange={(value) => pick(value === NONE ? null : Number(value))} />
          {selected !== null && <button type="button" className="cmap-reset" onClick={() => pick(null)}>Ver tudo</button>}
        </div>
      )}

      {selectedBook && (
        <section className="cmap-panel" aria-live="polite">
          <p className="cmap-kicker">{selectedBook.book.nome} conversa com</p>
          <p className="cmap-summary">
            {plural(partners.length, 'livro', 'livros')} · {plural(bookLinks(partners), 'ligação', 'ligações')} entre versículos
          </p>
          <ol className="cmap-partners">
            {visiblePartners.map((entry) => {
              const active = partner === entry.book.index
              return <li key={entry.book.book.id}>
                <button type="button" aria-pressed={active} onClick={() => setPartner(active ? null : entry.book.index)}
                  style={{ '--group': groupOf(entry.book.book).cor, '--share': `${Math.max(entry.links / partners[0].links, .04) * 100}%` } as CSSProperties}>
                  <span className="cmap-partner-name">{entry.book.book.nome}</span>
                  <span className="cmap-partner-bar" aria-hidden="true" />
                  <span className="cmap-partner-count">{entry.links.toLocaleString('pt-BR')}</span>
                </button>
                {active && <PairList pairs={pairs} onOpen={openChapter} />}
              </li>
            })}
          </ol>
          {!full && partners.length > FREE_CROSS_REFS && (
            <div className="cmap-gate">
              <ul aria-hidden="true">
                {partners.slice(FREE_CROSS_REFS, FREE_CROSS_REFS + 3).map((entry) => <li key={entry.book.book.id}>{entry.book.book.nome}</li>)}
              </ul>
              <div>
                <strong>+{plural(partners.length - FREE_CROSS_REFS, 'livro', 'livros')} ligados a {selectedBook.book.nome}</strong>
                <span>O mapa completo, com os capítulos de cada ligação, faz parte do Acesso Semeador.</span>
                <button type="button" onClick={() => requestOffer('mapa_conexoes')}>Ver o mapa completo</button>
              </div>
            </div>
          )}
        </section>
      )}

      <p className="cmap-credit">{CROSS_REF_CREDIT}</p>
      {reading && <BibleReader book={reading.chapters[0].book} open passage={reading} passageBackLabel="Voltar ao mapa"
        onClose={() => setReading(null)} />}
    </Sheet>
  )
}

function PairList({ pairs, onOpen }: { pairs: ChapterPair[]; onOpen(book: MapBook, chapter: number): void }) {
  return <ul className="cmap-pairs" aria-label="Capítulos mais ligados">
    {pairs.map((pair) => (
      <li key={`${pair.from.chapter}-${pair.to.chapter}`}>
        <button type="button" onClick={() => onOpen(pair.from.book, pair.from.chapter)}>{pair.from.book.book.nome} {pair.from.chapter}</button>
        <span aria-hidden="true">↔</span>
        <button type="button" onClick={() => onOpen(pair.to.book, pair.to.chapter)}>{pair.to.book.book.nome} {pair.to.chapter}</button>
        <small>{plural(pair.links, 'ligação', 'ligações')}</small>
      </li>
    ))}
  </ul>
}
