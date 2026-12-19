import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { track } from './analytics/track'
import { useAuth } from './auth/AuthContext'
import { isDayCompleted, isDayUnlocked, mapDayUnlockAt, nextDay, type CompletionResult } from './game/progress'
import { getInstallMethod, onInstallAvailabilityChange, promptInstall, type InstallMethod } from './pwa/install'
import { syncReminder } from './reminder/notifications'
import { loadReminder, saveReminder, type ReminderPrefs } from './reminder/reminder'
import { buildReminderState, journeyNext, lastCompletedAny } from './reminder/state'
import { toDateKey } from './game/dates'
import { CollectionScreen } from './screens/CollectionScreen'
import { presetDiagnosis } from './analytics/publico'
import { DiagnosisScreen } from './screens/DiagnosisScreen'
import { DiaryScreen } from './screens/DiaryScreen'
import { ProfileScreen } from './screens/ProfileScreen'
import { AccountScreen } from './screens/AccountScreen'
import { ThankYouScreen } from './screens/ThankYouScreen'
import { useCloudSync } from './store/useCloudSync'
import { DoneScreen } from './screens/DoneScreen'
import { HomeScreen } from './screens/HomeScreen'
import { LessonScreen } from './screens/LessonScreen'
import { BibleLibraryScreen } from './screens/BibleLibraryScreen'
import { DownloadsScreen } from './screens/DownloadsScreen'
import { LouvoresScreen } from './screens/LouvoresScreen'
import { InviteScreen, PENDING_INVITE } from './screens/InviteScreen'
import { announceNewEtapas } from './access/etapaNotices'
import { useAccess } from './access/AccessContext'
import { studyCheckout } from './access/studies'
import { canBuyPlan } from './access/rules'
import { checkoutUrl, useFounder } from './auth/useFounder'
import { useToast } from './ui/Toast'
import { isStudy, JESUS, MAPA, trailById } from './content/trails'
import { StudiesScreen, StudyScreen } from './screens/StudiesScreen'
import { GroupScreen } from './screens/GroupScreen'
import { ChurchScreen } from './screens/ChurchScreen'
import { QuickMenu } from './ui/QuickMenu'
import { AdminScreen } from './screens/AdminScreen'
import { GroupJoinScreen, PENDING_GROUP } from './screens/GroupJoinScreen'
import { IntroScreen } from './screens/IntroScreen'
import { Splash } from './screens/Splash'
import { RecommendationScreen } from './screens/RecommendationScreen'
import { WelcomeScreen } from './screens/WelcomeScreen'
import { useProgress } from './store/ProgressContext'
import { BottomNav, type Tab } from './ui/BottomNav'
import { glideIntoView } from './ui/glideIntoView'
import { onOfferRequest } from './access/requestOffer'
import { LockIcon } from './ui/icons'
import { BibleLookup } from './ui/BibleLookup'
import { PASSAGE_PARAM } from './ui/shareLinks'
import { parseBibleLookup } from './content/readingLink'
import { NowPlaying } from './ui/NowPlaying'
import { SongPlayer } from './louvores/SongPlayer'
import { readerAudio } from './sound/readerAudio'
import { InstallApp } from './ui/InstallApp'
import { AppUpdateNotice } from './ui/AppUpdateNotice'
import { Leaving } from './ui/Leaving'
import { DevPanel } from './ui/DevPanel'
import { OfferSheet } from './ui/OfferSheet'
import { checkoutEnabled, getOffer, OFERTA, offerCheckoutBase, startSeats, useOffer } from './lp/oferta'
import { Sheet } from './ui/Sheet'
import { useScreenMotion } from './ui/motion'
import { soundManager } from './sound/SoundManager'
import type { AtlasEntry } from './content/characters'
import { AtlasLaunchContext } from './atlas/AtlasIntegration'

const GuideScreen = lazy(() => import('./screens/GuideScreen').then(({ GuideScreen }) => ({ default: GuideScreen })))
const GuiaVerboScreen = lazy(() => import('./screens/GuiaVerboScreen').then(({ GuiaVerboScreen }) => ({ default: GuiaVerboScreen })))
const CharacterAtlas = lazy(() => import('./atlas/CharacterAtlas').then(({ CharacterAtlas }) => ({ default: CharacterAtlas })))

