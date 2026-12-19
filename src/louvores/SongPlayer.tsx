// The song library's player: a mini player that follows the user across screens and a full player made of
// glass and water. The cover melts into the background, waves and drops move with the real sound of the
// song, and the lyrics take the place of the cover, following the voice line by line.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useAccess } from '../access/AccessContext'
import { songPlayer, useSongPlayer } from '../sound/songPlayer'
import { useReaderAudio } from '../sound/readerAudio'
import { useProgress } from '../store/ProgressContext'
import { BibleReader } from '../ui/BibleReader'
import { BackIcon, BookmarkIcon, CloseIcon, MusicIcon, QueueIcon } from '../ui/icons'
import { Sheet } from '../ui/Sheet'
import { useToast } from '../ui/Toast'
import { canPlay, loadLyrics, type Lyrics } from './access'
import { albumById, formatDuration, genreById, texts, trackById, trackCover, trackPassages, type Track } from './catalog'
import { Cover } from './Cover'
import { isFavorite, toggleFavorite } from './library'
import { HeartPop, PlayPauseIcon, RepeatSpin, ShuffleCross, SkipSlide } from './LiquidIcons'
import { Aura, GooFilter, LiquidWaves, SeekWave, Splash, useBeat, useCoverTint } from './PlayerVisuals'
import { SyncedLyrics, useActiveLine } from './SyncedLyrics'
import './louvores.css'
import './player.css'

type Panel = 'letra' | 'fila' | 'contexto'
type Reading = { reference: string; chapters: ReturnType<typeof trackPassages>[number]['chapters'] }
const WATER = { type: 'spring', stiffness: 260, damping: 28, mass: .9 } as const

/** Lyrics and sound wave of a song, fetched when it is played. */
function useSongSheet(track: Track | undefined) {
  const { podeAcessar } = useAccess()
  const allowed = !!track && canPlay(track, podeAcessar('louvores'))
  const [sheet, setSheet] = useState<{ id: string; lyrics: Lyrics | null }>()
  useEffect(() => {
    if (!track || !allowed) return
    let live = true
    void loadLyrics(track).then((lyrics) => { if (live) setSheet({ id: track.id, lyrics }) })
    return () => { live = false }
  }, [track, allowed])
  const ready = sheet?.id === track?.id ? sheet : undefined
  return { loading: allowed && !ready, lyrics: ready?.lyrics?.linhas.length ? ready.lyrics : null, wave: ready?.lyrics?.onda ?? null }
}

export function SongPlayer({ aboveNav, hidden }: { aboveNav: boolean; hidden?: boolean }) {
  const player = useSongPlayer()
  const reader = useReaderAudio()
  const reduced = !!useReducedMotion()
  const toast = useToast()
  const track = trackById(player.trackId ?? undefined)
  const lastError = useRef(false)
  const song = useSongSheet(track)
  const tint = useCoverTint(track ? trackCover(track) : null)

  useEffect(() => {
    if (player.error && !lastError.current) toast(texts.erro)
    lastError.current = player.error
  }, [player.error, toast])

  // The reader's own mini player (a narration still going) and an open reader take precedence.
  const readerBusy = reader.readersOpen > 0 || (!!reader.narration && !reader.narration.attached)
  const mini = !!track && player.engaged && !hidden && !readerBusy && !player.expanded
  const progress = player.duration ? Math.min(1, player.time / player.duration) : 0

  return <>
    <AnimatePresence>
      {mini && track && (
        <motion.section key="song-mini" aria-label="Louvor tocando" className="now-playing lv-mini" data-above-nav={aboveNav || undefined}
          style={{ '--lv-tint': tint[0] } as CSSProperties}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 34, scaleX: .55, scaleY: .7 }}
          animate={{ opacity: 1, y: 0, scaleX: 1, scaleY: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: 24, scaleX: .7, scaleY: .8 }}
          transition={{ type: 'spring', stiffness: 360, damping: 26 }}>
          <LiquidWaves wave={song.wave} tint={tint} playing={player.playing} className="lv-mini-waves" />
          <button type="button" className="lv-mini-open" aria-label={`Abrir o player: ${track.titulo}`} onClick={() => songPlayer.setExpanded(true)}>
            <Cover cover={trackCover(track)} id={track.id} className="lv-mini-cover" />
            <span className="now-playing-copy">
              <strong>{track.titulo}</strong>
              <small>{player.loading ? 'Carregando…' : albumById(track.album)?.titulo ?? 'Louvores'}</small>
            </span>
          </button>
          <button type="button" data-sound="none" className="now-playing-play lv-ring" style={{ '--lv-part': `${progress * 360}deg` } as CSSProperties}
            aria-label={player.playing ? 'Pausar' : 'Tocar'} onClick={() => songPlayer.toggle()}><PlayPauseIcon playing={player.playing} size={19} /></button>
          <TapIcon className="now-playing-icon" label="Próxima" onTap={() => songPlayer.next()}>{(run) => <SkipSlide run={run} size={18} />}</TapIcon>
          <button type="button" className="now-playing-icon" aria-label="Parar e fechar" onClick={() => songPlayer.stop()}><CloseIcon size={15} /></button>
        </motion.section>
      )}
    </AnimatePresence>
    {track && <FullPlayer track={track} song={song} tint={tint} />}
  </>
}

