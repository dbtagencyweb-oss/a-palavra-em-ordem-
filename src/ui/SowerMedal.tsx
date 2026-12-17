// The Semeador medal. The final art goes in public/medalhas/semeador.webp; until it exists, a
// drawn stand-in shows the same scene: a hand scattering seed over a path, in gold.
import { useState } from 'react'

export const SOWER_MEDAL = '/medalhas/semeador.webp'

export function SowerMedal({ className = '', label = 'Medalha Semeador' }: { className?: string; label?: string }) {
  const [missing, setMissing] = useState(false)
  if (!missing) return <img src={SOWER_MEDAL} alt={label} className={className} loading="lazy" decoding="async" onError={() => setMissing(true)} />
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label={label} data-placeholder="semeador">
      <circle cx="60" cy="60" r="58" fill="#b98a3e" />
      <circle cx="60" cy="60" r="53" fill="#e2bb6c" />
      <circle cx="60" cy="60" r="47" fill="#7a5a26" />
      {/* Ground and the winding path */}
      <path d="M14.5 72a47 47 0 0 0 91 0C90 66 75 68 60 72S30 78 14.5 72z" fill="#a67c35" />
      <path d="M45 104.500c5-9 25-11 22-19-2-5-13-5-9-12 1-2 4-3 7-3.600l4 .6c-5 2.500-5 5 1 8 10 5 6 14-4 27.500a47 47 0 0 1-21-1.500z" fill="#f2d694" />
      {/* The open hand, palm down, coming from the left */}
      <path d="M17 43c8-7 17-10 27-9 9 1 18 5 27 8 4 1.400 4 5.600 0 5.600-5 0-9-1-13-2 5 3 9 6 12 9 3 3.200 0 6-3.500 4.200-5-2.400-9-5.200-14-8 3 3.600 6 7 7.500 10.400 1.600 3.600-2 5.400-4.600 2.600-5-5.200-9.400-9.800-15.400-12.800-7 2-14 3.600-24 3.200z" fill="#f2d694" />
      {/* Seeds */}
      <g fill="#ffe9b4">
        <ellipse cx="74" cy="58" rx="2" ry="3" transform="rotate(-25 74 58)" />
        <ellipse cx="66" cy="66" rx="2" ry="3" transform="rotate(10 66 66)" />
        <ellipse cx="81" cy="67" rx="2" ry="3" transform="rotate(-35 81 67)" />
        <ellipse cx="54" cy="68" rx="2" ry="3" transform="rotate(20 54 68)" />
        <ellipse cx="75" cy="77" rx="2" ry="3" transform="rotate(-15 75 77)" />
        <ellipse cx="88" cy="77" rx="2" ry="3" transform="rotate(-40 88 77)" />
      </g>
    </svg>
  )
}