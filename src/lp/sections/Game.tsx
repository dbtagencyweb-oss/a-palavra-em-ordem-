// 5 · Mini jogo. On ink: four shuffled buttons (Criação · Queda · Redenção · Restauração); each tap
// fills the next slot. All four right: light particles, the lamp lights, +10 steps and the invite.
// Wrong: a gentle shake, a hint, and it starts over after 1.4s. Right: the reward modal opens
// (GameModal, loaded on demand) with a second challenge; closed, the section stays solved.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import landing from '../../../content/landing.json'
import { imagePath, imageSmallPath } from '../../media/paths'
import { Logo } from '../../ui/Logo'
import { lpEvent } from '../track'
import { lpSound } from '../state'
import { useReveal } from '../useReveal'

const g = landing.jogo
const GameModal = lazy(() => import('./GameModal'))
/** Start loading the modal while the visitor plays, so it opens without a wait. */
const preloadModal = () => void import('./GameModal')
type Status = 'playing' | 'wrong' | 'right'

export function Game() {
  const root = useRef<HTMLElement>(null)
  useReveal(root)
  const reduced = useReducedMotion()
  const [picked, setPicked] = useState<string[]>([])
  const [status, setStatus] = useState<Status>('playing')
  const rewarded = useRef(false)
  const [modal, setModal] = useState(false)
  // The step icons draw themselves once the list is on screen.
  const stepsRef = useRef<HTMLOListElement>(null)
  const [drawn, setDrawn] = useState(false)
  useEffect(() => {
    const node = stepsRef.current
    if (!node) return
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setDrawn(true); observer.disconnect() } }, { threshold: 0.5 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (picked.length < g.ordem.length) return
    const ok = picked.every((p, i) => p === g.ordem[i])
    if (ok) {
      setStatus('right')
      lpSound.play('correct')
      lpSound.vibrate('correct')
      if (!rewarded.current) {
        rewarded.current = true
        lpEvent('lp_demo_complete', { origem: 'atividade' })
      }
      // The lamp lights first, then the modal.
      const id = window.setTimeout(() => setModal(true), reduced ? 300 : 1100)
      return () => window.clearTimeout(id)
    } else {
      setStatus('wrong')
      lpSound.vibrate('wrong')
      const id = window.setTimeout(() => {
        setPicked([])
        setStatus('playing')
      }, 1400)
      return () => window.clearTimeout(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked])

  function tap(word: string) {
    if (status !== 'playing' || picked.includes(word)) return
    lpSound.play('tap')
    if (picked.length === 0) preloadModal()
    setPicked((p) => [...p, word])
  }

  return (
    <section id="jogo" ref={root} className="relative overflow-hidden bg-[#f3e9de] px-5 py-20 text-ink md:py-28">
      <GameBackdrop />
      <div className="relative mx-auto max-w-6xl">
        <header className="game-demo-intro grid items-end gap-9 lg:grid-cols-[minmax(0,1.3fr)_minmax(350px,.7fr)] lg:gap-16">
          <div data-reveal>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#A6755E]">{g.eyebrow}</p>
            <h2 className="mt-4 max-w-3xl font-display text-[38px] font-semibold leading-[1.02] tracking-[-0.025em] md:text-[58px]">
              {g.titulo}<br />
              <em className="font-normal text-[#A6755E]">{g.tituloDestaque}</em>
            </h2>
            <p className="mt-6 max-w-2xl text-[16px] leading-7 text-ink/68 md:text-[17px]">{g.descricao}</p>
          </div>

          <ol ref={stepsRef} data-reveal data-drawn={drawn} className="game-demo-steps grid gap-2.5" aria-label="Como funciona a demonstração">
            {g.passos.map((passo, index) => (
              <li key={passo} style={{ '--step': index } as React.CSSProperties} className="game-demo-step group flex min-h-[76px] items-center gap-4 rounded-[18px] border border-[#A6755E]/20 bg-[#fffaf4]/80 px-3.5 shadow-[0_12px_30px_-24px_rgba(28,34,53,.55)] backdrop-blur-sm">
                <span data-tone={['indigo', 'ember', 'olive'][index]} className="game-demo-step-icon grid h-[54px] w-[54px] flex-none place-items-center text-[#fff6ee]">
                  <StoryIcon word={['Criação', 'Redenção', 'Restauração'][index]} className="h-7 w-7" />
                </span>
                <span className="min-w-0 flex-1 text-[14px] font-semibold text-ink/85 md:text-[15px]">{passo}</span>
                <span className="font-display text-[20px] text-[#A6755E]/65">0{index + 1}</span>
              </li>
            ))}
          </ol>
        </header>

        <div data-reveal className="game-demo-panel relative isolate mt-12 overflow-hidden rounded-[28px] border border-[#d6a58f]/30 bg-[rgba(30,27,40,.9)] px-4 py-12 text-paper shadow-[0_40px_90px_-40px_rgba(13,16,29,.95),0_0_0_1px_rgba(13,16,29,.25),inset_0_1px_0_rgba(255,236,218,.16)] backdrop-blur-[18px] backdrop-saturate-150 md:mt-14 md:px-10 md:py-16">
          <div aria-hidden="true" className="game-demo-panel-light pointer-events-none absolute inset-0" />
          <div className="relative mx-auto max-w-3xl text-center">
            <span aria-hidden="true" className="mx-auto mb-4 block h-px w-24 bg-gradient-to-r from-transparent via-[#D6A58F] to-transparent" />
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#D6A58F]">Exercício demonstrativo</p>
            <h3 className="mt-3 font-display text-[28px] font-semibold leading-[1.08] tracking-[-0.015em] md:text-[40px]">{g.instrucao}</h3>
            <p className="mt-3 text-[14px] text-paper/65 md:text-[15px]">Toque nas etapas e descubra como uma atividade simples revela a narrativa inteira.</p>

            {/* The lamp: dark until the order is right. */}
            <div className="relative mx-auto mt-8 h-20 w-[52px]">
              <motion.div
                aria-hidden="true"
                className="absolute -inset-14 rounded-full bg-[radial-gradient(circle,rgba(241,201,179,0.5),rgba(211,143,111,0.12)_45%,rgba(211,143,111,0)_70%)]"
                initial={false}
                animate={{ opacity: status === 'right' ? 1 : 0, scale: status === 'right' ? 1 : 0.4 }}
                transition={{ duration: 0.8 }}
              />
              <Logo
                variant="mark"
                title={null}
                className={`game-demo-lamp relative h-full w-full transition-[filter,opacity] duration-700 ${status === 'right' ? 'opacity-100' : 'opacity-75 saturate-[.35]'}`}
              />
              {status === 'right' && !reduced && <Particles />}
            </div>

            <motion.ol
              className="mx-auto mt-7 grid max-w-md grid-cols-2 gap-2.5 md:max-w-2xl md:grid-cols-4"
              animate={status === 'wrong' && !reduced ? { x: [0, -10, 9, -6, 4, 0] } : { x: 0 }}
              transition={{ duration: 0.45 }}
              aria-label={g.instrucao}
            >
              {g.ordem.map((_, i) => {
                const word = picked[i]
                const tone =
                  status === 'right' ? 'border-gold bg-gold/20 text-gold-soft'
                  : status === 'wrong' && word ? 'border-ember/70 bg-ember/15 text-paper'
                  : word ? 'border-paper/40 bg-paper/10 text-paper'
                  : 'border-dashed border-[#d6a58f]/40 bg-white/[.03] text-paper/55'
                return (
                  <li key={i} className={`flex min-h-[54px] items-center gap-2 rounded-[16px] border px-3 text-left backdrop-blur-sm transition-colors duration-300 ${tone}`}>
                    <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-paper/10 text-xs font-bold">{i + 1}</span>
                    <AnimatePresence mode="wait">
                      {word ? (
                        <motion.span key={word} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex min-w-0 items-center gap-1.5 font-semibold">
                          <StoryIcon word={word} className="h-4 w-4 flex-none opacity-80" />
                          <span className="truncate">{word}</span>
                        </motion.span>
                      ) : (
                        <span className="text-xs">{g.vaga}</span>
                      )}
                    </AnimatePresence>
                  </li>
                )
              })}
            </motion.ol>

            <div className="mx-auto mt-5 grid max-w-xl grid-cols-2 gap-2.5 sm:grid-cols-4 md:max-w-2xl">
              {g.embaralhado.map((w) => {
                const used = picked.includes(w)
                return (
                  <button
                    key={w}
                    type="button"
                    data-sound
                    onClick={() => tap(w)}
                    disabled={used || status !== 'playing'}
                    className="game-option-button group relative flex min-h-[58px] min-w-0 items-center justify-center overflow-hidden rounded-[17px] border border-[#d6a58f]/45 bg-[#fff8f0] px-3 text-[14px] font-bold text-ink shadow-[0_4px_0_#9b735e,0_14px_28px_-22px_#0d101d] transition-[opacity,transform,box-shadow,background-color] duration-300 hover:-translate-y-1 hover:bg-white hover:shadow-[0_7px_0_#9b735e,0_18px_34px_-20px_#0d101d] active:translate-y-[2px] active:shadow-[0_2px_0_#9b735e] disabled:pointer-events-none disabled:opacity-25"
                  >
                    <StoryIcon word={w} className="game-option-icon pointer-events-none absolute -left-2 top-1/2 h-[68px] w-[68px] -translate-y-1/2 text-[#A6755E] opacity-[0.14] transition-[transform,opacity] duration-500 group-hover:scale-125 group-hover:rotate-[-8deg] group-hover:opacity-25" />
                    <span className="relative z-[1] truncate sm:overflow-visible">{w}</span>
                  </button>
                )
              })}
            </div>

            <div aria-live="polite" className="mx-auto mt-6 min-h-[4.5em] max-w-md">
              {status === 'wrong' && (
                <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-[15px] text-paper/85">
                  {g.erro}
                </motion.p>
              )}
              {status === 'right' && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
                  <p className="font-display text-[22px] font-semibold leading-snug text-gold-soft md:text-[26px]">{g.acerto}</p>
                  <a
                    href="#oferta"
                    className="lp-shine mt-5 inline-grid min-h-[52px] place-items-center rounded-btn bg-ember-button px-7 text-[15px] font-bold text-white shadow-[0_10px_30px_-8px_rgba(196,87,46,0.7)]"
                  >
                    {g.botaoAcerto}
                  </a>
                </motion.div>
              )}
            </div>
          </div>
        </div>
      </div>
      <Suspense fallback={null}>
        <AnimatePresence>{modal && <GameModal key="modal" onClose={() => setModal(false)} />}</AnimatePresence>
      </Suspense>
    </section>
  )
}

