import { lazy, Suspense, useContext, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { motion } from 'framer-motion'
import { AtlasPlacesMap, hasAtlasPoint, type PausedTour } from './AtlasPlacesMap'
import type { AtlasMapId } from '../content/atlasMaps'
import {
  characterEras, findCharacters, getCharacter, testaments,
  type AtlasData, type AtlasEntry, type Character, type CharacterPlace, type CharacterTestament,
} from '../content/characters'
import { usePremiumDataset } from '../access/premium'
import { trilha } from '../content'
import { collections, createAtlasIndex, entityKey, knowledgePlace, type AtlasIndex, type AtlasKey, type AtlasMapTarget, type AtlasRecord, type AtlasScope, type AtlasType, type AtlasWorld } from '../content/atlasKnowledge'
import { parsePassage, type PassageChapter } from '../content/readingLink'
import { isDayCompleted, isDayUnlocked, nextDay } from '../game/progress'
import { territories } from '../pilgrimage/territories'
import { useProgress } from '../store/ProgressContext'
import { BibleReader } from '../ui/BibleReader'
import { BackIcon, CloseIcon } from '../ui/icons'
import { Sheet } from '../ui/Sheet'
import { eraOf } from '../ui/eras'
import { FamilyTree, familyRelations, PersonalTimeline, RelationshipNetwork, ScriptureButton, TravelRoute } from './CharacterInfographics'
import { CharacterGallery } from './CharacterGallery'
import { AlphabetIndex, letterAnchors } from '../ui/AlphabetIndex'
import { Portrait } from './Portrait'
import { AtlasDataContext, loadAtlasLocally, useAtlasDetails } from './AtlasDataContext'
import { AtlasBrowser, AtlasContextView, AtlasEntityDetail, AtlasJourneyLinks, AtlasRelated, initialFilters, type BrowseFilters } from './AtlasKnowledgeViews'
import './atlas.css'
import './atlas-premium.css'
import { GlassSelect } from '../ui/Glass'
import { AtlasSearch } from './AtlasSearch'
import { ProfileSection } from './ProfileSection'
import { BookOpenAnim, ColumnsAnim, GroupAnim, MapAnim, RoadAnim, ScrollAnim, TimelineAnim, TreeAnim } from '../ui/AnimatedIcons'

const AtlasMap = lazy(() => import('../pilgrimage/PilgrimageMap').then(({ PilgrimageMap }) => ({ default: PilgrimageMap })))
type Testament = CharacterTestament | ''
type Page =
  | { type: 'catalog' }
  | { type: 'profile' | 'connections'; character: Character }
  | { type: 'browse'; category?: AtlasType }
  | { type: 'entity'; record: AtlasRecord }
  | { type: 'world'; world: AtlasWorld }
  | { type: 'context'; scope: AtlasScope }
  | { type: 'map'; place: CharacterPlace; day: number; region?: boolean }
  | { type: 'places-map'; selected?: string; mapId?: AtlasMapId; /** Guided tour left to read something. */ tour?: PausedTour }
  | { type: 'scripture'; reference: string; chapters: PassageChapter[] }

function pageKey(page: Page) {
  switch (page.type) {
    case 'catalog': return 'catalog'
    case 'profile': case 'connections': return `${page.type}:${page.character.id}`
    case 'browse': return `browse:${page.category ?? 'home'}`
    case 'entity': return entityKey(page.record)
    case 'world': return `world:${page.world.day ?? page.world.era}`
    case 'context': return `context:${JSON.stringify(page.scope)}`
    case 'map': return `map:${page.day}:${page.place.hotspot ?? ''}`
    case 'places-map': return `places-map:${page.mapId ?? ''}:${page.selected ?? ''}`
    case 'scripture': return `scripture:${page.reference}`
  }
}

function pageHeading(page: Page) {
  switch (page.type) {
    case 'catalog': return 'Personagens da Bíblia'
    case 'profile': return page.character.nome
    case 'connections': return 'Conexões Bíblicas'
    case 'browse': return page.category ? collections[page.category] : 'Atlas Bíblico'
    case 'entity': return page.record.name
    case 'world': return 'O mundo nesta época'
    case 'context': return 'Explore o contexto'
    case 'map': return page.place.name
    case 'places-map': return 'Mapa de lugares bíblicos'
    case 'scripture': return page.reference
  }
}

const filters: { key: Testament; label: string }[] = [
  { key: '', label: 'Todos' },
  { key: 'AT', label: testaments.AT },
  { key: 'NT', label: testaments.NT },
]

type AtlasProps = {
  entry: AtlasEntry; open: boolean; onClose(): void; onLesson(day: number): void
}

export function CharacterAtlas(props: AtlasProps) {
  const { data, retry } = usePremiumDataset<AtlasData>('guia-atlas', true, loadAtlasLocally)
  if (data) return <AtlasDataContext.Provider value={data}><AtlasContent {...props} /></AtlasDataContext.Provider>
  return <Sheet open={props.open} onClose={props.onClose} label="Atlas de Personagens da Bíblia">
    <h2 className="font-display text-2xl">Atlas de Personagens da Bíblia</h2>
    <p className="mt-2 text-sm" role="status">{data === undefined ? 'Carregando o Atlas…' : 'O Atlas está indisponível neste momento.'}</p>
    {data === null && <button type="button" className="min-h-11 text-sm font-bold text-ember-ink" onClick={retry}>Tentar novamente</button>}
    <button type="button" className="block min-h-11 text-sm" onClick={props.onClose}>Voltar</button>
  </Sheet>
}

function AtlasContent({ entry, open, onClose, onLesson }: AtlasProps) {
  const data = useContext(AtlasDataContext)
  const index = useMemo(() => createAtlasIndex(data), [data])
  const { characterConnections, characterContext, characterDays, characterPlace } = useAtlasDetails()
  const { progress, today } = useProgress()
  const [pages, setPages] = useState<Page[]>(() => {
    const character = entry.characterId && getCharacter(entry.characterId)
    const record = entry.entity && index.get(entry.entity)
    if (character) return [{ type: 'catalog' }, { type: 'profile', character }]
    if (record) return record.type === 'character' ? [{ type: 'catalog' }, { type: 'profile', character: getCharacter(record.id)! }] : [{ type: 'entity', record }]
    if (entry.world) return [{ type: 'world', world: entry.world }]
    if (entry.context) return [{ type: 'context', scope: entry.context }]
    if (entry.map) return [{ type: 'places-map', mapId: entry.map.id, selected: entry.map.selected }]
    if (entry.view === 'home') return [{ type: 'browse' }]
    if (entry.view && entry.view !== 'character') return index.types.includes(entry.view) ? [{ type: 'browse' }, { type: 'browse', category: entry.view }] : [{ type: 'browse' }]
    return [{ type: 'catalog' }]
  })
  const [browseFilters, setBrowseFilters] = useState<Record<string, BrowseFilters>>({})
  const [query, setQuery] = useState('')
  const [testament, setTestament] = useState<Testament>('')
  const [era, setEra] = useState('')
  const [day, setDay] = useState(entry.day)
  const [mode, setMode] = useState<'list' | 'gallery'>('list')
  const [expanded, setExpanded] = useState<string>()
  const [mapHost, setMapHost] = useState<HTMLDivElement | null>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const previousView = useRef<Page>()
  const positions = useRef(new WeakMap<Page, number>())
  const galleryOpener = useRef<string>()
  const page = pages[pages.length - 1]
  const previous = pages.at(-2)
  const next = nextDay(progress, trilha.dias.length)
  const galleryOpen = mode === 'gallery' && page.type === 'catalog'
  const browseKey = page.type === 'browse' ? page.category ?? 'home' : 'home'

  useLayoutEffect(() => {
    const navigated = previousView.current !== undefined && previousView.current !== page
    previousView.current = open ? page : undefined
    if (!open) return
    const scroller = scroll.current
    if (scroller) scroller.scrollTop = positions.current.get(page) ?? 0
    if (page.type === 'catalog' && galleryOpener.current) {
      scroller?.querySelector<HTMLButtonElement>(`[data-atlas-character="${CSS.escape(galleryOpener.current)}"]`)
        ?.focus({ preventScroll: true })
      galleryOpener.current = undefined
    } else if (navigated && page.type !== 'scripture' && page.type !== 'catalog') {
      title.current?.focus({ preventScroll: true })
    }
  }, [page, open])

  function remember() {
    if (scroll.current) positions.current.set(page, scroll.current.scrollTop)
  }
  function push(next: Page) {
    remember()
    setPages((stack) => {
      const visited = stack.findIndex((item) => pageKey(item) === pageKey(next))
      return visited >= 0 ? stack.slice(0, visited + 1) : [stack[0], ...stack.slice(1).slice(-22), next]
    })
  }
  function back() {
    if (pages.length === 1) return onClose()
    positions.current.delete(page)
    setPages((stack) => stack.slice(0, -1))
  }
  function showCharacter(id: string, connected = false) {
    const character = getCharacter(id)
    if (character) push({ type: connected ? 'connections' : 'profile', character })
  }
  function showEntity(key: AtlasKey) {
    const record = index.get(key)
    if (!record) return
    if (record.type === 'character') showCharacter(record.id)
    else push({ type: 'entity', record })
  }
  function showWorld(world: AtlasWorld) { push({ type: 'world', world }) }
  function showCollection(category: AtlasType) {
    push(category === 'character' ? { type: 'catalog' } : { type: 'browse', category })
  }
  function showScripture(reference: string) {
    const chapters = parsePassage(reference)
    if (chapters) push({ type: 'scripture', reference, chapters })
  }
  function showMap(place: CharacterPlace, region = false) {
    const territory = territories.find(({ id }) => id === place.territory)
    if (territory) push({ type: 'map', place, day: territory.n, region })
  }
  function showEntityMap(map: AtlasMapTarget, name: string) { showMap({ ...map, name }, !map.hotspot) }
  function showLesson(n: number) {
    if (!isDayUnlocked(progress, n, today)) return
    remember()
    onLesson(n)
  }
  function reviseFilters() { setExpanded(undefined) }

  const matches = page.type === 'catalog' ? findCharacters(query, testament, era)
    .filter((character) => !day || characterDays(character).includes(day)) : []
  const anchors = letterAnchors(matches)
  const letters = new Set(anchors.values())
  const heading = pageHeading(page)
  const worldRecords = page.type === 'world' ? index.forWorld(page.world) : []
  const worldDays = page.type === 'world' && page.world.day ? [page.world.day]
    : [...new Set(worldRecords.filter(({ eras }) => eras.length === 1).flatMap(({ days }) => days ?? []))].sort((a, b) => a - b)
  const backLabel = (page.type === 'map' && previous?.type === 'profile') || (page.type === 'connections' && previous?.type === 'profile')
    ? 'Voltar ao perfil' : previous?.type === 'connections' ? 'Voltar às conexões'
      : previous?.type === 'catalog' ? 'Voltar à galeria de personagens' : previous?.type === 'map' ? 'Voltar ao mapa'
        : previous ? `Voltar a ${pageHeading(previous)}` : 'Voltar'

  return (
    <Sheet open={open} onClose={back} label={heading} fullscreen expandFromCenter
      overlayClassName="atlas-overlay"
      className={`atlas-dialog${galleryOpen ? ' atlas-dialog-gallery' : ''}${page.type === 'browse' && !page.category ? ' atlas-dialog-knowledge' : ''}`}>
      {page.type === 'scripture' ? (
        <BibleReader key={page.reference} book={page.chapters[0].book} open={open} embedded
          onClose={back} passage={{ reference: page.reference, chapters: page.chapters }} closeLabel="Voltar ao Atlas"
          atlas={{ index, onEntity: showEntity, onContext: (scope) => push({ type: 'context', scope }), onMaps: (mapId) => push({ type: 'places-map', mapId }) }} />
      ) : (
        <>
          <header className="atlas-toolbar">
            {pages.length > 1
              ? <button type="button" className="atlas-toolbar-back" onClick={back} aria-label={backLabel}><BackIcon size={17} /> <span>Voltar</span></button>
              : page.type === 'catalog' && !day
                ? <button type="button" className="eyebrow min-h-11" onClick={() => push({ type: 'browse' })}>Atlas Bíblico</button>
                : <span className="eyebrow">Atlas Bíblico</span>}
            <button type="button" className="atlas-toolbar-close" onClick={onClose} aria-label="Fechar Atlas" data-autofocus>
              <CloseIcon size={18} />
            </button>
          </header>
          {page.type === 'map' ? (
            <div className="atlas-map-view" ref={setMapHost}>
              <h1 ref={title} tabIndex={-1} className="sr-only">{heading}</h1>
              <Suspense fallback={<p role="status" className="p-4 text-paper">Carregando mapa…</p>}>
                <AtlasMap current={next ?? trilha.dias.length}
                  focus={{ day: page.day, hotspot: page.place.hotspot, region: page.region }} sceneHost={mapHost}
                  status={trilha.dias.map(({ n }) => isDayCompleted(progress, n) ? 'done' : isDayUnlocked(progress, n, today) ? 'open' : n === next ? 'tomorrow' : 'locked')}
                  onLesson={showLesson} onCharacter={showCharacter}
                  atlas={{ index, onEntity: showEntity, onWorld: showWorld, onContext: (scope) => push({ type: 'context', scope }), onMaps: (mapId) => push({ type: 'places-map', mapId }) }} />
              </Suspense>
            </div>
          ) : (
            <div className="atlas-scroll" ref={scroll}>
              {page.type === 'places-map' && <AtlasPlacesMap index={index} selected={page.selected} mapId={page.mapId}
                tour={page.tour} onTourPause={(tour) => setPages((stack) => [...stack.slice(0, -1), { ...page, tour }])}
                titleRef={title} onOpen={showEntity} onRead={showScripture} onMapChange={(mapId) => {
                  if (mapId === page.mapId) return
                  const changed = { ...page, mapId, tour: undefined }
                  positions.current.set(changed, scroll.current?.scrollTop ?? 0)
                  setPages((stack) => [...stack.slice(0, -1), changed])
                }} />}
              {page.type === 'entity' && page.record.type === 'place' && hasAtlasPoint(page.record.id) &&
                <div className="px-4 pt-4"><button type="button" className="atlas-action atlas-locate" onClick={() => push({ type: 'places-map', selected: page.record.id })}>
                  <QuickGlyph kind="place" />Localizar no mapa bíblico</button></div>}
              {page.type === 'browse' && <AtlasBrowser index={index} category={page.category} titleRef={title}
                onPlacesMap={(!page.category || page.category === 'place') && index.records.some(({ type, id }) => type === 'place' && hasAtlasPoint(id))
                  ? () => push({ type: 'places-map' }) : undefined}
                filters={browseFilters[browseKey] ?? initialFilters} onFilters={(filters) => setBrowseFilters((current) => ({ ...current, [browseKey]: filters }))}
                onOpen={showEntity} onCollection={showCollection} onWorld={showWorld} />}
              {page.type === 'entity' && <AtlasEntityDetail key={entityKey(page.record)} index={index} record={page.record} titleRef={title}
                onOpen={showEntity} onRead={showScripture} onMap={showEntityMap} onLesson={showLesson} onWorld={showWorld} />}
              {page.type === 'world' && <AtlasContextView index={index} records={worldRecords} days={worldDays} title={heading}
                subtitle={page.world.era ?? trilha.dias[(page.world.day ?? 1) - 1]?.lugar ?? ''} titleRef={title}
                onOpen={showEntity} onRead={showScripture} onLesson={showLesson} />}
              {page.type === 'context' && <AtlasContextView index={index} records={index.forScripture(page.scope)} title={heading}
                subtitle="Personagens, lugares e acontecimentos ligados a esta passagem." titleRef={title}
                onOpen={showEntity} onRead={showScripture} onLesson={showLesson} />}
              {page.type === 'catalog' && (
                <div className={`atlas-content${galleryOpen ? ' atlas-catalog-gallery' : ''}`}>
                  <div className="atlas-catalog-controls">
                    <h1 ref={title} tabIndex={-1} className="atlas-catalog-title">Personagens da Bíblia</h1>
                    <div className="atlas-filters">
                      <AtlasSearch label="Buscar personagem" placeholder="Ex. Abraão, Saulo ou Moisés" value={query}
                        onChange={(next) => { setQuery(next); reviseFilters() }} />
                      <div className="atlas-selector" role="group" aria-label="Testamento">
                        {filters.map(({ key, label }) => <button type="button" key={key} aria-pressed={testament === key}
                          onClick={() => { setTestament(key); reviseFilters() }}>{label}</button>)}
                      </div>
                      <GlassSelect label="Era bíblica" value={era} onChange={(next) => { setEra(next); reviseFilters() }}
                        options={[{ value: '', label: 'Todas as eras' }, ...characterEras.map((option) => ({ value: option, label: option }))]} />
                      {day && <button type="button" className="atlas-action" onClick={() => { setDay(undefined); reviseFilters() }}>
                        Dia {day} · Ver todos os personagens
                      </button>}
                    </div>
                    <div className="atlas-results">
                      <p role="status">{matches.length === 1 ? '1 personagem encontrado' : `${matches.length} personagens encontrados`}</p>
                      <div className="atlas-selector" role="group" aria-label="Visualização">
                        {(['list', 'gallery'] as const).map((view) => {
                          const active = mode === view
                          const label = view === 'list' ? 'Lista' : 'Galeria'
                          return <button type="button" key={view} aria-label={label} title={label} aria-pressed={active} onClick={() => setMode(view)}>
                            {active && <motion.span className="atlas-view-toggle-indicator" layoutId="atlas-catalog-view-active"
                              transition={{ type: 'spring', stiffness: 520, damping: 38 }} />}
                            <svg className="atlas-view-toggle-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                              strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              {view === 'list'
                                ? <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></>
                                : <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>}
                            </svg>
                          </button>
                        })}
                      </div>
                    </div>
                  </div>
                  {letters.size > 1 && <AlphabetIndex letters={letters} scroller={scroll} />}
                  {matches.length === 0 ? <p className="atlas-empty">Nenhuma ficha corresponde a essa busca.</p>
                    : mode === 'gallery' ? <CharacterGallery characters={matches} anchors={anchors} onSelect={(character) => {
                      galleryOpener.current = character.id
                      push({ type: 'profile', character })
                    }} /> : <ul className="atlas-list">
                      {matches.map((character, index) => {
                        const visible = expanded === character.id
                        const details = visible ? characterContext(character.id) : undefined
                        const places = (details?.places ?? []).map(characterPlace).filter(Boolean)
                        const firstPlace = places.find((place) => place.territory)
                        const connections = visible ? characterConnections(character.id) : []
                        return <li key={character.id} data-az-letter={anchors.get(character.id)} style={{ '--i': Math.min(index, 12) } as CSSProperties}>
                          <button type="button" className="atlas-list-toggle" aria-expanded={visible} aria-controls={`atlas-row-${character.id}`}
                            onClick={() => setExpanded(visible ? undefined : character.id)}>
                            <Portrait character={character} sizes="56px" priority={index < 3} />
                            <span><strong>{character.nome}</strong><small>{character.descricao}</small></span>
                            <span aria-hidden="true">{visible ? '−' : '+'}</span>
                          </button>
                          <div id={`atlas-row-${character.id}`} hidden={!visible} className="atlas-quick">
                            {visible && <>
                              <p className="atlas-quick-tags"><span>{testaments[character.testamento]}</span><span>{character.era}</span></p>
                              {details?.role && <p className="atlas-quick-role">{details.role}</p>}
                              {character.outrosNomes?.length ? <p className="atlas-quick-alias">Também conhecido como {character.outrosNomes.join(', ')}</p> : null}
                              <p className="atlas-quick-summary">{character.resumo}</p>
                              {(places.length > 0 || connections.length > 0 || details?.events?.length) ? <dl className="atlas-quick-facts">
                                {places.length > 0 && <div><dt><QuickGlyph kind="place" />Lugares</dt><dd>{places.slice(0, 3).map(({ name }) => name).join(', ')}</dd></div>}
                                {connections.length > 0 && <div><dt><QuickGlyph kind="people" />Conexões</dt><dd>{connections.slice(0, 3).map(({ character: person }) => person.nome).join(', ')}</dd></div>}
                                {details?.events?.length ? <div><dt><QuickGlyph kind="event" />Acontecimento</dt><dd>{details.events[0].title}</dd></div> : null}
                              </dl> : null}
                              <PassageList character={character} onRead={showScripture} />
                              <JourneyLinks character={character} onLesson={showLesson} />
                              <div className="atlas-quick-actions">
                                <button type="button" className="atlas-action" aria-label="Explorar personagem" onClick={() => showCharacter(character.id)}>Explorar</button>
                                {firstPlace && <button type="button" className="atlas-action" aria-label="Mapa — ver no mapa" onClick={() => showMap(firstPlace)}>Mapa</button>}
                                {connections.length > 0 && <button type="button" className="atlas-action" aria-label="Conexões — ver conexões" onClick={() => showCharacter(character.id, true)}>Conexões</button>}
                              </div>
                            </>}
                          </div>
                        </li>
                      })}
                    </ul>}
                </div>
              )}
              {page.type === 'profile' && <Profile key={page.character.id} character={page.character} titleRef={title}
                onRead={showScripture} onMap={showMap} onLesson={showLesson}
                onCharacter={showCharacter} onConnections={() => push({ type: 'connections', character: page.character })}
                index={index} onEntity={showEntity} onWorld={showWorld} />}
              {page.type === 'connections' && <div className="atlas-content atlas-connections" key={page.character.id}>
                <h1 ref={title} tabIndex={-1}>{heading}</h1>
                <ol className="atlas-history" aria-label="Personagens explorados">
                  {pages.flatMap((item, index) => item.type === 'connections' ? [{ character: item.character, index }] : []).map(({ character, index }) =>
                    <li key={index} aria-current={index === pages.length - 1 ? 'step' : undefined}>
                      {index === pages.length - 1 ? character.nome
                        : <button type="button" onClick={() => setPages((stack) => stack.slice(0, index + 1))}>{character.nome}</button>}
                    </li>)}
                </ol>
                <RelationshipNetwork character={page.character} relations={characterConnections(page.character.id)}
                  onCharacter={(id) => {
                    if (characterConnections(id).length) showCharacter(id, true)
                    else showCharacter(id)
                  }} onRead={showScripture} />
                <button type="button" className="atlas-action atlas-locate" onClick={() => showCharacter(page.character.id)}>Explorar perfil de {page.character.nome}</button>
              </div>}
            </div>
          )}
        </>
      )}
    </Sheet>
  )
}

