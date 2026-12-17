// The Guia's highlight for the "Mapa de conexões": a slim band of the real arcs, coloured by the
// part of the Bible each connection leaves from. Tapping it unfolds a short explanation, group
// filters that relight the arcs, and the way into the full map.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import about from '../../content/xref.json'
import biblioteca from '../../content/biblioteca.json'
import { livros } from '../content'
import { loadConnectionsMap, type ConnectionsMap } from '../content/connectionsMap'
import type { Livro } from '../content/types'
import { arcGeometry, drawArcs, lighten } from './arcs'
import { ConnectionsMapLazy, preloadConnectionsMap } from './ConnectionsMapCard'
import { ChevronIcon } from './icons'

const groups = biblioteca.grupos
const groupIndexOf = (book: Livro) => Math.max(groups.findIndex((group) => group.blocos.includes(book.bloco)), 0)
const COLORS = groups.map((group) => lighten(group.cor))
const CHAPTERS = livros.reduce((sum, book) => sum + book.capitulos, 0)
/** Pairs drawn per frame while the band sweeps from Gênesis to Apocalipse. */
const SWEEP = 2600

export function ConnectionsMapBanner() {
  const reduced = useReducedMotion()
  const root = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [map, setMap] = useState<ConnectionsMap | null>(null)
  const [width, setWidth] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [group, setGroup] = useState<number | null>(null)
  const [mapOpen, setMapOpen] = useState(false)
  const swept = useRef(false)

  // The data (117 KB) loads only when the band comes into view.
  useEffect(() => {
    const element = root.current
    if (!element) return
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      loadConnectionsMap().then(setMap).catch(() => undefined)
    }, { rootMargin: '200px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  /** Every pair, filed under the group of the chapter it leaves from. */
  const byGroup = useMemo(() => {
    if (!map) return null
    const bookGroup = map.books.map((entry) => groupIndexOf(entry.book))
    const lists: number[][] = groups.map(() => [])
    for (let i = 0; i < map.a.length; i++) lists[bookGroup[map.bookOf[map.a[i]]]].push(i)
    return { lists, bookGroup }
  }, [map])

  /** Pairs with either end in the group: the connections that group takes part in. */
  const touching = useCallback((index: number) => {
    if (!map || !byGroup) return []
    const picked: number[] = []
    for (let i = 0; i < map.a.length; i++)
      if (byGroup.bookGroup[map.bookOf[map.a[i]]] === index || byGroup.bookGroup[map.bookOf[map.b[i]]] === index) picked.push(i)
    return picked
  }, [map, byGroup])

  // Every arc is drawn once, a chunk per frame, onto an offscreen layer; the visible canvas only
  // copies that layer (and, with a group picked, dims it and redraws just that group on top).
  const layer = useRef<{ canvas: HTMLCanvasElement; width: number; drawn: number } | null>(null)
  const [layerReady, setLayerReady] = useState(0)

  const sizeOf = useCallback(() => {
    const element = canvas.current
    const ratio = window.devicePixelRatio || 1
    return { element, ratio, height: element?.clientHeight ?? 0 }
  }, [])

  const paint = useCallback(() => {
    const { element, ratio, height } = sizeOf()
    const base = layer.current
    if (!element || !map || !byGroup || !base || base.width !== width) return
    if (element.width !== base.canvas.width) {
      element.width = base.canvas.width
      element.height = base.canvas.height
    }
    const ctx = element.getContext('2d')
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, element.width, element.height)
    ctx.globalAlpha = group === null ? 1 : .14
    ctx.drawImage(base.canvas, 0, 0)
    ctx.globalAlpha = 1
    if (group !== null && base.drawn >= map.a.length) {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.lineWidth = .8
      drawArcs(ctx, map, arcGeometry(width, height, map.chapters), touching(group), COLORS[group], 4)
    }
  }, [map, byGroup, width, group, sizeOf, touching])

  // Build the layer: a sweep from Gênesis to Apocalipse the first time, at once afterwards.
  useEffect(() => {
    const { ratio, height } = sizeOf()
    if (!map || !byGroup || !width || !height) return
    const base = { canvas: document.createElement('canvas'), width, drawn: 0 }
    base.canvas.width = Math.round(width * ratio)
    base.canvas.height = Math.round(height * ratio)
    layer.current = base
    const ctx = base.canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.lineWidth = .7
    const g = arcGeometry(width, height, map.chapters)
    const chunk = swept.current || reduced ? map.a.length : SWEEP
    let frame = 0
    const step = () => {
      const from = base.drawn
      const to = Math.min(from + chunk, map.a.length)
      const lists: number[][] = groups.map(() => [])
      for (let i = from; i < to; i++) lists[byGroup.bookGroup[map.bookOf[map.a[i]]]].push(i)
      lists.forEach((list, index) => { if (list.length) drawArcs(ctx, map, g, list, COLORS[index], 2.4) })
      base.drawn = to
      setLayerReady((n) => n + 1)
      if (to < map.a.length) frame = requestAnimationFrame(step)
      else swept.current = true
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [map, byGroup, width, reduced, sizeOf])

  useEffect(() => { paint() }, [paint, layerReady])

  const toggle = () => {
    setExpanded((value) => !value)
    void preloadConnectionsMap()
  }

  return (
    <section ref={root} className="cmap-band" data-expanded={expanded || undefined}>
      <button type="button" className="cmap-band-head" aria-expanded={expanded} aria-controls="cmap-band-body" onClick={toggle}>
        <span className="cmap-band-title">
          <span className="cmap-band-badge">Novo</span>
          <strong>Mapa de conexões</strong>
          <small>{about.conexoes.toLocaleString('pt-BR')} conexões costurando a Bíblia</small>
        </span>
        <span className="cmap-band-toggle" aria-hidden="true"><ChevronIcon size={16} /></span>
        <span className="cmap-band-figure" aria-hidden="true">
          <canvas ref={canvas} className="cmap-band-canvas" />
          <span className="cmap-band-strip">
            {livros.map((book) => {
              const index = groupIndexOf(book)
              return <i key={book.id} style={{ flexGrow: book.capitulos, background: groups[index].cor, opacity: group === null || group === index ? 1 : .25 }} />
            })}
          </span>
          <span className="cmap-band-axis"><span>Gênesis</span><span>Apocalipse</span></span>
        </span>
      </button>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div id="cmap-band-body" className="cmap-band-body"
            initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduced ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: reduced ? .15 : .32, ease: [.3, .7, .2, 1] }}>
            <div className="cmap-band-inner">
              <p className="cmap-band-hint">Toque numa parte da Bíblia para acender só as conexões dela, com o resto da Bíblia.</p>
              <div className="cmap-band-groups" role="group" aria-label="Partes da Bíblia">
                <button type="button" aria-pressed={group === null} onClick={() => setGroup(null)}>Toda a Bíblia</button>
                {groups.map((entry, index) => (
                  <button key={entry.id} type="button" aria-pressed={group === index} onClick={() => setGroup(group === index ? null : index)}>
                    <i style={{ background: entry.cor }} aria-hidden="true" />{entry.nome}
                  </button>
                ))}
              </div>
              <ul className="cmap-band-facts">
                <li>Cada linha liga dois capítulos que falam da mesma coisa.</li>
                <li>As cores mostram a parte da Bíblia onde cada arco começa.</li>
                <li>{CHAPTERS.toLocaleString('pt-BR')} capítulos, 66 livros, uma história só.</li>
              </ul>
              <button type="button" className="cmap-band-cta" onClick={() => setMapOpen(true)}>
                Explorar o mapa completo <ChevronIcon size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {mapOpen && <ConnectionsMapLazy onClose={() => setMapOpen(false)} />}
    </section>
  )
}
