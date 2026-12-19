import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { trilha } from '../../src/content/index'
import { characters, findCharacters } from '../../src/content/characters'
import { parsePassage } from '../../src/content/readingLink'
import { territories } from '../../src/pilgrimage/territories'
import atlas from '../../content/personagens-atlas.json'
import portraits from '../../content/personagens-retratos.json'

describe('catálogo de personagens', () => {
  it('procura nomes com ou sem acento e aceita nomes alternativos', () => {
    expect(findCharacters('Saulo', '', '').map(({ id }) => id)).toEqual(['paulo'])
    expect(findCharacters('Moises', '', '').map(({ id }) => id)).toEqual(['moises'])
    expect(findCharacters('mulher do poço', '', '').map(({ id }) => id)).toEqual(['mulher-samaritana'])
  })

  it('distingue nomes repetidos e combina os filtros', () => {
    expect(findCharacters('Joao', '', '').map(({ id }) => id).sort()).toEqual([
      'joao-apostolo', 'joao-batista', 'marcos', 'tiago-filho-de-zebedeu', 'zacarias',
    ])
    expect(findCharacters('Jose', 'AT', 'Patriarcas').map(({ id }) => id)).toEqual(['jose-egito', 'manasses'])
    expect(findCharacters('Jose Egito', 'AT', 'Patriarcas').map(({ id }) => id)).toEqual(['jose-egito'])
    expect(findCharacters('Jose', 'NT', 'Patriarcas')).toEqual([])
  })

  it('usa fichas únicas, dias existentes e versículos presentes no leitor', () => {
    expect(characters).toHaveLength(203)
    expect(new Set(characters.map(({ id }) => id)).size).toBe(characters.length)
    const books = new Map()
    for (const character of characters) {
      if (character.dia) expect(trilha.dias.some(({ n }) => n === character.dia)).toBe(true)
      expect(character.passagens.length).toBeGreaterThan(0)
      for (const { referencia } of character.passagens) {
        const passage = parsePassage(referencia)
        expect(passage, referencia).not.toBeNull()
        for (const { book, chapter, firstVerse, lastVerse } of passage ?? []) {
          let text = books.get(book.id)
          if (!text) {
            text = JSON.parse(readFileSync(`public/biblia-livre/2018/${book.id}.json`, 'utf8'))
            books.set(book.id, text)
          }
          const numbers = text[chapter]?.map(([number]) => number)
          expect(numbers, referencia).toBeDefined()
          if (firstVerse !== undefined) expect(numbers, referencia).toContain(firstVerse)
          if (lastVerse !== undefined) expect(numbers, referencia).toContain(lastVerse)
        }
      }
    }
  })

  it('mantém os destinos e referências do Atlas ligados ao conteúdo existente', () => {
    const ids = new Set(characters.map(({ id }) => id))
    const bookTexts = new Map()
    function validate(reference) {
      const parts = parsePassage(reference)
      expect(parts, reference).not.toBeNull()
      for (const { book, chapter, firstVerse, lastVerse } of parts) {
        if (!bookTexts.has(book.id)) bookTexts.set(book.id, JSON.parse(readFileSync(`public/biblia-livre/2018/${book.id}.json`, 'utf8')))
        const verses = bookTexts.get(book.id)[chapter]?.map(([n]) => n)
        expect(verses, reference).toBeDefined()
        if (firstVerse !== undefined) expect(verses, reference).toContain(firstVerse)
        if (lastVerse !== undefined) expect(verses, reference).toContain(lastVerse)
      }
    }
    for (const [id, profile] of Object.entries(atlas.profiles)) {
      expect(ids.has(id)).toBe(true)
      for (const place of profile.places ?? []) expect(atlas.locations[place], place).toBeDefined()
      for (const day of profile.days ?? []) expect(trilha.dias.some(({ n }) => n === day)).toBe(true)
      for (const event of profile.events ?? []) {
        validate(event.reference)
        if (event.place) expect(atlas.locations[event.place], event.place).toBeDefined()
      }
    }
    for (const place of Object.values(atlas.locations)) {
      if (!place.territory) continue
      const region = territories.find(({ id }) => id === place.territory)
      expect(region, place.name).toBeDefined()
      if (place.hotspot) expect(region.hotspots.some(({ id }) => id === place.hotspot)).toBe(true)
    }
    for (const relation of atlas.relationships) {
      expect(ids.has(relation.from) && ids.has(relation.to) && relation.from !== relation.to).toBe(true)
      validate(relation.reference)
    }
  })

  it('empacota retratos quadrados para o acervo ilustrado e uma segunda ilustração de Paulo', async () => {
    const ids = new Set(characters.map(({ id }) => id))
    expect(Object.keys(portraits)).toHaveLength(204)
    expect([...ids].filter((id) => !Object.hasOwn(portraits, id))).toHaveLength(0)
    expect(findCharacters('Paulo de Tarso', '', '').map(({ id }) => id)).toEqual(['paulo'])
    expect(portraits['paulo-perfil']).toEqual([96, 256, 500])
    for (const [id, sizes] of Object.entries(portraits)) {
      expect(ids.has(id.replace(/-perfil$/, ''))).toBe(true)
      expect(sizes).toEqual([96, 256, 500])
      await Promise.all(sizes.map(async (size) => {
        const metadata = await sharp(`public/media/personagens/${id}-${size}.webp`).metadata()
        expect([metadata.width, metadata.height, metadata.format]).toEqual([size, size, 'webp'])
      }))
    }
  }, 20_000)
})