function PassageList({ character, onRead, exclude = new Set<string>() }: {
  character: Character; onRead(reference: string): void; exclude?: Set<string>
}) {
  return <ul className="atlas-passage-list">{character.passagens.filter(({ referencia }) => !exclude.has(refKey(referencia)))
    .map(({ referencia, titulo }) => <li key={referencia}><ScriptureButton title={titulo} reference={referencia} onRead={onRead} /></li>)}</ul>
}

const quickGlyphs = {
  place: <><path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0c0 5.2-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>,
  people: <><circle cx="9" cy="8" r="3" /><path d="M3.5 19v-1a4.5 4.5 0 0 1 4.5-4.5h2a4.5 4.5 0 0 1 4.5 4.5v1M16.5 5a3 3 0 0 1 0 6m.5 2.2a4 4 0 0 1 3.5 4V19" /></>,
  event: <><path d="M12 3.5 14.4 9l5.6.5-4.3 3.7 1.3 5.6L12 15.9l-5 2.9 1.3-5.6L4 9.5 9.6 9z" /></>,
}

function QuickGlyph({ kind }: { kind: keyof typeof quickGlyphs }) {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{quickGlyphs[kind]}</svg>
}

const refKey = (reference: string) => reference.replace(/[–—]/g, '-')

function JourneyLinks({ character, onLesson }: { character: Character; onLesson(n: number): void }) {
  const { characterDays } = useAtlasDetails()
  return <AtlasJourneyLinks days={characterDays(character)} onLesson={onLesson} />
}

