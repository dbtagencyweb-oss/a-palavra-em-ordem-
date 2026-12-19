// Landing page: the Louvores library (Semeadores) in three glass banners, each with a ~30 s public sample.
// One <audio> for the whole section, loaded only on the first tap. While a sample plays, its bars follow
// the real music (Web Audio analyser) and double as the progress bar; a tap on them jumps to that point.
// The section pauses itself when it leaves the screen. No autoplay; reduced motion keeps only fades.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import data from '../../../content/lp-louvores.json'
import { checkoutHref, hasCheckout } from '../links'
import { reducedMotion } from '../motion'
import { fill, useOffer } from '../oferta'
import { lpEvent, onBuyClick } from '../track'
import './louvores-showcase.css'

type Sample = (typeof data.amostras)[number]
type Status = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'missing'

const BARS = 44
const sampleUrl = (slug: string) => `/louvores/amostras/${slug}-30s.m4a`
const coverUrl = (base: string, small = false) => `${base}${small ? '-320' : ''}.webp`

/** A calm, fixed wave per song (seeded by its slug), shown while it is not playing. */
function idleWave(slug: string) {
  let seed = [...slug].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 9973, 7)
  const random = () => (seed = (seed * 4957 + 13) % 9973) / 9973
  return Array.from({ length: BARS }, (_, i) => {
    const shape = Math.sin((i / BARS) * Math.PI) * 0.55 + 0.25
    return Math.min(1, shape * (0.55 + random() * 0.6))
  })
}

// ---- Shared Web Audio graph (created on the first tap, as browsers require) ----
let graph: { context: AudioContext; analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> } | null = null
function analyserFor(media: HTMLAudioElement) {
  if (graph) return graph
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Context) return null
  try {
    const context = new Context()
    const source = context.createMediaElementSource(media)
    const analyser = context.createAnalyser()
    analyser.fftSize = 256
    analyser.smoothingTimeConstant = 0.78
    source.connect(analyser)
    analyser.connect(context.destination)
    graph = { context, analyser, data: new Uint8Array(analyser.frequencyBinCount) }
  } catch {
    graph = null
  }
  return graph
}

