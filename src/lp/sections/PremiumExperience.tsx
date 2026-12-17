import { AnimatePresence } from 'framer-motion'
import { Fragment, lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { AtlasScene } from './AtlasCollectionModal'
import platform from '../../../content/lp-plataforma.json'
import { imagePath } from '../../media/paths'
import { BookOpenAnim, CubeAnim, GroupAnim, IconRun, LampAnim, MapAnim, RoadAnim, SparkleAnim, TimelineAnim, useIconReplay } from '../../ui/AnimatedIcons'
import { ToolHologram, hologramTools } from './ToolHologram'
import { BridgeRoutes } from './BridgeRoutes'
import { templeHref } from '../links'
import { lpEvent } from '../track'
import { NAV_CURVE } from '../../ui/PageEdge'

type RailProps = { id: string; children: React.ReactNode }

function Arrow({ direction = 'right' }: { direction?: 'left' | 'right' }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className={direction === 'left' ? 'rotate-180' : ''}><path d="M5 12h14M14 7l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

// Carousel arrows in the brand icon's shape: "back" drawn as an outline, "next" filled. On hover or
// focus the arrow slides out and a new one slides in, like the app's animated icons.
const BRAND_SHAPE = 'M2669.02 1333.04c0,-416.98 -28.15,-833.9 -84.36,-1054.27l-0.17 -0.66c-24.72,-107.09 -113.14,-189.85 -223.23,-206.16 -221.21,-47.94 -623.96,-71.95 -1026.75,-71.95 -402.79,0 -805.54,24.01 -1026.75,71.95 -110.09,16.31 -198.51,99.07 -223.23,206.16l-0.17 0.66c-56.21,220.37 -84.36,637.29 -84.36,1054.27 0,416.98 28.15,833.9 84.36,1054.27l0.17 0.66c24.72,107.09 113.14,189.85 223.23,206.16 221.21,47.94 623.96,71.95 1026.75,71.95 402.79,0 805.54,-24.01 1026.75,-71.95 110.09,-16.31 198.51,-99.07 223.23,-206.16l0.17 -0.66c56.21,-220.37 84.36,-637.29 84.36,-1054.27z'

function NavButton({ direction, label, onClick, controls }: { direction: 'left' | 'right'; label: string; onClick: () => void; controls?: string }) {
  return <button type="button" className="lp-navbtn" data-dir={direction} data-variant={direction === 'left' ? 'outline' : 'filled'} aria-label={label} aria-controls={controls} onClick={onClick}>
    <svg className="lp-navbtn-shape" viewBox="0 0 2669.02 2666.08" aria-hidden="true" focusable="false"><path d={BRAND_SHAPE} vectorEffect="non-scaling-stroke" /></svg>
    <span className="lp-navbtn-arrow" aria-hidden="true"><Arrow direction={direction} /></span>
  </button>
}

// The metric icons are the app's own Lottie-like icons: they play when the strip scrolls into view
// and again on hover or focus. Each sits on a brand tile of its own tone and pops slightly out of it.
const metricIcons = [TimelineAnim, BookOpenAnim, GroupAnim, MapAnim, CubeAnim, RoadAnim]
const metricTones = ['copper', 'olive', 'ember', 'amber', 'indigo', 'plum']

function Metric({ value, word, description, index }: { value: string; word: string; description: string; index: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const { run, replay } = useIconReplay(ref)
  const Icon = metricIcons[index] ?? TimelineAnim
  return <div ref={ref} className="premium-metric" data-tone={metricTones[index % metricTones.length]} onPointerEnter={replay}>
    <span className="premium-metric-icon" aria-hidden="true"><IconRun run={run}><Icon /></IconRun></span>
    <p className="premium-metric-figure"><strong>{value}</strong> <span className="premium-metric-word">{word}</span></p>
    <p className="premium-metric-desc">{description}</p>
  </div>
}

const RAIL_MS = 3800

// A horizontal rail that moves one card at a time on its own while it is on screen; it wraps around
// at the end, and it waits while the visitor hovers, touches or focuses it.
function Rail({ id, children }: RailProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState(false)
  const [touchedAt, setTouchedAt] = useState(0)
  const [inView, setInView] = useState(false)
  const [tick, setTick] = useState(0)
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const step = (rail: HTMLDivElement) => {
    const card = rail.firstElementChild as HTMLElement | null
    const gap = parseFloat(getComputedStyle(rail).columnGap) || 0
    return card ? card.offsetWidth + gap : rail.clientWidth * .72
  }
  const scroll = (direction: number) => {
    const rail = ref.current
    if (!rail) return
    const max = rail.scrollWidth - rail.clientWidth
    if (direction > 0 && rail.scrollLeft >= max - 4) rail.scrollTo({ left: 0, behavior: 'smooth' })
    else if (direction < 0 && rail.scrollLeft <= 4) rail.scrollTo({ left: max, behavior: 'smooth' })
    else rail.scrollBy({ left: direction * step(rail), behavior: 'smooth' })
  }
  const move = (direction: number) => { scroll(direction); setTick((value) => value + 1) }
  useEffect(() => {
    const rail = ref.current
    if (!rail) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: .4 })
    observer.observe(rail)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (still || hovered || !inView) return
    const resumeIn = Math.max(0, touchedAt + 8000 - Date.now())
    let timer = 0
    const start = window.setTimeout(() => { timer = window.setInterval(() => scroll(1), RAIL_MS) }, resumeIn)
    return () => { window.clearTimeout(start); window.clearInterval(timer) }
  }, [still, hovered, inView, touchedAt, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="premium-rail-wrap">
    <div id={id} ref={ref} className="premium-rail"
      onPointerEnter={(event) => event.pointerType === 'mouse' && setHovered(true)} onPointerLeave={() => setHovered(false)}
      onPointerDown={(event) => event.pointerType !== 'mouse' && setTouchedAt(Date.now())}
      onFocus={() => setHovered(true)} onBlur={() => setHovered(false)}>{children}</div>
    <div className="premium-rail-controls">
      <NavButton direction="left" label="Voltar" controls={id} onClick={() => move(-1)} />
      <NavButton direction="right" label="Avançar" controls={id} onClick={() => move(1)} />
    </div>
  </div>
}

const people = [
  { name: 'Ester', era: 'Pérsia', image: '/media/personagens/ester-500.webp', role: 'Rainha que intercedeu por seu povo', reference: 'Ester 1–10' },
  { name: 'Eunuco etíope', era: 'Missão', image: '/media/personagens/eunuco-etiope-500.webp', role: 'Leitor que encontrou sentido na profecia', reference: 'Atos 8:26–40' },
  { name: 'Abraão', era: 'Patriarcas', image: '/media/personagens/abraao-500.webp', role: 'Pai de uma grande família de povos', reference: 'Gênesis 12–25' },
  { name: 'Maria Madalena', era: 'Evangelhos', image: '/media/personagens/maria-madalena-500.webp', role: 'Discípula e testemunha da ressurreição', reference: 'João 20:1–18' },
  { name: 'Paulo', era: 'Igreja', image: '/media/personagens/paulo-perfil-500.webp', role: 'Apóstolo entre os povos', reference: 'Atos 9–28' },
  { name: 'Débora', era: 'Juízes', image: '/media/personagens/debora-500.webp', role: 'Profetisa e juíza de Israel', reference: 'Juízes 4–5' },
  { name: 'Davi', era: 'Reino', image: '/media/personagens/davi-500.webp', role: 'Pastor, salmista e rei', reference: '1 Samuel 16–1 Reis 2' },
  { name: 'Priscila', era: 'Igreja', image: '/media/personagens/priscila-500.webp', role: 'Mestra e cooperadora do evangelho', reference: 'Atos 18' },
  { name: 'Daniel', era: 'Exílio', image: '/media/personagens/daniel-500.webp', role: 'Profeta em terras babilônicas', reference: 'Daniel 1–12' },
  { name: 'Timóteo', era: 'Igreja', image: '/media/personagens/timoteo-500.webp', role: 'Jovem líder e companheiro de missão', reference: 'Atos 16; 1–2 Timóteo' },
]

const maps = [
  { name: 'Geografia da Terra Santa', description: 'Uma visão geral das regiões da narrativa.', image: '/media/atlas/maps/regiao-terra-santa-640.webp', tone: 'olive', detail: 'Mar, desertos, montanhas e vales que moldaram a história.' },
  { name: 'Do Egito a Canaã', description: 'O caminho do Êxodo e a formação de um povo.', image: '/media/atlas/maps/regiao-exodo-640.webp', tone: 'copper', detail: 'A rota entre libertação, deserto e terra prometida.' },
  { name: 'Terras dos impérios', description: 'Assíria, Babilônia, Pérsia e o mundo bíblico.', image: '/media/atlas/maps/regiao-babilonia-640.webp', tone: 'violet', detail: 'Veja como os grandes impérios cercavam Israel.' },
  { name: 'Lugares dos Evangelhos', description: 'As cidades e jornadas da vida de Jesus.', image: '/media/atlas/maps/regiao-evangelhos-640.webp', tone: 'blue', detail: 'Galileia, Judeia e os caminhos dos Evangelhos.' },
  { name: 'Viagens de Paulo', description: 'Rotas que conectaram o Mediterrâneo.', image: '/media/atlas/maps/regiao-paulo-640.webp', tone: 'gold', detail: 'Portos, cidades e comunidades da igreja nascente.' },
]

const collections = [
  {
    name: 'Personagens', scene: 'people', eyebrow: 'João Batista',
    title: 'Uma voz no deserto.',
    description: 'Conheça as pessoas, seus vínculos e o lugar que ocupam na história.',
    background: '/media/lp/atlas-scenes/rio-jordao.jpg',
    foreground: '/media/lp/atlas-scenes/joao-batista-cutout.png',
    foregroundAlt: 'João Batista anunciando junto ao rio Jordão',
  },
  {
    name: 'Povos', scene: 'peoples', eyebrow: 'Egito antigo',
    title: 'Civilizações que moldaram a narrativa.',
    description: 'Entenda os povos, seus símbolos e os impérios que formaram o cenário das Escrituras.',
    background: '/media/lp/atlas-scenes/egito-antigo.jpg',
    foreground: '/media/lp/atlas-scenes/egipcios-cutout.png',
    foregroundAlt: 'Grupo de personagens do Egito antigo',
  },
  {
    name: 'Lugares', scene: 'places', eyebrow: 'Caminhos de Abraão',
    title: 'A geografia também conta a história.',
    description: 'Explore desertos, rios, cidades e rotas que deram forma à jornada bíblica.',
    background: '/media/lp/atlas-scenes/deserto-abraao.jpg',
    foreground: '/media/lp/atlas-scenes/abraao-cutout.png',
    foregroundAlt: 'Abraão caminhando por uma paisagem desértica',
  },
  {
    name: 'Acontecimentos', scene: 'events', eyebrow: 'A travessia do Mar',
    title: 'O instante em que tudo muda.',
    description: 'Veja os grandes acontecimentos dentro de seu cenário, época e sequência.',
    background: '/media/lp/atlas-scenes/mar-vermelho.jpg',
    foreground: '/media/lp/atlas-scenes/moises-cutout.png',
    foregroundAlt: 'Moisés diante da travessia do Mar Vermelho',
  },
]

export function ImpactMetrics() {
  return <section className="premium-metrics" aria-label="Dimensão da plataforma"><div className="premium-metrics-inner">
    {platform.metricas.map(([value, word, description], index) => <Metric key={word} value={value} word={word} description={description} index={index} />)}
  </div></section>
}

const bridgeMessages = [
  'Você abre em Gênesis decidido: dessa vez eu vou até o fim.',
  'Os primeiros capítulos voam.',
  'Aí chegam as leis, as genealogias e os reis com nomes parecidos.',
  'Você já não sabe quem veio antes de quem.',
  'A leitura para. A culpa fica.',
]

const BRIDGE_MS = 4200

// The phrases take turns: each one comes in word by word, and the active dash fills up while it
// stays, so the visitor sees there is a next one. Hover or focus pauses it; the dashes are buttons.
export function EmotionalBridge() {
  const [message, setMessage] = useState(0)
  const [paused, setPaused] = useState(false)
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (still || paused) return
    const timer = window.setTimeout(() => setMessage((current) => (current + 1) % bridgeMessages.length), BRIDGE_MS)
    return () => window.clearTimeout(timer)
  }, [message, paused, still])
  const words = bridgeMessages[message].split(' ')
  return <section className="premium-bridge premium-bridge-routed"><div className="premium-bridge-map" aria-hidden="true"><BridgeRoutes /></div><div className="premium-shell"><div className="premium-bridge-main"><span className="premium-kicker">O PROBLEMA NUNCA FOI A FALTA DE VONTADE</span><h2>Não é falta de fé.<br /><em>É falta de mapa.</em></h2>
    <div className="premium-bridge-copy" data-paused={paused || still} style={{ '--bridge-ms': `${BRIDGE_MS}ms` } as React.CSSProperties}
      onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <span className="premium-bridge-count" aria-hidden="true"><b key={message}>{String(message + 1).padStart(2, '0')}</b> / {String(bridgeMessages.length).padStart(2, '0')}</span>
      <p key={message} aria-live="polite">{words.map((word, index) => <Fragment key={index}><span style={{ '--w': index } as React.CSSProperties}>{word}</span>{index < words.length - 1 ? ' ' : ''}</Fragment>)}</p>
      <small>A Bíblia reúne 66 livros e séculos de história. Quando a sequência aparece, os fragmentos formam uma única narrativa.</small>
      <div className="premium-bridge-dots">{bridgeMessages.map((_, index) => <button key={index} type="button" aria-label={`Frase ${index + 1} de ${bridgeMessages.length}`} aria-pressed={index === message} onClick={() => setMessage(index)}><i key={index === message ? `on-${message}` : 'off'} data-active={index === message} /></button>)}</div>
    </div></div></div></section>
}

const connectedFlow = [
  { eyebrow: '01 · VISÃO DO TODO', title: 'Percorra a história no mapa.', text: 'A jornada começa no panorama. Você enxerga épocas, lugares e acontecimentos antes de escolher onde aprofundar.', image: '/media/lp/tour/tour-mapa.webp', alt: 'Mapa da jornada no celular, com o Dia 3 em Canaã' },
  { eyebrow: '02 · ACONTECIMENTO', title: 'Abra um trecho da narrativa.', text: 'Um toque revela o acontecimento, as pessoas envolvidas e o caminho para continuar nas Escrituras.', image: '/media/lp/tour/tour-acontecimento.webp', alt: 'Acontecimento Acampamento de Abraão aberto no celular' },
  { eyebrow: '03 · CONTEXTO', title: 'Conheça quem está nessa história.', text: 'O perfil reúne época, lugar, visão geral e as relações que ajudam a compreender cada personagem.', image: '/media/lp/tour/tour-perfil.webp', alt: 'Perfil de Abraão no Atlas Bíblico' },
  { eyebrow: '04 · CONEXÕES', title: 'Veja como as pessoas se relacionam.', text: 'Família, discípulos e referências aparecem em um mapa visual que transforma nomes soltos em uma rede compreensível.', image: '/media/lp/tour/tour-conexoes.webp', alt: 'Conexões de Abraão com Sara e Isaque' },
  { eyebrow: '05 · ESCRITURAS', title: 'Volte ao texto com um novo olhar.', text: 'As passagens relacionadas ficam a um toque. A descoberta termina na Bíblia — e abre a próxima pergunta.', image: '/media/lp/tour/tour-biblia.webp', alt: 'Gênesis 12 aberto no leitor, com narração e mapas do contexto' },
]

export function ConnectedProduct() {
  const steps = useRef<HTMLOListElement>(null)
  const [active, setActive] = useState(0)

  useEffect(() => {
    const items = Array.from(steps.current?.querySelectorAll<HTMLElement>('[data-flow-step]') ?? [])
    if (!items.length) return
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
      if (visible) setActive(Number((visible.target as HTMLElement).dataset.flowStep))
    }, { rootMargin: '-34% 0px -42% 0px', threshold: [0, .2, .45, .7] })
    items.forEach((item) => observer.observe(item))
    return () => observer.disconnect()
  }, [])

  return <section id="ecossistema" className="premium-ecosystem premium-story-showcase">
    <div className="premium-shell">
      <header className="premium-story-heading">
        <span className="premium-kicker">UM ECOSSISTEMA CONECTADO</span>
        <h2>Do mapa à passagem.<br /><em>Sem perder o fio da história.</em></h2>
        <p>Role para acompanhar uma descoberta real dentro da plataforma. Cada tela conduz naturalmente à próxima.</p>
      </header>

      <div className="premium-story-layout">
        <ol ref={steps} className="premium-story-steps" aria-label="Fluxo de exploração da plataforma">
          {connectedFlow.map((step, index) => <li key={step.title} data-flow-step={index} data-active={active === index}>
            <span>{step.eyebrow}</span>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
            <i aria-hidden="true" />
          </li>)}
        </ol>

        <div className="premium-story-phone-column">
          <div className="premium-story-phone" aria-live="polite" aria-label={`Tela ${active + 1} de ${connectedFlow.length}: ${connectedFlow[active].title}`}>
            <div className="premium-story-screens">
              <div className="premium-story-statusbar" aria-hidden="true">
                <span>9:41</span>
                <i className="premium-story-island" />
                <b><i /><i /><i /><i /></b>
              </div>
              <div className="premium-story-stack">
                {connectedFlow.map((screen, index) => <img key={screen.image} src={screen.image} width={780} height={1688} alt={active === index ? screen.alt : ''} aria-hidden={active !== index} data-active={active === index} loading={index < 2 ? 'eager' : 'lazy'} decoding="async" />)}
              </div>
            </div>
          </div>
          <div className="premium-story-progress" aria-hidden="true">{connectedFlow.map((_, index) => <i key={index} data-active={active === index} />)}</div>
        </div>
      </div>
    </div>
  </section>
}

