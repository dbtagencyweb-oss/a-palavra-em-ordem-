import { motion, useReducedMotion } from 'framer-motion'
import { getCharacter } from '../content/characters'
import { parsePassage } from '../content/readingLink'
import { JESUS, STUDIES } from '../content/trails'
import { useAccess } from '../access/AccessContext'
import { usePremiumDataset } from '../access/premium'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { imageSmallPath } from '../media/paths'
import { eraOf } from '../ui/eras'
import { JourneyMedal } from '../ui/JourneyMedal'
import { UnlockCountdown } from '../ui/UnlockCountdown'
import { startSeats, useOffer } from '../lp/oferta'
import { BackIcon, CheckIcon, CloseIcon, LockIcon, PlayIcon } from '../ui/icons'
import { OilLamp3D } from '../ui/OilLamp3D'
import { Sheet } from '../ui/Sheet'
import { BibleReader } from '../ui/BibleReader'
import { useAtlasIntegration, type AtlasMapNavigation } from '../atlas/AtlasIntegration'
import { entityKey } from '../content/atlasKnowledge'
import { exploration, layers, loadExplorationLocally, type Discovery, type ExplorationData, type Layer } from './exploration'
import { DayRail } from './DayRail'
import { discoveryThumbnail } from './discoveryArt'
import { imageForWidth, MapImage, prepareImage, saveMapData } from './MapImage'
import { MapViewport, type MapControls, type MapFrame } from './MapViewport'
import { useMapEffects } from './mapEffects'
import { maps, territories, world, type Camera, type Point, type Territory } from './territories'

export type TerritoryStatus = 'done' | 'open' | 'tomorrow' | 'locked'

type View = { kind: 'world' | 'region' | 'locality'; frame: MapFrame }
type Props = {
  current: number
  unlockAt?: number
  openLessonFromPin?: boolean
  focus?: { day: number; hotspot?: string; region?: boolean }
  sceneHost?: HTMLElement | null
  status: TerritoryStatus[]
  onLesson(day: number): void
  onCharacter?(id: string): void
  onStudy?(id: string): void
  onUpgrade?(): void
  atlas?: AtlasMapNavigation
}

const worldFrame = (camera: Camera): MapFrame => ({ id: 'mundo', asset: world, initial: camera })
const centerTerritory = (day: number): Camera => ({ point: territories[day - 1].entrance, zoom: day === 1 ? 1.5 : 1.12 })
const statusLabel = { done: 'Concluído', open: 'Disponível', tomorrow: 'Libera amanhã', locked: 'Bloqueado' }
const lessonLabel = { done: 'Revisar o dia', open: 'Abrir a lição', tomorrow: 'Libera amanhã', locked: 'Siga a trilha em ordem' }
const pause = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

function regionFrame(territory: Territory): MapFrame {
  if (territory.asset) return { id: territory.id, asset: territory.asset, initial: territory.regionalCamera }
  return {
    id: territory.id,
    asset: world,
    area: territory.area,
    initial: { point: territory.focal, zoom: 2.25 },
    minZoom: 2.1,
  }
}

