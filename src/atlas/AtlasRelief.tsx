import { useId } from 'react'
import type { Point } from '../pilgrimage/territories'

export type MapExtent = readonly [west: number, south: number, east: number, north: number]
export const worldExtent: MapExtent = [9, 24, 51, 46]

export function mapPoint([longitude, latitude]: Point, [west, south, east, north]: MapExtent = worldExtent): Point {
  return [(longitude - west) / (east - west), (north - latitude) / (north - south)]
}

export function mapBox([west, south, east, north]: MapExtent) {
  const [left, top] = mapPoint([west, north])
  return [left * 840, top * 440, (east - west) * 20, (north - south) * 20] as const
}

const coordinates = (points: readonly Point[]) => points.map((position) => {
  const [x, y] = mapPoint(position)
  return [x * 840, y * 440].map((value) => value.toFixed(1)).join(',')
}).join(' ')

const coast: Point[] = [
  [9,44],[10,44],[11,43],[12,42],[13,41],[15,40],[16,39],[16,38],[18,40],[17,41],[15,42],[14,43],
  [13,45],[16,45],[19,42],[19.4,40],[21,39],[23,37],[24,39],[23,41],[27,41],[28,41.3],[30,41],
  [33,42],[36,42],[39,43],[41,43],[41,46],[51,46],[51,24],[36,24],[35,26],[34,28],[33,29.7],
  [32.5,29.6],[33,28],[35,25],[35,24],[9,24],[9,37],[13,37],[16,35],[20,32],[25,31.5],[30,31],
  [31.3,31.5],[32.4,31.2],[34.1,31.3],[35,32.9],[35.7,34.5],[35.7,36],[34,36.6],[31,36],
  [30,36.2],[28,36.5],[26,37],[26,39],[27,40.5],[26,40],[24,40],[23.5,39],[24,37],[23,36.4],[21,37],
  [20,39],[19,40],[17.5,41],[16,41.7],[15,42],[13,44],[12,45],[12,44.5],[9,44],
]
const islands: Point[][] = [
  [[12.4,38.2],[15.5,38.3],[15.1,37.1],[13.3,37.4]],
  [[23.5,35.5],[26.3,35.3],[25.8,35],[23.5,35.1]],
  [[32.2,35],[33.7,35.4],[34.6,35.7],[33.4,34.6],[32.6,34.6]],
]

const ridges = [
  { tint: '#66876a', points: 'M40 -4L92 14l34 28 28 9 23 29 48 1 32 19 26 -4 21 19 -37 11 -52 -12 -30 -25 -32 -1 -29 -31 -38 -6Z' },
  { tint: '#8a9c69', points: 'M271 115l31 -27 54 0 27 -20 20 12 59 -17 38 -30 65 -26 62 -33 86 -1 -72 84 -53 32 -63 30 -50 6 -35 26 -77 -1 -53 9Z' },
  { tint: '#7a9674', points: 'M489 195l31 -22 16 -45 44 -30 53 -34 46 -32 59 -20 25 25 -62 30 -33 24 -45 23 -43 33 -20 40 -19 38 -9 41 -26 49 -21 7 7 -55Z' },
  { tint: '#788971', points: 'M622 91l42 -9 33 24 31 13 49 48 44 33 20 35v64l-32 -21 -29 -34 -48 -25 -34 -45 -48 -36Z' },
  { tint: '#cead72', points: 'M3 355l64 -37 71 5 50 -24 53 19 47 -3 50 30 31 -15 43 24 33 1 43 46 -40 34H0Z' },
  { tint: '#c7a26e', points: 'M520 297l53 -33 50 3 31 30 41 6 66 39 57 0 27 34v70H542l-34 -48Z' },
]
const contourLines = [
  'M20 66Q65 13 111 66T200 112T290 103',
  'M284 129Q331 92 381 100T485 81T581 32',
  'M451 144Q504 135 541 109T618 69T735 18',
  'M513 315Q541 278 548 233T587 151T719 52',
  'M632 117Q682 138 728 190T836 272',
  'M693 110Q735 142 763 176T852 235',
  'M9 377Q72 347 131 365T236 348T373 375',
  'M520 360Q582 319 637 352T728 382T832 386',
]

