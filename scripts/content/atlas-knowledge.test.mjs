import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import base from '../../content/personagens-atlas.json'
import knowledge from '../../content/atlas/conhecimento.json'
import exploration from '../../content/mapa-exploracao.json'
import manifest from '../../docs/atlas/IMAGE_MANIFEST.json'
import { collections, createAtlasIndex, entityKey, publishedKnowledge } from '../../src/content/atlasKnowledge'
import { characterEras, characters } from '../../src/content/characters'
import { parsePassage } from '../../src/content/readingLink'
import { territories } from '../../src/pilgrimage/territories'
import { atlasMaps } from '../../src/content/atlasMaps'
import { atlasScenes, mapArt, overviewPoints } from '../../src/content/atlasMapArtwork'

const input = { ...base, knowledge }
const demo = createAtlasIndex(input, true)
const characterIds = new Set(characters.map(({ id }) => id))
const bookTexts = new Map()

function checkReference(reference) {
  const parts = parsePassage(reference)
  expect(parts, reference).not.toBeNull()
  for (const { book, chapter, firstVerse, lastVerse } of parts) {
    if (!bookTexts.has(book.id)) {
      bookTexts.set(book.id, JSON.parse(readFileSync(`public/biblia-livre/2018/${book.id}.json`, 'utf8')))
    }
    const verses = bookTexts.get(book.id)[chapter]?.map(([number]) => number)
    expect(verses, reference).toBeDefined()
    if (firstVerse) expect(verses, reference).toContain(firstVerse)
    if (lastVerse) expect(verses, reference).toContain(lastVerse)
  }
}

