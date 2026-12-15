import { lazy, Suspense, useEffect, useId, useRef, useState, type CSSProperties, type Ref } from 'react'
import { useReducedMotion } from 'framer-motion'
import { entityKey, type AtlasIndex, type AtlasKey } from '../content/atlasKnowledge'
import { atlasMaps, type AtlasMapId } from '../content/atlasMaps'
import { mapPreviewImage } from '../content/atlasMapPreviews'
import { MapViewport, type MapControls } from '../pilgrimage/MapViewport'
import type { Camera, Point } from '../pilgrimage/territories'
import { AtlasControlIcon, CloseIcon } from '../ui/icons'
import { artForLocality, atlasScenes, mapArt, overviewPoints, templeMapLandmark as temple } from '../content/atlasMapArtwork'
import '../pilgrimage/pilgrimage.css'
import './atlas-maps.css'

export const hasAtlasPoint = (id: string) => Object.hasOwn(overviewPoints, id)
const placeColors = Object.fromEntries(Object.keys(overviewPoints).map((id, i) => [
  id, `hsl(${Math.round((18 + i * 137.508) % 360)} ${i % 3 === 0 ? 59 : 47}% ${i % 2 === 0 ? 31 : 37}%)`,
]))
const colorStyle = (color: string) => ({ '--atlas-map-accent': color }) as CSSProperties
const TempleViewer = import.meta.env.DEV
  ? lazy(() => import('./ImmersivePrototype').then(({ TempleViewerSheet }) => ({ default: TempleViewerSheet })))
  : null

export function AtlasPlacesMap({ index, selected, mapId, titleRef, onOpen, onMapChange, onRead }: {
  index: AtlasIndex; selected?: string; mapId?: AtlasMapId; titleRef: Ref<HTMLHeadingElement>; onOpen(key: AtlasKey): void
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
  const [activeRoute, setActiveRoute] = useState<string>()
  const [templeOpen, setTempleOpen] = useState(false)
  const map = atlasMaps.find(({ id }) => id === theme)
  const scene = mapId ? atlasScenes[mapId] : undefined
  const localRecord = locality && locality !== 'eden' ? index.get(`place:${locality}`) : undefined
  const isEden = locality === 'eden'
  const localityTitle = isEden ? 'Jardim do Éden' : localRecord?.name
  const aerial = isEden ? mapArt.eden : locality ? artForLocality(locality) : undefined
  const asset = aerial ?? mapArt[scene?.art ?? 'visao-geral']
  const points = isEden ? {} : localRecord ? { [localRecord.id]: [.5, .5] as Point } : scene?.points ?? overviewPoints
  const places = index.records.filter((record) => record.type === 'place' && Object.hasOwn(points, record.id)
    && (!map || (map.places as readonly string[]).includes(record.id)))
  const preview = places.find(({ id }) => id === active)
  const previewArt = preview ? artForLocality(preview.id) : undefined
  const routes = locality ? [] : scene?.routes ?? []
  const overview = !map && !locality
  const showTemple = Boolean(TempleViewer && !locality && (overview || mapId === temple.region))
  const templeActive = showTemple && active === temple.id
  const previewName = templeActive ? temple.name : preview?.name
  const thumbnail = templeActive ? temple.poster : previewArt?.preview.path ?? preview?.image?.thumbnail ?? preview?.image?.path
  const [templeX, templeY] = overview ? temple.overviewPoint : temple.regionPoint
  const camera: Camera = { point: [.5, .5], zoom: 1 }
  const tabs = useRef<HTMLDivElement>(null)

  // Keep the chosen region's card centred in the rail.
  useEffect(() => {
    const rail = tabs.current
    if (!rail) return
    const card = rail.querySelector<HTMLElement>('[aria-pressed="true"]')
    const left = card ? card.offsetLeft - (rail.clientWidth - card.clientWidth) / 2 : 0
    rail.scrollTo({ left, behavior: reduced ? 'auto' : 'smooth' })
  }, [theme, locality, reduced])

  /** From the list: fly the map to the place, then show its preview. */
  function focusPlace(id: string, button: HTMLButtonElement, fromKeyboard: boolean) {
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
    setActive(id)
    requestAnimationFrame(() => {
      popup.current?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'instant' : 'smooth' })
      if (fromKeyboard) popup.current?.focus({ preventScroll: true })
    })
  }

  function closePreview() {
    setActive(undefined)
    trigger.current?.focus({ preventScroll: true })
  }

  async function chooseMap(next?: AtlasMapId) {
    if ((next === mapId && !locality) || moving) return
    setActive(undefined)
    setActiveRoute(undefined)
    const target = overview && next ? atlasScenes[next] : undefined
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
    <div className="atlas-map-frame" data-theme={locality ? 'locality' : theme}
      style={{ '--atlas-map-ratio': asset.width / asset.height } as CSSProperties}>
      <MapViewport key={locality ?? theme} ref={controls} frame={{ id: locality ?? theme, asset, initial: camera, maxZoom: 8 }}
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
      </MapViewport>
      {previewName && <aside ref={popup} key={active} id={popupId} className="atlas-map-popup" tabIndex={-1}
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
          <span>{templeActive ? 'Primeiro Templo · Jerusalém' : preview?.subtype}</span>
          <strong>{previewName}</strong>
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
        <button type="button" aria-label="Aproximar mapa" title="Aproximar" onClick={() => controls.current?.zoom(1.3)}><AtlasControlIcon kind="in" /></button>
        <button type="button" aria-label="Afastar mapa" title="Afastar" onClick={() => controls.current?.zoom(1 / 1.3)}><AtlasControlIcon kind="out" /></button>
        <button type="button" aria-label="Reenquadrar mapa" title="Reenquadrar" onClick={() => void controls.current?.fly(camera, reduced ? 0 : 280)}><AtlasControlIcon kind="center" /></button>
      </div>
    </div>
    <p className="atlas-map-note">{isEden ? 'Cena ilustrativa do relato de Gênesis, sem localização geográfica definida.'
      : locality ? 'Vista aérea ilustrativa.'
      : overview ? 'Toque em um número para ampliar a região. Pontos e recortes aproximados.'
      : 'Toque em um ponto para ver o lugar. Posições e rotas são aproximadas.'}</p>
    {routes.length > 0 && <ul className="atlas-map-routes" aria-label="Rotas bíblicas">
      {routes.map(({ title, reference }) => <li key={title}>
        <button type="button" aria-pressed={activeRoute === title} onClick={() => setActiveRoute(activeRoute === title ? undefined : title)}>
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
