import { lazy, Suspense, useEffect, useId, useRef, useState, type CSSProperties, type Ref } from 'react'
import { useReducedMotion } from 'framer-motion'
import { entityKey, type AtlasIndex, type AtlasKey } from '../content/atlasKnowledge'
import { atlasMaps, type AtlasMapId } from '../content/atlasMaps'
import { mapPreviewImage } from '../content/atlasMapPreviews'
import { modelsAvailable } from '../content/museum'
import { MapViewport, type MapControls } from '../pilgrimage/MapViewport'
import type { Camera, Point } from '../pilgrimage/territories'
import { AtlasControlIcon, CloseIcon, LayersIcon } from '../ui/icons'
import { artForLocality, atlasScenes, mapArt, overviewPoints, templeMapLandmark as temple } from '../content/atlasMapArtwork'
import { placeRank, reliefCredit, tourSteps, worldPoints, worldRoutes, type TourStep, type WorldStop } from '../content/atlasWorld'
import { soundManager } from '../sound/useSound'
import { WorldMap, type WorldControls, type WorldPin } from './world/WorldMap'
import { supportsWorldMap } from './world/worldRenderer'
import { WorldTour } from './world/WorldTour'
import '../pilgrimage/pilgrimage.css'
import './atlas-maps.css'

export const hasAtlasPoint = (id: string) => Object.hasOwn(overviewPoints, id)
const placeColors = Object.fromEntries(Object.keys(overviewPoints).map((id, i) => [
  id, `hsl(${Math.round((18 + i * 137.508) % 360)} ${i % 3 === 0 ? 59 : 47}% ${i % 2 === 0 ? 31 : 37}%)`,
]))
/** Regions and waters: their name matters more than an exact spot. */
const areas = new Set(['canaa', 'egito', 'galileia', 'moabe', 'chipre', 'sinai'])
const layerNames = { relief: 'Relevo em perspectiva', names: 'Nomes', places: 'Lugares', routes: 'Caminhos', images: 'Imagens dos lugares' } as const
type Layer = keyof typeof layerNames
/** Close enough to see where it came from and where it goes next. */
function tourZoom(steps: readonly TourStep[], at: number) {
  const gaps = [steps[at - 1], steps[at + 1]].flatMap((next) => next ? Math.hypot(next.point[0] - steps[at].point[0], next.point[1] - steps[at].point[1]) : [])
  const near = Math.min(...gaps.filter((gap) => gap > 0), .1)
  return Math.max(4, Math.min(14, .2 / near))
}
const colorStyle = (color: string) => ({ '--atlas-map-accent': color }) as CSSProperties
const TempleViewer = modelsAvailable
  ? lazy(() => import('./ImmersivePrototype').then(({ TempleViewerSheet }) => ({ default: TempleViewerSheet })))
  : null

export type PausedTour = { at: number; route?: string }

