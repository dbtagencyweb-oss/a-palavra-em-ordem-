import { useState, type CSSProperties, type Ref } from 'react'
import { trilha } from '../content'
import { characterEras, getCharacter, testaments, type CharacterTestament } from '../content/characters'
import { collections, coreCollections, entityKey, type AtlasIndex, type AtlasKey, type AtlasMapTarget, type AtlasRecord, type AtlasRelation, type AtlasType, type AtlasWorld } from '../content/atlasKnowledge'
import { parsePassage } from '../content/readingLink'
import { isDayUnlocked } from '../game/progress'
import { useProgress } from '../store/ProgressContext'
import { ScriptureButton } from './CharacterInfographics'
import { Portrait } from './Portrait'
import { AtlasControlIcon } from '../ui/icons'
import { artForLocality } from '../content/atlasMapArtwork'
import './knowledge.css'
import { GlassSelect } from '../ui/Glass'
import { AtlasSearch } from './AtlasSearch'
import { ProfileSection } from './ProfileSection'
import { BookmarkBookAnim, BookOpenAnim, ColumnsAnim, GroupAnim, MapAnim, PersonAnim, PinAnim, RoadAnim, ScrollAnim, SparkleAnim, TimelineAnim } from '../ui/AnimatedIcons'

/** An icon for a section whose title comes from the content, picked by what the title talks about. */
function sectionIcon(title: string) {
  const t = title.toLowerCase()
  if (/narrativa|relato|aconteceu|episódio|rolo|manuscrito/.test(t)) return <BookOpenAnim />
  if (/localiza|territ|terra|lugar|percurso|origem|harã|canaã/.test(t)) return <PinAnim />
  if (/cultura|crença|santuário|propiciatório|arca|templo/.test(t)) return <ColumnsAnim />
  if (/data|quando|celebra/.test(t)) return <TimelineAnim />
  return <SparkleAnim />
}

const typeIcons: Partial<Record<AtlasType, JSX.Element>> = {
  character: <PersonAnim />, people: <GroupAnim />, place: <PinAnim />, event: <TimelineAnim />,
}

type OpenEntity = (key: AtlasKey) => void
type RelatedEntry = { record: AtlasRecord; label?: string; relation?: AtlasRelation }
type View = 'list' | 'gallery' | 'timeline'
export type BrowseFilters = { query: string; era: string; testament: CharacterTestament | ''; subtype: string; view: View }
export const initialFilters: BrowseFilters = { query: '', era: '', testament: '', subtype: '', view: 'list' }


const collectionCards: Partial<Record<AtlasType, { image: string; description: string }>> = {
  character: { image: '/media/personagens/abraao-500.webp', description: 'Histórias, passagens e conexões' },
  people: { image: '/media/atlas/peoples/egipcios.webp', description: 'Os povos na história bíblica' },
  place: { image: '/media/atlas/places/jerusalem.webp', description: 'Lugares ligados às Escrituras' },
  event: { image: '/media/atlas/events/travessia-do-mar.webp', description: 'Episódios em seu contexto' },
}

const portraitTints: Record<string, number> = {
  assirios: 1, egipcios: 0, cananeus: 2, israelitas: 3, babilonios: 4, romanos: 6,
}

const collectionIcons: Record<AtlasType, string> = {
  character: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
  people: 'M14 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM4 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M17 4a3 3 0 0 1 0 6m3 4a4 4 0 0 1 2 4v2',
  place: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 0 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  event: 'M4 12h16M6 8v8m6-10v12m6-10v8',
  empire: 'm3 7 5 4 4-6 4 6 5-4-2 12H5Z',
  artifact: 'm12 3 8 5v8l-8 5-8-5V8l8-5Zm0 9 8-4m-8 4L4 8m8 4v9',
  building: 'm3 9 9-5 9 5H3Zm2 11h14M7 9v11m5-11v11m5-11v11',
  custom: 'M5 4h14v4l-5 5v6m-4 0v-6L5 8V4Zm3 16h8',
  tribe: 'm12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Zm0 5v7m-3-4h6',
  journey: 'M6 6a2 2 0 1 0-4 0 2 2 0 0 0 4 0Zm16 12a2 2 0 1 0-4 0 2 2 0 0 0 4 0ZM6 6h10a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h10',
  miracle: 'm12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z',
  parable: 'M4 5h16v11H9l-5 4V5Zm4 4h8m-8 3h5',
  archaeology: 'm12 5 7 7-5 5-7-7Zm-3 9-5 6m13-10 2-3m-5-3 2-2',
  glossary: 'M12 6c-2-2-6-2-9-1v14c3-1 7-1 9 1 2-2 6-2 9-1V5c-3-1-7-1-9 1v14',
}

