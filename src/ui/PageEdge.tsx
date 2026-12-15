/**
 * Bottom edge of a section in the shape of the logo's open page: the section's color sweeps down
 * in two curves that meet at a point in the middle. Place it as the last child of the section.
 * shape="nav" is the bottom bar's own curve (BottomNav PAGE_EDGE, viewBox 493.22 × 89.4): keep the
 * same proportion (height = 18.13% of the width) and the curvature matches the bar exactly.
 * Colors go in as styles, so CSS variables work. `line` draws a hairline along the curve.
 */
const PAGE_CURVE = 'C1000 22 905 32 760 46C600 61 522 66 500 100C478 66 400 61 240 46C95 32 0 22 0 2'
export const NAV_CURVE ='M0 0C15.83 59.34 173.8 40.98 228.58 70.31C238.05 75.38 243.5 80.22 245.6 88.61C245.71 89.08 246.12 89.4 246.61 89.4C247.1 89.4 247.51 89.08 247.62 88.61C249.72 80.22 255.17 75.38 264.64 70.31C319.42 40.98 477.39 59.34 493.22 0'

export function PageEdge({ color, line, shape = 'page', className = '' }: { color: string; line?: string; shape?: 'page' | 'nav'; className?: string }) {
  const nav = shape === 'nav'
  return (
    <svg className={`page-edge ${className}`} viewBox={nav ? '0 0 493.22 89.4' : '0 0 1000 100'} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path style={{ fill: color }} d={nav ? `${NAV_CURVE}Z` : `M0 0H1000V2${PAGE_CURVE}Z`} />
      {line && <path fill="none" style={{ stroke: line }} strokeWidth="1.2" vectorEffect="non-scaling-stroke" d={nav ? NAV_CURVE : `M1000 2${PAGE_CURVE}`} />}
    </svg>
  )
}