export function LouvoresShowcase() {
  const section = useRef<HTMLElement>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const [active, setActive] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [missing, setMissing] = useState<Record<string, boolean>>({})
  const [progress, setProgress] = useState(0)

  const pause = useCallback(() => audio.current?.pause(), [])
  const markMissing = (slug: string) => {
    setMissing((current) => ({ ...current, [slug]: true }))
    setStatus('missing')
  }

  // Leaving the section stops the sample.
  useEffect(() => {
    const element = section.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) pause() }, { threshold: 0.05 })
    observer.observe(element)
    return () => observer.disconnect()
  }, [pause])

  async function toggle(sample: Sample) {
    const media = audio.current
    if (!media || missing[sample.slug]) return
    if (active === sample.slug && (status === 'playing' || status === 'loading')) return media.pause()
    if (active !== sample.slug) {
      media.pause()
      media.src = sampleUrl(sample.slug)
      setActive(sample.slug)
      setProgress(0)
      lpEvent('lp_click', { tipo: 'amostra_louvor', faixa: sample.slug })
    } else if (status === 'ended') {
      media.currentTime = 0
    }
    setStatus('loading')
    const g = analyserFor(media)
    if (g?.context.state === 'suspended') await g.context.resume().catch(() => undefined)
    await media.play().catch((reason) => {
      if (reason?.name === 'NotSupportedError') markMissing(sample.slug)
      else if (reason?.name !== 'AbortError') setStatus((current) => (current === 'missing' ? current : 'paused'))
    })
  }

  function seek(sample: Sample, ratio: number) {
    const media = audio.current
    if (!media || active !== sample.slug || !media.duration) return
    media.currentTime = Math.max(0, Math.min(0.995, ratio)) * media.duration
    setProgress(ratio)
  }

  return (
    <section ref={section} id="louvores" className="lp-louvores" aria-labelledby="lp-louvores-title">
      {/* Layer 1: the scene (a room at dusk), dimmed so the copy and the glass read on top of it. */}
      <div className="lp-louvores-backdrop" aria-hidden="true">
        <img src="/lp/louvores/fundo.webp" srcSet="/lp/louvores/fundo-small.webp 900w, /lp/louvores/fundo.webp 1672w" sizes="100vw"
          width={1672} height={941} alt="" loading="lazy" decoding="async" />
      </div>
      <span className="lp-louvores-aurora" aria-hidden="true" />
      <div className="premium-shell lp-louvores-shell">
        {/* Layer 3: the people, in front of the banners' top edge. */}
        <figure className="lp-louvores-people" aria-hidden="true">
          <span className="lp-louvores-people-glow" />
          <img src="/lp/louvores/jovens.webp" srcSet="/lp/louvores/jovens-small.webp 560w, /lp/louvores/jovens.webp 880w"
            sizes="(min-width: 900px) 420px, 78vw" width={880} height={1320} alt="" loading="lazy" decoding="async" />
        </figure>
        <header className="lp-louvores-head">
          <span className="lp-louvores-kicker"><NoteGlyph /> {data.kicker}</span>
          <h2 id="lp-louvores-title">{data.titulo} <em>{data.destaque}</em></h2>
          <p>{data.texto}</p>
          <ul className="lp-louvores-features">
            {data.recursos.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </header>

        <div className="lp-louvores-cards" role="list">
          {data.amostras.map((sample, index) => (
            <Banner key={sample.slug} sample={sample} index={index}
              active={active === sample.slug} status={active === sample.slug ? status : missing[sample.slug] ? 'missing' : 'idle'}
              progress={active === sample.slug ? progress : 0}
              onToggle={() => void toggle(sample)} onSeek={(ratio) => seek(sample, ratio)} />
          ))}
        </div>

        <Pass highlight={status === 'ended'} />
      </div>

      <audio ref={audio} preload="none" playsInline
        onPlaying={() => setStatus('playing')}
        onWaiting={() => setStatus('loading')}
        onPause={() => setStatus((current) => (current === 'ended' || current === 'missing' ? current : 'paused'))}
        onEnded={() => { setStatus('ended'); setProgress(1) }}
        onTimeUpdate={(event) => { const media = event.currentTarget; if (media.duration) setProgress(media.currentTime / media.duration) }}
        onError={(event) => {
          if (event.currentTarget.getAttribute('src') && active) markMissing(active)
        }} />
    </section>
  )
}

