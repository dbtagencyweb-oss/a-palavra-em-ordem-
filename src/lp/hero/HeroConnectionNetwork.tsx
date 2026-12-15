import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import type { SceneLayer } from './scene'

type Point = readonly [number, number]
type View = 'desktop' | 'mobile'
type Landmark = {
  id: string; title: string; subtitle: string; icon: string
  desktop: Point; mobile?: Point; bend: number; foreground?: boolean
}

const landmarks: Landmark[] = [
  { id: 'piramides', title: 'Egito', subtitle: 'Da escravidão à libertação.', icon: 'M2 18 9 6l7 12Zm12 0h8l-5-8-3 5', desktop: [48, 25], mobile: [24, 34], bend: -16 },
  { id: 'calvario', title: 'Calvário', subtitle: 'A história da redenção.', icon: 'M12 3v18M6 9h12', desktop: [72.6, 25], mobile: [53, 25], bend: 9 },
  { id: 'nova-jerusalem', title: 'Nova Jerusalém', subtitle: 'A promessa da eternidade.', icon: 'M3 20v-8l4 3V9l5-6 5 6v6l4-3v8ZM12 14v6', desktop: [82, 19], mobile: [74, 15], bend: 13 },
  { id: 'cotidiano', title: 'O povo', subtitle: 'A vida no mundo bíblico.', icon: 'M3 15c0-4 3-6 8-6h5l3-3 2 2v5l-4 1v5m-5 0v-4H7v4m-4-4h4', desktop: [86.5, 56], bend: 18, foreground: true },
  { id: 'sinai', title: 'Sinai', subtitle: 'A aliança com o povo de Deus.', icon: 'M2 20 10 7l4 6 3-4 5 11Z', desktop: [87, 40], bend: 12 },
  { id: 'babilonia', title: 'Babilônia', subtitle: 'O exílio e a esperança.', icon: 'M4 21V7h4v3h8V7h4v14ZM10 21v-5a2 2 0 0 1 4 0v5', desktop: [90, 54], bend: 17, foreground: true },
  { id: 'jerusalem', title: 'Jerusalém', subtitle: 'O coração da história bíblica.', icon: 'M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6', desktop: [69, 57], bend: -8 },
  { id: 'roma', title: 'Roma', subtitle: 'A expansão do Evangelho.', icon: 'M3 21V7l18 3v11ZM7 21v-5m5 5v-5m5 5v-5M7 10v2m5-1v2m5-1v2', desktop: [82, 56], bend: 8, foreground: true },
]

type Connection = Landmark & { anchor: Point; label: Point; path: string; lightPoint: Point; index: number }
type Trace = Pick<Connection, 'id' | 'anchor' | 'path' | 'lightPoint' | 'index'>

const desktopTrails: Trace[] = [
  { id: 'ester-jerusalem', index: 0, path: 'M48.8 66.2 C50 62.8 52.1 60 54.7 59 C58.7 57.7 60.1 63.7 63.4 62 C66.1 60.3 68.2 58 70.5 58.4',
    lightPoint: [54.7, 59], anchor: [70.5, 58.4] },
  { id: 'calvario-nova-jerusalem', index: 2, path: 'M64.9 53.2 C61.9 49.6 65.9 45.8 69 43.4 C71.7 41.3 75.6 41.1 76.7 34.6',
    lightPoint: [69, 43.4], anchor: [76.7, 34.6] },
  { id: 'sinai-cotidiano', index: 3, path: 'M69.9 51.9 C71.4 53 72 54.9 70.9 56 C69.3 57.7 65.8 57.6 64.1 60.5',
    lightPoint: [70.9, 56], anchor: [64.1, 60.5] },
]