/** A round button whose icon moves on every tap. */
function TapIcon({ label, onTap, pressed, className = 'lv-icon-btn', children }: {
  label: string; onTap(): void; pressed?: boolean; className?: string; children(run: number): ReactNode
}) {
  const [run, setRun] = useState(0)
  return <button type="button" data-sound="none" className={className} aria-label={label} aria-pressed={pressed} onClick={() => { setRun(run + 1); onTap() }}>{children(run)}</button>
}

const TABS: { id: Panel; label: string; icon: ReactNode }[] = [
  { id: 'letra', label: 'Letra', icon: <MusicIcon size={17} /> },
  { id: 'fila', label: 'A seguir', icon: <QueueIcon size={17} /> },
  { id: 'contexto', label: 'Contexto', icon: <BookmarkIcon size={17} /> },
]

function FullPlayer({ track, song, tint }: { track: Track; song: ReturnType<typeof useSongSheet>; tint: ReturnType<typeof useCoverTint> }) {
  const player = useSongPlayer()
  const reduced = !!useReducedMotion()
  const { progress, update } = useProgress()
  const titleId = useId()
  const [panel, setPanel] = useState<Panel | null>(null)
  const [splash, setSplash] = useState(0)
  const [reading, setReading] = useState<Reading | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const favorite = isFavorite(progress, track.id)
  const passages = trackPassages(track)
  const genre = genreById(track.genero)
  const { lyrics, wave, loading } = song
  const live = player.expanded && player.playing
  const active = useActiveLine(player.expanded ? lyrics : null, live)
  useBeat(root, wave, live)

  const duration = player.duration || track.duracao || 0
  const repeatLabel = player.repeat === 'one' ? 'Repetir esta canção' : player.repeat === 'all' ? 'Repetir a lista' : 'Repetição desligada'
  const line = active >= 0 ? lyrics?.linhas[active]?.texto : undefined
  const water = reduced ? { duration: 0 } : WATER
  // Wide screens always keep a panel beside the cover: the lyrics, unless another one is chosen.
  const shown = panel ?? 'letra'

  return <>
    <Sheet open={player.expanded} onClose={() => songPlayer.setExpanded(false)} labelledBy={titleId} tone="dark" fullscreen className="lv-full">
      <Aura cover={trackCover(track)} tint={tint} />
      <GooFilter />
      <motion.div ref={root} className="lv-full-inner" data-panel={panel ?? undefined} style={{ '--lv-tint': tint[0] } as CSSProperties}
        initial={reduced ? false : { y: 70, scale: .97 }} animate={{ y: 0, scale: 1 }} transition={water}>
        <header className="lv-full-top">
          <button type="button" className="lv-icon-btn lv-glass" aria-label="Minimizar o player" onClick={() => songPlayer.setExpanded(false)}><BackIcon className="-rotate-90" /></button>
          <span className="lv-full-from"><small>Louvores{genre ? ` · ${genre.nome}` : ''}</small>{albumById(track.album)?.titulo}</span>
          <button type="button" className="lv-icon-btn lv-glass" aria-label="Parar e fechar" onClick={() => songPlayer.stop()}><CloseIcon size={17} /></button>
        </header>

        <div className="lv-stage">
          <motion.div layout={!reduced} transition={water} className="lv-stage-cover">
            {/* Pull the cover down to minimize, or to the sides to change the song. */}
            <motion.div className="lv-cover-drag" drag={!reduced} dragSnapToOrigin
              dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }} dragElastic={{ left: .5, right: .5, top: .05, bottom: .5 }}
              onDragEnd={(_, { offset, velocity }) => {
                if (offset.y > 90 || velocity.y > 700) songPlayer.setExpanded(false)
                else if (offset.x < -80 || velocity.x < -600) songPlayer.next()
                else if (offset.x > 80 || velocity.x > 600) songPlayer.prev()
              }}>
              <AnimatePresence initial={false} mode="popLayout">
                <motion.div key={track.id} className="lv-cover-swap" initial={reduced ? { opacity: 0 } : { opacity: 0, scale: .8 }}
                  animate={{ opacity: 1, scale: 1 }} exit={reduced ? { opacity: 0 } : { opacity: 0, scale: .86 }} transition={water}>
                  <span data-beat=".03" className="lv-cover-beat"><Cover cover={trackCover(track)} id={track.id} size="full" eager className="lv-full-cover" /></span>
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </motion.div>

          <section className="lv-panel lv-glass" aria-label={TABS.find(({ id }) => id === shown)!.label}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={shown} className="lv-panel-page" initial={{ opacity: 0, y: reduced ? 0 : 18 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: reduced ? 0 : -10 }} transition={{ duration: .22 }}>
                {shown === 'letra' && (loading ? <p className="lv-muted lv-pad">Carregando a letra…</p>
                  : lyrics ? <SyncedLyrics key={track.id} lyrics={lyrics} active={active} />
                  : <p className="lv-muted lv-pad">{texts.semLetra}</p>)}
                {shown === 'fila' && <UpNext />}
                {shown === 'contexto' && <div className="lv-pad">
                  {passages.length > 0 && <>
                    <h3 className="lv-h3">Contexto bíblico</h3>
                    <div className="lv-chips">
                      {passages.map((passage) => <button key={passage.reference} type="button" className="lv-chip lv-chip-ref" onClick={() => setReading(passage)}>{passage.reference}</button>)}
                    </div>
                  </>}
                  {track.devocional ? <p className="lv-devotional mt-4">{track.devocional}</p> : !passages.length && <p className="lv-muted">O contexto desta canção chega em breve.</p>}
                </div>}
              </motion.div>
            </AnimatePresence>
          </section>

          <motion.div layout={reduced ? false : 'position'} transition={water} className="lv-full-title">
            <div className="min-w-0">
              <h2 id={titleId}>{track.titulo}</h2>
              <p className="lv-muted">{track.referencias[0] ?? 'Louvores'}</p>
            </div>
            <TapIcon label={favorite ? 'Tirar das favoritas' : 'Guardar nas favoritas'} pressed={favorite} className="lv-icon-btn lv-glass" onTap={() => update(toggleFavorite(track.id))}>
              {(run) => <HeartPop on={favorite} run={run} />}
            </TapIcon>
          </motion.div>
        </div>

        {/* With the cover in view, the line being sung passes by in a glass box that opens the whole lyrics. */}
        {lyrics?.sincronizada && <button type="button" className="lv-now-line lv-glass" aria-label="Abrir a letra" onClick={() => setPanel('letra')}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={line ? active : 'instrumental'} initial={{ opacity: 0, y: reduced ? 0 : 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : -20 }} transition={{ duration: .3 }}>
              {line ?? <span className="now-playing-eq" data-playing={player.playing || undefined} aria-hidden="true"><i /><i /><i /><i /></span>}
            </motion.span>
          </AnimatePresence>
        </button>}

        <div className="lv-deck">
          <LiquidWaves wave={wave} tint={tint} playing={live} />
          <SeekWave wave={wave} time={player.time} duration={duration} playing={live} />
          <div className="lv-controls">
            <TapIcon label={player.shuffle ? 'Desligar aleatório' : 'Tocar em ordem aleatória'} pressed={player.shuffle} onTap={() => songPlayer.toggleShuffle()}>{(run) => <ShuffleCross run={run} />}</TapIcon>
            <TapIcon label="Anterior" className="lv-icon-btn lv-skip" onTap={() => songPlayer.prev()}>{(run) => <SkipSlide back run={run} />}</TapIcon>
            <button type="button" data-sound="none" className="lv-drop" data-playing={player.playing || undefined} data-loading={player.loading || undefined}
              aria-label={player.playing ? 'Pausar' : 'Tocar'} onClick={() => { setSplash(splash + 1); songPlayer.toggle() }}>
              <span className="lv-drop-water" aria-hidden="true"><i className="lv-drop-halo" data-beat=".2" /><i className="lv-drop-body" data-beat=".07" /><Splash run={splash} /></span>
              <span className="lv-drop-icon"><PlayPauseIcon playing={player.playing} size={32} /></span>
            </button>
            <TapIcon label="Próxima" className="lv-icon-btn lv-skip" onTap={() => songPlayer.next()}>{(run) => <SkipSlide run={run} />}</TapIcon>
            <TapIcon label={repeatLabel} pressed={player.repeat !== 'off'} className="lv-icon-btn lv-repeat" onTap={() => songPlayer.cycleRepeat()}>
              {(run) => <><RepeatSpin run={run} />{player.repeat === 'one' && <b aria-hidden="true">1</b>}</>}
            </TapIcon>
          </div>
          <div className="lv-dock lv-glass" role="group" aria-label="Sobre a canção" data-default={panel === null || undefined}>
            {TABS.map(({ id, label, icon }) => (
              <button key={id} type="button" aria-pressed={panel === id} onClick={() => setPanel(panel === id ? null : id)}>
                {panel === id && <motion.span layoutId={reduced ? undefined : 'lv-dock-water'} className="lv-dock-water" transition={{ type: 'spring', stiffness: 300, damping: 22 }} aria-hidden="true" />}
                {icon}{label}
              </button>
            ))}
          </div>
        </div>
      </motion.div>
    </Sheet>
    {reading && (
      <BibleReader book={reading.chapters[0].book} initialChapter={reading.chapters[0].chapter} open passage={reading}
        passageBackLabel="Voltar ao louvor" onClose={() => setReading(null)} />
    )}
  </>
}

function UpNext() {
  const { upNext, repeat } = useSongPlayer()
  const list = upNext.flatMap((id) => trackById(id) ?? [])
  if (!list.length) return <p className="lv-muted lv-pad">{repeat === 'one' ? 'Esta canção vai se repetir.' : 'Nada mais na fila depois desta canção.'}</p>
  return <ol className="lv-queue">
    {list.map((item) => (
      <li key={item.id}>
        <button type="button" data-sound="none" className="lv-row" onClick={() => songPlayer.jumpTo(item.id)}>
          <Cover cover={trackCover(item)} id={item.id} className="lv-row-cover" />
          <span className="lv-row-copy"><strong>{item.titulo}</strong><small>{formatDuration(item.duracao) || albumById(item.album)?.titulo || 'Louvor'}</small></span>
        </button>
      </li>
    ))}
  </ol>
}
