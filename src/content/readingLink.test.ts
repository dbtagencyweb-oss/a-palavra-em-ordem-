import { expect, it } from 'vitest'
import { leadingBibleBook, parseBibleLookup } from './readingLink'

it.each(['Êxodo 20:12', 'exodo 20:12', 'Ex. 20:12', 'Ex 20,12', 'Êxodo / 20 / 12'])('resolves %s to the same verse', (query) => {
  const result = parseBibleLookup(query)
  expect(result?.reference).toBe('Êxodo 20:12')
  expect(result?.chapters[0]).toMatchObject({ chapter: 20, firstVerse: 12, lastVerse: 12 })
})

it('distinguishes numbered books and handles chapters and verse ranges', () => {
  expect(parseBibleLookup('1Jo 4:7-8')?.reference).toBe('1 João 4:7–8')
  expect(parseBibleLookup('João 3')?.reference).toBe('João 3')
  expect(parseBibleLookup('Salmo 23')?.reference).toBe('Salmos 23')
  expect(parseBibleLookup('Êxodo 99:12')).toBeNull()
  expect(parseBibleLookup('Êxodo')).toBeNull()
})

it('finds the book a lesson description starts with', () => {
  expect(leadingBibleBook('Gênesis 1 a 11')?.id).toBe('gn')
  expect(leadingBibleBook('Êxodo a Deuteronômio')?.id).toBe('ex')
  expect(leadingBibleBook('Josué a Ester, Salmos e Provérbios, e os Profetas')?.id).toBe('js')
  expect(leadingBibleBook('Mateus, Marcos, Lucas e João')?.id).toBe('mt')
  expect(leadingBibleBook('Atos, as Cartas e Apocalipse')?.id).toBe('at')
  expect(leadingBibleBook('Lucas 1:57–2:20; Mateus 1:18-25')?.id).toBe('lc')
  expect(leadingBibleBook('1 João 4:9')?.id).toBe('1jo')
  expect(leadingBibleBook('João 1:1-18')?.id).toBe('jo')
  expect(leadingBibleBook('Visão do todo')).toBeUndefined()
})