export function PilgrimageMap({ current, unlockAt, openLessonFromPin = false, focus, sceneHost, status, onLesson, onCharacter, onStudy, onUpgrade, atlas }: Props) {
  const reduce = useReducedMotion()
  const offer = useOffer()
  const [showUnlock, setShowUnlock] = useState(false)
  const { podeAcessar, canAdvanceMapToday } = useAccess()
  const premium = podeAcessar('mapa-exploracao')
  const mapContent = usePremiumDataset<ExplorationData>('mapa-exploracao', premium, loadExplorationLocally)
  const atmosphere = useMapEffects()
  const [ping, setPing] = useState(0)
  const [selected, setSelected] = useState(focus?.day ?? current)
  const [view, setView] = useState<View>(() => {
    if (premium && focus?.region) return { kind: 'region', frame: regionFrame(territories[selected - 1]) }
    const camera = centerTerritory(selected)
    const accessible = premium || status[selected - 1] === 'done' || status[selected - 1] === 'open' || Boolean(focus)
    const point = accessible && territories[selected - 1].hotspots.find((spot) => spot.id === focus?.hotspot)?.worldPoint
    return { kind: 'world', frame: worldFrame(point ? { ...camera, point } : camera) }
  })
  const [incoming, setIncoming] = useState<MapFrame | null>(null)
  const [moving, setMoving] = useState(false)
  const [scene, setScene] = useState<{ hotspot: Discovery; day: number; expanded: boolean } | null>(null)
  const [layer, setLayer] = useState<Layer>('acontecimentos')
  const [reading, setReading] = useState(false)
  const [notice, setNotice] = useState('')
  const [folded, setFolded] = useState(false)
  const controls = useRef<MapControls>(null)
  const mapRoot = useRef<HTMLElement>(null)
  const worldReturn = useRef<Camera>(centerTerritory(current))
  const regionReturn = useRef<MapFrame | null>(null)
  const changing = useRef(false)
  /** Which side the next card comes from: 1 after moving forward, -1 after going back. */
  const turn = useRef(1)
  const swiped = useRef(false)
  const mounted = useRef(false)
  const finishFade = useRef<(() => void) | null>(null)
  const lastCurrent = useRef(current)
  const region = territories[selected - 1]
  const state = status[selected - 1]
  const countdownAt = state === 'tomorrow' ? unlockAt : undefined
  const showUnlockDetails = countdownAt !== undefined || (openLessonFromPin && state === 'locked')
  const canOpen = state === 'done' || state === 'open'
  const canExplore = premium || canOpen || focus?.day === selected
  const reduced = !!reduce || !atmosphere

  useEffect(() => {
    if (!showUnlockDetails) setShowUnlock(false)
  }, [showUnlockDetails])

  useEffect(() => {
    if (showUnlock && showUnlockDetails && onUpgrade) return startSeats()
  }, [showUnlock, showUnlockDetails, onUpgrade])

  useLayoutEffect(() => {
    const root = mapRoot.current
    if (!root || view.kind !== 'world' || incoming) return

    let active = true
    const fit = () => { if (active) fitDayLabels(root) }
    const observer = new ResizeObserver(fit)
    observer.observe(root)
    fit()
    void document.fonts.ready.then(fit)
    return () => {
      active = false
      observer.disconnect()
    }
  }, [view.kind, incoming])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      finishFade.current?.()
    }
  }, [])

  useEffect(() => {
    if (lastCurrent.current === current) return
    if (view.kind === 'world' && selected === lastCurrent.current) {
      setSelected(current)
      void controls.current?.fly(centerTerritory(current), reduced ? 0 : 440)
    }
    lastCurrent.current = current
  }, [current, reduced, selected, view.kind])

  useEffect(() => {
    const active = territories[current - 1].asset
    const next = territories[current]?.asset
    const currentFrame = controls.current
    if (!active || !currentFrame) return
    let stop = false
    const timer = window.setTimeout(async () => {
      await prepareImage(active.preview.path)
      if (!stop && next && !saveMapData()) void prepareImage(next.preview.path)
    }, 280)
    return () => { stop = true; window.clearTimeout(timer) }
  }, [current])

  async function transfer(next: View, approach: Camera) {
    const map = controls.current
    if (!map || changing.current) return
    changing.current = true
    setMoving(true)
    setNotice('')
    try {
      const before = map.camera()
      const width = map.width(next.frame)
      if (next.frame.asset !== view.frame.asset) {
        const request = Promise.any([imageForWidth(next.frame.asset, width).path, next.frame.asset.preview.path].map(async (url) => {
          if (!await prepareImage(url)) throw new Error('Arte indisponível')
          return true
        })).catch(() => false)
        const [, ready] = await Promise.all([map.fly(approach, reduced ? 0 : 500), Promise.race([request, pause(1600).then(() => false)])])
        if (!ready) {
          if (!mounted.current) return
          setNotice('Não foi possível carregar o mapa. Tente outra vez.')
          await map.fly(before, reduced ? 0 : 260)
          return
        }
      } else {
        await map.fly(approach, reduced ? 0 : 500)
      }
      if (!mounted.current) return
      if (!reduced) {
        await new Promise<void>((resolve) => {
          const timeout = window.setTimeout(complete, 1500)
          function complete() {
            window.clearTimeout(timeout)
            finishFade.current = null
            resolve()
          }
          finishFade.current = complete
          setIncoming(next.frame)
        })
      }
      if (!mounted.current) return
      setView(next)
      setIncoming(null)
      map.focus()
    } finally {
      changing.current = false
      if (mounted.current) setMoving(false)
    }
  }

  function explore() {
    if (!canExplore || view.kind !== 'world' || changing.current) return
    setLayer('acontecimentos')
    worldReturn.current = controls.current?.camera() ?? centerTerritory(current)
    const frame = regionFrame(region)
    const zoom = Math.max(1.65, frame.minZoom ?? 1, worldReturn.current.zoom * 1.16)
    void transfer({ kind: 'region', frame }, { point: region.focal, zoom })
  }

  function back() {
    if (changing.current || view.kind === 'world') return
    const map = controls.current
    const pose = map?.camera() ?? view.frame.initial
    if (view.kind === 'locality' && regionReturn.current) {
      void transfer({ kind: 'region', frame: regionReturn.current }, { ...pose, zoom: Math.max(view.frame.minZoom ?? 1, pose.zoom / 1.25) })
      return
    }
    const frame = worldFrame(worldReturn.current)
    void transfer({ kind: 'world', frame }, { ...pose, zoom: Math.max(view.frame.minZoom ?? 1, pose.zoom / 1.25) })
  }

  function openHotspot(hotspot: Discovery, day: number, expanded = false) {
    const access = status[day - 1]
    const focused = focus?.day === day && focus.hotspot === hotspot.id
    if ((!premium && !focused && (access !== 'done' && access !== 'open')) || (expanded && !premium) || changing.current) return
    const asset = hotspot.locality && maps[hotspot.locality.asset]
    if (view.kind === 'region' && hotspot.locality && asset) {
      regionReturn.current = { ...view.frame, initial: controls.current?.camera() ?? view.frame.initial }
      void transfer({
        kind: 'locality',
        frame: { id: hotspot.id, asset, initial: hotspot.locality.camera },
      }, { point: hotspot.point, zoom: 1.7 })
    } else {
      setReading(false)
      setScene({ hotspot, day, expanded })
    }
  }

  function centerOn(day: number) {
    if (view.kind !== 'world' || changing.current) return
    turn.current = day < selected ? -1 : 1
    setSelected(day)
    const camera = centerTerritory(day)
    void controls.current?.fly(camera, reduced ? 0 : 440)
  }

  /** Dragging the card sideways turns to the next or the previous day, locked ones included. */
  function turnCard(offset: number, speed: number) {
    if (Math.abs(offset) < 48 && (Math.abs(offset) < 12 || Math.abs(speed) < 420)) return
    const day = selected + (offset < 0 ? 1 : -1)
    if (day >= 1 && day <= territories.length) centerOn(day)
  }

  /** Where am I: back to the world map, centered on today's territory, with a ring from the lamp. */
  function locate() {
    if (changing.current) return
    setPing((count) => count + 1)
    if (view.kind === 'world') return centerOn(current)
    setSelected(current)
    worldReturn.current = centerTerritory(current)
    const pose = controls.current?.camera() ?? view.frame.initial
    void transfer({ kind: 'world', frame: worldFrame(worldReturn.current) }, { ...pose, zoom: Math.max(view.frame.minZoom ?? 1, pose.zoom / 1.25) })
  }

  function locateDiscovery(point: Point) {
    const map = controls.current
    if (!map || changing.current) return
    void map.fly({ point, zoom: map.camera().zoom }, reduced ? 0 : 360)
  }

  const sceneContent = scene?.hotspot
  const art = sceneContent?.scene ? maps[sceneContent.scene] : undefined
  const visibleScene = scene && (!scene.expanded || premium)
  const { index: atlasIndex, launch: launchAtlas } = useAtlasIntegration(!!visibleScene, atlas?.index)
  const atlasRecord = visibleScene && scene && atlasIndex?.forPin(territories[scene.day - 1].id, scene.hotspot.id)
  const exploreWorld = atlas?.onWorld ?? (launchAtlas ? (world: { day: number }) => launchAtlas({ world }) : undefined)
  const chapters = sceneContent ? parsePassage(sceneContent.reference) : null
  const studyId = sceneContent?.study
  const studyTitle = studyId === JESUS.content ? JESUS.titulo : STUDIES.find(({ meta }) => meta.id === studyId)?.meta.titulo
  const sceneCharacters = onCharacter ? (sceneContent?.characters ?? []).flatMap((id) => getCharacter(id) ?? []) : []
  const characterLinks = sceneCharacters.length > 0 && (
    <div className="pilgrimage-scene-characters" aria-label="Personagens deste lugar">
      {sceneCharacters.map((character) => <button type="button" key={character.id} onClick={() => {
        if (sceneHost) setScene(null)
        onCharacter?.(character.id)
      }}>{character.nome} <span aria-hidden="true">›</span></button>)}
    </div>
  )
  const contextualPeople = scene && premium && !scene.expanded ? exploration(territories[scene.day - 1], 'povos', mapContent.data).find(({ point }) =>
    point[0] === scene.hotspot.point[0] && point[1] === scene.hotspot.point[1],
  ) : undefined
  const discoveries = view.kind === 'world' ? territories.flatMap((item) => {
    const access = status[item.n - 1]
    return item.hotspots
      .filter((spot) => spot.scene && (premium || access === 'done' || access === 'open' || (focus?.day === item.n && focus.hotspot === spot.id)))
      .map((spot) => (
        <DiscoveryPin
          key={spot.id}
          spot={spot}
          point={spot.worldPoint}
          busy={moving}
          highlighted={spot.id === focus?.hotspot}
          onLocate={locateDiscovery}
          onOpen={() => openHotspot(spot, item.n)}
        />
      ))
  }) : view.kind === 'region' && canExplore
    ? (premium ? exploration(region, layer, mapContent.data) : region.hotspots.filter((spot) => canOpen || spot.id === focus?.hotspot)).map((spot) => (
      <DiscoveryPin key={spot.id} spot={spot} point={spot.point} busy={moving} highlighted={false}
        onLocate={locateDiscovery} onOpen={() => openHotspot(spot, region.n, !region.hotspots.some(({ id }) => id === spot.id))} />
    )) : []

  return (
    <section ref={mapRoot} className="pilgrimage" aria-label="Peregrinação pela Bíblia" data-testid="pilgrimage-map" data-level={view.kind} data-effects={atmosphere}>
      <MapViewport
        ref={controls}
        frame={view.frame}
        incoming={incoming}
        busy={moving}
        reduced={reduced}
        onIncomingShown={() => finishFade.current?.()}
        discoveries={discoveries}
      >
        {view.kind === 'world' && (
          <>
            <PilgrimageTrail status={status} current={current} reduced={reduced} />
            <motion.div
              className="pilgrimage-lamp-anchor"
              data-testid="pilgrimage-lamp"
              data-label-right={territories[current - 1].entrance[0] < 0.5}
              initial={false}
              animate={position(territories[current - 1].entrance)}
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 65, damping: 16 }}
              aria-hidden="true"
            >
              <span className="pilgrimage-lamp"><OilLamp3D key={current} className="oil-lamp-map w-full" /></span>
              {ping > 0 && !reduce && <span key={ping} className="pilgrimage-lamp-ping" />}
            </motion.div>
            {territories.map((item, index) => {
              const era = eraOf(item.n)
              const pinState = status[index]
              const pinStyle = {
                ...position(item.entrance),
                '--pin-tone': era.mid,
                '--pin-deep': era.deep,
                '--pin-light': era.light,
                '--pin-delay': `${-index * 0.57}s`,
              } as CSSProperties
              return (
                <div key={item.id} className="pilgrimage-pin-anchor" style={pinStyle}>
                  <button
                    type="button"
                    className="pilgrimage-pin"
                    data-state={status[index]}
                    data-current={item.n === current}
                    data-territory={item.id}
                    aria-label={`Dia ${item.n} · ${item.place} · ${item.lesson.titulo} · ${statusLabel[status[index]]}`}
                    aria-pressed={selected === item.n}
                    aria-haspopup={openLessonFromPin && (pinState === 'locked' || pinState === 'tomorrow') ? 'dialog' : undefined}
                    disabled={moving}
                    onClick={() => {
                      turn.current = item.n < selected ? -1 : 1
                      setSelected(item.n)
                      setFolded(false)
                      if (openLessonFromPin) {
                        if (pinState === 'open' || pinState === 'done') onLesson(item.n)
                        else setShowUnlock(true)
                      }
                    }}
                    onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) centerOn(item.n) }}
                  >
                    <span className="pilgrimage-medallion"><JourneyMedal id={item.lesson.simbolo.midia} n={item.n} era={era} /></span>
                    <span className="pilgrimage-pin-status" aria-hidden="true">
                      {status[index] === 'done' ? <CheckIcon size={12} /> : status[index] === 'locked' || status[index] === 'tomorrow' ? <LockIcon size={11} /> : item.n}
                    </span>
                  </button>
                  <span
                    className="pilgrimage-pin-label"
                    data-side={item.entrance[0] < 0.5 ? 'right' : 'left'}
                    data-current={item.n === current}
                    aria-hidden="true"
                  >
                    <small>Dia {item.n} · {item.place}</small>
                    <strong className="font-display">{item.lesson.titulo}</strong>
                  </span>
                </div>
              )
            })}
          </>
        )}
      </MapViewport>

      <div className="pilgrimage-haze" aria-hidden="true" />

      <div className="pilgrimage-top">
        {view.kind === 'world' ? (
          <>
            <div className="pilgrimage-map-label"><span aria-hidden="true">✦</span> Mapa da jornada</div>
            {!folded && (
              <button type="button" className="pilgrimage-explore" onClick={explore} disabled={!canExplore || moving}>Explorar região <span aria-hidden="true">›</span></button>
            )}
          </>
        ) : (
          <button type="button" className="pilgrimage-back" onClick={back} disabled={moving}>
            <BackIcon size={16} /> {view.kind === 'locality' ? 'Voltar à região' : 'Voltar ao mapa'}
          </button>
        )}
        <button
          type="button"
          className="pilgrimage-tool"
          aria-label="Onde estou: voltar ao meu dia no mapa"
          title="Onde estou"
          onClick={locate}
          disabled={moving}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" fill="currentColor" stroke="none" />
          </svg>
        </button>
      </div>
      {view.kind === 'region' && (
        <div className="pilgrimage-layers" role="group" aria-label="O que explorar nesta região">
          {(Object.keys(layers) as Layer[]).map((id) => <button type="button" key={id}
            aria-pressed={(premium ? layer : 'acontecimentos') === id} disabled={moving || (!premium && id !== 'acontecimentos' && !onUpgrade)}
            onClick={() => { if (premium) setLayer(id); else if (id !== 'acontecimentos') onUpgrade?.() }}>
            {!premium && id !== 'acontecimentos' && <LockIcon size={12} />}{layers[id]}
          </button>)}
          {premium && layer !== 'acontecimentos' && mapContent.data === undefined && <span role="status">Carregando pontos…</span>}
          {premium && layer !== 'acontecimentos' && mapContent.data === null && <button type="button" onClick={mapContent.retry}>Tentar carregar novamente</button>}
        </div>
      )}
      <div className="pilgrimage-overlays">
        <div className="pilgrimage-tools">

          <button type="button" className="pilgrimage-tool" aria-label="Aproximar mapa" disabled={moving} onClick={() => controls.current?.zoom(1.26)}>+</button>
          <button type="button" className="pilgrimage-tool" aria-label="Afastar mapa" disabled={moving} onClick={() => controls.current?.zoom(1 / 1.26)}>−</button>
        </div>

        {notice && <p className="pilgrimage-notice" role="status">{notice}</p>}

        <button type="button" className="pilgrimage-tool pilgrimage-fold" aria-expanded={!folded} aria-label={folded ? 'Expandir detalhes do território' : 'Recolher detalhes do território'} onClick={() => setFolded((value) => !value)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={folded ? 'M5 15l7-7 7 7' : 'm5 9 7 7 7-7'} /></svg>
        </button>
        <motion.div className="pilgrimage-hud continue-glow is-floating" data-folded={folded} data-swipe={view.kind === 'world' || undefined}
          drag={view.kind === 'world' && !moving ? 'x' : false} dragDirectionLock dragConstraints={{ left: 0, right: 0 }}
          dragElastic={reduced ? 0 : 0.22} dragMomentum={false}
          onPointerDownCapture={() => { swiped.current = false }}
          onDragStart={() => { swiped.current = true }}
          onDragEnd={(_event, { offset, velocity }) => turnCard(offset.x, velocity.x)}
          // Letting go over a button ends the swipe; it is not a tap on it.
          onClickCapture={(event) => { if (swiped.current) { swiped.current = false; event.preventDefault(); event.stopPropagation() } }}>
          <div className="pilgrimage-hud-head">
            {!folded && (
              <span className="pilgrimage-hud-thumb kit-shape-ring" style={{ backgroundColor: eraOf(region.n).deep }} aria-hidden="true">
                <img key={region.n} src={imageSmallPath(`era-d${region.n}`)} alt="" decoding="async" onError={(event) => { event.currentTarget.hidden = true }} />
              </span>
            )}
            <div className="pilgrimage-hud-copy" aria-live="polite">
              <motion.div key={region.n} initial={reduced ? false : { opacity: 0, x: 22 * turn.current }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.24, ease: 'easeOut' }}>
              <p>Dia {region.n} de 7 <span>·</span>{' '}
                {countdownAt !== undefined ? <UnlockCountdown until={countdownAt} /> : statusLabel[state]}
              </p>
              <h3>{folded ? region.place : region.lesson.titulo}</h3>
              {!folded && (
                <p className="pilgrimage-hud-place">
                  {region.place}
                  {view.kind !== 'world' && region.reference !== region.place && <span> · {region.reference}</span>}
                </p>
              )}
              {!folded && canExplore && exploreWorld && <button type="button" className="pilgrimage-atlas-world relative z-[2]" onClick={() => exploreWorld({ day: region.n })}>O mundo nesta época</button>}
              </motion.div>
            </div>
            <button
              type="button"
              className={`pilgrimage-play ${canOpen ? 'play-shine' : ''}`}
              aria-label={showUnlockDetails ? `Ver quando o dia ${region.n} libera` : lessonLabel[state]}
              title={showUnlockDetails ? 'Ver liberação do dia' : lessonLabel[state]}
              aria-haspopup={showUnlockDetails ? 'dialog' : undefined}
              data-unlock-details={showUnlockDetails || undefined}
              onClick={() => showUnlockDetails ? setShowUnlock(true) : onLesson(region.n)}
              disabled={(!canOpen && !showUnlockDetails) || moving}
            >
              {canOpen ? <PlayIcon size={17} /> : <LockIcon size={17} />}
            </button>
          </div>
          {view.kind === 'world' && !folded && <DayRail selected={selected} current={current} status={status} disabled={moving} reduced={reduced} onSelect={centerOn} />}
        </motion.div>
      </div>

      <Sheet open={showUnlock && showUnlockDetails} onClose={() => setShowUnlock(false)}
        label={`Liberação do dia ${region.n}`} tone="dark" centered
        className="mx-4 max-w-[420px] rounded-card border border-gold/40 p-5 shadow-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl">{countdownAt !== undefined ? `Seu dia ${region.n} está chegando` : `O dia ${region.n} ainda está bloqueado`}</h2>
            {countdownAt !== undefined ? <p className="mt-2 text-sm font-bold"><UnlockCountdown until={countdownAt} /></p> : (
              <p className="mt-2 text-sm text-paper/80">Conclua os dias anteriores para avançar até aqui.</p>
            )}
          </div>
          <button type="button" onClick={() => setShowUnlock(false)} aria-label="Fechar aviso" className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10">
            <CloseIcon size={18} />
          </button>
        </div>
        {onUpgrade && !offer.fechada && !canAdvanceMapToday && (
          <>
            <p className="mb-4 mt-4 text-sm leading-relaxed text-paper/85">
              Com o Acesso Semeador, avance sem esperar a virada do dia e explore o Atlas, os estudos e as narrações disponíveis.
            </p>
            <p className="mb-2 text-xs font-bold text-gold-soft">
              {offer.quaseEsgotada ? 'Vagas quase esgotadas' : 'Vagas limitadas para Semeadores'}
            </p>
            <button type="button" className="btn btn-ember md:mx-auto md:max-w-[290px]" onClick={() => { setShowUnlock(false); onUpgrade() }}>
              Conhecer o Acesso Semeador
            </button>
          </>
        )}
      </Sheet>

      <Sheet
        open={!!visibleScene}
        onClose={() => reading ? setReading(false) : setScene(null)}
        label={reading ? `Leitor da Bíblia: ${sceneContent?.reference}` : sceneContent?.title}
        tone="dark"
        centered
        portalHost={sceneHost}
        className={`pilgrimage-scene-panel${reading ? ' pilgrimage-scene-reader' : art ? '' : ' pilgrimage-scene-text'}`}
        backdropClassName="pilgrimage-scene-backdrop"
      >
        {reading && chapters && sceneContent ? (
          <BibleReader key={sceneContent.reference} book={chapters[0].book} open={!!visibleScene} embedded
            onClose={() => setReading(false)} passage={{ reference: sceneContent.reference, chapters }} closeLabel="Voltar ao ponto do mapa" atlas={atlas} />
        ) : scene && sceneContent && (
          <>
            <div className="pilgrimage-scene-header">
              <div>
                <p>{sceneContent.reference}</p>
                <h3 id="pilgrimage-scene-title" className="font-display">{sceneContent.title}</h3>
              </div>
              <button type="button" onClick={() => setScene(null)} aria-label="Fechar cena" className="pilgrimage-scene-close"><CloseIcon size={18} /></button>
            </div>
            {art && <div className="pilgrimage-scene-frame">
              <div className="pilgrimage-scene" style={{ '--scene-ratio': art.width / art.height } as CSSProperties}>
                <MapImage key={art.preview.path} asset={art} width={420} alt={sceneContent.title} />
              </div>
              {characterLinks}
            </div>}
            <div className="pilgrimage-scene-caption">
              <div className="pilgrimage-scene-summary">
                <p>{sceneContent.description}</p>
                {chapters && <button type="button" onClick={() => setReading(true)}>Ler na Bíblia <span aria-hidden="true">›</span></button>}
              </div>
              {!art && characterLinks}
              {atlasRecord && <button type="button" onClick={() => {
                const key = entityKey(atlasRecord)
                if (atlas) {
                  setScene(null)
                  atlas.onEntity(key)
                } else launchAtlas?.({ entity: key })
              }}>Ver {atlasRecord.name} no Atlas <span aria-hidden="true">›</span></button>}
              {contextualPeople && <button type="button" onClick={() => openHotspot(contextualPeople, scene.day, true)}>{contextualPeople.title} <span aria-hidden="true">›</span></button>}
              {studyId && studyTitle && onStudy && <button type="button" onClick={() => onStudy(studyId)}>
                {studyTitle} <span aria-hidden="true">›</span>
              </button>}
              {sceneContent.lessonLabel && (status[scene.day - 1] === 'open' || status[scene.day - 1] === 'done') && (
                <button type="button" onClick={() => { setScene(null); onLesson(scene.day) }}>{sceneContent.lessonLabel} <span aria-hidden="true">›</span></button>
              )}
            </div>
          </>
        )}
      </Sheet>
    </section>
  )
}