function CollectionIcon({ type }: { type: AtlasType }) {
  return <span className="atlas-collection-icon" aria-hidden="true">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={collectionIcons[type]} /></svg>
  </span>
}

function atlasImage(record: AtlasRecord) {
  const aerial = record.type === 'place' ? artForLocality(record.id) : undefined
  if (!aerial) return record.image
  const main = aerial.variants.at(-1) ?? aerial.preview
  return { ...main, thumbnail: aerial.preview.path, alt: `Ilustração aérea de ${record.name}` }
}

function AtlasImage({ record, detail = false }: { record: AtlasRecord; detail?: boolean }) {
  const [failed, setFailed] = useState<string>()
  const character = record.type === 'character' && getCharacter(record.id)
  const tint = portraitTints[record.id] ?? Array.from(record.id).reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) % 7, 0)
  if (character) return <span className="atlas-record-art" data-tint={tint}>
    <Portrait character={character} sizes="(min-width: 750px) 160px, 42vw" />
  </span>
  const image = atlasImage(record)
  const source = image && (detail ? image.path : image.thumbnail ?? image.path)
  if (!image || failed === image.path) {
    // Without a picture, lists keep a thumbnail: a tinted tile with the collection's icon.
    if (detail && record.status === 'publicado') return null
    return <span className="atlas-entity-image atlas-record-art" data-tint={tint} data-type={record.type} data-empty="">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={collectionIcons[record.type]} /></svg>
    </span>
  }
  return <span className="atlas-entity-image atlas-record-art" data-tint={tint} data-type={record.type} style={{ aspectRatio: image.width / image.height }}>
    <img src={source} alt={image.alt} width={image.width}
      height={image.height} loading="lazy" decoding="async" onError={() => setFailed(image.path)} />
  </span>
}

export function EntityList({ entries, onOpen, view = 'list' }: { entries: RelatedEntry[]; onOpen: OpenEntity; view?: View }) {
  return <ul className={`atlas-entity-list atlas-entity-${view}`}>
    {entries.map(({ record, label, relation }, order) => <li key={relation?.id ?? entityKey(record)} style={{ '--i': Math.min(order, 12) } as CSSProperties}>
      <button type="button" onClick={() => onOpen(entityKey(record))}>
        <AtlasImage record={record} />
        <span className="atlas-entity-copy">
          <small>{label ?? (view === 'timeline' ? record.date?.label : undefined) ?? record.subtype}</small>
          <strong>{record.name}</strong>
          {view !== 'gallery' && <span>{relation?.note ?? record.summary}</span>}
          {relation?.reference && <small>{relation.reference}{relation.evidence ? ` · ${relation.evidence}` : ''}</small>}
        </span>
        <span className="atlas-entity-arrow" aria-hidden="true">›</span>
      </button>
    </li>)}
  </ul>
}