type Route =
  | { name: 'welcome' }
  | { name: 'intro' }
  | { name: 'diag' }
  | { name: 'rec' }
  | { name: 'home' }
  | { name: 'collection'; fromGuide?: boolean }
  | { name: 'diary' }
  | { name: 'guide'; openTemple?: boolean }
  | { name: 'guia_verbo' }
  | { name: 'profile' }
  | { name: 'entrar' }
  | { name: 'ativar-conta'; setPassword?: boolean }
  | { name: 'recuperar-senha' }
  | { name: 'obrigado' }
  | { name: 'biblia'; tab?: 'progresso'; fromGuide?: boolean; fromGuiaVerbo?: boolean }
  | { name: 'downloads' }
  | { name: 'louvores'; track?: string }
  | { name: 'estudos'; fromGuide?: boolean; featured?: string }
  | { name: 'grupo' }
  | { name: 'minha_igreja' }
  | { name: 'admin' }
  | { name: 'igreja'; codigo: string }
  | { name: 'estudo'; id: string; fromGuide?: boolean }
  | { name: 'convite'; codigo: string }
  | { name: 'lesson'; day: number; trail?: string; fromGuide?: boolean }
  | { name: 'done'; day: number; result: CompletionResult; trail?: string; fromGuide?: boolean }