function DiscoveryPin({ spot, point, busy, highlighted, onLocate, onOpen }: {
  spot: Discovery
  point: Point
  busy: boolean
  highlighted: boolean
  onLocate(point: Point): void
  onOpen(): void
}) {
  const thumbnail = discoveryThumbnail(spot)

  return (
    <div className="pilgrimage-pin-anchor pilgrimage-discovery-anchor" style={position(point)}>
      <button
        type="button"
        className="pilgrimage-hotspot"
        data-atlas-focus={highlighted || undefined}
        disabled={busy}
        aria-label={spot.title}
        onClick={onOpen}
        onFocus={(event) => {
          const button = event.currentTarget
          const viewport = button.closest('.pilgrimage-viewport')?.getBoundingClientRect()
          if (!viewport || !button.matches(':focus-visible')) return
          const pin = button.getBoundingClientRect()
          if (pin.top < viewport.top || pin.bottom > viewport.bottom ||
              pin.left < viewport.left || pin.right > viewport.right) onLocate(point)
        }}
      >
        <span className="pilgrimage-hotspot-thumb kit-shape-ring">
          {thumbnail ? <img src={thumbnail} alt="" loading="lazy" decoding="async" width={56} height={56} /> : <span aria-hidden="true">✦</span>}
        </span>
        <span className="pilgrimage-hotspot-label">
          <strong>{spot.title}</strong>
          <small>{spot.reference}</small>
        </span>
      </button>
    </div>
  )
}

