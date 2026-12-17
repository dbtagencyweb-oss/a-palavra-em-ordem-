import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import about from '../../content/xref.json'
import { chapterPairs, decodeConnectionsMap, partnersOf } from './connectionsMap'

const raw = JSON.parse(readFileSync(join(__dirname, '../../public/xref', about.versao, 'mapa/capitulos.json'), 'utf8'))
const map = decodeConnectionsMap(raw)
const indexOf = (id: string) => map.books.findIndex((entry) => entry.book.id === id)

describe('connections map', () => {
  it('decodes every chapter and pair', () => {
    expect(map.books).toHaveLength(66)
    expect(map.chapters).toBe(1189)
    expect(map.a.length).toBe(about.paresDeCapitulos)
    let invalid = 0
    for (let i = 0; i < map.a.length; i++) if (map.a[i] >= map.b[i] || map.b[i] >= map.chapters) invalid++
    expect(invalid).toBe(0)
  })

  it('places chapters in Bible order', () => {
    expect(map.books[map.bookOf[0]].book.id).toBe('gn')
    expect(map.books[map.bookOf[1188]].book.id).toBe('ap')
  })

  it('lists partner books strongest first, without the book itself', () => {
    const isaiah = indexOf('is')
    const partners = partnersOf(map, isaiah)
    expect(partners.some((partner) => partner.book.index === isaiah)).toBe(false)
    for (let i = 1; i < partners.length; i++) expect(partners[i - 1].links).toBeGreaterThanOrEqual(partners[i].links)
  })

  it('lists the chapter pairs between two books from the first book', () => {
    const pairs = chapterPairs(map, indexOf('is'), indexOf('sl'), 6)
    expect(pairs.length).toBeGreaterThan(0)
    expect(pairs.length).toBeLessThanOrEqual(6)
    for (const pair of pairs) {
      expect(pair.from.book.book.id).toBe('is')
      expect(pair.to.book.book.id).toBe('sl')
      expect(pair.from.chapter).toBeGreaterThanOrEqual(1)
      expect(pair.from.chapter).toBeLessThanOrEqual(66)
    }
  })
})
