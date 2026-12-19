import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { livros } from '../content'
import { highlight, indexBook, searchVerses, singular } from './bibleSearch'
import { findTerm, glossary } from './glossary'
import { parsePassage } from '../content/readingLink'

const verses = livros.flatMap(({ id }) => indexBook(id, JSON.parse(readFileSync(`public/biblia-livre/2018/${id}.json`, 'utf8'))))

describe('busca na Bíblia inteira', () => {
  it('finds a word in singular and plural, with the books where it appears', () => {
    const result = searchVerses(verses, 'fariseus')
    expect(result.byBook.map(({ bookId }) => bookId)).toEqual(['mt', 'mc', 'lc', 'jo', 'at', 'fp'])
    expect(result.hits).toHaveLength(95)
    expect(result.occurrences).toBeGreaterThanOrEqual(result.hits.length)
    expect(searchVerses(verses, 'FARISEU').hits).toEqual(result.hits)
  })
  it('ignores accents and does not mix "Deus" with "deu"', () => {
    expect(searchVerses(verses, 'galileia').hits).toEqual(searchVerses(verses, 'Galiléia').hits)
    expect(searchVerses(verses, 'Deus').hits.every(({ text }) => /deus/i.test(text))).toBe(true)
  })
  it('requires every word, and the exact order inside quotes', () => {
    const loose = searchVerses(verses, 'reino dos céus').hits.length
    const exact = searchVerses(verses, '"reino dos céus"').hits.length
    expect(exact).toBeGreaterThan(0)
    expect(loose).toBeGreaterThanOrEqual(exact)
  })
  it('counts neighbours that share a space, and returns nothing for an empty query', () => {
    const sample = indexBook('gn', { 1: [[1, 'Santo, santo, santo']] })
    expect(searchVerses(sample, 'santo').occurrences).toBe(3)
    expect(searchVerses(sample, ' ? ').hits).toEqual([])
  })
  it('makes singulars', () => {
    expect(['leoes', 'animais', 'homens', 'senhores', 'reis', 'deus'].map(singular)).toEqual(['leao', 'animal', 'homem', 'senhor', 'rei', 'deus'])
  })
  it('keeps the verse intact when highlighting', () => {
    const text = 'E os fariseus, vendo isto, disseram.'
    const pieces = highlight(text, 'fariseu')
    expect(pieces.map((piece) => piece.text).join('')).toBe(text)
    expect(pieces.filter(({ match }) => match).map((piece) => piece.text)).toEqual(['fariseus'])
  })
})

describe('glossário', () => {
  it('opens a term by name, plural or another name', () => {
    expect(findTerm('fariseus')?.id).toBe('fariseus')
    expect(findTerm('Fariseu')?.id).toBe('fariseus')
    expect(findTerm('cobrador de impostos')?.id).toBe('publicanos')
    expect(findTerm('bicicleta')).toBeUndefined()
  })
  it('has references that open, and related terms that exist', () => {
    const ids = new Set(glossary.map(({ id }) => id))
    expect(ids.size).toBe(glossary.length)
    for (const term of glossary) {
      for (const reference of term.referencias) expect(parsePassage(reference), `${term.id}: ${reference}`).not.toBeNull()
      for (const id of term.relacionados) expect(ids.has(id), `${term.id} → ${id}`).toBe(true)
      for (const name of [term.nome, ...term.outrosNomes]) expect(searchVerses(verses, term.busca ?? name).hits.length, term.id).toBeGreaterThan(0)
    }
  })
})