const ATLAS_MS = 7000
const loadAtlasModal = () => import('./AtlasCollectionModal')
const AtlasCollectionModal = lazy(loadAtlasModal)

export function AtlasMuseum() {
  const [category, setCategory] = useState(0)
  const [direction, setDirection] = useState(1)
  const [person, setPerson] = useState<string | null>(null)
  const [map, setMap] = useState<string | null>(null)
  const [openScene, setOpenScene] = useState<number | null>(null)
  const [hovered, setHovered] = useState(false)
  const [inView, setInView] = useState(false)
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const stage = useRef<HTMLDivElement>(null)
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null)
  const activeCollection = collections[category]
  const goTo = (next: number, dir = next > category ? 1 : -1) => {
    if (next === category) return
    setDirection(dir)
    setCategory(next)
  }
  const moveCategory = (step: number) => goTo((category + step + collections.length) % collections.length, step)
  const autoplay = !still && inView && !hovered && openScene === null

  // The scenes take turns while the section is on screen; the active dot fills up meanwhile.
  useEffect(() => {
    const element = stage.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: .45 })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!autoplay) return
    const timer = window.setTimeout(() => moveCategory(1), ATLAS_MS)
    return () => window.clearTimeout(timer)
  }, [autoplay, category]) // eslint-disable-line react-hooks/exhaustive-deps

  // Swipe sideways (finger or mouse drag) to change scene; vertical moves keep scrolling the page.
  const startSwipe = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) return
    swipe.current = { x: event.clientX, y: event.clientY, id: event.pointerId }
  }
  const endSwipe = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = swipe.current
    swipe.current = null
    if (!start || start.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.3) moveCategory(dx < 0 ? 1 : -1)
  }
  const openCollection = () => {
    lpEvent('lp_click', { tipo: 'atlas_colecao', origem: activeCollection.scene })
    setOpenScene(category)
  }

  const moveScene = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - bounds.left) / bounds.width - .5) * 2
    const y = ((event.clientY - bounds.top) / bounds.height - .5) * 2
    event.currentTarget.style.setProperty('--atlas-bg-x', `${x * -7}px`)
    event.currentTarget.style.setProperty('--atlas-bg-y', `${y * -5}px`)
    event.currentTarget.style.setProperty('--atlas-person-x', `${x * 13}px`)
    event.currentTarget.style.setProperty('--atlas-person-y', `${y * 8}px`)
  }
  const resetScene = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.style.setProperty('--atlas-bg-x', '0px')
    event.currentTarget.style.setProperty('--atlas-bg-y', '0px')
    event.currentTarget.style.setProperty('--atlas-person-x', '0px')
    event.currentTarget.style.setProperty('--atlas-person-y', '0px')
  }
  return <section id="atlas-premium" className="premium-atlas">
    <div className="premium-shell">
      <header className="premium-heading-row"><div><span className="premium-kicker">ATLAS BÍBLICO</span><h2>O mundo por trás de cada página.</h2></div><p>Um acervo visual para explorar pessoas, culturas, lugares e acontecimentos — com contexto e referências.</p></header>
      <div className="premium-category-bar">
        <div className="premium-category-tabs" role="tablist" aria-label="Coleções do Atlas">
          {collections.map((collection, i) => <button key={collection.name} type="button" role="tab" aria-selected={category === i} aria-controls="atlas-scene" onClick={() => goTo(i)}>{collection.name}</button>)}
        </div>
        <div className="premium-category-arrows">
          <NavButton direction="left" label="Coleção anterior" onClick={() => moveCategory(-1)} />
          <NavButton direction="right" label="Próxima coleção" onClick={() => moveCategory(1)} />
        </div>
      </div>
      <div id="atlas-scene" ref={stage} className="premium-collection-stage premium-atlas-scene" data-scene={activeCollection.scene}
        style={{ '--atlas-dir': direction } as React.CSSProperties}
        aria-roledescription="carrossel" aria-label={`Coleção ${category + 1} de ${collections.length}: ${activeCollection.name}`}
        onPointerMove={moveScene} onPointerEnter={(event) => event.pointerType !== 'touch' && setHovered(true)}
        onPointerLeave={(event) => { resetScene(event); setHovered(false) }}
        onPointerDown={startSwipe} onPointerUp={endSwipe} onPointerCancel={() => { swipe.current = null }}
        onFocus={() => setHovered(true)} onBlur={() => setHovered(false)}>
        <div key={`${activeCollection.scene}-art`} className="premium-atlas-scene-art">
          <img className="premium-atlas-scene-bg" src={activeCollection.background} alt="" loading={category === 0 ? 'eager' : 'lazy'} decoding="async" />
          <span className="premium-atlas-scene-haze" aria-hidden="true" />
          <img className="premium-atlas-scene-person" src={activeCollection.foreground} alt={activeCollection.foregroundAlt} loading="eager" decoding="async" />
        </div>
        <div key={`${activeCollection.scene}-copy`} className="premium-atlas-scene-copy">
          <span>COLEÇÃO {String(category + 1).padStart(2, '0')} · {activeCollection.eyebrow}</span>
          <h3>{activeCollection.name}</h3>
          <strong>{activeCollection.title}</strong>
          <p>{activeCollection.description}</p>
          <button type="button" aria-haspopup="dialog" onClick={openCollection} onPointerEnter={() => void loadAtlasModal()} onFocus={() => void loadAtlasModal()}>Explorar {activeCollection.name.toLocaleLowerCase('pt-BR')} <Arrow /></button>
        </div>
      </div>
      <div className="premium-atlas-scene-dots" data-running={autoplay} style={{ '--atlas-ms': `${ATLAS_MS}ms` } as React.CSSProperties}>
        {collections.map((collection, index) => <button key={collection.name} type="button" aria-label={`Ver ${collection.name}`} aria-pressed={index === category} onClick={() => goTo(index)}><i key={index === category ? `on-${category}-${autoplay}` : 'off'} data-active={index === category} /></button>)}
      </div>
      <p className="premium-atlas-swipe-hint" aria-hidden="true">Deslize para trocar de coleção</p>
      <Suspense fallback={null}>
        <AnimatePresence>
          {openScene !== null && <AtlasCollectionModal key="atlas-modal" onClose={() => setOpenScene(null)}
            collection={{ scene: collections[openScene].scene as AtlasScene, name: collections[openScene].name, index: openScene, title: collections[openScene].title, background: collections[openScene].background }} />}
        </AnimatePresence>
      </Suspense>
      <div className="premium-subhead"><h3>Personagens em seus tempos</h3><p>Deslize para explorar</p></div>
      <Rail id="people-rail">{people.map((item) => <button type="button" key={item.name} className="premium-person" aria-expanded={person === item.name} onClick={() => setPerson(person === item.name ? null : item.name)}><img src={item.image} alt={`Retrato ilustrado de ${item.name}`} loading="eager" decoding="async" /><div className="premium-card-title"><span>{item.era}</span><h4>{item.name}</h4><small>Toque para conhecer</small></div><div className="premium-card-reveal"><span>FICHA DO PERSONAGEM</span><h4>{item.name}</h4><p>{item.role}</p><strong>{item.reference}</strong></div></button>)}</Rail>
      <div className="premium-subhead premium-maps-head"><h3>Mapas para enxergar a história</h3><p>14 temas no catálogo</p></div>
      <Rail id="maps-rail">{maps.map((item) => <button type="button" key={item.name} data-tone={item.tone} className="premium-map" aria-expanded={map === item.name} onClick={() => setMap(map === item.name ? null : item.name)}><div className="premium-map-art"><img src={item.image} alt="" loading="eager" decoding="async" /></div><div className="premium-map-copy"><h4>{item.name}</h4><p>{item.description}</p><span>{map === item.name ? item.detail : 'Abrir ficha do mapa'}</span></div></button>)}</Rail>
    </div>
  </section>
}

