// Landing page: the cross-references as a value argument. The arcs are the real map the app uses
// (public/xref/<version>/mapa/capitulos.json), drawn when the section comes into view; then a few
// books light up in turn. Touching the book line picks a book.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import about from '../../../content/xref.json'
import { arcGeometry, BASE_ARC_COLOR, decodePairs, drawArcs, lighten, type ArcData, type ArcGeometry } from '../../ui/arcs'
import { freeHref } from '../links'
import { scrollToEl } from '../motion'
import { lpEvent, onFreeClick } from '../track'

const NAMES = 'Gênesis,Êxodo,Levítico,Números,Deuteronômio,Josué,Juízes,Rute,1 Samuel,2 Samuel,1 Reis,2 Reis,1 Crônicas,2 Crônicas,Esdras,Neemias,Ester,Jó,Salmos,Provérbios,Eclesiastes,Cânticos,Isaías,Jeremias,Lamentações,Ezequiel,Daniel,Oseias,Joel,Amós,Obadias,Jonas,Miqueias,Naum,Habacuque,Sofonias,Ageu,Zacarias,Malaquias,Mateus,Marcos,Lucas,João,Atos,Romanos,1 Coríntios,2 Coríntios,Gálatas,Efésios,Filipenses,Colossenses,1 Tessalonicenses,2 Tessalonicenses,1 Timóteo,2 Timóteo,Tito,Filemom,Hebreus,Tiago,1 Pedro,2 Pedro,1 João,2 João,3 João,Judas,Apocalipse'.split(',')
/** The library's eight groups, by the index of their last book. */
const GROUPS = [
  { name: 'Lei', last: 4, color: '#a96845' }, { name: 'Históricos', last: 16, color: '#3D6F9E' },
  { name: 'Poéticos', last: 21, color: '#75609C' }, { name: 'Profetas', last: 38, color: '#A84B3D' },
  { name: 'Evangelhos', last: 42, color: '#C66A2D' }, { name: 'Atos', last: 43, color: '#338C91' },
  { name: 'Cartas', last: 64, color: '#3F5F93' }, { name: 'Apocalipse', last: 65, color: '#8E6335' },
]
const groupOf = (book: number) => GROUPS.find((group) => book <= group.last) ?? GROUPS[0]
/** Books lit in turn: Isaías, Salmos, João, Romanos, Gênesis, Apocalipse. */
const FEATURED = [22, 18, 42, 44, 0, 65]
const CYCLE_MS = 3400
const SWEEP_PER_FRAME = 900

interface MapState extends ArcData { bookOf: Uint8Array; chapterCounts: number[]; partners: number[] }

async function loadMap(): Promise<MapState> {
  const response = await fetch(`/xref/${about.versao}/mapa/capitulos.json`)
  if (!response.ok) throw new Error('map')
  const raw = await response.json() as { livros: [string, number][]; pares: number[] }
  const chapterCounts = raw.livros.map(([, chapters]) => chapters)
  const bookOf = new Uint8Array(chapterCounts.reduce((sum, n) => sum + n, 0))
  let start = 0
  chapterCounts.forEach((chapters, index) => { bookOf.fill(index, start, start + chapters); start += chapters })
  const data = decodePairs(raw.pares, start)
  const partnerSets = chapterCounts.map(() => new Set<number>())
  for (let i = 0; i < data.a.length; i++) {
    const left = bookOf[data.a[i]]
    const right = bookOf[data.b[i]]
    if (left !== right) { partnerSets[left].add(right); partnerSets[right].add(left) }
  }
  return { ...data, bookOf, chapterCounts, partners: partnerSets.map((set) => set.size) }
}

const nf = (n: number) => n.toLocaleString('pt-BR')

