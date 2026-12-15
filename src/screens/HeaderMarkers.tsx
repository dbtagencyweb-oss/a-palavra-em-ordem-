// The Home header's journey markers (lamp, grace, steps). Each sits on a small drop-shaped plate
// (the same plate as the flame in the bottom bar); tapping one replays its icon and opens a
// drop-tailed balloon under it that explains the marker.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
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

export function HeaderMarkers({ markers }: { markers: HeaderMarker[] }) {
  const reduced = useReducedMotion()
  const row = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<{ id: string; x: number } | null>(null)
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
    const header = button.closest('.app-header') ?? row.current
    const box = header?.getBoundingClientRect()
    const chip = button.getBoundingClientRect()
    setTip({ id, x: box ? chip.left + chip.width / 2 - box.left : 0 })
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
      <AnimatePresence>
        {active && tip && (
          <motion.div key={active.id} className="header-tip" aria-hidden="true" style={{ '--tip-x': `${tip.x}px` } as CSSProperties}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            onClick={() => setTip(null)}>
            {active.tip}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
