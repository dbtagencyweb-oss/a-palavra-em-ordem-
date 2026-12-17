// The app's balloon: one closed path that goes from a small drop, standing on whatever opened it,
// to a soft panel whose edge flows into a tail pointing back at it. Every in-between is the same
// path with other numbers, so the drop stretches into the panel instead of cross-fading.

export type TailSide = 'bottom' | 'left' | 'top'

export interface BalloonBox {
  width: number
  height: number
  /** Where the tip is, along the side it leaves from. */
  tip: number
  side: TailSide
  /** Height of the tail, between the panel's body and the tip. Scales every detail of the shape. */
  tail: number
  /** It grows out of the bottom bar's little shield, and stays a shield: `tail` is its whole base. */
  shield?: boolean
}

/** The bottom bar's shield (index.css, .nav-flame): 56x50, its sides turning in 22px above the tip. */
const PLATE = { half: 28, height: 50, base: 22 }

const lerp = (from: number, to: number, p: number) => from + (to - from) * p
/** Springs may overshoot: keep a little of it, so the edges swell without leaving the screen. */
const soft = (p: number) => (p > 1 ? 1 + (p - 1) * 0.3 : Math.max(0, p))

/**
 * `rise`: how far it has leapt away from its origin. `spread`: how far it has opened sideways.
 * `pad` shifts the drawing, for a layer that is larger than the panel by that much on every side.
 */
export function balloonPath({ width, height, tip, side, tail, shield }: BalloonBox, rise: number, spread: number, pad = 0): string {
  const r = soft(rise)
  const s = soft(spread)
  const open = Math.min(1, s)
  // Drawn as if the tail pointed down: u runs along the tail's side, v towards the tip.
  const U = side === 'left' ? height : width
  const V = side === 'left' ? width : height
  const at = (u: number, v: number) => {
    const [x, y] = side === 'bottom' ? [u, v] : side === 'top' ? [u, V - v] : [V - v, u]
    return `${(x + pad).toFixed(1)} ${(y + pad).toFixed(1)}`
  }
  const plate = shield && side === 'bottom'
  // While still a drop it is rounder, and narrows all the way down to the tip.
  const drop = plate ? 0 : 1 - Math.min(1, s * 2.2)
  const half = plate ? PLATE.half : tail * (0.32 + 0.68 * Math.min(1, r))
  const u0 = lerp(tip - half, 0, s)
  const u1 = lerp(plate ? tip + half : Math.min(U, tip + half), U, s)
  const v0 = lerp(V - (plate ? PLATE.height : tail * 0.65), 0, r)
  const v1 = plate ? lerp(V - PLATE.base, V - tail, open) : lerp(V - tail * 0.24, V - tail, 1 - drop)
  const bulge = Math.min(4, tail * 0.12) * open
  const slope = Math.min(8, tail * 0.24) * open
  /** The sides' swell; a short balloon has no straight side left to swell. */
  const swell = bulge * 2 * Math.min(1, Math.max(0, (v1 - v0 - 60) / 80))
  const radius = Math.max(2, Math.min(30, (u1 - u0) * 0.45, (v1 - v0) * 0.45)) * (plate ? lerp(0.35, 1, open) : 1)
  const left = u0 + bulge
  const right = u1 - bulge
  const top = v0 + bulge
  const midU = (u0 + u1) / 2
  const head = [
    `M${at(left + radius, top)}`,
    `Q${at(midU, v0 - bulge)} ${at(right - radius, top)}`,
    `Q${at(right, top)} ${at(right, top + radius)}`,
  ]
  const close = `Q${at(left, top)} ${at(left + radius, top)}Z`

  if (plate) {
    // The base is the logo's plate (icone-central.svg): each side sweeps in and falls to the point.
    const corner = 16 * open
    const base = V - v1
    const midV = (top + v1) / 2
    const reach = right - tip
    const sweep = tip - left
    return [
      ...head,
      `Q${at(right + swell, midV)} ${at(right, v1 - corner)}`,
      `C${at(right, v1 + base * 0.1)} ${at(right - reach * 0.1, v1 + base * 0.24)} ${at(right - reach * 0.22, v1 + base * 0.29)}`,
      `C${at(right - reach * 0.52, v1 + base * 0.42)} ${at(right - reach * 0.9, v1 + base * 0.48)} ${at(tip + 1.2, V - 1)}`,
      `Q${at(tip, V + 1)} ${at(tip - 1.2, V - 1)}`,
      `C${at(left + sweep * 0.9, v1 + base * 0.48)} ${at(left + sweep * 0.52, v1 + base * 0.42)} ${at(left + sweep * 0.22, v1 + base * 0.29)}`,
      `C${at(left + sweep * 0.1, v1 + base * 0.24)} ${at(left, v1 + base * 0.1)} ${at(left, v1 - corner)}`,
      `Q${at(left - swell, midV)} ${at(left, top + radius)}`,
      close,
    ].join('')
  }
  const k = tail / 34
  const point = Math.max(1.5, 2.5 * k)
  /** Where the sides start turning in towards the tip, and how hard. */
  const waist = v1 - radius - drop * Math.max(0, v1 - v0 - radius * 2) * 0.8
  const midV = (v0 + radius + waist) / 2
  const pull = drop * (v1 - waist) * 0.35
  const shoulderLeft = Math.min(tip - 4 * k, Math.max(left + radius, tip - 92 * k * open))
  return [
    ...head,
    `Q${at(right + swell, midV)} ${at(right, waist)}`,
    // The near corner runs into the tail, and the tail back into the long edge.
    `Q${at(right, v1 + 2 * k * open - pull)} ${at(lerp(tip, right, 0.5), v1 + 7 * k * open)}`,
    `C${at(lerp(tip, right, 0.25), v1 + 9.5 * k * open)} ${at(tip + 5 * k, lerp(v1, V, 0.55))} ${at(tip + point, V - 2)}`,
    `Q${at(tip, V + 1)} ${at(tip - point, V - 2)}`,
    `C${at(tip - 9 * k, lerp(v1, V, 0.45))} ${at(lerp(shoulderLeft, tip, 0.6), v1 + 2 * k * open)} ${at(shoulderLeft, v1 - k * open)}`,
    `Q${at(lerp(left + radius, shoulderLeft, 0.5), v1 - slope * 0.4)} ${at(left + radius, v1 - slope)}`,
    `Q${at(left, v1 - slope - 2 * k * open - pull)} ${at(left, waist - slope)}`,
    `Q${at(left - swell, midV)} ${at(left, top + radius)}`,
    close,
  ].join('')
}