import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import about from '../../content/xref.json'
import { canAccess } from '../access/rules'
import { crossRefPassage, parseCrossRef } from './crossRefs'
import { parseBibleLookup } from './readingLink'

describe('parseCrossRef', () => {
  it('reads a single verse', () => {
    const ref = parseCrossRef('rm 5:8')
    expect(ref?.book.id).toBe('rm')
    expect(ref?.label).toBe('Romanos 5:8')
    expect(crossRefPassage(ref!)).toBe('Romanos 5:8')
  })

  it('reads a range inside one chapter', () => {
    const ref = parseCrossRef('1jo 4:9-10')
    expect(ref).toMatchObject({ chapter: 4, firstVerse: 9, lastVerse: 10, endChapter: undefined })
    expect(ref?.label).toBe('1 João 4:9–10')
    expect(parseBibleLookup(crossRefPassage(ref!))?.chapters).toHaveLength(1)
  })

  it('reads a range that crosses chapters', () => {
    const ref = parseCrossRef('cl 1:16-2:3')
    expect(ref).toMatchObject({ chapter: 1, firstVerse: 16, endChapter: 2, lastVerse: 3 })
    const chapters = parseBibleLookup(crossRefPassage(ref!))?.chapters
    expect(chapters?.map(({ chapter, firstVerse, lastVerse }) => [chapter, firstVerse, lastVerse]))
      .toEqual([[1, 16, undefined], [2, undefined, 3]])
  })

  it('rejects unknown books and malformed values', () => {
    expect(parseCrossRef('xx 1:1')).toBeNull()
    expect(parseCrossRef('rm 5')).toBeNull()
    expect(parseCrossRef('')).toBeNull()
  })
})

describe('generated cross-reference files', () => {
  const folder = join(__dirname, '../../public/xref', about.versao)

  it('cover every book and open in the reader', () => {
    const files = readdirSync(folder).filter((name) => name.endsWith('.json'))
    expect(files).toHaveLength(66)
    let links = 0
    const broken: string[] = []
    for (const file of files) {
      const refs = JSON.parse(readFileSync(join(folder, file), 'utf8')) as Record<string, string[]>
      for (const [verse, targets] of Object.entries(refs)) {
        if (!/^\d+:\d+$/.test(verse)) broken.push(`${file} ${verse}`)
        for (const target of targets) {
          const ref = parseCrossRef(target)
          if (!ref || !parseBibleLookup(crossRefPassage(ref))) broken.push(`${file} ${verse} → ${target}`)
          links++
        }
      }
    }
    expect(broken).toEqual([])
    expect(links).toBe(about.conexoes)
  }, 60_000)
})

describe('conexoes-biblicas access', () => {
  it('is part of the paid plans only', () => {
    expect(canAccess('conexoes-biblicas', [])).toBe(false)
    const fundador = {
      user_id: 'u', email: 'a@x.com', product_code: 'fundador', origem: 'compra', status: 'ativo',
      starts_at: '2026-01-01T00:00:00Z', expires_at: null, provider: 'hotmart', order_id: 'o', subscription_id: null, grupo_id: null,
    } as unknown as Parameters<typeof canAccess>[1][number]
    expect(canAccess('conexoes-biblicas', [fundador], new Date('2026-06-01T00:00:00Z'))).toBe(true)
  })
})