const GAME_BACKGROUNDS = [
  { id: 'era-d1', position: '50% 62%' },
  { id: 'era-d6', position: '50% 48%' },
  { id: 'era-d7', position: '50% 42%' },
]

/** Three narrative scenes crossfade behind the exercise; reduced motion keeps one still scene. */
function GameBackdrop() {
  const reduced = useReducedMotion()
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (reduced) return
    const id = window.setInterval(() => setActive((current) => (current + 1) % GAME_BACKGROUNDS.length), 5200)
    return () => window.clearInterval(id)
  }, [reduced])

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {GAME_BACKGROUNDS.map((scene, index) => (
        <motion.img
          key={scene.id}
          data-scene={scene.id}
          src={imagePath(scene.id)}
          srcSet={`${imageSmallPath(scene.id)} 540w, ${imagePath(scene.id)} 1080w`}
          sizes="(min-width: 1024px) 1152px, 100vw"
          alt=""
          loading="lazy"
          decoding="async"
          className="game-demo-scene absolute inset-0 h-full w-full object-cover"
          style={{
            objectPosition: scene.position,
            WebkitMaskImage: 'linear-gradient(to top, #000 0%, rgba(0,0,0,.92) 42%, rgba(0,0,0,.28) 78%, transparent 100%)',
            maskImage: 'linear-gradient(to top, #000 0%, rgba(0,0,0,.92) 42%, rgba(0,0,0,.28) 78%, transparent 100%)',
          }}
          initial={false}
          animate={{ opacity: index === active ? 0.96 : 0, scale: index === active && !reduced ? 1.035 : 1 }}
          transition={{ opacity: { duration: reduced ? 0 : 1.4 }, scale: { duration: 6.5, ease: 'linear' } }}
        />
      ))}
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(243,233,222,.34),rgba(243,233,222,.06)_50%,rgba(243,233,222,.3)),linear-gradient(180deg,rgba(243,233,222,.22),rgba(243,233,222,0)_45%,rgba(60,38,30,.18))]" />
      {/* The scenes fade into the section's cream, the colour the divider below carries. */}
      <div className="absolute inset-x-0 bottom-0 h-56 bg-[linear-gradient(180deg,rgba(243,233,222,0),#f3e9de_82%)]" />
    </div>
  )
}