function Profile({ character, titleRef, onRead, onMap, onLesson, onCharacter, onConnections, index, onEntity, onWorld }: {
  character: Character; titleRef: React.Ref<HTMLHeadingElement>
  onRead(reference: string): void; onMap(place: CharacterPlace): void; onLesson(n: number): void
  onCharacter(id: string): void; onConnections(): void
  index: AtlasIndex; onEntity(key: AtlasKey): void; onWorld(world: AtlasWorld): void
}) {
  const { characterConnections, characterContext, characterDays, characterPlace } = useAtlasDetails()
  const details = characterContext(character.id)
  const places = (details?.places ?? []).map(characterPlace).filter(Boolean)
  const relations = characterConnections(character.id)
  const family = familyRelations(relations)
  const events = details?.events ?? []
  const eventRefs = new Set(events.map(({ reference }) => refKey(reference)))
  const era = eraOf(characterDays(character)[0] ?? 1)
  const readings = character.passagens.filter(({ referencia }) => !eventRefs.has(refKey(referencia)))
  const linked = index.related(`character:${character.id}`).filter(({ record }) => record.type !== 'character' &&
    !places.some((place) => place.id && knowledgePlace(place.id) === entityKey(record)))
  const eventForReference = (reference: string) => linked.find(({ record }) =>
    record.type === 'event' && record.references.some((item) => refKey(item.reference) === refKey(reference)))?.record
  return (
    <article className="atlas-content atlas-profile">
      <header className="atlas-profile-hero" style={{ backgroundColor: era.deep, color: era.light }}>
        <Portrait character={character} sizes="(min-width: 720px) 306px, (min-width: 460px) 420px, 90vw" priority descriptive variant="profile" />
        <div className="atlas-profile-copy">
          <p className="atlas-profile-meta">{testaments[character.testamento]} · {character.era}</p>
          <h1 tabIndex={-1} ref={titleRef}>{character.nome}</h1>
          <span className="atlas-profile-rule" aria-hidden="true" />
          {details?.role && <p className="atlas-profile-role">{details.role}</p>}
          <p className="atlas-profile-intro">{character.descricao}</p>
        </div>
      </header>
      <ProfileSection title="Visão geral" icon={<BookOpenAnim />}>
        {character.outrosNomes?.length ? <p className="atlas-meta">Também conhecido como {character.outrosNomes.join(', ')}</p> : null}
        <p>{character.resumo}</p>
      </ProfileSection>
      {details?.context && <ProfileSection title="Contexto histórico" icon={<ColumnsAnim />}><p>{details.context}</p></ProfileSection>}
      {events.length > 0 && <ProfileSection title="Linha do tempo" icon={<TimelineAnim />}><PersonalTimeline events={events} onRead={onRead}
        eventLink={(reference) => {
          const record = eventForReference(reference)
          return record && { name: record.name, open: () => onEntity(entityKey(record)) }
        }} /></ProfileSection>}
      {places.length > 0 && <ProfileSection title={places.length > 1 ? 'Trajetória' : 'Lugar'} icon={<MapAnim />}><TravelRoute places={places} onMap={onMap}
        onPlace={(id) => onEntity(knowledgePlace(id))} hasPlace={(id) => Boolean(index.get(knowledgePlace(id)))} /></ProfileSection>}
      {family.length > 0 && <ProfileSection title="Genealogia e família" icon={<TreeAnim />}>
        <FamilyTree character={character} relations={family} onCharacter={onCharacter} onRead={onRead} />
      </ProfileSection>}
      {relations.length > 0 && <ProfileSection title="Conexões" icon={<GroupAnim />}>
        <div className="atlas-connection-previews">{relations.slice(0, 3).map(({ character: person, label }) => <button type="button" key={person.id} onClick={() => onCharacter(person.id)}>
          <Portrait character={person} sizes="43px" /><span><strong>{person.nome}</strong><small>{label}</small></span>
        </button>)}</div>
        <button type="button" className="atlas-action" onClick={onConnections}>Ver conexões</button>
      </ProfileSection>}
      {readings.length > 0 && <ProfileSection title="Escrituras" icon={<ScrollAnim />}>
        <p className="atlas-meta">{events.length ? 'Passagens complementares' : 'Por onde começar'}</p>
        <PassageList character={character} onRead={onRead} exclude={eventRefs} />
      </ProfileSection>}
      {characterDays(character).length > 0 && <ProfileSection title="Na Jornada" icon={<RoadAnim />}><JourneyLinks character={character} onLesson={onLesson} /></ProfileSection>}
      <AtlasRelated entries={linked.filter(({ record }) => !events.some(({ reference }) => eventForReference(reference) === record))} onOpen={onEntity} />
      <button className="atlas-action justify-self-start" type="button" onClick={() => onWorld({ era: character.era })}>O mundo nesta época</button>
      <p className="atlas-illustration-note">Retratos ilustrativos.</p>
    </article>
  )
}
