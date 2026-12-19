import { useAccess } from '../access/AccessContext'
import { isFounderSeat } from '../access/rules'
import { FounderBadge } from '../ui/FounderBadge'
import { Logo } from '../ui/Logo'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { TOTAL_DAYS, trilha, ui } from '../content'
import { GiftBanner } from '../access/GiftBanner'
import { isDayCompleted, isDayUnlocked, mapDayUnlockAt, nextDay } from '../game/progress'
import { useProgress } from '../store/ProgressContext'
import { ArrowIcon, CheckIcon, LockIcon, PlayIcon } from '../ui/icons'
import { GraceAnim, LampAnim, StepsAnim } from '../ui/AnimatedIcons'
import { HeaderMarkers } from './HeaderMarkers'
import { ProfileAvatar } from '../auth/ProfileAvatar'
import { StudyShortcuts } from '../ui/StudyShortcuts'
import { ReadingSoundtrack } from '../ui/ReadingSoundtrack'
import { useToast } from '../ui/Toast'
import { useFounder } from '../auth/useFounder'
import { soundManager } from '../sound/SoundManager'
import { TrackCover } from '../media/TrackCover'
import { imageSmallPath } from '../media/paths'
import { Backdrop } from '../media/Backdrop'
import { eraOf } from '../ui/eras'
import { ContinueCard } from './ContinueCard'
import { JESUS, MAPA } from '../content/trails'
import { Trail2Path } from './Trail2Path'
import { PlanBanner } from '../access/PlanNotices'
import { GroupCard } from '../access/GroupCard'
import type { TerritoryStatus } from '../pilgrimage/PilgrimageMap'
import '../pilgrimage/pilgrimage.css'

const ShareSheet = lazy(() => import('../ui/ShareSheet').then((module) => ({ default: module.ShareSheet })))

const PilgrimageMap = lazy(() => import('../pilgrimage/PilgrimageMap').then((module) => ({ default: module.PilgrimageMap })))
const JourneyMap = lazy(() => import('./JourneyMap').then((module) => ({ default: module.JourneyMap })))

interface Props {
  pilgrimage: boolean
  onTrail2: boolean
  soundtrackActive: boolean
  journeyHeadingRef: RefObject<HTMLHeadingElement>
  journeyMapRef: RefObject<HTMLDivElement>
  onBelowMapChange(below: boolean): void
  onOpenDay(n: number, trail?: string): void
  onOffer(origem: string): void
  onContinueJesus(): void
  onCollection(): void
  onBiblia(): void
  onStudies(): void
  onGroup(): void
  onChurch(): void
  onProfile(): void
  onCharacter(id: string): void
  onMapStudy(id: string): void
}

function greeting(hour: number) {
  return hour < 12 ? 'Bom dia.' : hour < 18 ? 'Boa tarde.' : 'Boa noite.'
}

