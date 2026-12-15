import { useState } from 'react'
import { imagePath } from '../media/paths'
import type { Era } from './eras'

export function JourneyMedal({ id, n, era }: { id: string; n: number; era?: Era }) {
  const [missing, setMissing] = useState(false)
  if (missing) return (
    <span className="grid h-full w-full place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#f1dace,#a96845_60%,#854a31)] font-display text-xl font-bold text-ink shadow-[inset_0_0_0_3px_rgba(255,255,255,0.35)]"
      style={era && { background: `radial-gradient(circle at 32% 28%, ${era.light}, ${era.mid} 55%, ${era.deep})` }}>
      {n}
    </span>
  )
  return (
    <span className="block h-full w-full rounded-full drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)]"
      style={era && { backgroundColor: era.mid, isolation: 'isolate' }}>
      <img
        src={imagePath(id)}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setMissing(true)}
        className={`block h-full w-full rounded-full object-contain ${era ? 'mix-blend-luminosity' : ''}`}
      />
    </span>
  )
}