export function AtlasPlacesMap({ index, selected, mapId, tour: paused, titleRef, onOpen, onMapChange, onRead, onTourPause }: {
  index: AtlasIndex; selected?: string; mapId?: AtlasMapId; titleRef: Ref<HTMLHeadingElement>; onOpen(key: AtlasKey): void
  /** Where the guided tour was when the person left to read something; it goes on from there. */
  tour?: PausedTour
  onTourPause(tour?: PausedTour): void
  onMapChange(mapId?: AtlasMapId): void
  onRead(reference: string): void
}) {
  const theme = mapId ?? 'overview'
  const controls = useRef<MapControls>(null)
  const reduced = Boolean(useReducedMotion())
  const popupId = useId()
  const popup = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement>()
  const [active, setActive] = useState(selected)
  const [highlight, setHighlight] = useState<AtlasMapId>()
  const [moving, setMoving] = useState(false)
  const [locality, setLocality] = useState<string>()
  const [activeRoute, setActiveRoute] = useState(paused?.route)
  const [templeOpen, setTempleOpen] = useState(false)
  // One relief map for every region. The painted region maps are only the fallback without WebGL.
  const worldMap = useRef<WorldControls>(null)
  const [worldFailed, setWorldFailed] = useState(false)
  const [expanded, setExpanded] = useState(Boolean(paused))
  const [layers, setLayers] = useState<Record<Layer, boolean>>({ relief: true, names: true, places: true, routes: true, images: false })
  const [layersOpen, setLayersOpen] = useState(false)
  const [tour, setTour] = useState<{ steps: TourStep[]; at: number } | undefined>(() => {
    if (!paused || !mapId || !supportsWorldMap()) return
    const steps = tourSteps(index, mapId, worldRoutes.filter(({ map: region, title }) => region === mapId && (!paused.route || paused.route === title)))
    return steps[paused.at] && { steps, at: paused.at }
  })
  const [stop, setStop] = useState<WorldStop>()
  const living = !worldFailed && !locality && supportsWorldMap()
  const map = atlasMaps.find(({ id }) => id === theme)
  const scene = mapId ? atlasScenes[mapId] : undefined
  const localRecord = locality && locality !== 'eden' ? index.get(`place:${locality}`) : undefined
  const isEden = locality === 'eden'
  const localityTitle = isEden ? 'Jardim do Éden' : localRecord?.name
  const aerial = isEden ? mapArt.eden : locality ? artForLocality(locality) : undefined
  const asset = aerial ?? mapArt[scene?.art ?? 'visao-geral']
  const points = living ? worldPoints : isEden ? {} : localRecord ? { [localRecord.id]: [.5, .5] as Point } : scene?.points ?? overviewPoints
  const places = index.records.filter((record) => record.type === 'place' && Object.hasOwn(points, record.id)
    && (!map || (map.places as readonly string[]).includes(record.id)))
  const preview = places.find(({ id }) => id === active)
  const previewArt = preview ? artForLocality(preview.id) : undefined
  const journeys = living && mapId ? worldRoutes.filter((route) => route.map === mapId) : []
  const routes: { title: string; reference: string; stops: string[] }[] = locality ? [] : living ? journeys.map(({ title, reference }) => ({ title, reference, stops: [] })) : scene?.routes ?? []
  const shownJourneys = journeys.filter(({ title }) => !activeRoute || activeRoute === title)
  const overview = !map && !locality
  const showTemple = Boolean(TempleViewer && !locality && (overview || mapId === temple.region))
  const templeActive = showTemple && active === temple.id
  const previewName = stop?.name ?? (templeActive ? temple.name : preview?.name)
  const thumbnail = stop ? undefined : templeActive ? temple.poster : previewArt?.preview.path ?? preview?.image?.thumbnail ?? preview?.image?.path
  const [templeX, templeY] = overview ? temple.overviewPoint : temple.regionPoint
  const camera: Camera = { point: [.5, .5], zoom: 1 }
  const tabs = useRef<HTMLDivElement>(null)
  const chips = useRef<HTMLDivElement>(null)

  // Keep the chosen region centred in both rails.
  useEffect(() => {
    for (const rail of [tabs.current, chips.current]) {
      const card = rail?.querySelector<HTMLElement>('[aria-pressed="true"]')
      rail?.scrollTo({ left: card ? card.offsetLeft - (rail.clientWidth - card.clientWidth) / 2 : 0, behavior: reduced ? 'auto' : 'smooth' })
    }
  }, [theme, locality, reduced, expanded, tour === undefined])

  const regionPoints = (id: AtlasMapId): Point[] => [...atlasMaps.find((item) => item.id === id)!.places.map((place) => worldPoints[place]),
    ...worldRoutes.filter((route) => route.map === id).flatMap(({ path }) => path)]
  // The same map travels to the chosen region.
  const region = useRef(mapId)
  useEffect(() => {
    if (region.current === mapId) return
    region.current = mapId
    void (mapId ? worldMap.current?.frame(regionPoints(mapId), 1500) : worldMap.current?.fly({ point: [.6, .55], zoom: 1 }, 1300))
  }, [mapId])
  const [start] = useState(() => selected && worldPoints[selected] ? { point: worldPoints[selected], zoom: 9 } : mapId ? { points: regionPoints(mapId) } : null)
  useEffect(() => { if (!living) { setExpanded(false); setTour(undefined); setLayersOpen(false) } }, [living])

  const availableTour = living && mapId && !tour ? tourSteps(index, mapId, shownJourneys) : []
  const tourName = activeRoute ?? map?.title ?? ''
  function startTour(at = 0) {
    if (!availableTour.length) return
    setActive(undefined)
    setStop(undefined)
    setLayersOpen(false)
    setExpanded(true)
    setTour({ steps: availableTour, at })
  }
  function endTour() {
    setTour(undefined)
    if (paused) onTourPause()
    const path = shownJourneys.flatMap((route) => route.path)
    if (mapId) void worldMap.current?.frame(path.length ? path : regionPoints(mapId), 1100)
  }
  // The map travels with each stop, keeping it clear of the card.
  useEffect(() => {
    if (!tour) return
    const step = tour.steps[tour.at]
    const wide = window.innerWidth >= 760
    void worldMap.current?.visit(step.point, tourZoom(tour.steps, tour.at), 1700, wide ? [.5 + 200 / window.innerWidth, .52] : [.44, .33])
    if (tour.at !== paused?.at) soundManager.play(tour.at && step.walk !== undefined ? 'footstep_sand' : 'slot_place')
  }, [tour])

  const touring = new Set(tour?.steps.map(({ place }) => place))
  const pins: WorldPin[] = !living ? [] : [
    ...(tour?.steps.slice(0, tour.at + 1).map((step, i): WorldPin => ({
      id: `tour-${i}`, point: step.point, name: step.title, color: map?.color ?? '#875332', rank: i - 500, badge: i + 1, walk: step.walk,
      image: step.record?.image?.thumbnail ?? step.record?.image?.path, label: `Parada ${i + 1}: ${step.title}`, active: i === tour.at,
    })) ?? []),
    ...index.records.filter(({ type, id }) => type === 'place' && Object.hasOwn(worldPoints, id) && !touring.has(id) && (layers.places || id === active)).map((place): WorldPin => ({
      id: place.id, point: worldPoints[place.id], name: place.name, color: placeColors[place.id] ?? '#875332', region: areas.has(place.id),
      // Places of the chosen region and of its journeys get their names first.
      rank: placeRank(place.id) + (map && !(map.places as readonly string[]).includes(place.id) ? 40 : 0),
      image: layers.images && !tour ? place.image?.thumbnail ?? place.image?.path : undefined,
      label: `Abrir ${place.name} no mapa`, controls: popupId, active: active === place.id && !stop,
    })),
    ...(TempleViewer && !tour && layers.places && !layers.images ? [{ id: temple.id, point: worldPoints.jerusalem, name: temple.name, color: '#875332', rank: 1, raise: 34,
      icon: <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9 12 4l8 5zM4 20h16M6.5 9v11M17.5 9v11M11 20v-6h2v6" /></svg>, label: 'Abrir Templo de Salomão no mapa', controls: popupId, active: templeActive && !stop }] : []),
  ]

  function showStop(next: WorldStop, button: HTMLButtonElement, fromKeyboard: boolean) {
    trigger.current = button
    setActive(undefined)
    setStop(next)
    if (fromKeyboard) requestAnimationFrame(() => popup.current?.focus({ preventScroll: true }))
  }

  function playRoute(title: string) {
    const next = activeRoute === title ? undefined : title
    setActiveRoute(next)
    const path = (next ? journeys.filter((route) => route.title === next) : journeys).flatMap((route) => route.path)
    if (path.length) void worldMap.current?.frame(path, 1100)
  }

  /** From the list: fly the map to the place, then show its preview. */
  function focusPlace(id: string, button: HTMLButtonElement, fromKeyboard: boolean) {
    if (living) {
      const target = worldPoints[id === temple.id ? 'jerusalem' : id]
      if (target) void worldMap.current?.visit(target, areas.has(id) ? 8 : 16, 1400)
      return showPreview(id, button, fromKeyboard)
    }
    const point = id === temple.id ? (overview ? temple.overviewPoint : temple.regionPoint) : points[id]
    const zoom = overview ? 3 : 2.4
    // Frame the place below the centre so the preview card at the top does not cover it.
    if (point && controls.current) void controls.current.fly({ point: [point[0], Math.max(0, point[1] - .2 / zoom)], zoom }, reduced ? 0 : 520)
    showPreview(id, button, fromKeyboard)
  }

  function showLocality(id: string) {
    setActive(undefined)
    setLocality(id)
  }

  function showPreview(id: string, button: HTMLButtonElement, fromKeyboard: boolean) {
    trigger.current = button
    setStop(undefined)
    setActive(id)
    requestAnimationFrame(() => {
      popup.current?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'instant' : 'smooth' })
      if (fromKeyboard) popup.current?.focus({ preventScroll: true })
    })
  }

  function closePreview() {
    setActive(undefined)
    setStop(undefined)
    trigger.current?.focus({ preventScroll: true })
  }

  async function chooseMap(next?: AtlasMapId) {
    if ((next === mapId && !locality) || moving) return
    setActive(undefined)
    setStop(undefined)
    setActiveRoute(undefined)
    const target = !living && overview && next ? atlasScenes[next] : undefined
    setLocality(undefined)
    if (target && controls.current && !reduced) {
      const [left, top, right, bottom] = target.bounds
      setMoving(true)
      setHighlight(next)
      await controls.current.fly({ point: [(left + right) / 2, (top + bottom) / 2],
        zoom: Math.min(8, 1 / (right - left), 1 / (bottom - top)) }, 460)
      setMoving(false)
    }
    setHighlight(undefined)
    onMapChange(next)
  }
  const overlay = <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className="atlas-map-art" aria-hidden="true">
    {overview && atlasMaps.map(({ id, color, number }) => {
      const [left, top, right, bottom] = atlasScenes[id].bounds
      const labelX = number <= 7 ? 65 : 935
      const labelY = 100 + ((number - 1) % 7) * 130
      return <g key={id} className="atlas-map-extent" data-highlight={highlight === id} style={colorStyle(color)}>
        <rect x={left * 1000} y={top * 1000} width={(right - left) * 1000} height={(bottom - top) * 1000} rx="3" />
        <path d={`M${labelX} ${labelY}L${(right + left) * 500} ${(top + bottom) * 500}`} />
      </g>
    })}
    {routes.filter(({ title }) => !activeRoute || activeRoute === title).map(({ title, stops }) => {
      const line = stops.map((id) => points[id].map((value) => value * 1000).join(',')).join(' ')
      return <g key={title}><polyline className="atlas-map-route-outline" points={line} />
        <polyline className="atlas-map-route" points={line} style={colorStyle(map?.color ?? '#a5603e')} /></g>
    })}
  </svg>
  return <div className="atlas-content">
    <h1 ref={titleRef} tabIndex={-1}>Mapa de lugares bíblicos</h1>
    <div className="atlas-map-heading">
      {locality
        ? <button type="button" className="atlas-map-overview" onClick={() => setLocality(undefined)}>Voltar ao mapa</button>
        : <button type="button" className="atlas-map-overview" aria-pressed={!map} onClick={() => void chooseMap()}>Visão geral</button>}
      {localityTitle ? <strong aria-live="polite">{localityTitle}</strong> : map && <span style={colorStyle(map.color)}><b>{map.number}</b> {map.title}</span>}
    </div>
    <div className="atlas-map-frame" data-theme={locality ? 'locality' : theme} data-world={living || undefined} data-expanded={expanded || undefined} data-touring={tour ? true : undefined}
      onKeyDown={(event) => {
        if (!expanded || event.key !== 'Escape') return
        event.stopPropagation()
        // One step at a time: the menu, the card or the tour first, then the full screen.
        if (layersOpen) setLayersOpen(false)
        else if (tour) endTour()
        else if (previewName) closePreview()
        else setExpanded(false)
      }}
      style={{ '--atlas-map-ratio': asset.width / asset.height } as CSSProperties}>
      {living ? <WorldMap ref={worldMap} pins={pins} routes={layers.routes || tour ? shownJourneys : []} routeColor={map?.color ?? '#a5603e'} relief={layers.relief} names={layers.names} reduced={reduced}
        walkTo={tour?.steps[tour.at].walk}
        expanded={expanded} start={start} activeStop={stop?.key} onFailed={() => setWorldFailed(true)} onStop={showStop}
        onPin={(id, button, keyboard) => tour && id.startsWith('tour-') ? setTour({ ...tour, at: Number(id.slice(5)) }) : showPreview(id, button, keyboard)} />
      : <MapViewport key={locality ?? theme} ref={controls} frame={{ id: locality ?? theme, asset, initial: camera, maxZoom: 8 }}
        incoming={null} busy={moving} reduced={reduced} onIncomingShown={() => {}} discoveries={null} overlay={overlay}>
        {places.map((place) => {
          const [left, top] = points[place.id]
          return <button type="button" key={place.id} className="atlas-map-pin" aria-label={`Abrir ${place.name} no mapa`}
            aria-current={active === place.id ? 'location' : undefined} aria-expanded={active === place.id}
            aria-controls={active === place.id ? popupId : undefined} title={place.name}
            onClick={(event) => showPreview(place.id, event.currentTarget, event.detail === 0)}
            style={{ ...colorStyle(placeColors[place.id]), left: `${left * 100}%`, top: `${top * 100}%` }}>
            <span aria-hidden="true" />
          </button>
        })}
        {showTemple && <button type="button" className="atlas-map-pin atlas-map-temple-pin"
          aria-label="Abrir Templo de Salomão no mapa" aria-expanded={templeActive}
          aria-controls={templeActive ? popupId : undefined}
          style={{ left: `${templeX * 100}%`, top: `${templeY * 100}%` }}
          onClick={(event) => showPreview(temple.id, event.currentTarget, event.detail === 0)}>
          <AtlasControlIcon kind="expand" size={14} />
        </button>}
        {overview && atlasMaps.map(({ id, color, number, title }) => <button key={id} type="button"
          className="atlas-map-region-pin" aria-label={`Ampliar região ${number}: ${title}`}
          onPointerEnter={() => setHighlight(id)} onPointerLeave={() => setHighlight(undefined)}
          onFocus={() => setHighlight(id)} onBlur={() => setHighlight(undefined)}
          disabled={moving} onClick={() => void chooseMap(id)}
          style={{ ...colorStyle(color), left: `${number <= 7 ? 6.5 : 93.5}%`, top: `${10 + ((number - 1) % 7) * 13}%` }}>{number}</button>)}
      </MapViewport>}
      {previewName && !tour && <aside ref={popup} key={stop?.key ?? active} id={popupId} className="atlas-map-popup" tabIndex={-1}
        style={colorStyle(preview ? placeColors[preview.id] : '#875332')}
        aria-label={`Prévia de ${previewName}`}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          closePreview()
        }}>
        <div className="atlas-map-popup-art" aria-hidden="true">
          <AtlasControlIcon kind="map" size={23} />
          {thumbnail && <img src={thumbnail} alt=""
            loading="lazy" decoding="async" onError={(event) => { event.currentTarget.hidden = true }} />}
        </div>
        <div className="atlas-map-popup-copy">
          <span>{stop ? 'Parada da jornada' : templeActive ? 'Primeiro Templo · Jerusalém' : preview?.subtype}</span>
          <strong>{previewName}</strong>
          {stop?.reference && <button type="button" aria-label={`Ler ${stop.reference}`} onClick={() => onRead(stop.reference!)}>{stop.reference} <span aria-hidden="true">›</span></button>}
          {stop && availableTour.some(({ title }) => title === previewName) && <button type="button" onClick={() => startTour(availableTour.findIndex(({ title }) => title === previewName))}>Percorrer daqui <span aria-hidden="true">›</span></button>}
          {templeActive && <button type="button" aria-label="Explorar Templo de Salomão em 3D" onClick={() => setTempleOpen(true)}>
            Explorar em 3D <span aria-hidden="true">›</span>
          </button>}
          {preview && <button type="button" aria-label={`Explorar ${preview.name}`} onClick={() => onOpen(entityKey(preview))}>
            Explorar <span aria-hidden="true">›</span>
          </button>}
          {preview && previewArt && !locality && <button type="button" className="atlas-map-aerial-link"
            onClick={() => showLocality(preview.id)}>Vista aérea</button>}
        </div>
        <button type="button" className="atlas-map-popup-close" aria-label="Fechar prévia do lugar" onClick={closePreview}>
          <CloseIcon size={17} />
        </button>
      </aside>}
      <div className="atlas-map-tools" role="group" aria-label="Controles do mapa">
        {living && <button type="button" aria-expanded={layersOpen} aria-label="Camadas do mapa" title="Camadas" onClick={() => setLayersOpen(!layersOpen)}><LayersIcon size={20} /></button>}
        <button type="button" aria-label="Aproximar mapa" title="Aproximar" onClick={() => living ? worldMap.current?.zoom(1.6) : controls.current?.zoom(1.3)}><AtlasControlIcon kind="in" /></button>
        <button type="button" aria-label="Afastar mapa" title="Afastar" onClick={() => living ? worldMap.current?.zoom(1 / 1.6) : controls.current?.zoom(1 / 1.3)}><AtlasControlIcon kind="out" /></button>
        <button type="button" aria-label="Reenquadrar mapa" title="Reenquadrar" onClick={() => void (living ? mapId ? worldMap.current?.frame(regionPoints(mapId)) : worldMap.current?.fly({ point: [.6, .55], zoom: 1 }) : controls.current?.fly(camera, reduced ? 0 : 280))}><AtlasControlIcon kind="center" /></button>
        {living && !expanded && <button type="button" aria-label="Abrir mapa em tela inteira" title="Tela inteira" onClick={() => setExpanded(true)}><AtlasControlIcon kind="expand" /></button>}
      </div>
      {living && layersOpen && <div className="world-layers" role="group" aria-label="O que aparece no mapa">
        {(Object.keys(layerNames) as Layer[]).map((layer) => <button key={layer} type="button" role="switch" aria-checked={layers[layer]}
          onClick={() => setLayers({ ...layers, [layer]: !layers[layer] })}>{layerNames[layer]}<i aria-hidden="true" /></button>)}
      </div>}
      {expanded && !tour && <button type="button" className="world-close" aria-label="Sair da tela inteira" autoFocus onClick={() => setExpanded(false)}><AtlasControlIcon kind="collapse" size={21} /></button>}
      {living && !tour && <div className="world-dock">
        {availableTour.length > 1 && <button type="button" className="world-start" onClick={() => startTour()}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2Z" /></svg>
          {shownJourneys.length ? 'Percorrer a jornada' : 'Visitar os lugares'}<small>{availableTour.length} paradas</small>
        </button>}
        <div ref={chips} className="world-chips" role="group" aria-label="Regiões no mapa">
          <button type="button" aria-pressed={!map} onClick={() => void chooseMap()}>Mapa inteiro</button>
          {atlasMaps.map(({ id, title, number, color }) => <button key={id} type="button" style={colorStyle(color)} aria-pressed={mapId === id} onClick={() => void chooseMap(id)}><b aria-hidden="true">{number}</b>{title}</button>)}
        </div>
      </div>}
      {tour && <WorldTour title={tourName} steps={tour.steps} at={tour.at} onGo={(at) => setTour({ ...tour, at })} onClose={endTour}
        onRead={(reference) => { onTourPause({ at: tour.at, route: activeRoute }); onRead(reference) }} onOpen={(key) => { onTourPause({ at: tour.at, route: activeRoute }); onOpen(key) }} />}
    </div>
    <p className="atlas-map-note">{isEden ? 'Cena ilustrativa do relato de Gênesis, sem localização geográfica definida.'
      : locality ? 'Vista aérea ilustrativa.'
      : living ? `${routes.length ? 'Trajetos tradicionais: a localização de alguns pontos é debatida. Toque em uma parada para ler a passagem.'
        : 'Arraste, aproxime com dois dedos e toque em um lugar. Posições aproximadas.'} ${reliefCredit}.`
      : overview ? 'Toque em um número para ampliar a região. Pontos e recortes aproximados.'
      : 'Toque em um ponto para ver o lugar. Posições e rotas são aproximadas.'}</p>
    {routes.length > 0 && <ul className="atlas-map-routes" aria-label="Rotas bíblicas">
      {routes.map(({ title, reference }) => <li key={title}>
        <button type="button" aria-pressed={activeRoute === title} onClick={() => living ? playRoute(title) : setActiveRoute(activeRoute === title ? undefined : title)}>
          <span aria-hidden="true" /> {title}
        </button>
        <button type="button" onClick={() => onRead(reference)}>{reference} <span aria-hidden="true">›</span></button>
      </li>)}
    </ul>}
    {!locality && mapId === 'mundo-antigo' && <button type="button" className="atlas-map-overview"
      onClick={() => showLocality('eden')}>Ver ilustração do Éden</button>}
    {!locality && <><h2 className="atlas-map-places-title">Regiões</h2><div className="atlas-map-tabs" role="group" aria-label="Mapas bíblicos" ref={tabs}>
      {atlasMaps.map(({ id, number, color, title }) => <button key={id} type="button" style={colorStyle(color)}
        aria-pressed={theme === id} disabled={moving} onClick={() => void chooseMap(id)}
        onPointerEnter={() => setHighlight(id)} onPointerLeave={() => setHighlight(undefined)}>
        <img src={mapPreviewImage(id)} alt="" loading="lazy" decoding="async" />
        <b aria-hidden="true">{number}</b> <span>{title}</span>
      </button>)}
    </div></>}
    <h2 className="atlas-map-places-title">Lugares</h2>
    <ul className="atlas-map-places">
      {showTemple && <li><button type="button" className="atlas-map-place atlas-map-temple-list"
        style={colorStyle('#875332')} aria-expanded={templeActive} aria-controls={templeActive ? popupId : undefined}
        onClick={(event) => focusPlace(temple.id, event.currentTarget, event.detail === 0)}>
        <span className="atlas-map-place-thumb" aria-hidden="true"><img src={temple.poster} alt="" loading="lazy" decoding="async" /></span>
        <span>{temple.name}</span>
      </button></li>}
      {places.map((place) => <li key={place.id}>
        <button type="button" className="atlas-map-place" style={colorStyle(placeColors[place.id])}
          aria-current={active === place.id ? 'location' : undefined} aria-expanded={active === place.id}
          aria-controls={active === place.id ? popupId : undefined}
          onClick={(event) => focusPlace(place.id, event.currentTarget, event.detail === 0)}>
          <PlaceThumb src={artForLocality(place.id)?.preview.path ?? place.image?.thumbnail ?? place.image?.path} />
          <span>{place.name}</span>
        </button>
      </li>)}
    </ul>
    {TempleViewer && templeOpen && <Suspense fallback={null}><TempleViewer open={templeOpen} onClose={() => setTempleOpen(false)} /></Suspense>}
  </div>
}

function PlaceThumb({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false)
  return <span className="atlas-map-place-thumb" aria-hidden="true">
    {src && !failed ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
      : <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20s-6-5.4-6-10.2a6 6 0 0 1 12 0C18 14.6 12 20 12 20z" /><circle cx="12" cy="9.8" r="2" /></svg>}
  </span>
}
