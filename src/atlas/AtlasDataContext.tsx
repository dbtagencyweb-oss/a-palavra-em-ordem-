import { createContext, useContext } from 'react'
import { characterConnections, characterDays, type AtlasData, type Character } from '../content/characters'

export const AtlasDataContext = createContext<AtlasData>({ profiles: {}, locations: {}, relationships: [] })

export const loadAtlasLocally = async (): Promise<AtlasData> => {
  if (!import.meta.env.DEV) return { profiles: {}, locations: {}, relationships: [] }
  const [base, knowledge] = await Promise.all([
    import('../../content/personagens-atlas.json'),
    import('../../content/atlas/conhecimento.json'),
  ])
  return { ...base.default, knowledge: knowledge.default as AtlasData['knowledge'] }
}

export function useAtlasDetails() {
  const { profiles, locations, relationships } = useContext(AtlasDataContext)
  return {
    characterContext: (id: string) => profiles[id],
    characterPlace: (id: string) => locations[id] && { ...locations[id], id },
    characterDays: (character: Character) => characterDays(character, profiles[character.id]?.days),
    characterConnections: (id: string) => characterConnections(id, relationships),
  }
}