export function App() {
  const { progress, update, completeDay, today } = useProgress()
  const auth = useAuth()
  const { podeAcessar, licoesPorDia, plano } = useAccess()
  const localAtlasPreview = import.meta.env.DEV && new URLSearchParams(window.location.search).get('atlas') === 'preview'
  const atlasAllowed = localAtlasPreview || podeAcessar('guia-atlas')
  const atlasCheckout = studyCheckout('guia-atlas', auth.session?.user.id ?? null)
  useCloudSync()
  // /obrigado is where the payment platform sends the buyer after checkout.
  const [route, setRoute] = useState<Route>(() =>
    window.location.pathname.replace(/\/$/, '') === '/obrigado' ? { name: 'obrigado' } :
    window.location.pathname.replace(/\/$/, '') === '/entrar' ? { name: 'entrar' } :
    window.location.pathname.replace(/\/$/, '') === '/ativar-conta' ? { name: 'ativar-conta' } :
    window.location.pathname.replace(/\/$/, '') === '/recuperar-senha' ? { name: 'recuperar-senha' } :
    window.location.pathname.replace(/\/$/, '') === '/downloads' ? { name: 'downloads' } :
    window.location.pathname.startsWith('/estudos') && progress.started ? { name: 'estudos' } :
    // The landing page's "Templo de Salomão" button: the Guide with the 3D temple already open.
    window.location.pathname.replace(/\/$/, '') === '/imersivo/templo' && progress.started ? { name: 'guide', openTemple: true } :
    window.location.pathname.replace(/\/$/, '') === '/grupo' ? { name: 'grupo' } :
    window.location.pathname.replace(/\/$/, '') === '/minha-igreja' && progress.started ? { name: 'minha_igreja' } :
    window.location.pathname.replace(/\/$/, '') === '/admin' ? { name: 'admin' } :
    /^\/igreja\/[\w-]+/.test(window.location.pathname) ? { name: 'igreja', codigo: window.location.pathname.split('/')[2] } :
    /^\/convite\/[\w-]+/.test(window.location.pathname) ? { name: 'convite', codigo: window.location.pathname.split('/')[2] } : progress.started ? { name: 'home' } : { name: 'welcome' },
  )
  const [offerOpen, setOfferOpen] = useState(false)
  const [bibleLookupOpen, setBibleLookupOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  // A shared passage link (?trecho=João 3:16, from the share sheet) opens the reader on it.
  const [sharedPassage, setSharedPassage] = useState(() => new URLSearchParams(window.location.search).get(PASSAGE_PARAM))
  useEffect(() => {
    if (!sharedPassage) return
    const url = new URL(window.location.href)
    url.searchParams.delete(PASSAGE_PARAM)
    window.history.replaceState(window.history.state, '', url)
    if (parseBibleLookup(sharedPassage)) setBibleLookupOpen(true)
    else setSharedPassage(null)
    // Runs once, for the link the app was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // A lesson has its own audio: hold the Bible narration and soundtrack (the mini player can resume them).
  const inLesson = route.name === 'lesson' || route.name === 'done'
  useEffect(() => readerAudio.setInLesson(inLesson), [inLesson])
  const [atlas, setAtlas] = useState<{ entry: AtlasEntry; open: boolean } | null>(null)
  const [atlasOffer, setAtlasOffer] = useState<AtlasEntry | null>(null)
  const offer = useOffer()
  const atlasAccessOffer = offer.fechada ? OFERTA.blocoFechado : OFERTA.bloco
  const atlasOfferView = atlasOffer?.view ?? atlasOffer?.entity?.split(':')[0]
  const atlasOfferCopy = atlasOfferView === 'people'
    ? ['Conheça os povos das Escrituras', 'Entenda o contexto dos povos que cruzam a história bíblica nas fichas disponíveis.']
    : atlasOfferView === 'place'
      ? ['Explore os lugares da Bíblia', 'Conecte cidades e regiões às passagens e trajetórias que dão significado a cada lugar.']
      : atlasOfferView === 'event'
        ? ['Entenda os acontecimentos da Bíblia', 'Explore os acontecimentos disponíveis e descubra como eles se conectam às Escrituras.']
        : ['Cada personagem. Uma história. Muitas conexões.', 'Explore a coleção inicial de 120 personagens, suas relações, trajetórias, lugares e referências bíblicas.']
  useEffect(() => {
    if (atlasOffer && !atlasAllowed) return startSeats()
  }, [atlasOffer, atlasAllowed])
  const [atlasLessonOrigin, setAtlasLessonOrigin] = useState<Route | null>(null)
  const [offerOrigin, setOfferOrigin] = useState('home')
  const paidAccess = useFounder()
  // A guest has the access for 30 days, and can still buy a plan.
  const canBuy = !paidAccess || canBuyPlan(plano)
  const checkoutUserId = auth.session?.user.id ?? null
  useEffect(() => {
    if (checkoutEnabled()) return startSeats()
  }, [])
  const openOffer = useCallback((origem: string) => {
    const checkout = offerCheckoutBase(getOffer().fechada)
    if (checkout && canBuy) {
      track('offer_click', { origem })
      window.open(checkoutUrl(checkout, checkoutUserId, origem, true), '_blank', 'noopener')
      return
    }
    soundManager.play('offer_open')
    setOfferOrigin(origem)
    setOfferOpen(true)
  }, [checkoutUserId, canBuy])
  useEffect(() => onOfferRequest(openOffer), [openOffer])
  const screenMotion = useScreenMotion()
  const closeOffer = useCallback(() => setOfferOpen(false), [])
  const [reminder, setReminder] = useState<ReminderPrefs>(loadReminder)
  const [installPrompt, setInstallPrompt] = useState<{ method: InstallMethod; showSteps?: boolean } | null>(null)
  const installMethod = useSyncExternalStore(onInstallAvailabilityChange, getInstallMethod)
  const shownInstallPrompt = useRef(false)
  // Quick opening on every app open; the current screen mounts underneath meanwhile.
  const [splash, setSplash] = useState(true)

  function installFromProfile() {
    if (installMethod === 'native') {
      void promptInstall().catch(() => setInstallPrompt({ method: 'manual' }))
    } else if (installMethod) {
      setInstallPrompt({ method: installMethod })
    }
  }

  useEffect(() => {
    if (splash || (route.name !== 'welcome' && route.name !== 'home') || offerOpen || bibleLookupOpen || atlas || atlasOffer || installPrompt || shownInstallPrompt.current) return
    const preview = import.meta.env.DEV && new URLSearchParams(window.location.search).get('preview-install') === 'ios'
    const method = preview ? 'ios' : installMethod
    if (!method || !installMethod || method === 'manual' || (!preview && method === 'ios' && navigator.vendor !== 'Apple Computer, Inc.')) return
    const key = 'pao:pwa-install-prompt-seen'
    try {
      if (!preview && localStorage.getItem(key)) return
    } catch { /* Storage may be unavailable. */ }
    const timer = window.setTimeout(() => {
      shownInstallPrompt.current = true
      try {
        if (!preview) localStorage.setItem(key, '1')
      } catch { /* Show at most once per session when storage is unavailable. */ }
      setInstallPrompt({ method })
    }, 450)
    return () => window.clearTimeout(timer)
  }, [splash, route.name, offerOpen, bibleLookupOpen, atlas, atlasOffer, installPrompt, installMethod])

  // Keep the daily reminder in step with progress and preferences.
  // Retention messages (docs/07, Prompt 11): refreshed each time the app opens or progress changes.
  useEffect(() => {
    void syncReminder(buildReminderState(progress, reminder, toDateKey(new Date()), paidAccess))
  }, [reminder, progress, paidAccess])

  function changeReminder(prefs: ReminderPrefs) {
    saveReminder(prefs)
    setReminder(prefs)
  }

  // Back from the sign-in that an invite link started (magic link / Google land on "/"): finish it.
  useEffect(() => {
    if (!auth.session) return
    if (/^\/(entrar|ativar-conta|recuperar-senha|obrigado|admin)\/?$/.test(window.location.pathname)) return
    let code: string | null = null
    try {
      code = localStorage.getItem(PENDING_INVITE)
    } catch {
      /* ignore */
    }
    if (code) setRoute({ name: 'convite', codigo: code })
    let group: string | null = null
    try {
      group = localStorage.getItem(PENDING_GROUP)
    } catch {
      /* ignore */
    }
    if (group) setRoute({ name: 'igreja', codigo: group })
  }, [auth.session])

  // Founders hear about a new stage of A Bíblia em Ordem once, the next time the app opens.
  const founder = useFounder()
  const journeyHeading = useRef<HTMLHeadingElement>(null)
  const journeyMap = useRef<HTMLDivElement>(null)
  const [belowJourneyMap, setBelowJourneyMap] = useState(false)
  const mapOverride = new URLSearchParams(window.location.search).get('mapa')
  const pilgrimage = mapOverride === 'v2' || (mapOverride !== 'classico' && (
    import.meta.env.VITE_PILGRIMAGE_V2 !== 'false'
  ))
  const onTrail2 = founder && nextDay(progress, MAPA.total) === null
  const toastMsg = useToast()
  useEffect(() => {
    if (!founder) return
    // After the 2-second opening, so the notice is actually seen.
    const id = window.setTimeout(() => announceNewEtapas(true, toastMsg), 2600)
    return () => window.clearTimeout(id)
  }, [founder, toastMsg])

  // "Zerar progresso" (dev) sends the user back to the start.
  useEffect(() => {
    if (!progress.started && (isTab(route.name) || route.name === 'profile' || route.name === 'biblia')) setRoute({ name: 'welcome' })
  }, [progress.started, route.name])

  const go = (r: Route) => setRoute(r)

  function showAtlas(entry: AtlasEntry = {}) {
    if (!atlasAllowed) {
      setAtlasOffer(entry)
      return
    }
    setAtlas({ entry, open: true })
  }

  function openAtlasLesson(day: number) {
    if (route.name === 'lesson' && !route.trail && route.day === day) {
      setAtlas(null)
      return
    }
    if (!openDay(day, undefined, route.name === 'guide')) return
    setAtlasLessonOrigin(route)
    setAtlas((current) => current && { ...current, open: false })
  }

  function exitLesson(fallback: Route) {
    if (!atlasLessonOrigin) {
      go(fallback)
      return
    }
    go(atlasLessonOrigin)
    setAtlasLessonOrigin(null)
    setAtlas((current) => current && { ...current, open: true })
  }

  // Where a lesson returns to: the plan, the study, or the journey.
  function backFrom(trail?: string, fromGuide = false): Route {
    if (trail === 'biblia-em-ordem') return { name: 'biblia', tab: 'progresso', fromGuide }
    if (trail && isStudy(trail)) return { name: 'estudo', id: trail, fromGuide }
    return { name: fromGuide ? 'guide' : 'home' }
  }

  function openDay(day: number, trail?: string, fromGuide = false) {
    if ((!trail || trail === MAPA.id) && !isDayUnlocked(progress, day, today, MAPA.id, licoesPorDia(MAPA))) {
      toastMsg(day === nextDay(progress, MAPA.total) ? 'A próxima lição ainda está bloqueada.' : 'Siga a trilha em ordem.')
      return
    }
    if (isStudy(trail)) {
      if (!podeAcessar(trail)) {
        go({ name: 'estudos', fromGuide, featured: trail })
        return
      }
      if (!isDayUnlocked(progress, day, today, trail, licoesPorDia(trailById(trail)))) {
        toastMsg('Conclua a lição anterior para avançar no estudo.')
        return
      }
    }
    if (trail === JESUS.id) {
      if (!paidAccess) {
        openOffer('jesus_em_ordem')
        return
      }
      if (nextDay(progress, MAPA.total) !== null) {
        toastMsg('Jesus em Ordem está incluído no seu plano. Conclua o Mapa da Bíblia em 7 dias para começar.')
        return
      }
    }
    track('day_start', { dia: day, revisao: isDayCompleted(progress, day, trail), trilha: trail })
    go({ name: 'lesson', day, trail, fromGuide })
    return true
  }

  function continueWithJesus(origin: string, fromGuide = false) {
    if (!paidAccess) {
      openOffer(origin)
      return
    }
    const nextMapDay = nextDay(progress, MAPA.total)
    if (nextMapDay !== null) {
      openDay(nextMapDay)
      return
    }
    const next = JESUS.visible.find((day) => day.status === 'publicado' && !isDayCompleted(progress, day.n, JESUS.id))
    if (!next) {
      toastMsg('Você está em dia com as lições disponíveis de Jesus em Ordem.')
      return
    }
    if (!isDayUnlocked(progress, next.n, today, JESUS.id, licoesPorDia(JESUS))) {
      toastMsg('A próxima lição libera amanhã.')
      return
    }
    openDay(next.n, JESUS.id, fromGuide)
  }

  function goHomeAfterLesson() {
    // A reading of A Bíblia em Ordem returns to the plan; everything else to the journey.
    exitLesson(route.name === 'done' ? backFrom(route.trail, route.fromGuide) : { name: 'home' })
  }
  const routeKey = route.name === 'lesson' || route.name === 'done' ? `${route.name}-${route.trail ?? ''}${route.day}` : route.name

  let screen: React.ReactNode
  switch (route.name) {
    case 'welcome':
      screen = (
        <WelcomeScreen
          onStart={() => {
            track('onboarding_start')
            go(progress.introSeen ? { name: 'diag' } : { name: 'intro' })
          }}
          onHasAccount={() => {
            const url = new URL(window.location.href)
            url.pathname = '/entrar'
            window.history.replaceState(null, '', url)
            go({ name: 'entrar' })
          }}
        />
      )
      break
    case 'intro':
      screen = (
        <IntroScreen
          onDone={() => {
            update((p) => ({ ...p, introSeen: true }))
            go({ name: 'diag' })
          }}
        />
      )
      break
    case 'diag':
      screen = (
        <DiagnosisScreen
          initial={progress.diagnosis ?? presetDiagnosis()}
          onBack={() => go({ name: 'welcome' })}
          onNext={(id) => {
            update((p) => ({ ...p, diagnosis: id }))
            track('diagnosis_answered', { opcao: id })
            go({ name: 'rec' })
          }}
        />
      )
      break
    case 'rec':
      screen = (
        <RecommendationScreen
          diagnosis={progress.diagnosis}
          onBack={() => go({ name: 'diag' })}
          onStart={() => {
            update((p) => ({ ...p, started: true }))
            openDay(1)
          }}
        />
      )
      break
    case 'home':
      screen = (
        <HomeScreen
          pilgrimage={pilgrimage}
          onTrail2={onTrail2}
          soundtrackActive={!bibleLookupOpen && !atlas}
          journeyHeadingRef={journeyHeading}
          journeyMapRef={journeyMap}
          onBelowMapChange={setBelowJourneyMap}
          onOpenDay={openDay}
          onOffer={openOffer}
          onContinueJesus={() => continueWithJesus('home')}
          onCollection={() => go({ name: 'collection' })}
          onBiblia={() => go({ name: 'biblia' })}
          onStudies={() => go({ name: 'estudos' })}
          onGroup={() => go({ name: 'grupo' })}
          onChurch={() => go({ name: 'minha_igreja' })}
          onProfile={() => go({ name: 'profile' })}
          onCharacter={(characterId) => showAtlas({ characterId })}
          onMapStudy={(id) => {
            if (id === JESUS.content) continueWithJesus('mapa_exploracao')
            else if (isStudy(id) && podeAcessar(id)) go({ name: 'estudo', id })
            else go({ name: 'estudos', featured: id })
          }}
        />
      )
      break
    case 'convite':
      screen = (
        <InviteScreen
          codigo={route.codigo}
          started={Object.keys(progress.completedDays).length > 0}
          onJourney={() => {
            window.history.replaceState(null, '', '/')
            update((p) => ({ ...p, started: true }))
            go({ name: 'home' })
            const next = nextDay(progress, MAPA.total)
            if (next !== null && isDayUnlocked(progress, next, today, MAPA.id, licoesPorDia(MAPA))) openDay(next)
          }}
          onStart={() => {
            window.history.replaceState(null, '', '/')
            // Someone new goes through the welcome, like any free visitor.
            go(progress.started ? { name: 'home' } : { name: 'welcome' })
          }}
          onOffer={openOffer}
        />
      )
      break
    case 'louvores':
      screen = <LouvoresScreen key={route.track ?? 'louvores'} initialTrack={route.track} onBack={() => go({ name: 'home' })} onOffer={openOffer} />
      break
    case 'downloads':
      screen = (
        <DownloadsScreen
          onBack={() => {
            if (window.location.pathname !== '/') window.history.replaceState(null, '', '/')
            go(progress.started ? { name: 'profile' } : { name: 'welcome' })
          }}
        />
      )
      break
    case 'biblia':
      screen = <BibleLibraryScreen initialTab={route.tab} onBack={() => go({ name: route.fromGuiaVerbo ? 'guia_verbo' : route.fromGuide ? 'guide' : 'home' })}
        onOpenDay={(n) => openDay(n, 'biblia-em-ordem', route.fromGuide)} onOffer={openOffer} />
      break
    case 'admin':
      screen = (
        <AdminScreen
          onBack={() => {
            window.history.replaceState(null, '', '/')
            go(progress.started ? { name: 'home' } : { name: 'welcome' })
          }}
        />
      )
      break
    case 'grupo':
      screen = (
        <GroupScreen
          onBack={() => {
            if (window.location.pathname !== '/') window.history.replaceState(null, '', '/')
            go(progress.started ? { name: 'home' } : { name: 'welcome' })
          }}
        />
      )
      break
    case 'minha_igreja':
      screen = (
        <ChurchScreen
          onBack={() => {
            if (window.location.pathname !== '/') window.history.replaceState(null, '', '/')
            go({ name: 'home' })
          }}
          onInvite={(codigo) => go({ name: 'igreja', codigo })}
          onSignIn={() => go({ name: 'entrar' })}
        />
      )
      break
    case 'igreja':
      screen = (
        <GroupJoinScreen
          codigo={route.codigo}
          onBack={() => {
            if (window.location.pathname !== '/') window.history.replaceState(null, '', '/')
            go(progress.started ? { name: 'home' } : { name: 'welcome' })
          }}
          onStart={() => {
            if (window.location.pathname !== '/') window.history.replaceState(null, '', '/')
            update((p) => ({ ...p, started: true }))
            go({ name: 'home' })
          }}
        />
      )
      break
    case 'estudos':
      screen = (
        <StudiesScreen
          onOffer={openOffer}
          featured={route.featured}
          onBack={() => {
            if (window.location.pathname !== '/') window.history.replaceState(null, '', '/')
            go({ name: route.fromGuide ? 'guide' : 'home' })
          }}
          onOpenStudy={(id) => go({ name: 'estudo', id, fromGuide: route.fromGuide })}
        />
      )
      break
    case 'estudo':
      screen = <StudyScreen key={route.id} id={route.id} onBack={() => go({ name: 'estudos', fromGuide: route.fromGuide })}
        onOpenDay={(n) => openDay(n, route.id, route.fromGuide)} onMapLesson={(n) => openDay(n)}
        onCharacter={(characterId) => showAtlas({ characterId })} />
      break
    case 'collection':
      screen = <CollectionScreen onBack={() => go({ name: route.fromGuide ? 'guide' : 'home' })} />
      break
    case 'diary':
      screen = <DiaryScreen />
      break
    case 'guide':
      screen = (
        <Suspense fallback={<p role="status" className="px-5 pt-6 text-sm text-ink-2">Carregando estudos…</p>}>
          <GuideScreen
            openTemple={route.openTemple}
            onAtlas={showAtlas}
            onCollection={() => go({ name: 'collection', fromGuide: true })}
            onBiblia={() => go({ name: 'biblia', fromGuide: true })}
            onStudies={() => go({ name: 'estudos', fromGuide: true })}
            onContinueJesus={() => continueWithJesus('guia_verbo', true)}
          />
        </Suspense>
      )
      break
    case 'guia_verbo':
      screen = (
        <Suspense fallback={<p role="status" className="px-5 pt-6 text-sm text-ink-2">Carregando GuiaVerbo…</p>}>
          <GuiaVerboScreen onJourney={() => go({ name: 'home' })}
            onReadingOrder={() => go({ name: 'biblia', fromGuiaVerbo: true })}
            onJesus={() => continueWithJesus('guia_verbo')} />
        </Suspense>
      )
      break
    case 'obrigado':
      screen = (
        <ThankYouScreen
          onStudies={() => {
            window.history.replaceState(null, '', '/')
            update((p) => ({ ...p, started: true }))
            go({ name: 'estudos' })
          }}
          onExpansion={(id) => {
            window.history.replaceState(null, '', '/')
            update((p) => ({ ...p, started: true }))
            if (id === 'guia-atlas') {
              go({ name: 'guide' })
              showAtlas({ view: 'home' })
            } else go({ name: 'estudo', id, fromGuide: true })
          }}
          onSetPassword={() => go({ name: 'ativar-conta', setPassword: true })}
          onOpenJesus={() => {
            window.history.replaceState(null, '', '/')
            update((p) => ({ ...p, started: true }))
            go({ name: 'home' })
            continueWithJesus('obrigado')
          }}
          onDownloads={() => {
            window.history.replaceState(null, '', '/downloads')
            go({ name: 'downloads' })
          }}
          onEnter={() => {
            window.history.replaceState(null, '', '/')
            update((p) => ({ ...p, started: true }))
            go(progress.started ? { name: 'home' } : { name: 'welcome' })
          }}
        />
      )
      break
    case 'entrar':
    case 'ativar-conta':
    case 'recuperar-senha':
      screen = (
        <AccountScreen
          key={route.name}
          purpose={route.name === 'ativar-conta' ? 'activation' : route.name === 'recuperar-senha' ? 'recovery' : undefined}
          showPasswordSetup={route.name === 'ativar-conta' && route.setPassword}
          onContinueFree={() => {
            window.history.replaceState(null, '', '/')
            go({ name: progress.started ? 'home' : 'welcome' })
          }}
          onBack={() => {
            const backToPurchase = route.name === 'ativar-conta' && !!auth.session
            window.history.replaceState(null, '', backToPurchase ? '/obrigado' : '/')
            go({ name: backToPurchase ? 'obrigado' : progress.started ? 'home' : 'welcome' })
          }}
          onDone={() => {
            const backToPurchase = route.name === 'ativar-conta'
            window.history.replaceState(null, '', backToPurchase ? '/obrigado' : '/')
            if (!backToPurchase) update((p) => ({ ...p, started: true, diagnosis: p.diagnosis ?? 'perco' }))
            go({ name: backToPurchase ? 'obrigado' : 'home' })
          }}
        />
      )
      break
    case 'profile':
      screen = <ProfileScreen onBack={() => go({ name: 'home' })} reminder={reminder} onReminderChange={changeReminder} installAvailable={!!installMethod}
        onInstall={installFromProfile}
        onShowIosGuide={() => setInstallPrompt({ method: 'ios', showSteps: true })} onOffer={openOffer} onDownloads={() => go({ name: 'downloads' })} onStudies={() => go({ name: 'estudos' })} />
      break
    case 'lesson':
      screen = (
        <LessonScreen
          key={`${route.trail ?? 'mapa'}-${route.day}`}
          dayN={route.day}
          trail={trailById(route.trail)}
          onExit={() => exitLesson(backFrom(route.trail, route.fromGuide))}
          onAtlas={atlasLessonOrigin ? undefined : (day) => showAtlas({ day })}
          onAtlasWorld={atlasAllowed && !atlasLessonOrigin ? (day) => showAtlas({ world: { day } }) : undefined}
          onOffer={openOffer}
          onOpenDay={(n) => openDay(n, route.trail, route.fromGuide)}
          onFinish={(firstTries, early) => {
            const result = early ?? completeDay(route.day, firstTries, trailById(route.trail))
            track('day_complete', { dia: route.day, primeiraVez: result.firstTime, trilha: route.trail })
            go({ name: 'done', day: route.day, result, trail: route.trail, fromGuide: route.fromGuide })
          }}
        />
      )
      break
    case 'done': {
      const main = !route.trail || route.trail === MAPA.id
      const trail = trailById(route.trail)
      const next = route.day + 1
      const perDay = licoesPorDia(trail)
      // Only the Mapa shows when tomorrow's lesson opens; the other trails offer the next one while today allows it.
      const hasNext = (main || perDay > 1) &&
        trail.visible.some((day) => day.n === next) && !isDayCompleted(progress, next, trail.id)
      const nextOpen = hasNext && isDayUnlocked(progress, next, today, trail.id, perDay)
      const nextUnlockAt = main && hasNext && !nextOpen ? mapDayUnlockAt(progress, next, today) : undefined
      screen = <DoneScreen dayN={route.day} trail={trail} result={route.result} onHome={goHomeAfterLesson}
        nextUnlockAt={nextUnlockAt}
        onAdvance={nextOpen ? () => openDay(next, route.trail, route.fromGuide) : undefined}
        onContinueJesus={main && route.day === MAPA.total ? () => continueWithJesus('conclusao_dia_7') : undefined} />
      break
    }
  }

  const lessonView = route.name === 'lesson' || route.name === 'done'
  const readableView = ['diary', 'guide', 'guia_verbo', 'biblia', 'collection', 'downloads', 'louvores', 'entrar', 'ativar-conta', 'recuperar-senha'].includes(route.name)

  return (
    <MotionConfig reducedMotion="user">
      <AtlasLaunchContext.Provider value={atlasAllowed && !atlasLessonOrigin ? showAtlas : undefined}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={routeKey}
          className={`flex min-h-0 flex-1 flex-col ${isTab(route.name) || route.name === 'profile' || route.name === 'biblia' ? 'desktop-app-content' : ''} ${lessonView ? 'map-lesson-content' : ''} ${readableView ? 'desktop-readable-content' : ''}`}
          variants={screenMotion.variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={screenMotion.transition}
        >
          <Leaving>{screen}</Leaving>
        </motion.div>
      </AnimatePresence>
      {(isTab(route.name) || route.name === 'profile' || route.name === 'biblia') && (
        <BottomNav
          current={isTab(route.name) ? route.name : undefined}
          onChange={(tab) => { setMenuOpen(false); go({ name: tab }) }}
          onSearch={() => { setMenuOpen(false); setBibleLookupOpen(true) }}
          onMenu={() => setMenuOpen((open) => !open)}
          menuOpen={menuOpen}
          menuActive={route.name === 'guia_verbo' || route.name === 'profile'}
          searchOpen={bibleLookupOpen}
          journeyShortcut={route.name === 'home' ? {
            label: belowJourneyMap ? 'Voltar ao mapa' : onTrail2 ? 'Ir para Jesus em Ordem' : 'Mais da jornada',
            direction: belowJourneyMap ? 'up' : 'down',
            onClick: () => {
              const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
              if (belowJourneyMap) {
                const map = journeyMap.current
                const activePin = !pilgrimage && map?.querySelector<HTMLElement>(`[data-node="${nextDay(progress, MAPA.total) ?? MAPA.total}"] button`)
                const target = activePin || map
                if (target) glideIntoView(target, activePin ? 'center' : 'start', smooth)
                map?.focus({ preventScroll: true })
              } else {
                const heading = journeyHeading.current
                heading?.focus({ preventScroll: true })
                const target = onTrail2 ? heading?.closest('section') : heading?.closest('[data-journey-summary]') ?? heading
                if (target instanceof HTMLElement) glideIntoView(target, 'start', smooth)
              }
            },
          } : undefined}
        />
      )}
      <QuickMenu open={menuOpen} onClose={() => setMenuOpen(false)} onNavigate={(destination) => go({ name: destination })} />
      {!lessonView && <NowPlaying aboveNav={isTab(route.name) || route.name === 'profile' || route.name === 'biblia'} belowHeader={route.name === 'home'} />}
      <SongPlayer hidden={lessonView} aboveNav={isTab(route.name) || route.name === 'profile' || route.name === 'biblia'} />
      <BibleLookup open={bibleLookupOpen} reference={sharedPassage} onClose={() => { setBibleLookupOpen(false); setSharedPassage(null) }} onToday={() => {
        const at = journeyNext(progress, paidAccess)
        const trailId = at && at.trail.id !== MAPA.id ? at.trail.id : undefined
        if (at && isDayUnlocked(progress, at.next.n, today, at.trail.id, licoesPorDia(at.trail))) return openDay(at.next.n, trailId)
        go({ name: 'home' })
        toastMsg(lastCompletedAny(progress) === today ? 'Lâmpada acesa hoje. A próxima lição libera amanhã.' : 'Sua próxima lição libera amanhã.')
      }} />
      <OfferSheet open={offerOpen} origem={offerOrigin} onClose={closeOffer} />
      {installPrompt && <InstallApp {...installPrompt}
        method={installPrompt.method === 'manual' && installMethod === 'native' ? 'native' : installPrompt.method}
        onClose={() => setInstallPrompt(null)} />}
      <AppUpdateNotice hidden={splash || !!(installPrompt || offerOpen || bibleLookupOpen || atlas || atlasOffer)} />
      <Sheet open={Boolean(atlasOffer) && !atlasAllowed} onClose={() => setAtlasOffer(null)} label="Atlas Bíblico">
        <div className="eyebrow">Atlas Bíblico</div>
        <h2 className="font-display text-2xl">{atlasOfferCopy[0]}</h2>
        <p className="mt-2 text-sm text-ink-2">{atlasOfferCopy[1]}</p>
        <button type="button" className="btn btn-ember atlas-unlock-button mt-4" onClick={() => {
          setAtlasOffer(null)
          openOffer(atlasOfferView ? `atlas-${atlasOfferView}` : 'guia-atlas')
        }}>
          <span className="atlas-unlock-kicker">
            {offer.fechada ? 'VER ACESSO ANUAL' : 'DESBLOQUEAR'} <LockIcon size={15} />
          </span>
          <strong>{offer.fechada ? atlasAccessOffer.preco : `Acesso Semeador · ${atlasAccessOffer.preco}`}</strong>
        </button>
        {atlasCheckout ? (
          <a href={atlasCheckout} target="_blank" rel="noreferrer"
            className="btn btn-ghost mt-2">Comprar o guia avulso</a>
        ) : null}
        <p className="mt-2 text-sm text-ink-2">Acesso por {OFERTA.duracaoMeses} meses. Sem cobrança automática.</p>
        <button type="button" className="mt-2 min-h-11 text-sm font-bold text-ember-ink" onClick={() => setAtlasOffer(null)}>Voltar</button>
      </Sheet>
      {atlas && atlasAllowed && <Suspense fallback={null}>
        <CharacterAtlas entry={atlas.entry} open={atlas.open} onClose={() => setAtlas(null)} onLesson={openAtlasLesson} />
      </Suspense>}
      {import.meta.env.DEV && <DevPanel />}
      {splash && <Splash onDone={() => setSplash(false)} />}
      </AtlasLaunchContext.Provider>
    </MotionConfig>
  )
}

const isTab = (name: string): name is Tab => name === 'home' || name === 'diary' || name === 'guide' || name === 'guia_verbo'
