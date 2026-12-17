// Drawing for the connections arcs (the app's "Mapa de conexões" and the landing page). Kept free
// of app content imports so the landing page can use it without pulling in the lesson data.

/** Pair i joins chapter a[i] and b[i] (a < b) with w[i] verse links. */
export interface ArcData { a: Uint16Array; b: Uint16Array; w: Uint16Array; chapters: number }
export interface ArcGeometry { width: number; height: number; pad: number; base: number; step: number; ratio: number }

export const BASE_ARC_COLOR = '214, 165, 143'
const BUCKETS = [1, 2, 3, 5, 10]
const bucketOf = (links: number) => (links >= 10 ? 4 : links >= 5 ? 3 : links >= 3 ? 2 : links === 2 ? 1 : 0)
const weightAlpha = (links: number) => (links >= 10 ? .34 : links >= 5 ? .22 : links >= 3 ? .14 : links === 2 ? .085 : .045)

export function arcGeometry(width: number, height: number, chapters: number): ArcGeometry {
  const pad = 6
  const step = (width - pad * 2) / chapters
  const base = height - 2
  // Every arc keeps the same shape; the widest one (Gênesis to Apocalipse) touches the top.
  const ratio = (base - 6) / ((width - pad * 2) / 2)
  return { width, height, pad, base, step, ratio }
}

function traceArcs(ctx: CanvasRenderingContext2D, data: ArcData, g: ArcGeometry, indexes: Iterable<number>) {
  for (const i of indexes) {
    const x1 = g.pad + (data.a[i] + .5) * g.step
    const x2 = g.pad + (data.b[i] + .5) * g.step
    const rx = (x2 - x1) / 2
    ctx.moveTo(x2, g.base)
    ctx.ellipse(x1 + rx, g.base, rx, Math.max(rx * g.ratio, 1), 0, 0, Math.PI, true)
  }
}

/** Strokes the given pairs in one colour, one path per weight bucket. */
export function drawArcs(ctx: CanvasRenderingContext2D, data: ArcData, g: ArcGeometry, indexes: Iterable<number>, rgb: string, boost = 1) {
  const buckets: number[][] = BUCKETS.map(() => [])
  for (const i of indexes) buckets[bucketOf(data.w[i])].push(i)
  // On a narrow screen the same arcs pile up on fewer pixels: thinner ink keeps the weave visible.
  const density = Math.min(.5, Math.max(g.width / 1000, .3))
  buckets.forEach((list, bucket) => {
    if (!list.length) return
    ctx.beginPath()
    traceArcs(ctx, data, g, list)
    ctx.strokeStyle = `rgba(${rgb}, ${Math.min(weightAlpha(BUCKETS[bucket]) * boost * density, .9)})`
    ctx.stroke()
  })
}

/** A group colour lifted toward white, so its arcs read on a dark background. */
export function lighten(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16)
  const lift = (channel: number) => Math.round(channel + (255 - channel) * .35)
  return `${lift((value >> 16) & 255)}, ${lift((value >> 8) & 255)}, ${lift(value & 255)}`
}

/** Decodes the map file's flat pair list ([gap from previous first chapter, distance, links]...). */
export function decodePairs(flat: number[], chapters: number): ArcData {
  const count = flat.length / 3
  const a = new Uint16Array(count)
  const b = new Uint16Array(count)
  const w = new Uint16Array(count)
  let first = 0
  for (let i = 0; i < count; i++) {
    first += flat[i * 3]
    a[i] = first
    b[i] = first + flat[i * 3 + 1]
    w[i] = flat[i * 3 + 2]
  }
  return { a, b, w, chapters }
}