describe('Expansão do Atlas', () => {
  it('valida as artes, as demarcações e os destinos das rotas dos mapas', () => {
    for (const asset of Object.values(mapArt)) {
      expect(asset.variants.map(({ width }) => width)).toEqual([asset.preview.width, asset.variants.at(-1).width])
      for (const { path, bytes } of asset.variants) {
        expect(readFileSync(`public${path}`).byteLength).toBe(bytes)
      }
    }
    const validatePoints = (points) => {
      for (const [id, [x, y]] of Object.entries(points)) {
        expect(demo.get(`place:${id}`), id).toBeDefined()
        expect(x).toBeGreaterThan(0)
        expect(y).toBeGreaterThan(0)
        expect(x).toBeLessThan(1)
        expect(y).toBeLessThan(1)
      }
    }
    validatePoints(overviewPoints)
    expect(atlasMaps.map(({ number }) => number)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1))
    for (const { id, places } of atlasMaps) {
      const { points, bounds, art, routes = [] } = atlasScenes[id]
      const [left, top, right, bottom] = bounds
      expect(left).toBeLessThan(right)
      expect(top).toBeLessThan(bottom)
      expect(mapArt[art]).toBeDefined()
      validatePoints(points)
      for (const route of routes) {
        for (const stop of route.stops) {
          expect(points[stop], stop).toBeDefined()
          expect(places).toContain(stop)
        }
        checkReference(route.reference)
      }
    }
  })

  it('valida as entidades, eras, passagens, imagens e destinos no mapa e na Jornada', () => {
    expect(demo.records.filter(({ type }) => type === 'character')).toHaveLength(203)
    expect(new Set(demo.records.map(entityKey)).size).toBe(demo.records.length)
    for (const [type, count] of Object.entries({ people: 17, place: 32, event: 14 })) {
      expect(demo.records.filter((item) => item.type === type)).toHaveLength(count)
    }
    expect(demo.types).toEqual(Object.keys(collections))
    expect(new Set(manifest.images.map(({ entity }) => entity)).size).toBe(manifest.images.length)
    for (const record of knowledge.records) {
      const key = entityKey(record)
      expect(record.status, key).toBe('demonstrativo')
      expect(record.id, key).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      expect(collections[record.type], key).toBeDefined()
      for (const era of record.eras) expect(characterEras, key).toContain(era)
      for (const day of record.days ?? []) expect(territories.some(({ n }) => n === day), key).toBe(true)
      for (const { reference } of record.references) checkReference(reference)
      if (record.map) {
        const region = territories.find(({ id }) => id === record.map.territory)
        expect(region, key).toBeDefined()
        if (record.map.hotspot) {
          const pins = [...region.hotspots, ...Object.values(exploration[region.id] ?? {}).flat()]
          expect(pins.some(({ id }) => id === record.map.hotspot), key).toBe(true)
        }
      }
      if (record.image) {
        const asset = manifest.images.find(({ entity }) => entity === key)
        expect(asset, key).toBeDefined()
        expect(record.image.path, key).toBe(asset.path)
        for (const path of [record.image.path, record.image.thumbnail].filter(Boolean)) {
          expect(path, key).toMatch(/^\/media\/atlas\/[a-z-]+\/[a-z0-9-]+\.webp$/)
          expect(existsSync(`public${path}`), key).toBe(true)
        }
      }
    }
    for (const character of characters) {
      for (const { referencia } of character.passagens) checkReference(referencia)
    }
  })

  it('reconhece nomes, povos e lugares em livros diferentes sem chutar homônimos', () => {
    const links = (text, scope) => demo.mentions(text, scope).map(({ record }) => entityKey(record))
    expect(links('Jesus foi a Nazaré.', { bookId: 'lc', chapter: 4, testament: 'NT' })).toEqual(['character:jesus', 'place:nazare'])
    expect(links('José e Maria', { bookId: 'mt', chapter: 1, firstVerse: 20, lastVerse: 20, testament: 'NT' })).toContain('character:jose-nazare')
    expect(links('José e Maria', { bookId: 'mt', chapter: 20, testament: 'NT' })).toEqual([])
    expect(links('os filisteus e um egípcio', { bookId: '1sm', chapter: 17, testament: 'AT' })).toEqual(['people:filisteus', 'people:egipcios'])
    expect(links('de Babilônia a Roma', { bookId: 'at', chapter: 28, testament: 'NT' })).toEqual(['place:babilonia', 'place:roma'])
  })

  it('distingue os dois Naor, Harã pai de Ló e a cidade em Gênesis 11', () => {
    const chapter = JSON.parse(readFileSync('public/biblia-livre/2018/gn.json', 'utf8'))[11]
    const links = (verse) => demo.mentions(chapter.find(([number]) => number === verse)[1],
      { bookId: 'gn', chapter: 11, firstVerse: verse, lastVerse: verse }).map(({ record }) => entityKey(record))
    expect(links(24)).toEqual(['character:naor-avo-de-abraao', 'character:tera'])
    expect(links(26)).toEqual(['character:tera', 'character:abraao', 'character:naor-irmao-de-abraao', 'character:hara-pai-de-lo'])
    expect(links(31).filter((key) => key.startsWith('character:hara') || key === 'place:hara'))
      .toEqual(['character:hara-pai-de-lo', 'place:hara'])
  })

  it('distingue os dois Enoque e os dois Lameque nas genealogias do Gênesis', () => {
    const genesis = JSON.parse(readFileSync('public/biblia-livre/2018/gn.json', 'utf8'))
    const links = (chapter, verse) => demo.mentions(genesis[chapter].find(([number]) => number === verse)[1],
      { bookId: 'gn', chapter, firstVerse: verse, lastVerse: verse, testament: 'AT' }).map(({ record }) => entityKey(record))
    expect(links(4, 18)).toContain('character:enoque-filho-de-caim')
    expect(links(4, 18)).toContain('character:lameque-descendente-de-caim')
    expect(links(5, 18)).toContain('character:enoque-filho-de-jarede')
    expect(links(5, 25)).toContain('character:lameque-pai-de-noe')
    expect(links(11, 29)).toContain('character:isca')
    expect(links(11, 29)).toContain('character:milca-mulher-de-naor')
  })

  it('valida relações e curadoria do leitor e resolve o caminho nos dois sentidos', () => {
    const ids = new Set(demo.records.map(entityKey))
    expect(new Set(knowledge.relations.map(({ id }) => id)).size).toBe(knowledge.relations.length)
    for (const relation of knowledge.relations) {
      expect(ids.has(relation.from) && ids.has(relation.to) && relation.from !== relation.to, relation.id).toBe(true)
      expect(relation.forward, relation.id).toBeTruthy()
      if (relation.reference) checkReference(relation.reference)
    }
    for (const context of knowledge.contexts) {
      checkReference(context.reference)
      for (const key of context.entities) expect(ids.has(key), key).toBe(true)
    }
    expect(demo.related('character:abraao')).toContainEqual(expect.objectContaining({ label: 'Viajou para', record: expect.objectContaining({ id: 'canaa' }) }))
    expect(demo.related('place:canaa')).toContainEqual(expect.objectContaining({ label: 'Habitada por', record: expect.objectContaining({ id: 'cananeus' }) }))
    expect(demo.related('people:cananeus').map(({ record }) => record.id)).toContain('chamado-de-abraao')
    expect(demo.forScripture({ bookId: 'gn', chapter: 12, firstVerse: 5, lastVerse: 5 }).map(entityKey)).toContain('character:lo')
    expect(demo.forScripture({ bookId: 'gn', chapter: 12, firstVerse: 10, lastVerse: 10 })).toEqual([])
  })

  it('distingue resultados diretos e relacionados e respeita o escopo da coleção', () => {
    const result = demo.search('Babilonia', {})
    expect(result.direct.map(entityKey)).toContain('place:babilonia')
    expect(result.related.map(entityKey)).toContain('character:daniel')
    expect(demo.search('Babilonia', { type: 'place', testament: 'NT' }).direct).toEqual([])
    expect(demo.search('Gênesis 12:5', { type: 'event' }).direct.map(entityKey)).toContain('event:chamado-de-abraao')
    expect(demo.forWorld({ day: 3 }).map(entityKey)).toContain('event:chamado-de-abraao')
  })

  it('esconde demonstrações e referências para conteúdo indisponível fora do DEV', () => {
    const available = publishedKnowledge(knowledge, characterIds)
    expect(available.records).toEqual([])
    expect(available.contexts).toEqual([])
    expect(available.relations.every(({ from, to }) => from.startsWith('character:') && to.startsWith('character:'))).toBe(true)
    const live = createAtlasIndex(input, false)
    expect(live.types).toEqual(['character'])
    expect(live.get('place:canaa')).toBeUndefined()
    expect(live.forScripture({ bookId: 'gn', chapter: 12 })).toEqual([])
    const staged = structuredClone(knowledge)
    staged.records.find(({ id }) => id === 'canaa').status = 'publicado'
    staged.records.find(({ id }) => id === 'cananeus').status = 'aprovado'
    const published = createAtlasIndex({ ...base, knowledge: staged }, false)
    expect(published.get('place:canaa')).toBeDefined()
    expect(published.related('place:canaa').every(({ record }) => record.type === 'character')).toBe(true)
  })

  it('liga a expansão às passagens, ao contexto e às fichas relacionadas', () => {
    const scope = { bookId: 'lc', chapter: 24, firstVerse: 13, lastVerse: 35, testament: 'NT' }
    expect(demo.mentions('Cleofas seguia para Emaús.', scope).map(({ record }) => entityKey(record)))
      .toEqual(['character:cleofas', 'place:emaus'])
    expect(demo.forScripture(scope).map(entityKey)).toContain('place:emaus')
    expect(demo.related('place:jerusalem').map(({ record }) => entityKey(record))).toContain('event:dedicacao-do-templo')
    expect(demo.mentions('Israel enfrentou os amalequitas.', { bookId: 'ex', chapter: 17 })
      .map(({ record }) => entityKey(record))).toContain('people:amalequitas')
  })
})