export function HeroConnectionNetwork({ layers, view, running, connections, annotations }: {
  layers: SceneLayer[]
  view: View
  running: boolean
  connections: boolean
  annotations: boolean
}) {
  const reduced = useReducedMotion()
  const [active, setActive] = useState(-1)
  const book = layers.find(({ id }) => id === 'biblia')?.[view]
  const routes = landmarks.flatMap((landmark, index): Connection[] => {
    const art = layers.find(({ id }) => id === landmark.id)?.[view]
    const label = landmark[view]
    if (!book || book.hidden || !art || art.hidden || !label) return []
    const anchor: Point = [art.x, art.y - (view === 'mobile' ? 3 : 4)]
    const bend = landmark.bend * (view === 'mobile' ? .8 : 1)
    const first: Point = [book.x + bend, book.y - 17]
    const second: Point = [anchor[0] - bend * .6, anchor[1] + 8]
    const lightPoint: Point = [
      (book.x + 3 * (first[0] + second[0]) + anchor[0]) / 8,
      (book.y + 3 * (first[1] + second[1]) + anchor[1]) / 8,
    ]
    return [{ ...landmark, label, anchor, index, lightPoint,
      path: `M${book.x} ${book.y} C${first.join(' ')} ${second.join(' ')} ${anchor.join(' ')}` }]
  })
  const count = routes.length
  useEffect(() => {
    if (!annotations || !running || reduced || !count) return
    const timer = window.setTimeout(() => setActive((value) => value + 1), active < 0 ? 950 : view === 'desktop' ? 2150 : 3900)
    return () => window.clearTimeout(timer)
  }, [active, annotations, count, reduced, running, view])
  const firstVisible = Math.max(0, active - (view === 'desktop' ? 2 : 0))
  const callouts = !annotations || !count ? [] : reduced
    ? [{ route: routes[0], sequence: 0 }]
    : Array.from({ length: Math.max(0, active - firstVisible + 1) }, (_, offset) => {
      const sequence = firstVisible + offset
      return { route: routes[sequence % count], sequence }
    })
  return <>
    {connections && <ConnectionTraces routes={view === 'desktop' ? desktopTrails : routes} running={running} reduced={Boolean(reduced)} foreground={view === 'desktop'} />}
    {callouts.map(({ route, sequence }) => <HeroContextTooltip key={sequence} route={route} />)}
  </>
}

function ConnectionTraces({ routes, running, reduced, foreground = false }: {
  routes: Trace[]
  running: boolean
  reduced: boolean
  foreground?: boolean
}) {
  const svg = useRef<SVGSVGElement>(null)
  useEffect(() => {
    if (running && !reduced) svg.current?.unpauseAnimations()
    else svg.current?.pauseAnimations()
  }, [running, reduced])
  return <svg ref={svg} className="hero-network" data-foreground={foreground} viewBox="0 0 100 100" preserveAspectRatio="none" fill="none">
    {routes.map(({ path, anchor, id, index, lightPoint }) => <g key={id} className="hero-trace" style={{ animationDelay: `${.65 + index * .13}s` }}>
      <path d={path} vectorEffect="non-scaling-stroke" />
      <ellipse className="hero-route-node" cx={anchor[0]} cy={anchor[1]} rx=".20" ry=".32" />
      <ellipse className="hero-route-node hero-route-spark" cx={lightPoint[0]} cy={lightPoint[1]} rx=".14" ry=".25" />
      {!reduced && (index === 0 || index === 2 || index === 3) && <ellipse className="hero-traveller" rx=".15" ry=".24">
        <animateMotion path={path} dur={`${10 + index * 2}s`} begin={`${1.1 + index * .4}s`} repeatCount="indefinite" />
        <animate attributeName="opacity" values="0;0.8;0;0" keyTimes="0;0.15;0.62;1" dur={`${10 + index * 2}s`} begin={`${1.1 + index * .4}s`} repeatCount="indefinite" />
      </ellipse>}
    </g>)}
  </svg>
}

function HeroContextTooltip({ route }: { route: Connection }) {
  const { label: [x, y], title, subtitle, icon } = route
  return <div className="hero-context">
    <div className="hero-context-label" style={{ left: `${x}%`, top: `${y}%` }}>
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinejoin="round" strokeLinecap="round"><path d={icon} /></svg>
      <div><strong>{title}</strong><span>{subtitle}</span></div>
    </div>
  </div>
}