export function AtlasBrowser({ index, category, filters, onFilters, onOpen, onCollection, onWorld, onPlacesMap, titleRef }: {
  index: AtlasIndex; category?: AtlasType; filters: BrowseFilters; onFilters(filters: BrowseFilters): void
  onOpen: OpenEntity; onCollection(type: AtlasType): void; onWorld(world: AtlasWorld): void; onPlacesMap?: () => void; titleRef: Ref<HTMLHeadingElement>
}) {
  const { query, era, testament, subtype, view } = filters
  const lookup = index.search(query, { type: category, era, testament })
  const records = lookup.direct.filter((record) => !subtype || record.subtype === subtype)
  if (view === 'timeline') records.sort((a, b) => (a.date?.order ?? Infinity) - (b.date?.order ?? Infinity))
  const subtypes = [...new Set(index.records.filter(({ type }) => type === category).map((record) => record.subtype))]
  const active = index.types.filter((type) => (coreCollections as readonly AtlasType[]).includes(type)
    || index.records.some((record) => record.type === type && record.status === 'publicado'))
  const demos = index.types.filter((type) => !active.includes(type))
  const filtering = Boolean(query.trim() || era || testament || category)
  const buttons = (types: AtlasType[], illustrated = false) => types.map((type) => {
    const card = illustrated ? collectionCards[type] : undefined
    return <button className={`atlas-collection-chip${card ? ' atlas-collection-card' : ''}`} key={type}
      type="button" data-category={type} aria-label={collections[type]} onClick={() => onCollection(type)}>
      {card && <img className="atlas-collection-art" src={card.image} alt="" loading="lazy" decoding="async" />}
      <CollectionIcon type={type} />
      <span className="atlas-collection-label">
        <strong>{collections[type]}</strong>
        {card && <small>{card.description}</small>}
      </span>
      <span className="atlas-collection-arrow" aria-hidden="true">›</span>
    </button>
  })
  return <div className="atlas-content atlas-browser">
    <header className={category ? 'atlas-browser-heading' : 'atlas-browser-hero'}>
      <h1 ref={titleRef} tabIndex={-1}>{category ? collections[category] : 'Atlas Bíblico'}</h1>
      {!category && <p className="atlas-browser-intro">Explore as conexões entre personagens, lugares e acontecimentos das Escrituras.</p>}
      {onPlacesMap && <button type="button" className="atlas-map-link" onClick={onPlacesMap}>
        <AtlasControlIcon kind="map" /> Mapa de lugares bíblicos <span aria-hidden="true">›</span>
      </button>}
    </header>
    <div className="atlas-filters atlas-knowledge-filters">
      <AtlasSearch label={`Busca ${category ? 'na coleção' : 'global'}`} value={query}
        placeholder={category ? `Buscar em ${collections[category].toLowerCase()}` : 'Ex. Babilônia ou Gênesis 12:5'} onChange={(next) => onFilters({ ...filters, query: next })} />
      <div className={category && subtypes.length < 2 ? 'atlas-era-wide' : undefined}><span aria-hidden="true">Era bíblica</span><GlassSelect label="Era bíblica" value={era} onChange={(next) => onFilters({ ...filters, era: next })}
        options={[{ value: '', label: 'Todas as eras' }, ...characterEras.map((name) => ({ value: name, label: name }))]} /></div>
      {subtypes.length > 1 && <div><span aria-hidden="true">Classificação</span><GlassSelect label="Classificação" value={subtype} onChange={(next) => onFilters({ ...filters, subtype: next })}
        options={[{ value: '', label: 'Todas' }, ...subtypes.map((name) => ({ value: name, label: name }))]} /></div>}
      <div className={category ? 'atlas-testament-filter' : undefined}><span aria-hidden="true">Testamento</span><GlassSelect<BrowseFilters['testament']> label="Testamento" value={testament} onChange={(next) => onFilters({ ...filters, testament: next })}
        options={[{ value: '', label: 'Todos' }, { value: 'AT', label: testaments.AT }, { value: 'NT', label: testaments.NT }]} /></div>
      {category && <div className="atlas-view-control" role="group" aria-label="Visualização da coleção">
        {(['list', 'gallery', ...(category === 'event' ? ['timeline'] : [])] as View[]).map((value) => {
          const label = { list: 'Lista', gallery: 'Galeria', timeline: 'Linha do tempo' }[value]
          return <button type="button" key={value} aria-label={label} title={label}
            aria-pressed={view === value} onClick={() => onFilters({ ...filters, view: value })}>
            <AtlasControlIcon kind={value} />
          </button>
        })}
      </div>}
    </div>
    {era && <button type="button" className="atlas-collection-chip justify-self-start" onClick={() => onWorld({ era })}>O mundo nesta época</button>}
    {!category && <nav className="atlas-collection-nav atlas-collection-featured" aria-label="Coleções do Atlas">{buttons(active, true)}</nav>}
    {filtering && <section>
      <div className="atlas-result-head">
        <h2>{category ? 'Registros' : 'Resultados diretos'}</h2>
        <p className="atlas-result-count" role="status"><b key={records.length}>{records.length}</b> {records.length === 1 ? 'resultado' : 'resultados'}</p>
      </div>
      {records.length ? <EntityList entries={records.map((record) => ({ record }))} onOpen={onOpen} view={view} />
        : <p className="atlas-knowledge-empty">Nenhum registro para esses filtros.</p>}
    </section>}
    {filtering && lookup.related.length > 0 && <section>
      <h2>Conteúdos relacionados</h2><EntityList entries={lookup.related.map((record) => ({ record }))} onOpen={onOpen} />
    </section>}
    {!category && demos.length > 0 && <section className="atlas-demos">
      <h2>Prévia de desenvolvimento</h2><nav className="atlas-collection-nav" aria-label="Coleções demonstrativas">{buttons(demos)}</nav>
    </section>}
    {category && <nav className="atlas-collection-nav" aria-label="Outras coleções">{buttons(active.filter((type) => type !== category))}</nav>}
  </div>
}

