// The bridge's map and the dotted routes drawn over it, in one SVG so they always line up: Abraham's journey, the Exodus and the Exile, one after
// the other, each with a small light travelling its length; then they fade and the cycle starts again.
// SMIL keeps every part on one clock. With reduced motion the routes are simply drawn.
import { useWide } from '../useWide'

const LOOP = 15

type Route = { id: string; d: string; start: number; end: number }
const routes: Route[] = [
  { id: 'abraao', d: 'M1370 672 Q1290 515 1110 445 Q1005 470 1000 602 Q935 645 836 652', start: 0.4, end: 4.2 },
  { id: 'exodo', d: 'M836 652 Q895 705 945 752 Q1012 702 1002 612', start: 4.8, end: 7.6 },
  { id: 'exilio', d: 'M998 618 Q1105 425 1290 612', start: 8.2, end: 11 },
]

const places: { name: string; x: number; y: number; at: number; dx?: number; dy?: number }[] = [
  { name: 'Ur', x: 1370, y: 672, at: 0.4, dx: 14 },
  { name: 'Harã', x: 1110, y: 445, at: 2.1, dy: -14 },
  { name: 'Canaã', x: 1000, y: 602, at: 3.2, dx: 14 },
  { name: 'Egito', x: 836, y: 652, at: 4.2, dx: -14 },
  { name: 'Sinai', x: 945, y: 752, at: 6.2, dx: 14 },
  { name: 'Babilônia', x: 1290, y: 612, at: 11, dx: 14 },
]

const k = (t: number) => (t / LOOP).toFixed(4)

export function BridgeRoutes() {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // Wide: the map fills the right of the section, anchored on the east (Ur stays in view).
  const wide = useWide()
  return (
    <svg className="premium-bridge-routes" viewBox="0 0 1600 900" preserveAspectRatio={wide ? 'xMaxYMid slice' : 'xMidYMid slice'} aria-hidden="true" focusable="false">
      <image className="premium-bridge-map-image" href="/media/atlas/maps/visao-geral-1600.webp" width="1600" height="900" />
      <defs>
        {routes.map((route) => (
          <mask key={route.id} id={`bridge-reveal-${route.id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="1600" height="900">
            <path d={route.d} fill="none" stroke="#fff" strokeWidth="14" strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={still ? 0 : 1}>
              {!still && <animate attributeName="stroke-dashoffset" dur={`${LOOP}s`} repeatCount="indefinite" calcMode="spline"
                values="1;1;0;0" keyTimes={`0;${k(route.start)};${k(route.end)};1`} keySplines="0 0 1 1;.45 .05 .35 1;0 0 1 1" />}
            </path>
          </mask>
        ))}
      </defs>
      <g className="premium-bridge-routes-set">
        {!still && <animate attributeName="opacity" dur={`${LOOP}s`} repeatCount="indefinite" values="1;1;0;0" keyTimes={`0;${k(13.2)};${k(14.4)};1`} />}
        {routes.map((route) => (
          <g key={route.id}>
            <path className="premium-bridge-route" d={route.d} mask={`url(#bridge-reveal-${route.id})`} />
            {!still && (
              <circle className="premium-bridge-traveller" r="7" opacity="0">
                <animateMotion dur={`${LOOP}s`} repeatCount="indefinite" path={route.d} calcMode="spline"
                  keyPoints="0;0;1;1" keyTimes={`0;${k(route.start)};${k(route.end)};1`} keySplines="0 0 1 1;.45 .05 .35 1;0 0 1 1" />
                <animate attributeName="opacity" dur={`${LOOP}s`} repeatCount="indefinite"
                  values="0;0;1;1;0;0" keyTimes={`0;${k(route.start)};${k(route.start + 0.3)};${k(route.end - 0.2)};${k(route.end + 0.3)};1`} />
              </circle>
            )}
          </g>
        ))}
        {places.map((place) => (
          <g key={place.name} className="premium-bridge-place" opacity={still ? 1 : 0}>
            {!still && <animate attributeName="opacity" dur={`${LOOP}s`} repeatCount="indefinite" values="0;0;1;1" keyTimes={`0;${k(place.at)};${k(place.at + 0.5)};1`} />}
            <circle cx={place.x} cy={place.y} r="13" className="premium-bridge-place-halo" />
            <circle cx={place.x} cy={place.y} r="6" />
            <text x={place.x + (place.dx ?? 0)} y={place.y + (place.dy ?? 5)} textAnchor={(place.dx ?? 0) < 0 ? 'end' : (place.dx ? 'start' : 'middle')}>{place.name}</text>
          </g>
        ))}
      </g>
    </svg>
  )
}
