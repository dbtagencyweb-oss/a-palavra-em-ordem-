import { useEffect, useId, useRef, useState } from 'react'
import { NAV_CURVE } from '../../ui/PageEdge'
import { ScrollCue } from '../ScrollCue'

// Section divider in the app's own curve (the bottom bar's edge, as in the section headers): the color
// of the section above sweeps down in two soft curves that meet at a point in the middle. It takes no
// height of its own: the curve lies over the top of the next section.
// Each time it scrolls into view, a continuous beam of light runs along the curve from each edge to
// the point; where the two meet, a soft light comes on and stays, breathing slowly.
// The beam is revealed by a clip that widens from each edge (each half of the curve only moves one way
// across the page), so it stays one unbroken line however much the curve is stretched.
const W = 493.22
const H = 89.4
const HALF = W / 2

/** flip: the curve rises from the section below (its color) into the bottom of the one above. */
export function PageDivider({ color, cue = false, flip = false }: { color: string; cue?: boolean; flip?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [lit, setLit] = useState(false)
  const id = useId().replace(/:/g, '')

  useEffect(() => {
    const el = ref.current
    if (!el) return
    // Lit while the point is on screen; going off screen resets it, so it plays again next time.
    const io = new IntersectionObserver(([entry]) => setLit(entry.isIntersecting), { rootMargin: '0px 0px -12% 0px' })
    io.observe(el.querySelector('.lp-page-divider-spark')!)
    return () => io.disconnect()
  }, [])

  return (
    <div ref={ref} className="lp-page-divider" data-lit={lit} data-cue={cue || undefined} data-flip={flip || undefined}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false" aria-hidden="true">
        <defs>
          {/* Beam: grows from the edge to the middle. Head: a short window that rides its front. */}
          <clipPath id={`${id}-beam`}><rect className="lp-page-divider-reveal" x="0" y="-10" width={HALF} height={H + 20} /></clipPath>
          <clipPath id={`${id}-head`}><rect className="lp-page-divider-window" x="-16" y="-10" width="16" height={H + 20} /></clipPath>
        </defs>
        <path style={{ fill: color }} d={`${NAV_CURVE}Z`} />
        <path className="lp-page-divider-glow" fill="none" vectorEffect="non-scaling-stroke" d={NAV_CURVE} />
        {/* The curve is symmetric: the right side is the left one mirrored. */}
        {[undefined, `translate(${W} 0) scale(-1 1)`].map((transform, side) => (
          <g key={side} transform={transform}>
            {/* The glow (filter) sits on a wrapper, so it is applied after the clip and stays soft. */}
            <g className="lp-page-divider-beam"><path clipPath={`url(#${id}-beam)`} fill="none" vectorEffect="non-scaling-stroke" d={NAV_CURVE} /></g>
            <g className="lp-page-divider-head"><path clipPath={`url(#${id}-head)`} fill="none" vectorEffect="non-scaling-stroke" d={NAV_CURVE} /></g>
          </g>
        ))}
      </svg>
      <span className="lp-page-divider-spark" aria-hidden="true" />
      {cue && <ScrollCue className="lp-page-divider-cue" />}
    </div>
  )
}
