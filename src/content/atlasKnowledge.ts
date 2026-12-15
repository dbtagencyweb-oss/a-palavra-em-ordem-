import { characters, characterDays, type AtlasData, type CharacterTestament } from './characters'
import { parsePassage } from './readingLink'

export const collections = {
  character: 'Personagens',
  people: 'Povos e civilizações',
  place: 'Cidades e regiões',
  event: 'Acontecimentos',
  empire: 'Reinos e impérios',
  artifact: 'Objetos e artefatos',
  building: 'Construções bíblicas',
  custom: 'Cultura e costumes',
  tribe: 'Tribos de Israel',
  journey: 'Jornadas e rotas',
  miracle: 'Milagres',
  parable: 'Parábolas',
  archaeology: 'Arqueologia bíblica',
  glossary: 'Glossário bíblico',
} as const

export const coreCollections = ['character', 'people', 'place', 'event'] as const
export type AtlasType = keyof typeof collections
export type AtlasKey = `${AtlasType}:${string}`
export type AtlasStatus = 'demonstrativo' | 'rascunho' | 'em-revisao' | 'aprovado' | 'publicado'
export type AtlasEvidence = 'Relato bíblico' | 'Tradição religiosa' | 'Documentado historicamente' | 'Hipótese acadêmica' | 'Localização aproximada' | 'Cronologia debatida'

export type AtlasReference = { reference: string; title?: string }
export type AtlasScope = { bookId: string; chapter: number; firstVerse?: number; lastVerse?: number; testament?: CharacterTestament }
export type AtlasWorld = { era?: string; day?: number }
export type AtlasMapTarget = { territory: string; hotspot?: string }
export type AtlasImageSpec = { path: string; thumbnail?: string; width: number; height: number; alt: string }

export type AtlasRecord = {
  id: string
  type: AtlasType
  name: string
  aliases?: string[]
  subtype: string
  summary: string
  eras: string[]
  testaments: CharacterTestament[]
  references: AtlasReference[]
  days?: number[]
  map?: AtlasMapTarget
  date?: { label: string; order: number; kind: 'pontual' | 'período'; evidence: AtlasEvidence }
  sections?: { title: string; text: string; evidence?: AtlasEvidence }[]
  sources?: { title: string; url?: string }[]
  image?: AtlasImageSpec
  status: AtlasStatus
}

export type AtlasRelation = {
  id: string
  from: AtlasKey
  to: AtlasKey
  kind: string
  forward: string
  reverse?: string
  reference?: string
  evidence?: AtlasEvidence
  note?: string
  eras?: string[]
  sources?: AtlasRecord['sources']
}

export type AtlasKnowledge = {
  records: AtlasRecord[]
  relations: AtlasRelation[]
  contexts: { reference: string; entities: AtlasKey[] }[]
}

const empty: AtlasKnowledge = { records: [], relations: [], contexts: [] }
export const entityKey = ({ type, id }: Pick<AtlasRecord, 'type' | 'id'>): AtlasKey => `${type}:${id}`
const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const placeAliases: Record<string, string> = { 'canaa-regiao': 'canaa' }
export const knowledgePlace = (id: string): AtlasKey => `place:${placeAliases[id] ?? id}`
const placePins: Record<string, AtlasKey> = {
  'canaa/acampamento-de-abraao': 'place:canaa',
  'canaa/cananeus': 'people:cananeus',
  'sinai/mar-vermelho': 'event:exodo',
  'jerusalem-babilonia/jerusalem': 'place:jerusalem',
  'jerusalem-babilonia/babilonia': 'place:babilonia',
  'galileia/lago-da-galileia': 'place:galileia',
}

const readerNames: Partial<Record<AtlasKey, string[]>> = {
  'character:jesus': ['Jesus', 'Cristo'],
  'character:jose-egito': ['José'],
  'character:jose-nazare': ['José'],
  'character:jose-de-arimetia': ['José'],
  'character:maria-mae-de-jesus': ['Maria'],
  'character:maria-madalena': ['Maria'],
  'character:maria-de-betania': ['Maria'],
  'character:joao-batista': ['João'],
  'character:joao-apostolo': ['João'],
  'character:judas-iscariotes': ['Judas'],
  'character:judas-tadeu': ['Judas'],
  'character:tiago-filho-de-alfeu': ['Tiago'],
  'character:tiago-filho-de-zebedeu': ['Tiago'],
  'character:simao': ['Simão'],
  'character:simao-de-cirene': ['Simão'],
  'character:pedro': ['Simão', 'Simão Pedro', 'Cefas'],
  'character:herodes-antipas': ['Herodes'],
  'place:antioquia': ['Antioquia'],
  'people:israelitas': ['Hebreu', 'Hebreus', 'Hebreia', 'Hebreias', 'Israelita'],
  'people:egipcios': ['Egípcio', 'Egípcia', 'Egípcias'],
  'people:cananeus': ['Cananeu', 'Cananeia', 'Cananeias'],
  'people:assirios': ['Assírio', 'Assíria', 'Assírias'],
  'people:babilonios': ['Babilônio', 'Babilônias', 'Caldeu', 'Caldeia', 'Caldeias'],
  'people:romanos': ['Romano', 'Romana', 'Romanas'],
  'place:galileia': ['Mar da Galileia', 'Lago da Galileia', 'Lago de Genesaré', 'Mar de Tiberíades'],
}
const placeNamesOnly = new Set(['Roma', 'Babilônia'])

