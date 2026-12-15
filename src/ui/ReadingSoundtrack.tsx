import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import catalog from '../../content/reading-tracks.json'
import { readerAudio, useReaderAudio, type SoundtrackTrack } from '../sound/readerAudio'
import { BookmarkIcon, ChevronIcon, MusicIcon, PauseIcon, PlayIcon, RepeatIcon } from './icons'
import './ReadingSoundtrack.css'

const tracks: SoundtrackTrack[] = catalog
const atmospheres = [
  { title: 'Calmas e introspectivas', moods: [['melancolico', 'Melancólico e Triste'], ['contemplativo', 'Contemplativo e Etéreo'], ['nostalgico', 'Nostálgico e Afetuoso']] },
  { title: 'Tensas e sombrias', moods: [['misterio', 'Suspense e Mistério'], ['angustia', 'Terror e Angústia'], ['dramatico', 'Dramático e Trágico']] },
  { title: 'Energéticas e épicas', moods: [['epico', 'Épico e Heroico'], ['acao', 'Ação e Adrenalina'], ['inspirador', 'Inspirador e Motivacional']] },
  { title: 'Leves e positivas', moods: [['otimista', 'Alegre e Otimista'], ['romantico', 'Romântico e Apaixonado'], ['curioso', 'Lúdico e Curioso']] },
]

