// Lyrics that follow the voice: the line being sung lights up and stays in place while the others scroll.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { songPlayer, useSongPlayer } from '../sound/songPlayer'
import { activeLine, type Lyrics } from './access'

/** The line being sung right now, checked on every frame so it never lags behind the voice. */
export function useActiveLine(lyrics: Lyrics | null, playing: boolean) {
  const { time } = useSongPlayer()
  const [active, setActive] = useState(-1)
  useEffect(() => {
    if (!lyrics?.sincronizada) return setActive(-1)
    setActive(activeLine(lyrics, songPlayer.now()))
  }, [lyrics, time])
  useEffect(() => {
    if (!playing || !lyrics?.sincronizada) return
    let request = requestAnimationFrame(function frame() {
      setActive(activeLine(lyrics, songPlayer.now()))
      request = requestAnimationFrame(frame)
    })
    return () => cancelAnimationFrame(request)
  }, [lyrics, playing])
  return active
}

/** Three drops that fill while the instruments play alone. */
function Interlude({ index, from, until, live }: { index: number; from: number; until: number; live: boolean }) {
  const { time } = useSongPlayer()
  const part = live ? Math.min(1, Math.max(0, (time - from) / (until - from))) : 0
  return (
    <button type="button" data-sound="none" data-line={index} data-state={live ? 'now' : undefined} className="lv-interlude" aria-label="Trecho instrumental" onClick={() => songPlayer.seek(from)}>
      {[0, 1, 2].map((i) => <i key={i} style={{ '--fill': Math.min(1, Math.max(0, part * 3 - i)) } as CSSProperties} />)}
    </button>
  )
}

export function SyncedLyrics({ lyrics, active }: { lyrics: Lyrics; active: number }) {
  const reduced = !!useReducedMotion()
  const box = useRef<HTMLDivElement>(null)
  // Reading ahead by hand stops the following, until the person asks for it again.
  const [away, setAway] = useState(false)

  useEffect(() => {
    const container = box.current
    const line = container?.querySelector<HTMLElement>(`[data-line="${active}"]`)
    if (away || !line || !container) return
    const follow = (behavior: ScrollBehavior) => container.scrollTo({ top: line.offsetTop - container.clientHeight * .34, behavior })
    follow(reduced ? 'auto' : 'smooth')
    // The box changes size while the panel opens or the phone turns, which loses the place.
    if (typeof ResizeObserver === 'undefined') return
    let height = container.clientHeight, width = container.clientWidth
    const observer = new ResizeObserver(() => {
      if (container.clientHeight === height && container.clientWidth === width) return
      height = container.clientHeight; width = container.clientWidth
      follow('auto')
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [active, away, reduced])
  const leave = () => { if (lyrics.sincronizada && active >= 0) setAway(true) }

  return (
    <div className="lv-lyrics-frame">
      <div ref={box} className="lv-lyrics" tabIndex={0} role="group" aria-label="Letra da canção" data-synced={lyrics.sincronizada || undefined} onWheel={leave} onTouchMove={leave}>
        {lyrics.linhas.map((line, index) => {
          if (!line.texto) {
            const until = lyrics.linhas.slice(index + 1).find((next) => next.texto)?.t
            return line.t !== null && until != null && until - line.t >= 5
              ? <Interlude key={index} index={index} from={line.t} until={until} live={index === active} />
              : <span key={index} className="lv-lyrics-gap" aria-hidden="true" />
          }
          const state = !lyrics.sincronizada ? undefined : index === active ? 'now' : index < active ? 'past' : undefined
          return lyrics.sincronizada && line.t !== null ? (
            <button key={index} type="button" data-sound="none" data-line={index} data-state={state} aria-current={state === 'now' || undefined}
              onClick={() => { setAway(false); songPlayer.seek(line.t!) }}>{line.texto}</button>
          ) : <p key={index}>{line.texto}</p>
        })}
      </div>
      <AnimatePresence>
        {away && <motion.div className="lv-follow-dock" initial={{ opacity: 0, y: reduced ? 0 : 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : 16 }}>
          <button type="button" className="lv-follow" onClick={() => setAway(false)}>Acompanhar a canção</button></motion.div>}
      </AnimatePresence>
    </div>
  )
}