function Banner({ sample, index, active, status, progress, onToggle, onSeek }: {
  sample: Sample; index: number; active: boolean; status: Status; progress: number; onToggle(): void; onSeek(ratio: number): void
}) {
  const card = useRef<HTMLDivElement>(null)
  const [coverMissing, setCoverMissing] = useState(false)
  const playing = status === 'playing'
  const missing = status === 'missing'
  const label = missing ? `${sample.titulo}: ${data.emBreve}` : `${playing ? 'Pausar' : 'Ouvir'} a amostra de ${sample.titulo}`

  // The light follows the pointer and the card leans a little toward it (fine pointers only).
  function onMove(event: PointerEvent<HTMLDivElement>) {
    const element = card.current
    if (!element || event.pointerType !== 'mouse' || reducedMotion()) return
    const box = element.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width
    const y = (event.clientY - box.top) / box.height
    element.style.setProperty('--mx', `${x * 100}%`)
    element.style.setProperty('--my', `${y * 100}%`)
    element.style.setProperty('--rx', `${(0.5 - y) * 5}deg`)
    element.style.setProperty('--ry', `${(x - 0.5) * 6}deg`)
  }
  function onLeave() {
    card.current?.style.setProperty('--rx', '0deg')
    card.current?.style.setProperty('--ry', '0deg')
  }

  return (
    <div ref={card} role="listitem" className="lp-louvores-card" data-active={active || undefined} data-status={status}
      style={{ '--tone': sample.tom, '--i': index } as CSSProperties} onPointerMove={onMove} onPointerLeave={onLeave}>
      <div className="lp-louvores-art" aria-hidden="true">
        {coverMissing
          ? <span className="lp-louvores-placeholder">{sample.slug}</span>
          : <img src={coverUrl(sample.capa)} srcSet={`${coverUrl(sample.capa, true)} 320w, ${coverUrl(sample.capa)} 1200w`}
              sizes="(max-width: 900px) 80vw, 380px" alt="" loading="lazy" decoding="async" onError={() => setCoverMissing(true)} />}
      </div>
      <span className="lp-louvores-light" aria-hidden="true" />

      <div className="lp-louvores-glass">
        <p className="lp-louvores-scene">{sample.cena}</p>
        <h3>{sample.titulo}</h3>
        <p className="lp-louvores-ref">{sample.referencia}</p>
        <Wave slug={sample.slug} live={playing} progress={progress} onSeek={onSeek} enabled={active && !missing} />
        <div className="lp-louvores-row">
          <button type="button" className="lp-louvores-play" aria-label={label} aria-pressed={playing} disabled={missing} onClick={onToggle}>
            <span className="lp-louvores-pulse" aria-hidden="true"><i /><i /><i /></span>
            <svg className="lp-louvores-ring" viewBox="0 0 64 64" aria-hidden="true">
              <circle cx="32" cy="32" r="29" pathLength={100} />
              <circle cx="32" cy="32" r="29" pathLength={100} style={{ strokeDashoffset: 100 - progress * 100 }} />
            </svg>
            <span className="lp-louvores-icon" aria-hidden="true">
              {status === 'loading' ? <span className="lp-louvores-spin" /> : playing ? <PauseGlyph /> : <PlayGlyph />}
            </span>
          </button>
          <span className="lp-louvores-hint">
            {missing ? data.emBreve : playing || status === 'loading' ? <>Tocando <b>{formatTime(progress * 30)}</b> de 0:30</> : status === 'ended' ? 'Ouvir de novo' : data.dica}
          </span>
        </div>
      </div>
    </div>
  )
}

/** Bars drawn on a canvas: the live spectrum while playing, a calm wave otherwise; bars already heard are lit. */
function Wave({ slug, live, progress, enabled, onSeek }: { slug: string; live: boolean; progress: number; enabled: boolean; onSeek(ratio: number): void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const heights = useRef<number[]>(idleWave(slug))
  const base = useRef<number[]>(idleWave(slug))
  const progressRef = useRef(progress)
  progressRef.current = progress

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return
    let frame = 0
    const draw = () => {
      const ratio = window.devicePixelRatio || 1
      const width = element.clientWidth
      const height = element.clientHeight
      if (element.width !== Math.round(width * ratio)) { element.width = Math.round(width * ratio); element.height = Math.round(height * ratio) }
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.clearRect(0, 0, width, height)

      const target = base.current.slice()
      if (live && graph) {
        graph.analyser.getByteFrequencyData(graph.data)
        const usable = Math.floor(graph.data.length * 0.7)
        for (let i = 0; i < BARS; i++) {
          // Mirror the spectrum so the wave peaks in the middle, like a voice.
          const bin = Math.floor((Math.abs(i - BARS / 2) / (BARS / 2)) * usable)
          target[i] = Math.max(0.08, Math.min(1, (graph.data[bin] / 255) ** 1.25 * 1.15))
        }
      }
      const reduced = reducedMotion()
      for (let i = 0; i < BARS; i++) heights.current[i] += (target[i] - heights.current[i]) * (reduced ? 1 : live ? 0.35 : 0.08)

      const gap = 2.5
      const bar = Math.max(1.5, (width - gap * (BARS - 1)) / BARS)
      const lit = progressRef.current * BARS
      for (let i = 0; i < BARS; i++) {
        const h = Math.max(3, heights.current[i] * (height - 4))
        const x = i * (bar + gap)
        const y = (height - h) / 2
        const heard = i < lit
        context.fillStyle = heard ? '#f0c4ac' : live ? 'rgba(255, 240, 228, .42)' : 'rgba(255, 240, 228, .3)'
        context.beginPath()
        context.roundRect(x, y, bar, h, bar / 2)
        context.fill()
      }
      if (live && !reduced) frame = requestAnimationFrame(draw)
      else if (!reduced && heights.current.some((h, i) => Math.abs(h - target[i]) > 0.01)) frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
    // Redrawn on each time update too, so the lit part follows the music when the loop is idle.
  }, [live, progress])

  return (
    <canvas ref={canvas} className="lp-louvores-wave" data-enabled={enabled || undefined} aria-hidden="true"
      onClick={(event) => {
        if (!enabled) return
        const box = event.currentTarget.getBoundingClientRect()
        onSeek((event.clientX - box.left) / box.width)
      }} />
  )
}