function covers(reference: string, scope: AtlasScope) {
  return parsePassage(reference)?.some(({ book, chapter, firstVerse, lastVerse }) =>
    book.id === scope.bookId && chapter === scope.chapter &&
    (firstVerse ?? 1) <= (scope.lastVerse ?? Infinity) && (lastVerse ?? Infinity) >= (scope.firstVerse ?? 1))
}

export function publishedKnowledge(knowledge: AtlasKnowledge, legacyIds: ReadonlySet<string>) {
  const records = knowledge.records.filter(({ status, type }) => status === 'publicado' && type !== 'character')
  const keys = new Set<string>([...records.map(entityKey), ...[...legacyIds].map((id) => `character:${id}`)])
  return {
    records,
    relations: knowledge.relations.filter(({ from, to }) => keys.has(from) && keys.has(to)),
    contexts: knowledge.contexts.flatMap(({ reference, entities }) => {
      const available = entities.filter((key) => keys.has(key))
      return available.some((key) => !key.startsWith('character:')) ? [{ reference, entities: available }] : []
    }),
  }
}

export function createAtlasIndex(data: AtlasData, preview = import.meta.env.DEV) {
  const knowledge = data.knowledge ?? empty
  const legacyIds = new Set(characters.map(({ id }) => id))
  const available = publishedKnowledge(knowledge, legacyIds)
  const records: AtlasRecord[] = [
    ...characters.map((character): AtlasRecord => ({
      type: 'character', id: character.id, name: character.nome, aliases: character.outrosNomes,
      subtype: data.profiles[character.id]?.role ?? 'Personagem', summary: character.descricao,
      eras: [character.era], testaments: [character.testamento], status: 'publicado',
      references: character.passagens.map(({ referencia, titulo }) => ({ reference: referencia, title: titulo })),
      days: characterDays(character, data.profiles[character.id]?.days),
    })),
    ...(preview ? knowledge.records.filter(({ status, type }) => type !== 'character' && (status === 'demonstrativo' || status === 'publicado')) : available.records),
  ]
  const byKey = new Map(records.map((record) => [entityKey(record), record]))
  const mentionsByName = new Map<string, AtlasRecord[]>()
  const scopedNames = new Set(['José', 'Maria', 'João', 'Judas', 'Tiago', 'Simão', 'Israel', 'Naor', 'Harã',
    'Antioquia', 'Hananias', 'Misael', 'Azarias'])
  for (const record of records) {
    if (!['character', 'people', 'place'].includes(record.type)) continue
    const shortName = record.type === 'character' && record.name.includes(',') ? record.name.split(',')[0] : undefined
    if (shortName) scopedNames.add(shortName)
    const baseNames = [record.name, ...(shortName ? [shortName] : []), ...(record.aliases ?? []), ...(readerNames[entityKey(record)] ?? [])].map((value) => value.trim())
      .filter((name) => /^\p{Lu}.*[\p{L}\p{M}\p{N}]$/u.test(name))
    const peopleNames = record.type === 'people' && baseNames.filter((name) => !placeNamesOnly.has(name))
    const matchingNames = peopleNames
      ? [...peopleNames, ...peopleNames.filter((name) => name !== 'Israel').map((name) => name.toLocaleLowerCase('pt-BR'))]
      : baseNames
    for (const name of new Set(matchingNames)) {
      mentionsByName.set(name, [...(mentionsByName.get(name) ?? []), record])
    }
  }
  const names = [...mentionsByName.keys()].sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const mentionPattern = names.length ? new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?<![\\p{L}\\p{N}][-’'])(?:${names.join('|')})(?![\\p{L}\\p{M}\\p{N}]|[-’'][\\p{L}\\p{N}])`, 'gu') : null
  const explicit = (preview ? knowledge.relations : available.relations)
    .filter(({ from, to }) => byKey.has(from) && byKey.has(to))
  const routes = Object.entries(data.profiles).flatMap(([id, profile]) => [...new Set(profile.places?.map(knowledgePlace))].flatMap((to): AtlasRelation[] => {
    const from: AtlasKey = `character:${id}`
    if (!byKey.has(from) || !byKey.has(to) || explicit.some((relation) =>
      (relation.from === from && relation.to === to) || (relation.to === from && relation.from === to))) return []
    return [{ id: `rota:${id}:${to}`, from, to, kind: 'trajetória', forward: 'Lugar em sua trajetória', reverse: 'Ligado a este lugar', evidence: 'Relato bíblico' }]
  }))
  const relations = [...explicit, ...routes, ...data.relationships.map(({ from, to, ...relation }, index): AtlasRelation =>
    ({ ...relation, id: `personagens:${index}`, from: `character:${from}`, to: `character:${to}` }))]
  const contexts = preview ? knowledge.contexts : available.contexts
  const referenceCache = new Map<string, ReturnType<typeof parsePassage>>()
  const passageMatches = (reference: string, scope: AtlasScope) => {
    if (!referenceCache.has(reference)) referenceCache.set(reference, parsePassage(reference))
    return referenceCache.get(reference)?.some(({ book, chapter, firstVerse, lastVerse }) =>
      book.id === scope.bookId && chapter === scope.chapter &&
      (firstVerse ?? 1) <= (scope.lastVerse ?? Infinity) && (lastVerse ?? Infinity) >= (scope.firstVerse ?? 1))
  }
  const labels = Object.keys(collections) as AtlasType[]

  function related(key: AtlasKey) {
    return relations.flatMap((relation) => {
      const forward = relation.from === key
      const target = forward ? relation.to : relation.to === key ? relation.from : undefined
      const label = forward ? relation.forward : relation.reverse
      const record = target && byKey.get(target)
      return record && label ? [{ record, label, relation }] : []
    })
  }

  function search(query: string, filters: { type?: AtlasType; era?: string; testament?: CharacterTestament | '' }) {
    const scoped = records.filter((record) => (!filters.type || record.type === filters.type)
      && (!filters.era || record.eras.includes(filters.era))
      && (!filters.testament || record.testaments.includes(filters.testament)))
    const words = normalize(query).split(' ').filter(Boolean)
    const passage = query.trim() ? parsePassage(query) : null
    const direct = !words.length ? scoped : scoped.filter((record) =>
      [record.name, ...(record.aliases ?? []), record.subtype, collections[record.type], ...record.eras].some((field) =>
        words.every((word) => normalize(field).includes(word))) ||
      passage?.some(({ book, chapter, firstVerse, lastVerse }) =>
        record.references.some(({ reference }) => covers(reference, { bookId: book.id, chapter, firstVerse, lastVerse }))))
    const neighbors = new Set(direct.flatMap((record) => related(entityKey(record)).map(({ record: other }) => entityKey(other))))
    return { direct, related: words.length ? scoped.filter((record) => neighbors.has(entityKey(record)) && !direct.includes(record)) : [] }
  }

  return {
    records,
    types: labels.filter((type) => records.some((record) => record.type === type)),
    get: (key: AtlasKey) => byKey.get(key),
    related,
    search,
    mentions(text: string, scope: AtlasScope) {
      if (!mentionPattern) return []
      return [...text.matchAll(mentionPattern)].flatMap((match) => {
        const start = match.index
        const haranType = match[0] === 'Harã'
          ? /\b(?:em|até|para|saiu de|partiu de|saíram de)\s+$/iu.test(text.slice(0, start)) ? 'place' : 'character'
          : undefined
        const options = (mentionsByName.get(match[0]) ?? []).filter((record) =>
          (!haranType || record.type === haranType) &&
          (record.type !== 'character' || !scope.testament || record.testaments.includes(scope.testament)))
        const contextual = options.length > 1 || scopedNames.has(match[0]) ? options.filter((record) =>
          record.references.some(({ reference }) => passageMatches(reference, scope)) ||
          contexts.some(({ reference, entities }) => entities.includes(entityKey(record)) && passageMatches(reference, scope))
        ) : options
        return contextual.length === 1 ? [{ record: contextual[0], start, end: start + match[0].length }] : []
      })
    },
    forWorld: ({ day, era }: AtlasWorld) => records.filter((record) => day !== undefined ? record.days?.includes(day) : !!era && record.eras.includes(era)),
    forScripture: (scope: AtlasScope) => [...new Set(contexts.filter(({ reference }) => covers(reference, scope)).flatMap(({ entities }) => entities))]
      .flatMap((key) => byKey.get(key) ?? []),
    forPin: (territory: string, hotspot: string) => {
      const mapped = placePins[`${territory}/${hotspot}`]
      return (mapped && byKey.get(mapped)) || records.find(({ map }) => map?.territory === territory && map.hotspot === hotspot)
    },
  }
}

export type AtlasIndex = ReturnType<typeof createAtlasIndex>
