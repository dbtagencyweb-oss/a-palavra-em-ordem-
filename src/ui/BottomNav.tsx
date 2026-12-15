// Bottom navigation, in the style of the Gatedo app: a dark ink bar from edge to edge (square
// ends, running to the bottom of the screen), gold icons, and a raised round button in a notch at
// the center for quick Scripture lookup.
import { motion, useReducedMotion } from 'framer-motion'
import { FlameSearchIcon, NavDiary, NavGuideVerbo, NavJourney, NavStudies } from './icons'
import { Logo } from './Logo'
import { SPRING } from './motion'

const SEARCH_GLASS = 'search-glass'
/** Trial: the bar's top edge follows the logo's open page (as the landing page's dividers do).
 *  'notch' brings back the round notch around the flame. */
const NAV_SHAPE: 'page' | 'notch' = 'page'
/** Top edge from the base-bottom-bar.svg template (viewBox 493.22×89.4), left half mirrored so
 *  the fold sits dead center. The same curve masks the bar in index.css. */
const PAGE_EDGE = 'M0 0C15.83 59.34 173.8 40.98 228.58 70.31C238.05 75.38 243.5 80.22 245.6 88.61C245.71 89.08 246.12 89.4 246.61 89.4C247.1 89.4 247.51 89.08 247.62 88.61C249.72 80.22 255.17 75.38 264.64 70.31C319.42 40.98 477.39 59.34 493.22 0'

export type Tab = 'home' | 'diary' | 'guide' | 'guia_verbo'

const TABS: { id: Tab; label: string; icon: (active: boolean) => React.ReactNode }[] = [
  { id: 'home', label: 'Jornada', icon: (a) => <NavJourney active={a} /> },
  { id: 'diary', label: 'Diário', icon: (a) => <NavDiary active={a} /> },
  { id: 'guide', label: 'Estudos', icon: (a) => <NavStudies active={a} /> },
  { id: 'guia_verbo', label: 'GuiaVerbo', icon: (a) => <NavGuideVerbo active={a} /> },
]

interface Props {
  current?: Tab
  onChange(tab: Tab): void
  onSearch(): void
  /** While the search is open its panel owns the button's glass (shared-layout morph). */
  searchOpen?: boolean
  journeyShortcut?: { label: string; direction: 'up' | 'down'; onClick(): void }
}

export function BottomNav({ current, onChange, onSearch, searchOpen = false, journeyShortcut }: Props) {
  const reduced = useReducedMotion()

  const tab = (t: (typeof TABS)[number]) => {
    const active = t.id === current
    return (
      <button
        key={t.id}
        type="button"
        onClick={() => !active && onChange(t.id)}
        aria-current={active ? 'page' : undefined}
        className={`nav-tab relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-[3px] text-[10.5px] font-bold tracking-[0.02em] ${active ? 'is-active' : ''}`}
      >
        <motion.span whileTap={reduced ? undefined : { scale: 0.8 }} transition={{ type: 'spring', stiffness: 620, damping: 24 }} className="grid place-items-center">
          {t.icon(active)}
        </motion.span>
        {t.label}
        {active && <motion.span layoutId="nav-indicator" className="nav-indicator" transition={{ type: 'spring', stiffness: 430, damping: 38 }} />}
      </button>
    )
  }

  return (
    <nav className="absolute inset-x-0 bottom-0 z-[15]" aria-label="Navegação principal" data-testid="barra-inferior">
      <div className="desktop-nav-brand hidden">
        <Logo layout="horizontal" className="h-11 w-auto" />
      </div>
      <div className="nav-bar" data-shape={NAV_SHAPE}>
        {NAV_SHAPE === 'page' ? (
          /* Gold hairline along the open-page edge, meeting at the spine under the flame. */
          <svg className="nav-page-edge pointer-events-none absolute inset-x-0 top-0 w-full" viewBox="0 0 493.22 89.4" preserveAspectRatio="none" aria-hidden="true">
            <path d={PAGE_EDGE} fill="none" stroke="rgba(229,180,151,0.55)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
          </svg>
        ) : (
          /* Gold hairline along the top edge, dipping with the notch. */
          <svg className="pointer-events-none absolute left-1/2 top-0 h-[36px] w-[100px] -translate-x-1/2" viewBox="0 0 100 36" aria-hidden="true">
            <path d="M0 0.6C18 0.6 21 33.6 50 33.6C79 33.6 82 0.6 100 0.6" fill="none" stroke="rgba(229,180,151,0.4)" strokeWidth="1" />
          </svg>
        )}
        <div className="nav-links relative z-[2] grid h-[60px] grid-cols-[minmax(0,1fr)_80px_minmax(0,1fr)] items-stretch px-1">
          <div className="flex">{TABS.slice(0, 2).map(tab)}</div>
          <div className="nav-gap w-[80px] flex-none" aria-hidden="true" />
          <div className="flex">{TABS.slice(2).map(tab)}</div>
        </div>
      </div>

      <div className="nav-search absolute left-1/2 top-[-26px] z-[3] -translate-x-1/2" data-shape={NAV_SHAPE}>
        {!searchOpen && !reduced && <motion.span layoutId={SEARCH_GLASS} className="search-glass search-glass-button" style={{ borderRadius: 999 }} transition={SPRING} aria-hidden="true" />}
        <motion.button
          type="button"
          onClick={onSearch}
          aria-label="Buscar na Bíblia"
          aria-haspopup="dialog"
          whileTap={reduced ? undefined : { scale: 0.9 }}
          className="nav-flame grid h-[54px] w-[54px] place-items-center rounded-full text-gold-soft"
        >
          <FlameSearchIcon className="h-[42px] w-[42px]" />
          <span className="desktop-nav-label hidden">Buscar na Bíblia</span>
        </motion.button>
      </div>
      {journeyShortcut && (
        <button type="button" className="nav-jesus-shortcut" data-direction={journeyShortcut.direction} onClick={journeyShortcut.onClick} aria-label={journeyShortcut.label} title={journeyShortcut.label}>
          <span>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m5 9 7 7 7-7" />
            </svg>
          </span>
          <span className="desktop-nav-label hidden">{journeyShortcut.label}</span>
        </button>
      )}
    </nav>
  )
}