function position([left, top]: Point) {
  return { left: `${left * 100}%`, top: `${top * 100}%` }
}

function fitDayLabels(root: HTMLElement) {
  const labels = [...root.querySelectorAll<HTMLElement>('.pilgrimage-pin-label')]
  const range = document.createRange()
  for (const label of labels) label.style.removeProperty('--pin-label-fit')

  const fits = labels.map((label) => {
    const style = getComputedStyle(label)
    const scale = label.getBoundingClientRect().width / label.offsetWidth || 1
    let widest = 0
    for (const line of label.children) {
      range.selectNodeContents(line)
      for (const rect of range.getClientRects()) widest = Math.max(widest, rect.width)
    }
    const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
    const border = label.offsetWidth - label.clientWidth
    return { label, width: Math.ceil(widest / scale + padding + border + 1), height: label.offsetHeight }
  })

  for (const { label, width } of fits) label.style.setProperty('--pin-label-fit', `${width}px`)
  for (const { label, height } of fits) {
    if (label.offsetHeight > height) label.style.removeProperty('--pin-label-fit')
  }
}

function PilgrimageTrail({ status, current, reduced }: { status: TerritoryStatus[]; current: number; reduced: boolean }) {
  return (
    <svg className="pilgrimage-trail" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
      {territories.slice(1).map((item, index) => {
        const walked = status[index] === 'done' && (item.n !== 4 || status[3] === 'done')
        return (
          <g key={item.id}>
            <path d={item.trailFromPrevious} className="pilgrimage-trail-future" vectorEffect="non-scaling-stroke" data-current={item.n === current} />
            {walked && (
              <motion.path
                className="pilgrimage-trail-done"
                d={item.trailFromPrevious}
                vectorEffect="non-scaling-stroke"
                initial={reduced || item.n !== current ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: reduced ? 0 : 0.85 }}
              />
            )}
            {item.crossing && status[3] === 'done' && (
              <path d={item.crossing} data-testid="pilgrimage-red-sea-crossing" className="pilgrimage-trail-crossing" vectorEffect="non-scaling-stroke" />
            )}
          </g>
        )
      })}
    </svg>
  )
}