export function ConnectionsShowcase() {
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const layer = useRef<HTMLCanvasElement | null>(null)
  const [map, setMap] = useState<MapState | null>(null)
  const [inView, setInView] = useState(false)
  const [ready, setReady] = useState(false)
  const [book, setBook] = useState<number | null>(null)
  const [width, setWidth] = useState(0)
  const touchedAt = useRef(0)
  const reduced = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const height = Math.round(Math.min(Math.max(width * .56, 190), 380))

  useEffect(() => {
    const element = section.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: '200px 0px', threshold: 0 })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!inView || map) return
    let active = true
    loadMap().then((data) => { if (active) setMap(data) }, () => {})
    return () => { active = false }
  }, [inView, map])

  useEffect(() => {
    const element = stage.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const g = useMemo<ArcGeometry | null>(() => (map && width ? arcGeometry(width, height, map.chapters) : null), [map, width, height])

  function paint(selected: number | null) {
    const target = canvas.current
    const base = layer.current
    if (!map || !g || !target || !base) return
    const ctx = target.getContext('2d')!
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, target.width, target.height)
    ctx.globalAlpha = selected === null ? 1 : .14
    ctx.drawImage(base, 0, 0)
    ctx.globalAlpha = 1
    if (selected === null) return
    ctx.scale(target.width / g.width, target.width / g.width)
    ctx.lineWidth = .85
    const picked: number[] = []
    for (let i = 0; i < map.a.length; i++) if (map.bookOf[map.a[i]] === selected || map.bookOf[map.b[i]] === selected) picked.push(i)
    drawArcs(ctx, map, g, picked, lighten(groupOf(selected).color), 2.6)
  }

  // Base layer: every arc in copper, swept in from Gênesis the first time.
  useEffect(() => {
    const target = canvas.current
    if (!map || !g || !target) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const base = document.createElement('canvas')
    base.width = target.width = Math.round(g.width * dpr)
    base.height = target.height = Math.round(g.height * dpr)
    const ctx = base.getContext('2d')!
    ctx.scale(dpr, dpr)
    ctx.lineWidth = .6
    layer.current = base
    const count = map.a.length
    if (ready || reduced) {
      drawArcs(ctx, map, g, Array.from({ length: count }, (_, i) => i), BASE_ARC_COLOR)
      paint(book)
      setReady(true)
      return
    }
    let next = 0
    let frame = 0
    const step = () => {
      const end = Math.min(next + SWEEP_PER_FRAME, count)
      drawArcs(ctx, map, g, Array.from({ length: end - next }, (_, i) => next + i), BASE_ARC_COLOR)
      next = end
      paint(null)
      if (next < count) frame = requestAnimationFrame(step)
      else setReady(true)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
    // The sweep runs once per size; the selection repaints in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, g])

  useEffect(() => { if (ready) paint(book) })

  // Light the featured books in turn while the section is on screen.
  useEffect(() => {
    if (!ready || !inView || reduced) return
    const timer = window.setInterval(() => {
      if (Date.now() - touchedAt.current < 8000) return
      setBook((current) => FEATURED[(FEATURED.indexOf(current ?? -1) + 1) % FEATURED.length])
    }, CYCLE_MS)
    return () => window.clearInterval(timer)
  }, [ready, inView, reduced])

  function pickAt(event: PointerEvent<HTMLElement>) {
    if (!map || !g) return
    if (event.type === 'pointermove' && event.pointerType !== 'mouse' && !event.buttons) return
    const rect = event.currentTarget.getBoundingClientRect()
    const chapter = Math.floor((event.clientX - rect.left - g.pad) / g.step)
    if (chapter < 0 || chapter >= map.chapters) return
    touchedAt.current = Date.now()
    setBook(map.bookOf[chapter])
  }

  const goOffer = (event: MouseEvent) => {
    event.preventDefault()
    lpEvent('lp_click', { tipo: 'ver_oferta', origem: 'conexoes' })
    const offer = document.getElementById('oferta')
    if (offer) scrollToEl(offer)
  }

  const label = book !== null && map ? `${NAMES[book]} conversa com ${map.partners[book]} livros` : `${nf(about.conexoes)} conexões`

  return <section id="conexoes" ref={section} className="premium-links">
    <div className="premium-shell premium-links-grid">
      <div className="premium-links-copy">
        <span className="premium-kicker">CONEXÕES NA BÍBLIA</span>
        <h2>A Bíblia explica a Bíblia. <em>Agora você vê cada fio.</em></h2>
        <p>Toque em um versículo e veja onde a Escritura volta a falar dele, com o texto ao lado e a passagem a um toque. No Mapa de conexões, cada arco liga dois capítulos: o Livro inteiro conversando consigo mesmo.</p>
        <ul className="premium-links-features">
          <li><strong>Em cada versículo</strong><span>As passagens ligadas, das mais fortes às mais sutis, com prévia do texto.</span></li>
          <li><strong>Mapa de conexões</strong><span>Escolha um livro e veja com quem ele mais conversa, até o capítulo.</span></li>
          <li><strong>Um toque e você lê</strong><span>Abra a passagem ligada sem perder o lugar onde estava.</span></li>
        </ul>
        <div className="premium-links-actions">
          <a href="#oferta" onClick={goOffer} className="lp-shine premium-links-primary"><span>Ver Acesso Fundador</span></a>
          <a href={freeHref()} onClick={() => onFreeClick('conexoes')} className="premium-links-secondary">Começar grátis</a>
        </div>
        <p className="premium-links-note">As 3 principais conexões de cada versículo são grátis. A lista completa e o mapa detalhado fazem parte do Acesso Fundador.</p>
      </div>

      <figure className="premium-links-card">
        <div className="premium-links-chip" aria-live="polite" style={{ '--group': book !== null ? groupOf(book).color : '#d6a58f' } as CSSProperties}>{label}</div>
        <div ref={stage} className="premium-links-stage" style={{ height }} onPointerDown={pickAt} onPointerMove={pickAt}
          role="img" aria-label={`Mapa com ${nf(about.conexoes)} conexões entre os capítulos da Bíblia, do Gênesis ao Apocalipse`}>
          <canvas ref={canvas} style={{ width, height }} />
        </div>
        {map && g && <div className="premium-links-strip" aria-hidden="true" style={{ paddingInline: g.pad }}
          onPointerDown={pickAt} onPointerMove={pickAt}>
          {map.chapterCounts.map((chapters, index) => <i key={index} data-dim={(book !== null && index !== book) || undefined}
            style={{ flexGrow: chapters, background: groupOf(index).color }} />)}
        </div>}
        <dl className="premium-links-stats">
          <div><dt>conexões entre versículos</dt><dd>{nf(about.conexoes)}</dd></div>
          <div><dt>versículos ligados</dt><dd>{nf(about.versiculos)}</dd></div>
          <div><dt>capítulos no mapa</dt><dd>{nf(map?.chapters ?? 1189)}</dd></div>
        </dl>
        <figcaption>Dados: OpenBible.info (CC BY 4.0), a partir do Treasury of Scripture Knowledge.</figcaption>
      </figure>
    </div>
  </section>
}