export function HomeScreen({ pilgrimage, onTrail2, soundtrackActive, journeyHeadingRef, journeyMapRef, onBelowMapChange, onOpenDay, onOffer, onContinueJesus, onCollection, onBiblia, onStudies, onGroup, onChurch, onProfile, onCharacter, onMapStudy }: Props) {
  const founder = useFounder()
  // The crowned badge is for the limited Founder seats (paid access without a seat shows no lock either).
  const { entitlements, licoesPorDia } = useAccess()
  const seat = isFounderSeat(entitlements)
  const { progress, today, pendingGrace, clearPendingGrace } = useProgress()
  const toast = useToast()
  const [shareOpen, setShareOpen] = useState(false)
  const screenRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const screen = screenRef.current
    const map = journeyMapRef.current
    if (!screen || !map) return
    // Measured at most once a frame: reading layout on every scroll event made the glide stutter.
    let frame = 0
    const measure = () => {
      frame = 0
      const bounds = map.getBoundingClientRect()
      const middle = screen.getBoundingClientRect().top + screen.clientHeight / 2
      onBelowMapChange(bounds.height > 0 && bounds.bottom <= middle)
    }
    const updateShortcut = () => { if (!frame) frame = requestAnimationFrame(measure) }
    const observer = new ResizeObserver(updateShortcut)
    observer.observe(screen)
    observer.observe(map)
    screen.addEventListener('scroll', updateShortcut, { passive: true })
    measure()
    // Off screen, the map's lights and flames stop: they were repainting the whole page every frame.
    const away = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      map.toggleAttribute('data-away', !entry.isIntersecting)
    }, { root: screen, rootMargin: '80px 0px' })
    away?.observe(map)
    return () => {
      away?.disconnect()
      screen.removeEventListener('scroll', updateShortcut)
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [journeyMapRef, onBelowMapChange, onTrail2, pilgrimage])
  useEffect(() => {
    if (pendingGrace > 0) {
      soundManager.play('grace_used')
      toast('A Graça protegeu sua lâmpada.')
      clearPendingGrace()
    }
  }, [pendingGrace, clearPendingGrace, toast])

  const doneCount = Object.keys(progress.completedDays).length
  const next = nextDay(progress, TOTAL_DAYS)
  const canOpenMapDay = (day: number) => isDayUnlocked(progress, day, today, MAPA.id, licoesPorDia(MAPA))
  const nextAvailable = next !== null && canOpenMapDay(next)
  const unlockAt = next !== null && !nextAvailable ? mapDayUnlockAt(progress, next, today) : undefined
  const nextDayData = next !== null ? trilha.dias[next - 1] : null
  const territoryStatus = trilha.dias.map<TerritoryStatus>(({ n }) =>
    isDayCompleted(progress, n) ? 'done' : canOpenMapDay(n) ? 'open' : n === next ? 'tomorrow' : 'locked',
  )

  const t2Next = JESUS.visible.find((d) => !isDayCompleted(progress, d.n, JESUS.id))?.n ?? null

  // The round button tells what tapping does: play a lesson, see the next track, or wait for tomorrow.
  let cont: { eyebrow: string; title: string; sub: string; icon: 'play' | 'next' | 'done'; action(): void }
  if (next === null) {
    cont = { eyebrow: 'Trilha concluída', title: 'Você viu o mapa inteiro', sub: `Próxima trilha: ${ui.proximaTrilha.titulo}`, icon: 'next', action: founder ? onContinueJesus : () => onOffer('trilha_concluida') }
  } else if (nextAvailable) {
    cont = {
      eyebrow: doneCount ? 'Continue de onde parou' : 'Comece aqui',
      title: `Dia ${next} · ${nextDayData!.titulo}`,
      sub: 'Cerca de 6 minutos',
      icon: 'play',
      action: () => onOpenDay(next),
    }
  } else {
    cont = {
      eyebrow: 'Lâmpada acesa hoje',
      title: `Dia ${next} libera amanhã`,
      sub: 'Enquanto isso, revise um dia concluído',
      icon: 'done',
      action: () => toast('Libera amanhã. Volte para manter a lâmpada acesa.'),
    }
  }

  const contDay = next ?? TOTAL_DAYS
  const reviewDay = [...trilha.dias].reverse().find(({ n }) => isDayCompleted(progress, n))

  function tapTrail2Day(n: number) {
    if (isDayCompleted(progress, n, JESUS.id) || isDayUnlocked(progress, n, today, JESUS.id, licoesPorDia(JESUS))) return onOpenDay(n, JESUS.id)
    toast(n === t2Next ? 'Libera amanhã. Volte para manter a lâmpada acesa.' : 'Siga a trilha em ordem, um dia por vez.')
  }

  function tapDay(n: number) {
    if (canOpenMapDay(n)) return onOpenDay(n)
    toast(n === next ? 'Libera amanhã. Volte para manter a lâmpada acesa.' : 'Siga a trilha em ordem, um dia por vez.')
  }

  const jesusJourney = onTrail2 && (
    <Trail2Path next={t2Next} onTapDay={tapTrail2Day} headingRef={journeyHeadingRef} autoScroll={!pilgrimage} />
  )

  return (
    // Bottom room = the nav bar (~66px + safe area) + 24px, so the last card scrolls fully into view.
    <section ref={screenRef} className={`screen pb-[calc(90px+env(safe-area-inset-bottom))] ${pilgrimage ? 'pilgrimage-home' : ''}`}>
      {/* Header in the Gatedo style: a dark pill with a gold edge, the logo and the journey's numbers. */}
      <header className={`${pilgrimage ? 'pilgrimage-header' : 'sticky top-0 pt-3'} z-[5] px-3.5 pb-2`}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[92px] bg-[linear-gradient(180deg,rgba(34,34,49,0.55)_0%,rgba(34,34,49,0.25)_40%,rgba(34,34,49,0)_100%)]" />
        <div className="app-header relative flex h-[58px] items-center justify-between gap-1 rounded-full pl-3 pr-1.5 min-[360px]:pl-5 min-[360px]:pr-2">
          <button type="button" onClick={() => setShareOpen(true)} aria-label="Compartilhar um trecho ou o app" title="Compartilhar"
            className="header-logo-share flex min-h-11 flex-none items-center rounded-full">
            <Logo layout="horizontal" className="h-8 w-[80px] flex-none object-contain min-[360px]:w-[116px]" />
          </button>
          <div className="flex items-center gap-0 min-[360px]:gap-1">
            <HeaderMarkers markers={[
              {
                id: 'lampada',
                label: `Lâmpada acesa: ${progress.streak} ${progress.streak === 1 ? 'dia seguido' : 'dias seguidos'}`,
                tip: 'Lâmpada: acende a cada dia em que você conclui a lição liberada.',
                tone: progress.streak > 0 ? 'lit' : 'plain',
                icon: <LampAnim lit={progress.streak > 0} />,
                value: progress.streak,
              },
              {
                id: 'graca',
                label: `Graça: ${progress.grace}. Protege sua sequência 1 dia por semana`,
                tip: 'Graça: protege sua lâmpada em 1 dia perdido por semana. Renova na segunda.',
                tone: 'olive',
                icon: <GraceAnim />,
                value: progress.grace,
              },
              {
                id: 'passos',
                label: `${progress.steps} passos na jornada`,
                tip: 'Passos: 50 por lição nova e 10 por atividade acertada de primeira.',
                icon: <StepsAnim />,
                value: progress.steps,
              },
            ]} />
            <button type="button" onClick={onProfile} aria-label="Perfil" title="Perfil"
              className="grid h-11 w-11 flex-none place-items-center rounded-full text-gold-soft">
              <span className="pointer-events-none grid size-[42px] place-items-center rounded-full bg-[conic-gradient(from_35deg,#79472f,#d39a79,#f6d9c8,#9b5d3c,#cb8f6c,#79472f)] shadow-[0_2px_5px_#0008,inset_0_0_0_1px_#f6d9c855]">
                <span className="grid size-9 place-items-center overflow-hidden rounded-full bg-ink">
                  <ProfileAvatar iconFallback />
                </span>
              </span>
            </button>
          </div>
        </div>
      </header>

      {pilgrimage && (
        <div ref={journeyMapRef} tabIndex={-1} role="group" aria-label="Mapa da jornada" className="home-map-frame flex-none">
          <Suspense fallback={<div className="pilgrimage pilgrimage-loading" role="status" aria-label="Carregando mapa da jornada" />}>
            <PilgrimageMap
              current={next ?? TOTAL_DAYS}
              unlockAt={unlockAt}
              openLessonFromPin
              status={territoryStatus}
              onLesson={tapDay}
              onCharacter={onCharacter}
              onStudy={onMapStudy}
              onUpgrade={() => onOffer('mapa_exploracao')}
            />
          </Suspense>
        </div>
      )}

      <div className="home-journey-details contents">
      {pilgrimage && jesusJourney}

      <div data-journey-summary className={`px-5 pb-2.5 ${pilgrimage ? 'pt-7' : 'pt-1'}`}>
        <h2 ref={pilgrimage && !onTrail2 ? journeyHeadingRef : undefined} tabIndex={-1} className="text-2xl">{greeting(new Date().getHours())}</h2>
        <p className="mt-1 text-sm text-ink-2">Sua caminhada pela Palavra continua aqui.</p>
      </div>

      <GiftBanner onOffer={onOffer} />
      <PlanBanner />


      <div className="home-map-progress-title flex items-baseline justify-between px-5 pb-1.5 pt-4">
        <h3 className="text-lg">{trilha.titulo}</h3>
        <span className="text-xs font-semibold text-ink-3">
          {doneCount} de {TOTAL_DAYS}
        </span>
      </div>

      {!pilgrimage && jesusJourney}

      {!pilgrimage && (
        <div ref={journeyMapRef} tabIndex={-1} role="group" aria-label="Mapa da jornada" className="flex-none">
          <Suspense fallback={null}>
            <JourneyMap doneCount={doneCount} nextAvailable={nextAvailable} onTapDay={tapDay} autoScroll={!onTrail2} blendFromTrail={onTrail2} />
          </Suspense>
        </div>
      )}
      {!pilgrimage && !onTrail2 && (
        <h2 ref={journeyHeadingRef} tabIndex={-1} className="h-0 scroll-mt-[84px] overflow-hidden">Mais da jornada</h2>
      )}

      {/* Continue card: sits under the map and floats over it while you scroll, so it is on screen
          as soon as Home opens on the current day. */}
      {!onTrail2 && (
        <>
        <div className="home-mobile-continue contents">
          <ContinueCard
          day={contDay}
          docked={pilgrimage}
          eyebrow={cont.eyebrow}
          title={cont.title}
          sub={cont.sub}
          iconDone={cont.icon === 'done'}
          icon={cont.icon === 'play' ? <PlayIcon /> : cont.icon === 'next' ? <ArrowIcon /> : <CheckIcon size={20} className="text-white" />}
          onClick={cont.action}
          />
        </div>
        {pilgrimage && reviewDay && (
          <section className="home-review-card relative mx-5 my-3 hidden overflow-hidden rounded-card p-3.5 text-paper shadow-card"
            style={{ backgroundColor: eraOf(reviewDay.n).deep }}>
            <Backdrop key={reviewDay.n} id={`era-d${reviewDay.n}`} tint={eraOf(reviewDay.n).deep} variant="card" />
            <div className="relative flex items-center gap-3">
              <img src={imageSmallPath(`era-d${reviewDay.n}`)} alt="" className="kit-shape size-12 shrink-0 object-cover" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-gold-soft">Dia {reviewDay.n} concluído</p>
                <h3 className="mt-1 text-base">{reviewDay.titulo}</h3>
                <button type="button" onClick={() => onOpenDay(reviewDay.n)} aria-label={`Revisar dia ${reviewDay.n}`}
                  className="mt-1.5 min-h-8 rounded-full border border-gold-soft/40 bg-ink/60 px-3 text-xs font-bold text-paper hover:bg-ink">
                  Revisar dia
                </button>
              </div>
            </div>
          </section>
        )}
        </>
      )}

      <ReadingSoundtrack active={soundtrackActive} variant="home" />
      <StudyShortcuts onCollection={onCollection} onBiblia={onBiblia} onStudies={onStudies} />

      {/* Direct access for subscribers who are still exploring the free map. */}
      {!onTrail2 && (
      <div
        className="home-founder-banner relative mx-5 mt-1.5 aspect-[16/10] min-h-[220px] flex-none overflow-hidden rounded-card bg-ink text-paper shadow-[0_8px_22px_rgba(34,34,49,0.22)]"
        data-testid="trilha-2"
        data-locked={!founder}
      >
        <TrackCover id="capa-jesus-em-ordem" />
        {founder ? (
          seat && (
            <span className="absolute right-3.5 top-3.5 z-[2]">
              <FounderBadge />
            </span>
          )
        ) : (
          <span className="absolute right-3.5 top-3.5 z-[2] grid h-8 w-8 place-items-center rounded-full bg-ink/35 backdrop-blur-[2px]" aria-label="Trilha bloqueada" role="img">
            <LockIcon size={16} className="text-paper/75" />
          </span>
        )}
        <div className="relative flex h-full w-[62%] flex-col justify-center gap-1 py-4 pl-5 [text-shadow:0_1px_8px_rgba(20,22,32,0.55)]">
          <small className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-gold">{founder ? 'Sua próxima trilha' : ui.proximaTrilha.rotulo}</small>
          <h3 className="font-display text-[22px] font-semibold leading-tight">{ui.proximaTrilha.titulo}</h3>
          <p className="text-[12.5px] leading-snug text-paper/85">{founder && next === null ? 'Os Evangelhos na sequência dos acontecimentos.' : ui.proximaTrilha.resumo}</p>
          <div className="mt-2 flex max-w-full flex-col items-center gap-1 self-start">
            <button
              type="button"
              className="btn-shine home-founder-cta inline-flex min-h-11 items-center gap-2 rounded-full px-3 py-1.5 text-center text-[12px] font-bold leading-tight active:scale-[0.98]"
              onClick={founder ? onContinueJesus : () => onOffer('home')}
            >
              {!founder && (
                <span aria-hidden="true" className="icon-3d icon-3d-olive grid size-6 shrink-0 place-items-center rounded-full !text-gold-soft">
                  <CheckIcon size={15} />
                </span>
              )}
              <span className="min-w-0 flex-1">{founder ? (next === null ? 'Abrir Jesus em Ordem' : 'Continuar o Mapa em 7 dias') : 'Disponível no Acesso Semeador'}</span>
            </button>
            {next !== null && <small className="text-[10px] font-semibold text-gold-soft">Conclua os 7 dias do Mapa para abrir esta trilha.</small>}
            {!founder && next === null && <small className="text-center text-[10px] font-semibold text-gold-soft">Garanta agora · acesso limitado</small>}
          </div>
        </div>
      </div>
      )}
      <GroupCard onOpenPanel={onGroup} onOpenChurch={onChurch} />
      </div>
      {shareOpen && <Suspense fallback={null}><ShareSheet open onClose={() => setShareOpen(false)} /></Suspense>}
    </section>
  )
}