export function AtlasRelief({ extent, detail, children }: {
  extent: MapExtent; detail: boolean; children?: React.ReactNode
}) {
  const id = useId()
  const land = `${id}-land`
  const [x, y, width, height] = mapBox(extent)
  return <svg viewBox={`${x} ${y} ${width} ${height}`} className="atlas-map-art" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-sea`} x2="1" y2="1" gradientUnits="objectBoundingBox">
        <stop stopColor="#a9d6dd" /><stop offset="1" stopColor="#5d9daf" />
      </linearGradient>
      <linearGradient id={`${id}-terrain`} x1="0" x2=".32" y2="1" gradientUnits="objectBoundingBox">
        <stop stopColor="#869d79" /><stop offset=".47" stopColor="#c1c69a" /><stop offset="1" stopColor="#e0bd83" />
      </linearGradient>
      <clipPath id={land}>
        <polygon points={coordinates(coast)} />
        {islands.map((polygon, i) => <polygon key={i} points={coordinates(polygon)} />)}
      </clipPath>
      <pattern id={`${id}-grid`} width="40" height="40" patternUnits="userSpaceOnUse">
        <path d="M40 0H0V40" fill="none" stroke="#fcf1d9" strokeOpacity=".25" />
      </pattern>
    </defs>
    <rect width="840" height="440" fill={`url(#${id}-sea)`} />
    <g clipPath={`url(#${land})`}>
      <rect width="840" height="440" fill={`url(#${id}-terrain)`} />
      {ridges.map(({ tint, points }) => <path key={points} d={points} fill={tint} opacity=".77" />)}
      {contourLines.map((line) => <g key={line}>
        <path d={line} fill="none" stroke="#596949" strokeWidth="8" opacity=".14" />
        <path d={line} fill="none" stroke="#f7e3b7" strokeWidth="2" opacity=".56" />
        {[-14, -8, 4, 9, 16].map((offset) => <path key={offset} d={line} transform={`translate(${offset / 4} ${offset})`}
          fill="none" stroke={offset < 0 ? '#faeac5' : '#5c7254'} strokeWidth={offset === 4 ? 1.4 : .8}
          opacity={offset === 4 ? .43 : .28} />)}
      </g>)}
      <path d="M456 442c6-25-12-40-4-69s-14-45-9-62m128-109c29 17 24 43 54 47s42 26 50 39 30 10 48 28m-91-124c13 28 32 32 45 53s12 42 46 71" className="atlas-map-water" />
    </g>
    <polygon points={coordinates(coast)} className="atlas-map-shore" />
    {islands.map((polygon, i) => <polygon key={i} points={coordinates(polygon)} className="atlas-map-shore" />)}
    <path d="M531 258q-1 5-2 9t1 9m0-1q3 6 1 10" className="atlas-map-water" strokeWidth="1" />
    <rect width="840" height="440" fill={`url(#${id}-grid)`} />
    {!detail && <g className="atlas-map-sea">
      <text x="231" y="218">MAR MEDITERRÂNEO</text>
      <text x="329" y="84">MAR NEGRO</text>
      <text x="365" y="397">EGITO</text>
      <text x="623" y="240">MESOPOTÂMIA</text>
    </g>}
    {detail && <g transform={`translate(${x} ${y}) scale(${width / 220} ${height / 190})`}>
      <path d="M0 0H220V190H0Z" fill="#c8bb90" />
      <path d="M0 136q39-18 69-1t70 22 81-23v56H0Z" fill="#9bab84" />
      <path d="M176 0q-24 51-16 95t-21 95h81V0Z" fill="#a5b48e" />
      <path d="M157 0q-29 48-19 91t-24 99m57-190q-28 51-21 93t-23 97M0 139q36-18 67 3t68 20" fill="none" stroke="#718a71" strokeWidth="1.1" />
      <path d="M74 62l38-14 24 16 4 39-18 18-37-8-15-17Z" fill="#e7d0a3" stroke="#776148" strokeWidth="2" strokeLinejoin="round" />
      <path d="M79 65l18-7-3 16-14 3Zm26-9 12-2 12 9-3 7-18 4Zm-26 25 15-4-1 11-15 3Zm33-3 16-3 3 5-17 4Zm3 12 15-4 3 10-17 8Zm-34 4 14-3 2 14-10 1Z"
        fill="#ba976c" stroke="#fff0ca" strokeWidth=".55" />
      <path d="M82 77l41-9m-41 22l50-9m-39 24l29-13m-16-33l2 52m12-52l6 45" fill="none" stroke="#aa8a62" strokeWidth="1.3" />
      <path d="M76 91L36 119 7 126m117-44 38-4 55 24M99 112l-2 31-27 39" fill="none" stroke="#a67b51" strokeDasharray="3 3" />
      <text x="108" y="45" textAnchor="middle" fill="#453025" fontSize="10" fontWeight="700">Jerusalém</text>
    </g>}
    {children}
  </svg>
}