export function ReadingSoundtrack({ active, narrating = false, passageKey, savedTrack, onSave, variant = 'reader' }: {
  active: boolean
  narrating?: boolean
  passageKey?: string
  savedTrack?: string | null
  onSave?(trackId: string | null): void
  variant?: 'reader' | 'home'
}) {
  const home = variant === 'home'
  // The music lives in the app-wide reader audio session: it outlasts this panel.
  const session = useReaderAudio().soundtrack
  const [selected, setSelected] = useState(() => readerAudio.getState().soundtrack.track?.id ?? savedTrack ?? tracks[0]?.id ?? '')
  const [mood, setMood] = useState('')
  const { volume, continuous } = session
  const panel = useRef<HTMLDetailsElement>(null)
  const collapseTimer = useRef<number>()
  const filtered = mood ? tracks.filter((track) => track.mood === mood) : tracks
  const track = filtered.find(({ id }) => id === selected) ?? filtered[0]
  const trackIndex = track ? filtered.indexOf(track) : -1
  const previousTrack = filtered[trackIndex - 1]
  const nextTrack = track ? filtered[trackIndex + 1] : undefined
  const saved = tracks.find(({ id }) => id === savedTrack)
  const trackMood = atmospheres.flatMap(({ moods }) => moods).find(([id]) => id === track?.mood)?.[1]
  const current = !!track && session.track?.id === track.id
  const playing = current && session.playing
  const error = current && session.error

  const scheduleCollapse = useCallback(() => {
    window.clearTimeout(collapseTimer.current)
    if (!playing || !panel.current?.open) return
    collapseTimer.current = window.setTimeout(() => {
      const details = panel.current
      if (!details?.open) return
      if (details.contains(document.activeElement)) details.querySelector('summary')?.focus({ preventScroll: true })
      details.open = false
    }, 3000)
  }, [playing])

  useEffect(() => {
    scheduleCollapse()
    return () => window.clearTimeout(collapseTimer.current)
  }, [scheduleCollapse])

  // A passage with its own saved track switches to it, unless music is already playing:
  // changing chapters must not cut the song.
  useEffect(() => {
    if (!saved || readerAudio.getState().soundtrack.playing) return
    setMood('')
    setSelected(saved.id)
  }, [passageKey, saved])

  // Whatever the session plays (continuous mode, another screen) is what this panel shows.
  useEffect(() => {
    if (session.track && session.playing) setSelected(session.track.id)
  }, [session.track, session.playing])

  useEffect(() => {
    if (!active) return
    readerAudio.setReaderDuck(narrating)
    return () => readerAudio.setReaderDuck(false)
  }, [active, narrating])

  function selectTrack(id: string) {
    const target = tracks.find((item) => item.id === id)
    setSelected(id)
    if (target && session.track?.id !== id) {
      readerAudio.soundtrack.pause()
      readerAudio.soundtrack.load(target)
    }
  }

  function moveTo(target: (typeof tracks)[number] | undefined, resume: boolean) {
    if (!target || !active) return
    setSelected(target.id)
    if (resume) readerAudio.soundtrack.play(target, filtered)
    else selectTrack(target.id)
  }

  const wave = <span className="reading-soundtrack-wave" data-playing={playing} aria-hidden="true"><i /><i /><i /><i /><i /></span>
  const playback = <button type="button" aria-label={playing ? 'Pausar trilha' : 'Tocar trilha'}
    className="reading-soundtrack-play grid size-11 shrink-0 place-items-center rounded-full text-ink" disabled={!active}
    onClick={() => {
      if (!track || !active) return
      readerAudio.soundtrack.toggle(track, filtered)
    }}>{playing ? <PauseIcon size={16} /> : <PlayIcon size={18} className="text-ink" />}</button>

  const details = (
    <details ref={panel} onToggle={scheduleCollapse} className="group mt-1 text-sm text-ink-2">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-2 font-semibold hover:bg-paper-2 [&::-webkit-details-marker]:hidden">
        <MusicIcon size={17} className="text-[color:var(--bronze-on-paper)]" />
        <span>{home ? 'Trilhas e volume' : 'Trilha de leitura'}</span>
        {!home && playing && <span className="min-w-0 flex-1 truncate text-xs font-normal text-gold-ink">{track?.title}</span>}
        <ChevronIcon className="ml-auto shrink-0 rotate-90 text-[color:var(--bronze-on-paper)] group-open:-rotate-90" />
      </summary>
      {tracks.length ? <div onPointerDown={scheduleCollapse} onKeyDown={scheduleCollapse} onChange={scheduleCollapse} onScroll={scheduleCollapse}
        className="reading-soundtrack flex max-h-[42dvh] flex-wrap items-center gap-x-2 gap-y-1 overflow-y-auto rounded-2xl p-2.5 text-paper shadow-card">
        {saved && <p className="w-full truncate px-1 text-xs text-gold-soft">Salva neste trecho · {saved.title}</p>}
        <select aria-label="Filtrar por atmosfera" className="reading-soundtrack-select min-h-10 w-full rounded-xl px-2.5 text-xs text-gold-soft" value={mood} onChange={(event) => setMood(event.target.value)}>
          <option value="">Todas as atmosferas</option>
          {atmospheres.map(({ title, moods }) => (
            <optgroup key={title} label={title}>
              {moods.map(([id, label]) => <option key={id} value={id} disabled={!tracks.some((track) => track.mood === id)}>{label}</option>)}
            </optgroup>
          ))}
        </select>
        {track && <>
        <div className="min-w-0 flex-1">
          <select aria-label="Escolher trilha" className="reading-soundtrack-select min-h-10 w-full rounded-xl px-2.5 text-sm font-semibold text-paper" value={track.id} onChange={(event) => selectTrack(event.target.value)}>
            {filtered.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
          </select>
          {!mood && trackMood && <p className="truncate px-2.5 pt-1 text-[10px] text-gold-soft/80">{trackMood}</p>}
        </div>
        {!home && <>{wave}{playback}</>}
        <label className="flex min-h-9 w-full items-center gap-3 px-1 text-xs text-gold-soft">
          Volume <input className="reading-soundtrack-volume min-w-0 flex-1" style={{ '--volume': `${volume}%` } as CSSProperties} type="range" min="0" max="100" value={volume} onChange={(event) => readerAudio.soundtrack.setVolume(Number(event.target.value))} />
          <span aria-hidden="true" className="w-8 text-right tabular-nums">{volume}%</span>
        </label>
        <div className="flex w-full items-center gap-1">
          <button type="button" aria-label="Reprodução contínua da trilha" title="Reprodução contínua" aria-pressed={continuous} className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/5 text-gold-soft aria-pressed:bg-gold-soft aria-pressed:text-ink" onClick={() => readerAudio.soundtrack.setContinuous(!continuous)}>
            <RepeatIcon size={17} />
          </button>
          <button type="button" aria-label="Voltar para a trilha anterior" title="Trilha anterior" disabled={!previousTrack} className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/5 text-gold-soft disabled:opacity-40" onClick={() => moveTo(previousTrack, playing)}>
            <ChevronIcon size={17} className="rotate-180" />
          </button>
          <button type="button" disabled={!nextTrack} className="flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-xl bg-white/5 px-2.5 text-xs text-gold-soft disabled:opacity-40" onClick={() => moveTo(nextTrack, playing)}>
            Avançar <ChevronIcon size={15} />
          </button>
          {onSave && track.id !== savedTrack && (
            <button type="button" aria-label="Salvar trilha neste trecho" title="Salvar trilha neste trecho" className="flex min-h-11 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-white/5 px-1.5 text-xs font-semibold text-gold-soft" onClick={() => onSave(track.id)}>
              <BookmarkIcon size={15} /> Salvar trilha
            </button>
          )}
          {onSave && track.id === savedTrack && (
            <button type="button" aria-label="Remover trilha salva" title="Remover trilha salva" className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/5 text-gold-soft" onClick={() => onSave(null)}>
              <BookmarkIcon size={16} className="fill-current" />
            </button>
          )}
        </div>
        {!home && error && <p role="status" className="w-full px-1 text-xs text-gold-soft">Não foi possível tocar esta trilha.</p>}
        </>}
      </div> : <p className="rounded-xl bg-paper-2 px-3 py-2 text-xs">Ainda não há trilhas disponíveis.</p>}
    </details>
  )
  if (!home) return details
  if (!track) return null
  return <section className="home-soundtrack" aria-label="Player de trilhas de leitura">
    <div className="home-soundtrack-playing">
      <img src="/media/img/era-d1-540.webp" loading="lazy" decoding="async" alt="" />
      <div className="home-soundtrack-copy">
        <small>Trilha de leitura</small>
        <strong>{track.title}</strong>
      </div>
      {wave}
      {playback}
    </div>
    {error && <p role="status" className="home-soundtrack-error">Não foi possível tocar esta trilha.</p>}
    {details}
  </section>
}