// The temple rises out of the card: the full scene is clipped by the card, while the cut-out temple
// shares the same frame unclipped, so its towers cross the top edge. Both layers come from the same
// render (media-bruta/lp-templo), so they line up pixel for pixel.
export function TempleExperience() {
  return <section id="templo-3d" className="premium-temple"><div className="premium-shell">
    <div className="premium-temple-card">
      <div className="premium-temple-stage" aria-hidden="true">
        <div className="premium-temple-bg"><div className="premium-temple-frame"><img src="/media/lp/templo/lp-templo-cena.webp" alt="" loading="lazy" decoding="async" /></div></div>
        <div className="premium-temple-frame premium-temple-rise"><img src="/media/lp/templo/lp-templo-recorte.webp" alt="" loading="lazy" decoding="async" /></div>
      </div>
      <div className="premium-temple-copy"><span className="premium-kicker">EXPERIÊNCIA IMERSIVA</span><h2>Entre no Templo de Salomão.</h2><p>Explore espaços, proporções e símbolos em uma reconstrução que transforma descrição em compreensão.</p><a href={templeHref()} onClick={() => lpEvent('lp_click', { tipo: 'imersivo', origem: 'templo-3d' })}>Explorar o Templo em 3D <Arrow /></a></div>
    </div>
  </div></section>
}

