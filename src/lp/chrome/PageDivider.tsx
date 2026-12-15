import { NAV_CURVE } from '../../ui/PageEdge'

// Section divider in the app's own curve (the bottom bar's edge, as in the section headers): the color
// of the section above sweeps down in two soft curves that meet at a point in the middle. It takes no
// height of its own: the curve lies over the top of the next section. A thin copper glow runs along the
// curve, and the point carries a small light, like the lamp at the centre of the bar.
export function PageDivider({ color }: { color: string }) {
  return (
    <div className="lp-page-divider" aria-hidden="true">
      <svg viewBox="0 0 493.22 89.4" preserveAspectRatio="none" focusable="false">
        <path style={{ fill: color }} d={`${NAV_CURVE}Z`} />
        <path className="lp-page-divider-glow" fill="none" vectorEffect="non-scaling-stroke" d={NAV_CURVE} />
        {/* Two lights run from the edges down to the point; the curve is symmetric, so the right one is the left one mirrored. */}
        <path className="lp-page-divider-shimmer" fill="none" vectorEffect="non-scaling-stroke" pathLength={1} d={NAV_CURVE} />
        <path className="lp-page-divider-shimmer" fill="none" vectorEffect="non-scaling-stroke" pathLength={1} d={NAV_CURVE} transform="translate(493.22 0) scale(-1 1)" />
      </svg>
      <span className="lp-page-divider-spark" />
    </div>
  )
}
