// The single Bible world map as data: where each place is and the paths walked in the Bible.
import data from '../../content/atlas/rotas-mundo.json'
import world from '../../content/atlas/mundo.json'
import type { Point } from '../pilgrimage/territories'
import { atlasMaps, type AtlasMapId } from './atlasMaps'
import type { AtlasIndex, AtlasKey, AtlasRecord } from './atlasKnowledge'
import { parsePassage } from './readingLink'

type Step = { lugar?: string; nome?: string; referencia?: string; lat?: number; lon?: number; trecho?: string; fichas?: string[]; curiosidade?: string }
export type WorldStop = { key: string; point: Point; /** Place record in the Atlas. */ place?: string; name?: string; reference?: string; /** Position along the path, 0 to 1. */ at: number; /** One verse to quote. */ quote?: string; /** Atlas records told here, the first one gives the picture. */ cards: AtlasKey[]; fact?: string }
export type WorldRoute = { id: string; map: AtlasMapId; title: string; reference: string; path: Point[]; stops: WorldStop[] }

const mercator = (lat: number) => Math.asinh(Math.tan(lat * Math.PI / 180)) * 180 / Math.PI

// Curiosities wait for a human review: until then they only show in development.
const factsReady = data.statusTextos === 'publicado' || import.meta.env.DEV

/** Latitude and longitude to a point of the map, from 0 to 1 on both sides. */
export const locate = (lat: number, lon: number): Point => [
  (lon - world.oeste) / (world.leste - world.oeste),
  (world.norte - mercator(lat)) / (world.norte - world.sul),
]

export const worldPoints: Readonly<Record<string, Point>> = Object.fromEntries(
  Object.entries(data.lugares).map(([id, [lat, lon]]) => [id, locate(lat, lon)]))

const STEPS = 16
/** A soft line through every step (centripetal enough for hand-placed points). */
function smooth(points: readonly Point[]): Point[] {
  const out: Point[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]]
    const gap = Math.hypot(c[0] - b[0], c[1] - b[1])
    // Tangents never longer than the stretch itself, so a short leg after a long one does not loop.
    const tangent = (from: Point, to: Point, axis: 0 | 1) => {
      const size = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1
      return (to[axis] - from[axis]) / size * gap * .9
    }
    for (let s = i ? 1 : 0; s <= STEPS; s++) {
      const t = s / STEPS, t2 = t * t, t3 = t2 * t
      out.push([0, 1].map((axis) => (2 * t3 - 3 * t2 + 1) * b[axis as 0 | 1] + (t3 - 2 * t2 + t) * tangent(a, c, axis as 0 | 1)
        + (-2 * t3 + 3 * t2) * c[axis as 0 | 1] + (t3 - t2) * tangent(b, d, axis as 0 | 1)) as unknown as Point)
    }
  }
  return out
}

export const worldRoutes: WorldRoute[] = data.rotas.map(({ id, mapa, titulo, referencia, trajeto }) => {
  const steps = trajeto as Step[]
  const points = steps.map((step) => step.lugar ? worldPoints[step.lugar] : locate(step.lat!, step.lon!))
  return {
    id, map: mapa as AtlasMapId, title: titulo, reference: referencia, path: smooth(points),
    stops: steps.flatMap((step, i) => step.lugar || step.nome ? [{
      key: step.lugar ?? `${id}-${i}`, point: points[i], place: step.lugar, name: step.nome, reference: step.referencia, at: i / (steps.length - 1),
      quote: step.trecho, cards: (step.fichas ?? []) as AtlasKey[], fact: factsReady ? step.curiosidade : undefined,
    }] : []),
  }
})

export type TourStep = {
  key: string; point: Point; place?: string; title: string; reference?: string; quote?: string; fact?: string
  /** Tells what happened (an event, or the place itself) and gives the picture. */
  record?: AtlasRecord
  related: AtlasRecord[]
  /** How far along the drawn routes this stop is: route number + part of it. Absent when there is no path. */
  walk?: number
}

const quoteFrom = (record?: AtlasRecord) => {
  const first = record?.references[0] && parsePassage(record.references[0].reference)?.[0]
  return first ? `${first.book.nome} ${first.chapter}:${first.firstVerse ?? 1}` : undefined
}

/** The guided visit of a region: along its routes, or from place to place when it has none. */
export function tourSteps(index: Pick<AtlasIndex, 'get'>, mapId: AtlasMapId, routes: readonly WorldRoute[]): TourStep[] {
  if (!routes.length) return atlasMaps.find(({ id }) => id === mapId)!.places.flatMap((id) => {
    const record = index.get(`place:${id}`)
    return record ? [{ key: id, point: worldPoints[id], place: id, title: record.name, reference: record.references[0]?.reference, quote: quoteFrom(record), record, related: [record] }] : []
  })
  const steps: TourStep[] = []
  routes.forEach((route, order) => route.stops.forEach((stop) => {
    const place = stop.place ? index.get(`place:${stop.place}`) : undefined
    const title = stop.name ?? place?.name
    const before = steps.at(-1)
    // A route that starts where the last one ended continues from there.
    if (!title || before?.title === title) return
    const told = stop.cards.flatMap((key) => index.get(key) ?? [])
    const main = told.find(({ type }) => type === 'event') ?? place ?? told[0]
    steps.push({ key: `${route.id}:${stop.key}`, point: stop.point, place: stop.place, title, reference: stop.reference ?? stop.quote, quote: stop.quote, fact: stop.fact,
      record: main, related: [...new Set([...told, ...(place ? [place] : [])])], walk: order + stop.at })
  }))
  return steps
}

/** Which names win when there is no room for all of them. */
const important = ['jerusalem', 'roma', 'egito', 'babilonia', 'ur', 'ninive', 'atenas', 'damasco', 'sinai', 'antioquia', 'efeso', 'hara', 'susa', 'galileia', 'chipre', 'belem', 'nazare', 'jerico', 'hebron', 'canaa', 'corinto', 'filipos']
export const placeRank = (id: string) => { const at = important.indexOf(id); return at < 0 ? important.length : at }
export const reliefCredit = world.creditoRelevo