const studies = [
  ['Mapa da Bíblia', '7 dias', '/media/lp/jornadas/mapa.webp'],
  ['Jesus em Ordem', '10 lições publicadas', '/media/img/capa-jesus-em-ordem.webp'],
  ['A Bíblia em Ordem', 'Em desenvolvimento', '/media/lp/jornadas/biblioteca.webp'],
  ['Estudos por livro', 'Coleção em expansão', '/media/lp/jornadas/estudos.webp'],
  ['Profecias messiânicas', 'Conexões guiadas', '/media/lp/jornadas/atividade.webp'],
]

const eras = [
  ['Origens', 'Éden', 'era-d1'], ['Patriarcas', 'Abraão', 'era-d2'], ['Êxodo', 'Moisés', 'era-d3'],
  ['Reino', 'Davi', 'era-d4'], ['Exílio', 'Profetas', 'era-d5'], ['Messias', 'Jesus', 'era-d6'], ['Igreja', 'Missão', 'era-d7'],
]

// Light motes rising from an era when it lights up, like the oil lamp on the app's map.
const eraSparks = [
  [18, 0, 5, -10], [32, .5, 3, 6], [47, .2, 6, -4], [60, .8, 4, 9], [74, .35, 5, -7],
  [26, 1.1, 3, 12], [54, 1.3, 4, -12], [82, 1, 3, 4], [40, 1.6, 4, 8], [66, 1.8, 3, -5],
]

