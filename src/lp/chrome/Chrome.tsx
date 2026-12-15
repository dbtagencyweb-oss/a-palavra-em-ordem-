// Fixed pieces around the landing page:
// - JourneyBar: a thin gold line across the top that fills with the scroll;
//   at the end of the page (or when the closing section asks for it) the lamp lights.
// - Corner: sound switch (off by default).
// - MobileBuyBar: price and button, shown after the hero and hidden on the offer section.
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import landing from '../../../content/landing.json'
import { Logo } from '../../ui/Logo'
import { fill, OFERTA, offerText, useOffer } from '../oferta'
import { lpSound, useSoundOn } from '../state'
import { lpEvent } from '../track'

const t = landing.chrome

/** Lights the lamp at the end of the journey bar (the closing section dispatches it). */
export const LIGHT_LAMP_EVENT = 'lp:light-lamp'

export function JourneyBar() {
  const fill = useRef<HTMLDivElement>(null)
  const [lit, setLit] = useState(false)

  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = 0
      const max = document.documentElement.scrollHeight - window.innerHeight
      const p = max <= 0 ? 0 : Math.min(1, window.scrollY / max)
      if (fill.current) fill.current.style.transform = `scaleX(${p})`
      if (p > 0.985) setLit(true)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    const light = () => setLit(true)
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    window.addEventListener(LIGHT_LAMP_EVENT, light)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      window.removeEventListener(LIGHT_LAMP_EVENT, light)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-6" aria-hidden="true">
      <div className="absolute inset-x-0 top-0 h-[3px] bg-white/10" />
      <div
        ref={fill}
        className="absolute inset-x-0 top-0 h-[3px] origin-left bg-[linear-gradient(90deg,#986044,#e5b497_60%,#f1dace)] shadow-[0_0_8px_rgba(229,180,151,0.7)]"
        style={{ transform: 'scaleX(0)' }}
      />
      {/* The lamp at the end of the road. */}
      <div className="absolute right-1.5 top-[3px] h-[18px] w-[10px]">
        <div
          className={`absolute -inset-3 rounded-full bg-[radial-gradient(circle,rgba(241,201,179,0.75),rgba(211,143,111,0)_70%)] transition-opacity duration-700 ${lit ? 'opacity-100' : 'opacity-0'}`}
        />
        <Logo
          variant="mark"
          title={null}
          className={`relative h-full w-full transition-[filter,opacity] duration-700 ${lit ? 'opacity-100' : 'opacity-35 grayscale'}`}
        />
      </div>
    </div>
  )
}

export function Corner() {
  const soundOn = useSoundOn()

  return (
    <div className="fixed right-3 top-3 z-50 md:right-5 md:top-5">
      <button
        type="button"
        onClick={() => {
          lpSound.unlock()
          lpSound.toggleMuted()
          lpSound.play('tap')
        }}
        aria-pressed={soundOn}
        aria-label={soundOn ? t.somDesligar : t.somLigar}
        className="grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-ink/70 text-paper shadow-[0_6px_20px_rgba(0,0,0,0.25)] backdrop-blur-md"
      >
        <SpeakerIcon on={soundOn} />
      </button>
    </div>
  )
}

function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor" fillOpacity={0.18} />
      {on ? (
        <>
          <path d="M15.5 9a4 4 0 0 1 0 6" />
          <path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
        </>
      ) : (
        <path d="M16 9.5l5 5M21 9.5l-5 5" />
      )}
    </svg>
  )
}

/** Shows after the hero, away from the sound and steps controls. */
export function MobileBuyBar() {
  const offer = useOffer()
  const [heroOut, setHeroOut] = useState(false)
  const [offerIn, setOfferIn] = useState(false)
  const b = landing.preco.barraFixa

  useEffect(() => {
    const hero = document.getElementById('hero')
    const offer = document.getElementById('oferta')
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === hero) setHeroOut(!e.isIntersecting && e.boundingClientRect.top < 0)
        if (e.target === offer) setOfferIn(e.isIntersecting)
      }
    })
    if (hero) io.observe(hero)
    if (offer) io.observe(offer)
    return () => io.disconnect()
  }, [])

  const show = heroOut && !offerIn
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(env(safe-area-inset-bottom)+10px)] md:left-auto md:bottom-3 md:w-[350px]"
          initial={{ y: '110%' }}
          animate={{ y: 0 }}
          exit={{ y: '110%' }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="flex items-center gap-3 rounded-2xl border border-gold/30 bg-ink/90 py-2.5 pl-4 pr-2.5 text-paper shadow-[0_-8px_30px_rgba(0,0,0,0.35)] backdrop-blur-md">
            <div className="min-w-0 flex-1 leading-tight">
              {/* On phones the Founder strip lives here: the real seats left, when known. */}
              <small className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-gold-soft/80">
                {offer.fechada ? OFERTA.nomeApos : offer.restantes !== null ? fill('{restantes} vagas de Fundador', offer) : b.detalhe}
              </small>
              <strong className="font-display text-lg">{offerText(b.preco)}</strong>
            </div>
            <a
              href="#oferta"
              onClick={() => lpEvent('lp_click', { tipo: 'ver_oferta', origem: 'barra-fixa' })}
              className="lp-shine grid min-h-11 place-items-center rounded-btn bg-ember-button px-5 text-sm font-bold text-white"
            >
              {b.botao}
            </a>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
