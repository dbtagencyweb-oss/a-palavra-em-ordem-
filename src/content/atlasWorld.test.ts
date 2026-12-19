import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import data from '../../content/atlas/rotas-mundo.json'
import { buildView, dragCamera, frameFor, groundAt, project, tiltFor, WORLD_HEIGHT } from '../atlas/world/worldCamera'
import knowledge from '../../content/atlas/conhecimento.json'
import { atlasMaps } from './atlasMaps'
import { locate, tourSteps, worldPoints, worldRoutes } from './atlasWorld'
import type { AtlasKey, AtlasRecord } from './atlasKnowledge'
import { parsePassage } from './readingLink'

describe('mapa único do mundo bíblico', () => {
  it('places every mapped place inside the world and in the right direction', () => {
    const ids = new Set(knowledge.records.filter(({ type }) => type === 'place').map(({ id }) => id))
    for (const [id, [x, y]] of Object.entries(worldPoints)) {
      expect(ids.has(id), id).toBe(true)
      expect(x > .02 && x < .98 && y > .02 && y < .98, id).toBe(true)
    }
    for (const map of atlasMaps) for (const id of map.places) expect(worldPoints[id], id).toBeDefined()
    expect(worldPoints.roma[0]).toBeLessThan(worldPoints.jerusalem[0])
    expect(worldPoints.sinai[1]).toBeGreaterThan(worldPoints.jerusalem[1])
    expect(locate(31.777, 35.235)).toEqual(worldPoints.jerusalem)
  })
  it('only cites verses that exist, and starts and ends each route where its steps say', () => {
    const texts = new Map<string, Record<string, [number, string][]>>()
    const references = data.rotas.flatMap(({ referencia, trajeto }) => [referencia, ...(trajeto as { referencia?: string; trecho?: string }[]).flatMap((step) => [step.referencia ?? [], step.trecho ?? []].flat())])
    for (const reference of references) {
      const passages = parsePassage(reference)
      expect(passages, reference).not.toBeNull()
      for (const { book, chapter, firstVerse, lastVerse } of passages!) {
        if (!texts.has(book.id)) texts.set(book.id, JSON.parse(readFileSync(`public/biblia-livre/2018/${book.id}.json`, 'utf8')))
        const verses = texts.get(book.id)![chapter].map(([n]) => n)
        for (const verse of [firstVerse, lastVerse]) if (verse !== undefined) expect(verses, reference).toContain(verse)
      }
    }
    for (const { path, stops } of worldRoutes) {
      expect(path[0]).toEqual(stops[0].point)
      path.at(-1)!.forEach((value, axis) => expect(value).toBeCloseTo(stops.at(-1)!.point[axis], 9))
    }
  })
  it('builds a tour for every region, with real records and stops in walking order', () => {
    const byKey = new Map(knowledge.records.map((record) => [`${record.type}:${record.id}`, record as AtlasRecord]))
    const index = { get: (key: AtlasKey) => byKey.get(key) }
    for (const route of worldRoutes) for (const stop of route.stops) for (const key of stop.cards) expect(byKey.has(key), key).toBe(true)
    for (const { id } of atlasMaps) {
      const steps = tourSteps(index, id, worldRoutes.filter((route) => route.map === id))
      expect(steps.length, id).toBeGreaterThan(1)
      steps.forEach((step, i) => {
        expect(step.record && step.quote, `${id} ${step.title}`).toBeTruthy()
        if (i) expect(step.title).not.toBe(steps[i - 1].title)
        if (i && step.walk !== undefined) expect(step.walk).toBeGreaterThanOrEqual(steps[i - 1].walk!)
      })
    }
  })
  it('keeps the ground under the finger while dragging and zooming, flat or tilted', () => {
    const size = { width: 390, height: 520 }
    for (const relief of [false, true]) for (const zoom of [3, 12]) {
      const camera = { point: worldPoints.jerusalem, zoom }
      const view = buildView(size, camera, tiltFor(zoom, relief))
      const centre = project(view, camera.point[0], camera.point[1] * WORLD_HEIGHT)!
      expect(centre[0]).toBeCloseTo(195, 2)
      expect(centre[1]).toBeCloseTo(260, 2)
      const held = groundAt(view, [120, 330])
      const back = project(view, ...held)!
      expect(back[0]).toBeCloseTo(120, 2)
      expect(back[1]).toBeCloseTo(330, 2)
      const moved = dragCamera(size, camera, relief, [120, 330], [180, 300], zoom * 1.4)
      const after = project(buildView(size, moved, tiltFor(moved.zoom, relief)), ...held)!
      expect(after[0]).toBeCloseTo(180, 1)
      expect(after[1]).toBeCloseTo(300, 1)
    }
  })
  it('frames a whole route', () => {
    const size = { width: 390, height: 520 }
    const { path } = worldRoutes.find(({ id }) => id === 'ur-a-canaa')!
    const camera = frameFor(size, path)
    const view = buildView(size, camera, 0)
    for (const [x, y] of path) {
      const [px, py] = project(view, x, y * WORLD_HEIGHT)!
      expect(px > 0 && px < 390 && py > 0 && py < 520).toBe(true)
    }
  })
})