function EraTimeline() {
  const ref = useRef<HTMLOListElement>(null)
  const [visible, setVisible] = useState(false)
  const [auto, setAuto] = useState(0)
  const [hover, setHover] = useState<number | null>(null)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) node.setAttribute('data-visible', 'true')
      setVisible(entry.isIntersecting)
    }, { threshold: .28 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  // On its own the light walks the timeline, one era at a time, while it is on screen.
  useEffect(() => {
    if (!visible || hover !== null || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setTimeout(() => setAuto((current) => (current + 1) % eras.length), 2600)
    return () => window.clearTimeout(timer)
  }, [auto, visible, hover])
  const lit = hover ?? (visible ? auto : -1)
  return <ol ref={ref} className="premium-era-timeline" aria-label="As sete eras da história bíblica" onPointerLeave={() => setHover(null)}>
    {eras.map(([name, figure, image], index) => <li key={name} data-lit={lit === index} style={{ '--era-index': index } as React.CSSProperties} onPointerEnter={() => setHover(index)}>
      <div className="premium-era-orb">
        <span className="premium-era-glow" aria-hidden="true" />
        <div className="premium-era-art"><img src={imagePath(image)} alt="" loading="lazy" /></div>
        <span className="premium-era-sparks" aria-hidden="true">{eraSparks.map(([x, delay, size, drift], i) => <i key={i} style={{ '--x': `${x}%`, '--d': `${delay}s`, '--s': `${size}px`, '--drift': `${drift}px` } as React.CSSProperties} />)}</span>
      </div>
      <span>{String(index + 1).padStart(2, '0')}</span><strong>{name}</strong><small>{figure}</small>
    </li>)}
  </ol>
}

// The journeys turn by on their own like a slow carousel wheel; it pauses under the pointer or
// keyboard focus, and the arrows nudge it one card. With reduced motion it only moves on the arrows.
function StudyCarousel() {
  const track = useRef<HTMLDivElement>(null)
  const state = useRef({ offset: 0, paused: false, target: null as number | null })
  useEffect(() => {
    const node = track.current
    if (!node) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(64, now - last)
      last = now
      const s = state.current
      const setWidth = node.scrollWidth / 3
      if (s.target !== null) {
        const step = (s.target - s.offset) * Math.min(1, dt / 140)
        s.offset += step
        if (Math.abs(s.target - s.offset) < .5) { s.offset = s.target; s.target = null }
      } else if (!s.paused && !reduced) {
        s.offset += dt * .045
      }
      if (setWidth > 0) {
        while (s.offset >= setWidth) { s.offset -= setWidth; if (s.target !== null) s.target -= setWidth }
        while (s.offset < 0) { s.offset += setWidth; if (s.target !== null) s.target += setWidth }
      }
      node.style.transform = `translate3d(${-s.offset}px,0,0)`
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])
  const nudge = (direction: number) => {
    const card = track.current?.firstElementChild as HTMLElement | null
    const gap = 20
    const s = state.current
    s.target = (s.target ?? s.offset) + direction * ((card?.offsetWidth ?? 280) + gap)
  }
  const pause = (paused: boolean) => { state.current.paused = paused }
  return <div className="premium-marquee-wrap">
    <div className="premium-marquee" onPointerEnter={() => pause(true)} onPointerLeave={() => pause(false)} onFocus={() => pause(true)} onBlur={() => pause(false)}>
      <div ref={track} className="premium-marquee-track">
        {[0, 1, 2].flatMap((copy) => studies.map(([name, meta, image], index) => <article key={`${copy}-${name}`} aria-hidden={copy > 0 || undefined} className={`premium-study premium-study-${index + 1}`}><img src={image} alt="" loading="lazy" /><div><span>{meta}</span><h3>{name}</h3><span className="premium-study-go" aria-hidden="true"><Arrow /></span></div></article>))}
      </div>
    </div>
    <div className="premium-rail-controls premium-marquee-controls">
      <NavButton direction="left" label="Voltar" onClick={() => nudge(-1)} />
      <NavButton direction="right" label="Avançar" onClick={() => nudge(1)} />
    </div>
  </div>
}

export function GuidedJourneys() {
  return <section id="jornadas" className="premium-journeys"><div className="premium-shell">
    <header className="premium-heading-row"><div><span className="premium-kicker">JORNADAS GUIADAS</span><h2>Comece pelo todo. Depois vá tão fundo quanto quiser.</h2></div><p>Trilhas editoriais organizam o próximo passo sem transformar estudo em obrigação.</p></header>
    <EraTimeline />
    <StudyCarousel />
  </div></section>
}
// Each tool is projected as a hologram over a lamp-light projector. The list picks the tool; on its
// own the projection takes turns while the section is on screen (never with reduced motion).
export function PersonalStudy() {
  const section = useRef<HTMLElement>(null)
  const [active, setActive] = useState(0)
  const [chosen, setChosen] = useState(false)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const node = section.current
    if (!node) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: .35 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (chosen || !visible || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setTimeout(() => setActive((current) => (current + 1) % hologramTools.length), 3800)
    return () => window.clearTimeout(timer)
  }, [active, chosen, visible])
  const pick = (index: number) => { setChosen(true); setActive(index) }
  return <section id="ferramentas" ref={section} className="premium-tools"><div className="premium-shell premium-tools-grid">
    <ToolHologram index={active} />
    <div><span className="premium-kicker">SUA EXPERIÊNCIA PESSOAL</span><h2>Ferramentas que acompanham o seu modo de estudar.</h2><p>Leia, ouça, compare, marque e registre. Tudo permanece conectado à passagem e ao seu progresso.</p>
      <ul>{hologramTools.map((tool, i) => <li key={tool.name}><button type="button" aria-pressed={active === i} onClick={() => pick(i)} onPointerEnter={() => pick(i)} onFocus={() => pick(i)}><span>{String(i + 1).padStart(2, '0')}</span>{tool.name}</button></li>)}</ul></div>
  </div></section>
}

