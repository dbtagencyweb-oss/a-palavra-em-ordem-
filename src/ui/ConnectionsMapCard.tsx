// Entry to the "Mapa de conexões" (loaded only when opened).
import { lazy, Suspense, useState } from 'react'
import about from '../../content/xref.json'
import { ChevronIcon } from './icons'
import './ConnectionsMap.css'

export const preloadConnectionsMap = () => import('./ConnectionsMap')
const ConnectionsMap = lazy(() => preloadConnectionsMap().then((module) => ({ default: module.ConnectionsMap })))

/** The map, loaded on first use. */
export function ConnectionsMapLazy(props: { onClose(): void; initialBook?: string }) {
  return <Suspense fallback={null}><ConnectionsMap open {...props} /></Suspense>
}

/** A few arcs over the book line, drawn once by hand: the card's picture, not data. */
const ARCS: [number, number, string][] = [
  [8, 92, '#d6a58f'], [14, 60, '#a96845'], [22, 78, '#C66A2D'], [30, 52, '#75609C'], [40, 88, '#3F5F93'],
  [46, 70, '#A84B3D'], [56, 66, '#338C91'], [62, 96, '#8E6335'], [18, 34, '#3D6F9E'], [72, 84, '#C66A2D'],
]
const STRIP = ['#a96845', '#3D6F9E', '#75609C', '#A84B3D', '#C66A2D', '#338C91', '#3F5F93', '#8E6335']
const STRIP_SHARE = [187, 249, 243, 250, 89, 28, 121, 22]

/** A quiet line under a finished lesson: the day's book, lit on the map. */
export function ConnectionsMapLink({ bookId, bookName }: { bookId?: string; bookName?: string }) {
  const [open, setOpen] = useState(false)
  const preload = () => void preloadConnectionsMap()
  return <>
    <button type="button" className="cmap-link" onClick={() => setOpen(true)} onPointerEnter={preload} onFocus={preload}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className="cmap-link-icon">
        <path d="M3 18a7 7 0 0 1 14 0M8 18a5 5 0 0 1 10 0M6 18a9 9 0 0 1 15 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <span>
        <small>Mapa de conexões</small>
        {bookName ? `Veja com quais livros ${bookName} conversa` : 'Veja a Bíblia inteira conectada'}
      </span>
      <ChevronIcon size={14} className="cmap-link-chevron" />
    </button>
    {open && <ConnectionsMapLazy initialBook={bookId} onClose={() => setOpen(false)} />}
  </>
}

export function ConnectionsMapCard() {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className="cmap-card" onClick={() => setOpen(true)} onPointerEnter={() => void preloadConnectionsMap()} onFocus={() => void preloadConnectionsMap()}>
      <svg className="cmap-card-art" viewBox="0 0 100 46" preserveAspectRatio="none" aria-hidden="true">
        {ARCS.map(([from, to, color]) => {
          const r = (to - from) / 2
          return <path key={`${from}-${to}`} d={`M${from} 42 A${r} ${Math.min(r * 1.6, 40)} 0 0 1 ${to} 42`} fill="none" stroke={color} strokeWidth=".7" strokeOpacity=".85" vectorEffect="non-scaling-stroke" />
        })}
      </svg>
      <span className="cmap-card-strip" aria-hidden="true">
        {STRIP.map((color, index) => <i key={color + index} style={{ background: color, flexGrow: STRIP_SHARE[index] }} />)}
      </span>
      <span className="cmap-card-copy">
        <span className="cmap-card-badge">Novo · Estudo visual</span>
        <strong>Mapa de conexões</strong>
        <small>Veja {about.conexoes.toLocaleString('pt-BR')} conexões costurando a Bíblia, do Gênesis ao Apocalipse.</small>
      </span>
      <ChevronIcon size={18} className="cmap-card-chevron" />
    </button>
    {open && <ConnectionsMapLazy onClose={() => setOpen(false)} />}
  </>
}
