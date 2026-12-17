import { lazy, Suspense, useRef, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import type { AtlasEntry } from '../content/characters'
import { collections, coreCollections } from '../content/atlasKnowledge'
import { getPiece, isOpen, type MuseumPiece } from '../content/museum'
import { atlasMaps } from '../content/atlasMaps'
import { mapPreviewImage } from '../content/atlasMapPreviews'
import { ChevronIcon } from '../ui/icons'
import { MuseumShowcase } from '../museum/MuseumShowcase'
import { BookmarkBookAnim, ColumnsAnim, IconRun, MapAnim, PersonAnim, PinAnim, RoadAnim, ScrollAnim, useIconReplay, WavesAnim } from '../ui/AnimatedIcons'
import { StudyShortcuts } from '../ui/StudyShortcuts'
import { ScreenHeader } from '../ui/Glass'
import { ConnectionsMapBanner } from '../ui/ConnectionsMapBanner'
import { StudyBookshelf } from './StudyBookshelf'
import './studies.css'

const MuseumPieceSheet = lazy(() => import('../atlas/ImmersivePrototype').then(({ MuseumPieceSheet }) => ({ default: MuseumPieceSheet })))

const categoryPreviews = {
  character: '/media/personagens/abraao-256.webp',
  people: '/media/atlas/peoples/egipcios-thumb.webp',
  place: '/media/atlas/maps/jerusalem-360.webp',
  event: '/media/atlas/events/travessia-do-mar-thumb.webp',
}

interface Props {
  /** Open the 3D temple on arrival (the landing page links to /imersivo/templo). */
  openTemple?: boolean
  onAtlas(entry: AtlasEntry): void
  onCollection(): void
  onBiblia(): void
  onStudies(): void
  onContinueJesus(): void
}

function StudyTile({ title, meta, image, icon, onClick, tone, label, position, children }: {
  title: string; meta?: string; image: string; icon?: ReactNode; onClick(): void; tone: string; label?: string; position?: string; children?: ReactNode
}) {
  const reduced = useReducedMotion()
  const button = useRef<HTMLButtonElement>(null)
  const { run, replay } = useIconReplay(button)
  return <div className="study-tile-wrap" data-tone={tone}>
    <motion.button ref={button} type="button" className="study-tile-art" aria-label={label} onClick={onClick}
      onPointerEnter={replay}
      whileTap={reduced ? undefined : { scale: .975 }}
      transition={{ type: 'spring', stiffness: 480, damping: 31 }}>
      <img src={image} alt="" loading="lazy" decoding="async" style={position ? { objectPosition: position } : undefined} />
      {icon && <span className="study-tile-icon" aria-hidden="true"><span className="kit-shape"><IconRun run={run}>{icon}</IconRun></span></span>}
      <span className="study-tile-title">
        <span>{title}</span>
        {meta && <small>{meta}</small>}
      </span>
      <span className="study-tile-go" aria-hidden="true"><ChevronIcon size={13} /></span>
    </motion.button>
    {children}
  </div>
}

const atlasTiles = {
  character: { title: 'Personagens da Bíblia', meta: 'Quem é quem', icon: <PersonAnim /> },
  people: { title: 'Povos e Civilizações', meta: 'Culturas e impérios', icon: <ColumnsAnim /> },
  place: { title: 'Cidades e Regiões', meta: 'Onde aconteceu', icon: <PinAnim /> },
  event: { title: 'Passagens e Relatos', meta: 'Os grandes relatos', icon: <WavesAnim /> },
} as const

function MoreButton({ label, onClick }: { label?: string; onClick(): void }) {
  return <button type="button" aria-label={label} onClick={onClick}>Ver mais <ChevronIcon size={12} /></button>
}
export function GuideScreen({ openTemple = false, onAtlas, onCollection, onBiblia, onStudies, onContinueJesus }: Props) {
  const [piece, setPiece] = useState<MuseumPiece | undefined>(() => {
    const temple = getPiece('templo-de-salomao')
    return openTemple && temple && isOpen(temple) ? temple : undefined
  })
  const mapsCarousel = useRef<HTMLDivElement>(null)
  const moveMaps = (direction: -1 | 1) => mapsCarousel.current?.scrollBy({
    left: direction * mapsCarousel.current.clientWidth * .88,
    behavior: 'smooth',
  })
  return (
    <section className="screen guide-screen pb-[calc(84px+env(safe-area-inset-bottom))]">
      <ScreenHeader eyebrow="Estudos" title="A Grande Bíblia" subtitle="Livros, mapas, personagens e devocionais num só lugar." />
      <StudyBookshelf onLibrary={onBiblia} />
      <div className="study-discovery">
        <section className="study-guide-section study-almanac" aria-labelledby="study-atlas-title">
          <div className="study-section-heading">
            <h2 id="study-atlas-title">Almanaque Bíblico</h2>
            <MoreButton label="Explorar Almanaque completo" onClick={() => onAtlas({ view: 'home' })} />
          </div>
          <div className="study-atlas-categories">
            {coreCollections.map((type) => {
              const tile = type in atlasTiles ? atlasTiles[type as keyof typeof atlasTiles] : undefined
              return <StudyTile key={type} tone={type} title={tile?.title ?? collections[type]} meta={tile?.meta} icon={tile?.icon}
                image={categoryPreviews[type as keyof typeof categoryPreviews]} onClick={() => onAtlas({ view: type })} />
            })}
          </div>
        </section>
        <section className="study-guide-section study-maps-entry" aria-labelledby="study-maps-title">
          <div className="study-section-heading">
            <h2 id="study-maps-title">Mapas bíblicos</h2>
            <MoreButton onClick={() => onAtlas({ map: {} })} />
          </div>
          <div className="study-maps-carousel">
            <button type="button" className="study-carousel-arrow" aria-label="Mapas anteriores" onClick={() => moveMaps(-1)}>‹</button>
            <div className="study-maps-grid" ref={mapsCarousel}>
              {atlasMaps.map((map, index) => <StudyTile key={map.id} title={map.title}
                image={mapPreviewImage(map.id)}
                icon={<MapAnim />} tone={index % 3 === 1 ? 'event' : index % 3 === 2 ? 'place' : 'maps'}
                onClick={() => onAtlas({ map: { id: map.id } })} />)}
            </div>
            <button type="button" className="study-carousel-arrow" aria-label="Próximos mapas" onClick={() => moveMaps(1)}>›</button>
          </div>
        </section>
        <section className="study-guide-section study-visual" aria-labelledby="study-visual-title">
          <div className="study-section-heading">
            <h2 id="study-visual-title">Estudos visuais</h2>
          </div>
          <ConnectionsMapBanner />
        </section>
        <section className="study-guide-section study-devotionals" aria-labelledby="study-devotionals-title">
          <div className="study-section-heading">
            <h2 id="study-devotionals-title">Devocionais</h2>
            <MoreButton onClick={onStudies} />
          </div>
          <div className="study-devotional-grid">
            <StudyTile title="Jesus em Ordem" meta="Os 4 Evangelhos em ordem" icon={<RoadAnim />} image="/media/img/capa-jesus-em-ordem-540.webp" position="50% 46%" tone="jesus" onClick={onContinueJesus} />
            <StudyTile title="Estudos por livro" meta="Romanos, Salmos e Apocalipse" icon={<BookmarkBookAnim />} image="/estudos/capa-estudo-romanos-640.webp" tone="study" onClick={onStudies} />
            <StudyTile title="Profecias Messiânicas" meta="Do Antigo ao Novo" icon={<ScrollAnim />} image="/media/personagens/isaias-500.webp" tone="prophecy" onClick={onStudies} />
          </div>
        </section>
        <MuseumShowcase onOpen={setPiece} />
      </div>
      <StudyShortcuts onCollection={onCollection} onBiblia={onBiblia} onStudies={onStudies} guide />
      {piece && <Suspense fallback={null}><MuseumPieceSheet key={piece.id} piece={piece} open onClose={() => setPiece(undefined)} /></Suspense>}
    </section>
  )
}