export function AtlasJourneyLinks({ days, onLesson }: { days: number[]; onLesson(day: number): void }) {
  const { progress, today } = useProgress()
  return <>{days.map((day) => {
    const lesson = trilha.dias[day - 1]
    if (!lesson) return null
    return <div className="atlas-journey" key={day}>
      <span className="atlas-meta">Dia {day} · {lesson.lugar}</span>
      <strong>{lesson.titulo}</strong>
      {isDayUnlocked(progress, day, today) ? <button type="button" className="atlas-action" onClick={() => onLesson(day)}>Abrir lição do Dia {day}</button>
        : <small>Disponível ao avançar na Jornada</small>}
    </div>
  })}</>
}

export function AtlasRelated({ entries, onOpen }: { entries: RelatedEntry[]; onOpen: OpenEntity }) {
  if (!entries.length) return null
  const groups = [...new Set(entries.map(({ record }) => record.type))]
  return <ProfileSection title="Conteúdos relacionados" icon={<GroupAnim />}>
    {groups.map((type) => <div className="atlas-relation-group" key={type}>
      <h3>{collections[type]}</h3>
      <EntityList entries={entries.filter(({ record }) => record.type === type)} onOpen={onOpen} />
    </div>)}
  </ProfileSection>
}

export function AtlasEntityDetail({ record, index, titleRef, onOpen, onRead, onMap, onLesson, onWorld }: {
  record: AtlasRecord; index: AtlasIndex; titleRef: Ref<HTMLHeadingElement>; onOpen: OpenEntity; onRead(reference: string): void
  onMap(map: AtlasMapTarget, name: string): void; onLesson(day: number): void; onWorld(world: AtlasWorld): void
}) {
  const key = entityKey(record)
  const linked = index.related(key)
  const dated = record.type === 'place' ? linked.filter(({ record: item }) => item.date).sort((a, b) => a.record.date!.order - b.record.date!.order) : []
  return <article className="atlas-content atlas-profile atlas-entity-detail">
    <header className="atlas-entity-hero">
      <AtlasImage record={record} detail />
      <div>
        <p className="atlas-meta">{record.subtype}{record.status === 'demonstrativo' ? ' · Demonstração' : ''}</p>
        <h1 ref={titleRef} tabIndex={-1}>{record.name}</h1>
        {record.aliases?.length ? <p className="atlas-meta">Também chamado de {record.aliases.join(', ')}</p> : null}
        <p>{record.summary}</p>
        {atlasImage(record) && <p className="atlas-meta">Imagem ilustrativa</p>}
        {record.date && <p className="atlas-date"><strong>{record.date.label}</strong><small>{record.date.evidence} · {record.date.kind}</small></p>}
        {record.eras.length > 0 && <div className="atlas-era-actions">{record.eras.map((era) => <button type="button" className="atlas-action" key={era} onClick={() => onWorld({ era })}>{era} · O mundo nesta época</button>)}</div>}
      </div>
    </header>
    {record.sections?.map(({ title, text, evidence }) => <ProfileSection key={title} title={title} icon={sectionIcon(title)}>
      {evidence && <p className="atlas-meta">{evidence}</p>}<p>{text}</p>
    </ProfileSection>)}
    {record.map && <ProfileSection title="No mapa da Jornada" icon={<MapAnim />}>
      <p className="atlas-meta">Cenário ilustrativo da região.</p>
      <button type="button" className="atlas-action" onClick={() => onMap(record.map!, record.name)}>Explorar no mapa</button>
    </ProfileSection>}
    {dated.length > 0 && <ProfileSection title="Linha do tempo" icon={<TimelineAnim />}><EntityList entries={dated.map(({ record }) => ({ record }))} onOpen={onOpen} view="timeline" /></ProfileSection>}
    <AtlasRelated entries={linked.filter((item) => !dated.includes(item))} onOpen={onOpen} />
    {record.references.length > 0 && <ProfileSection title="Escrituras" icon={<ScrollAnim />}>
      <div className="atlas-passage-list">{record.references.map(({ reference, title }) => <ScriptureButton key={reference} reference={reference} title={title} onRead={onRead} />)}</div>
    </ProfileSection>}
    {record.days?.length ? <ProfileSection title="Na Jornada" icon={<RoadAnim />}><AtlasJourneyLinks days={record.days} onLesson={onLesson} /></ProfileSection> : null}
    {record.sources?.length ? <ProfileSection title="Fontes e observações" icon={<BookmarkBookAnim />}>
      <ul className="atlas-sources">{record.sources.map(({ title, url }) => <li key={title}>{url?.startsWith('https://')
        ? <a href={url} target="_blank" rel="noreferrer">{title}</a> : title}</li>)}</ul>
    </ProfileSection> : null}
  </article>
}