/** Soft burst of light dots rising from the lamp. */
function Particles() {
  const dots = Array.from({ length: 22 }, (_, i) => {
    const a = -Math.PI / 2 + ((i / 22) * 2 - 1) * 1.35
    const d = 60 + (i % 4) * 26
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: 3 + (i % 3) * 2, delay: (i % 5) * 0.05 }
  })
  return (
    <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/3">
      {dots.map((p, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full bg-[#F6D98F] shadow-[0_0_10px_#F6D98F]"
          style={{ width: p.s, height: p.s, marginLeft: -p.s / 2, marginTop: -p.s / 2 }}
          initial={{ x: 0, y: 0, opacity: 0 }}
          animate={{ x: p.x, y: p.y, opacity: [0, 1, 0] }}
          transition={{ duration: 1.4, delay: p.delay, ease: 'easeOut' }}
        />
      ))}
    </span>
  )
}

/** A small line icon for each beat of the story. */
function StoryIcon({ word, className }: { word: string; className?: string }) {
  // pathLength 1 lets the step list draw each stroke with a CSS dash (lp-v3.css).
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, pathLength: 1 }
  const paths: Record<string, React.ReactNode> = {
    // A sprout: life beginning.
    Criação: (
      <>
        <path d="M12 21v-9" {...common} />
        <path d="M12 12c0-4 2.6-6.6 7-7 .2 4.4-2.6 7-7 7z" {...common} fill="currentColor" fillOpacity={0.18} />
        <path d="M12 14c0-3.2-2.2-5.4-6-5.8-.2 3.6 2.2 5.8 6 5.8z" {...common} fill="currentColor" fillOpacity={0.18} />
      </>
    ),
    // A fruit with a bite taken out.
    Queda: (
      <>
        <path d="M15.5 8.6A3.2 3.2 0 0 0 18 14c-.9 3.4-3 6-5 6-.7 0-1.3-.4-2-.4s-1.3.4-2 .4c-2.6 0-5-4-5-7.6C4 9.6 5.8 8 7.8 8c1.3 0 2.2.7 3.2.7s1.9-.7 3.2-.7c.5 0 .9 0 1.3.6z" {...common} fill="currentColor" fillOpacity={0.18} />
        <path d="M11 8.6c0-2.2 1-3.8 3-4.6" {...common} />
      </>
    ),
    // The cross.
    Redenção: (
      <>
        <path d="M12 3v18M7 8h10" {...common} strokeWidth={2.2} />
      </>
    ),
    // The city with open gates and a rising light.
    Restauração: (
      <>
        <path d="M3 20h18" {...common} />
        <path d="M5 20v-7l3-2 3 2v7M13 20v-9l3-3 3 3v9" {...common} fill="currentColor" fillOpacity={0.18} />
        <path d="M8 20v-3M16 20v-3.5" {...common} />
        <path d="M12 3v2M7.5 4.5l1 1.4M16.5 4.5l-1 1.4" {...common} />
      </>
    ),
  }
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {paths[word]}
    </svg>
  )
}