// The family moment before the offer: the same screen that pulls a family apart, turned into a
// place to meet around the Word. The family rises from the section's bottom edge, lit by lamp light.
const familyPoints = [
  { text: 'Desperta a curiosidade dos filhos', tone: 'plum', Icon: SparkleAnim },
  { text: 'Fortalece a fé dos pais', tone: 'amber', Icon: LampAnim },
  { text: 'Resgata momentos ao redor da Palavra', tone: 'olive', Icon: BookOpenAnim },
]

function FamilyPoint({ text, tone, Icon }: (typeof familyPoints)[number]) {
  const ref = useRef<HTMLLIElement>(null)
  const { run, replay } = useIconReplay(ref)
  return <li ref={ref} data-tone={tone} onPointerEnter={replay}>
    <span className="premium-metric-icon" aria-hidden="true"><IconRun run={run}><Icon /></IconRun></span>{text}
  </li>
}
const familySparks = [[12, 0, 5, -14], [24, 1.2, 3, 10], [38, .6, 4, -6], [52, 2, 3, 12], [63, .3, 5, -10], [74, 1.6, 4, 8], [86, .9, 3, -4], [45, 2.6, 4, 6]]

export function FounderInterlude() {
  return <section id="familia" className="premium-family" aria-labelledby="family-title">
    <div className="premium-shell premium-family-grid">
      <div className="premium-family-copy">
        <span className="premium-kicker">EM FAMÍLIA</span>
        <h2 id="family-title">E se a mesma tela que tantas vezes afasta sua família <em><span className="premium-family-line">pudesse aproximá-la</span> <span className="premium-family-line">de Deus?</span></em></h2>
        <p>Descubram juntos a grande história da Bíblia de forma visual, intuitiva e envolvente. Uma jornada para despertar a curiosidade dos filhos, fortalecer a fé dos pais e resgatar momentos em família ao redor da Palavra.</p>
        <ul className="premium-family-points">{familyPoints.map((point) => <FamilyPoint key={point.text} {...point} />)}</ul>
        <a href="#oferta" className="lp-shine premium-family-cta" onClick={() => lpEvent('lp_click', { tipo: 'ver_oferta', origem: 'familia' })}><span>Quero viver essa jornada em família</span></a>
      </div>
      <figure className="premium-family-art">
        <span className="premium-family-halo" aria-hidden="true" />
        <span className="premium-family-sparks" aria-hidden="true">{familySparks.map(([x, delay, size, drift], i) => <i key={i} style={{ '--x': `${x}%`, '--d': `${delay}s`, '--s': `${size}px`, '--drift': `${drift}px` } as React.CSSProperties} />)}</span>
        <img src="/lp/familia/familia.webp" srcSet="/lp/familia/familia-small.webp 600w, /lp/familia/familia.webp 1000w" sizes="(max-width: 900px) 100vw, 720px" width={1000} height={1487} alt="Mãe, pai, filho e filha sorrindo juntos; a mãe mostra o app aberto no celular e o pai segura a Bíblia" loading="lazy" decoding="async" />
        <figcaption className="premium-family-chip premium-family-chip-a" aria-hidden="true"><b>5 min</b> por dia, juntos</figcaption>
        <figcaption className="premium-family-chip premium-family-chip-b" aria-hidden="true">Pais e filhos <b>na mesma história</b></figcaption>
      </figure>
    </div>
    {/* The divider below is drawn here in two parts: its page shape under the family, and the section
        below cut to the same curve over the family's base, so the base disappears under the next section. */}
    <svg className="premium-family-tongue" viewBox="0 0 493.22 89.4" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d={`${NAV_CURVE}Z`} /></svg>
    <svg className="premium-family-cut" viewBox="0 0 493.22 89.4" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs><linearGradient id="family-cut-split" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="493.22" y2="0"><stop offset=".5" stopColor="#eee1d2" /><stop offset=".5" stopColor="#191925" /></linearGradient></defs><path d={`${NAV_CURVE}V89.4H0Z`} /></svg>
  </section>
}