/**
 * The offer for the library: it comes with the Acesso Semeador (launch seats only, not the later annual plan).
 * Shows the seats left and the price from content/oferta.json; once the seats are gone it says the library
 * stays with the Semeadores and points to the plans. It lights up when a sample ends.
 */
function Pass({ highlight }: { highlight: boolean }) {
  const offer = useOffer()
  const pass = data.passe
  const closed = offer.fechada
  const price = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(offer.preco)
  const buy = (event: MouseEvent<HTMLAnchorElement>) => { event.currentTarget.href = onBuyClick('louvores', checkoutHref()) }
  return (
    <aside className="lp-louvores-pass" data-glow={highlight || undefined} data-closed={closed || undefined} aria-labelledby="lp-louvores-pass-title">
      <span className="lp-louvores-pass-light" aria-hidden="true" />
      <div className="lp-louvores-pass-copy">
        <span className="lp-louvores-pass-seal"><LockGlyph /> {closed ? pass.fechadoTitulo : pass.selo}</span>
        <h3 id="lp-louvores-pass-title">{highlight ? <><b>{data.fimTitulo}</b> {closed ? pass.fechadoTitulo : pass.titulo}</> : closed ? pass.fechadoTitulo : pass.titulo}</h3>
        <p>{closed ? pass.fechadoTexto : fill(pass.texto, offer)}</p>
      </div>
      <div className="lp-louvores-pass-buy">
        {!closed && <>
          {offer.restantes !== null && <span className="lp-louvores-pass-seats" data-low={offer.quaseEsgotada || undefined}><i aria-hidden="true" />{fill(pass.vagas, offer)}</span>}
          <p className="lp-louvores-pass-price"><small>R$</small><strong>{price}</strong><span>{pass.periodo}</span></p>
        </>}
        {!closed && hasCheckout()
          ? <a className="lp-shine lp-louvores-cta" href={checkoutHref()} onClick={buy}><span>{pass.botao}</span></a>
          : <a className="lp-shine lp-louvores-cta" href={closed ? '#planos' : '#oferta'} onClick={() => lpEvent('lp_click', { tipo: 'ver_oferta', origem: 'louvores' })}><span>{closed ? pass.fechadoBotao : pass.botao}</span></a>}
        {!closed && <a className="lp-louvores-pass-link" href="#planos" onClick={() => lpEvent('lp_click', { tipo: 'comparar_planos', origem: 'louvores' })}>{pass.comparar}</a>}
      </div>
    </aside>
  )
}

const LockGlyph = () => <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor" fillOpacity=".2" stroke="currentColor" strokeWidth="1.8" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>

const formatTime = (seconds: number) => `0:${String(Math.min(30, Math.floor(seconds))).padStart(2, '0')}`

const PlayGlyph = () => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5.6v12.8a1 1 0 0 0 1.5.9l10-6.4a1 1 0 0 0 0-1.7l-10-6.4A1 1 0 0 0 8 5.6Z" fill="currentColor" /></svg>
const PauseGlyph = () => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.4" fill="currentColor" /><rect x="13.5" y="5" width="4" height="14" rx="1.4" fill="currentColor" /></svg>
const NoteGlyph = () => <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M9 18.5a2.5 2.5 0 1 1-2.5-2.5A2.5 2.5 0 0 1 9 18.5Zm0 0V6l11-2v12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><path d="M20 16a2.5 2.5 0 1 1-2.5-2.5A2.5 2.5 0 0 1 20 16Z" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
