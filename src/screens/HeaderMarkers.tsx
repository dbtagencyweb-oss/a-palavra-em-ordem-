// The Home header's journey markers (lamp, grace, steps). Each sits on a small drop-shaped plate
// (the same plate as the flame in the bottom bar); tapping one replays its icon and opens a
// drop-tailed balloon under it that explains the marker.
import { AnimatePresence, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { BalloonGlass, useBalloon } from '../ui/Balloon'
import './header-markers.css'

export interface HeaderMarker {
  id: string
  /** Accessible name, with the current value. */
  label: string
  value: number
  /** What the balloon says. */
  tip: string
  tone?: 'lit' | 'olive' | 'plain'
  icon: ReactNode
}

const TIP_MS = 5000

interface OpenTip {
  id: string
  button: HTMLElement
  /** Where it opens, in the header. */
  place: { top: number; left: number; width: number }
}

function TipBalloon({ tip, text, onClose }: { tip: OpenTip; text: string; onClose(): void }) {
  const reduced = Boolean(useReducedMotion())
  const { panel, glass, content } = useBalloon({ anchor: () => tip.button, reduced })
  return (
    <div ref={panel} className="header-tip" style={tip.place} onClick={onClose}>
      <BalloonGlass glass={glass} />
      <div ref={content} className="header-tip-text" aria-hidden="true">{text}</div>
    </div>
  )
}

export function HeaderMarkers({ markers }: { markers: HeaderMarker[] }) {
  const row = useRef<HTMLDivElement>(null)
  // The header around the pill holds the tip: inside the pill, which is glass too, its blur would
  // have nothing to blur. Kept after it closes, while the balloon goes back.
  const host = useRef<HTMLElement | null>(null)
  const [tip, setTip] = useState<OpenTip | null>(null)
  const [runs, setRuns] = useState<Record<string, number>>({})
  const active = markers.find((marker) => marker.id === tip?.id)

  useEffect(() => {
    if (!tip) return
    const timer = window.setTimeout(() => setTip(null), TIP_MS)
    const outside = (event: PointerEvent) => {
      if (!row.current?.contains(event.target as Node)) setTip(null)
    }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setTip(null) }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [tip])

  function open(id: string, button: HTMLElement) {
    setRuns((current) => ({ ...current, [id]: (current[id] ?? 0) + 1 }))
    if (tip?.id === id) return setTip(null)
    host.current = button.closest('header')
    const pill = button.closest('.app-header')?.getBoundingClientRect()
    if (!host.current || !pill) return
    const outer = host.current.getBoundingClientRect()
    setTip({ id, button, place: { top: pill.bottom - outer.top, left: pill.left - outer.left + 4, width: pill.width - 8 } })
  }

  return (
    <div ref={row} className="header-markers">
      {markers.map((marker) => (
        <button key={marker.id} type="button" className="header-marker" data-tone={marker.tone ?? 'plain'}
          aria-label={marker.label} title={marker.label} aria-expanded={tip?.id === marker.id}
          onClick={(event) => open(marker.id, event.currentTarget)}>
          <span className="header-marker-drop" aria-hidden="true">
            <span key={runs[marker.id] ?? 0} className="contents">{marker.icon}</span>
          </span>
          <span aria-hidden="true">{marker.value}</span>
        </button>
      ))}
      <p className="sr-only" aria-live="polite">{active?.tip ?? ''}</p>
      {host.current && createPortal(
        <AnimatePresence>
          {active && tip && <TipBalloon key={active.id} tip={tip} text={active.tip} onClose={() => setTip(null)} />}
        </AnimatePresence>,
        host.current,
      )}
    </div>
  )
}