export function AtlasContextView({ index, records, title, subtitle, titleRef, days, onOpen, onRead, onLesson }: {
  index: AtlasIndex; records: AtlasRecord[]; title: string; subtitle: string; titleRef: Ref<HTMLHeadingElement>
  days?: number[]; onOpen: OpenEntity; onRead(reference: string): void; onLesson(day: number): void
}) {
  const references = new Map<string, { reference: string; title: string }>()
  if (days) for (const record of records) for (const { reference } of record.references) {
    for (const { book } of parsePassage(reference) ?? []) {
      if (!references.has(book.id)) references.set(book.id, { reference, title: book.nome })
    }
  }
  return <div className="atlas-content atlas-profile atlas-context-view">
    <header><h1 ref={titleRef} tabIndex={-1}>{title}</h1><p>{subtitle}</p></header>
    {index.types.map((type) => {
      const entries = records.filter((record) => record.type === type)
      return entries.length ? <ProfileSection key={type} title={collections[type]} icon={typeIcons[type] ?? <SparkleAnim />}>
        <EntityList entries={entries.map((record) => ({ record }))} onOpen={onOpen} />
      </ProfileSection> : null
    })}
    {references.size > 0 && <ProfileSection title="Livros e referências" icon={<BookmarkBookAnim />}>
      <div className="atlas-passage-list">{[...references.values()].map((item) => <ScriptureButton key={item.title} {...item} onRead={onRead} />)}</div>
    </ProfileSection>}
    {days?.length ? <ProfileSection title="Na Jornada" icon={<RoadAnim />}><AtlasJourneyLinks days={days} onLesson={onLesson} /></ProfileSection> : null}
    {!records.length && <p className="atlas-empty">Ainda não há fichas associadas a este contexto.</p>}
  </div>
}
