import { expect, test } from 'vitest'
import content from '../../content/mapa-exploracao.json'
import { getCharacter } from '../content/characters'
import { parsePassage } from '../content/readingLink'
import { exploration } from './exploration'
import { maps, territories } from './territories'

test('each region has three layers with valid passages, positions and links', () => {
  const ids = new Set<string>()
  for (const territory of territories) {
    for (const layer of ['acontecimentos', 'personagens', 'povos'] as const) {
      const discoveries = exploration(territory, layer, content)
      expect(discoveries.length, `${territory.id}/${layer}`).toBeGreaterThan(0)
      for (const discovery of discoveries) {
        expect(ids.has(discovery.id), discovery.id).toBe(false)
        ids.add(discovery.id)
        expect(parsePassage(discovery.reference), discovery.reference).not.toBeNull()
        expect(discovery.point.every((coordinate) => coordinate >= 0 && coordinate <= 1)).toBe(true)
        if (discovery.scene) expect(maps[discovery.scene], discovery.scene).toBeDefined()
        for (const id of discovery.characters ?? []) expect(getCharacter(id), id).toBeDefined()
      }
    }
  }
})
