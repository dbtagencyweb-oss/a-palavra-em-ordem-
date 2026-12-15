import catalog from '../../content/personagens.json'
import type { AtlasKey, AtlasKnowledge, AtlasScope, AtlasType, AtlasWorld } from './atlasKnowledge'
import type { AtlasMapId } from './atlasMaps'

export interface Character {
  id: string
  nome: string
  outrosNomes?: string[]
  testamento: 'AT' | 'NT'
  era: string
  dia?: number
  descricao: string
  resumo: string
  passagens: { referencia: string; titulo: string }[]
}

export type CharacterTestament = Character['testamento']
export type AtlasEntry = {
  characterId?: string
  day?: number
  view?: 'home' | AtlasType
  entity?: AtlasKey
  world?: AtlasWorld
  context?: AtlasScope
  map?: { id?: AtlasMapId; selected?: string }
}
export const testaments = { AT: 'Antigo Testamento', NT: 'Novo Testamento' } as const

interface ProfileContext {
  role?: string
  context?: string
  places?: string[]
  days?: number[]
  events?: { title: string; place?: string; reference: string }[]
}

export interface CharacterPlace {
  id?: string
  name: string
  territory?: string
  hotspot?: string
  note?: string
}

export interface AtlasData {
  knowledge?: AtlasKnowledge
  profiles: Record<string, ProfileContext>
  locations: Record<string, CharacterPlace>
  relationships: { from: string; to: string; kind: string; forward: string; reverse: string; reference: string }[]
}

export const characters = ([...catalog] as Character[]).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
const characterById = new Map(characters.map((character) => [character.id, character]))
export const getCharacter = (id: string) => characterById.get(id)
export const characterEras = [...new Set(catalog.map((character) => character.era))]
export function characterDays(character: Character, days: number[] = []) {
  return [...new Set([...(character.dia ? [character.dia] : []), ...days])]
}

export const charactersForDay = (day: number) => characters.filter((character) => characterDays(character).includes(day))
export function characterConnections(id: string, relations: AtlasData['relationships']) {
  return relations.flatMap((relation) => {
    if (relation.from !== id && relation.to !== id) return []
    const forward = relation.from === id
    const character = getCharacter(forward ? relation.to : relation.from)
    return character ? [{ character, kind: relation.kind, label: forward ? relation.forward : relation.reverse, reference: relation.reference }] : []
  })
}

function normalizeName(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

export function findCharacters(query: string, testament: CharacterTestament | '', era: string) {
  const words = normalizeName(query).split(' ').filter(Boolean)
  return characters.filter((character) => {
    if (testament && character.testamento !== testament) return false
    if (era && character.era !== era) return false
    return [character.nome, ...(character.outrosNomes ?? [])].some((name) => {
      const normalized = normalizeName(name)
      return words.every((word) => normalized.includes(word))
    })
  })
}
