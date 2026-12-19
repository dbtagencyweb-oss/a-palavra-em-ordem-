// The seven days under the territory card: one tap shows any of them on the map.
import { motion } from 'framer-motion'
import { useId, type CSSProperties } from 'react'
import { eraOf } from '../ui/eras'
import { CheckIcon, LockIcon } from '../ui/icons'
import type { TerritoryStatus } from './PilgrimageMap'
import { territories } from './territories'

const spoken: Record<TerritoryStatus, string> = { done: 'concluído', open: 'disponível', tomorrow: 'libera amanhã', locked: 'bloqueado' }

export function DayRail({ selected, current, status, disabled, reduced, onSelect }: {
  selected: number
  current: number
  status: TerritoryStatus[]
  disabled: boolean
  reduced: boolean
  onSelect(day: number): void
}) {
  const drop = useId()
  return (
    <div className="pilgrimage-rail" role="group" aria-label="Dias da jornada">
      {territories.map(({ n, place }) => {
        const state = status[n - 1]
        const era = eraOf(n)
        return (
          <button key={n} type="button" data-state={state} data-current={n === current} data-walked={n > 1 && status[n - 2] === 'done'}
            aria-pressed={n === selected} aria-label={`Mostrar o dia ${n}: ${place}, ${spoken[state]}`} disabled={disabled}
            style={{ '--pin-tone': era.mid, '--pin-deep': era.deep, '--pin-light': era.light } as CSSProperties}
            onClick={() => onSelect(n)}>
            <span className="pilgrimage-rail-stop">
              {n === selected && <motion.span layoutId={drop} className="pilgrimage-rail-drop" transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }} />}
              <b>{n}</b>
              {state === 'done' ? <i><CheckIcon size={8} /></i> : state !== 'open' && <i><LockIcon size={8} /></i>}
            </span>
          </button>
        )
      })}
    </div>
  )
}
