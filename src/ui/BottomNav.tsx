// Bottom navigation, in the style of the Gatedo app: a dark ink bar from edge to edge (square
// ends, running to the bottom of the screen), gold icons, and a raised round button in a notch at
// the center for quick Scripture lookup.
import { motion, useReducedMotion } from 'framer-motion'
import { FlameSearchIcon, NavDiary, NavJourney, NavStudies } from './icons'
import { Logo } from './Logo'

/** Trial: the bar's top edge follows the logo's open page (as the landing page's dividers do).
 *  'notch' brings back the round notch around the flame. */
const NAV_SHAPE: 'page' | 'notch' = 'page'
/** Top edge from the base-bottom-bar.svg template (viewBox 493.22×89.4), left half mirrored so
 *  the fold sits dead center. The same curve masks the bar in index.css. */
const PAGE_EDGE = 'M0 0C15.83 59.34 173.8 40.98 228.58 70.31C238.05 75.38 243.5 80.22 245.6 88.61C245.71 89.08 246.12 89.4 246.61 89.4C247.1 89.4 247.51 89.08 247.62 88.61C249.72 80.22 255.17 75.38 264.64 70.31C319.42 40.98 477.39 59.34 493.22 0'

export type Tab = 'home' | 'diary' | 'guide' | 'guia_verbo'

type NavItem = { id: Tab | 'menu'; label: string; icon: (active: boolean) => React.ReactNode }
const TABS: NavItem[] = [
  { id: 'home', label: 'Jornada', icon: (a) => <NavJourney active={a} /> },
  { id: 'diary', label: 'Diário', icon: (a) => <NavDiary active={a} /> },
  { id: 'guide', label: 'Estudos', icon: (a) => <NavStudies active={a} /> },
  { id: 'menu', label: 'Menu', icon: (a) => <NavMenu active={a} /> },
]

/** Four rounded tiles: everything else in the app. */
function NavMenu({ active }: { active: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      {[[3, 3], [13.5, 3], [3, 13.5], [13.5, 13.5]].map(([x, y], index) => (
        <rect key={index} x={x} y={y} width="7.5" height="7.5" rx="2.6" fill={active && index === 0 ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" />
      ))}
    </svg>
  )
}
interface Props {
  current?: Tab
  onChange(tab: Tab): void
  onSearch(): void
  /** While the search is open the button's shield is the tail of its balloon (BibleLookup). */
  searchOpen?: boolean
  journeyShortcut?: { label: string; direction: 'up' | 'down'; onClick(): void }
  /** The Menu tab: opens the quick menu; lit while it is open or on a screen it leads to. */
  onMenu(): void
  menuOpen?: boolean
  menuActive?: boolean
}

export function BottomNav({ current, onChange, onSearch, searchOpen = false, journeyShortcut, onMenu, menuOpen = false, menuActive = false }: Props) {
  const reduced = useReducedMotion()

  // The lit tab: the Menu while its panel is open (or on a screen it leads to), else the route's tab.
  const lit: NavItem['id'] | undefined = menuOpen || (menuActive && !isNavTab(current)) ? 'menu' : current

  const tab = (t: NavItem) => {
    const active = t.id === lit
    const menu = t.id === 'menu'
    return (
      <button
        key={t.id}
        type="button"
        data-tab={t.id}
        onClick={() => (menu ? onMenu() : !active || menuOpen ? onChange(t.id as Tab) : undefined)}
        aria-current={active && !menu ? 'page' : undefined}
        aria-expanded={menu ? menuOpen : undefined}
        aria-controls={menu && menuOpen ? 'menu-rapido' : undefined}
        aria-haspopup={menu ? 'dialog' : undefined}
        className={`nav-tab relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-[3px] text-[10.5px] font-bold tracking-[0.02em] ${active ? 'is-active' : ''}`}
      >
        {/* The bar under the label slides to the tab you tap, stretching on the way. The icon's
            glow and its short animation are in index.css. */}
        {active && (
          <motion.span layoutId="nav-mark" className="nav-mark" aria-hidden="true" transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 30 }}>
            <motion.span key={t.id} className="nav-mark-bar"
              initial={reduced ? false : { scaleX: 2.1, scaleY: .5 }}
              animate={{ scaleX: 1, scaleY: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 14, mass: .7 }} />
          </motion.span>
        )}
        <motion.span whileTap={reduced ? undefined : { scale: 0.8 }} transition={{ type: 'spring', stiffness: 620, damping: 24 }} className="nav-tab-icon relative z-[1] grid place-items-center">
          {t.icon(active)}
        </motion.span>
        <span className="relative z-[1]">{t.label}</span>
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

      <div className="nav-search absolute left-1/2 top-[-26px] z-[3] -translate-x-1/2" data-shape={NAV_SHAPE} data-open={searchOpen || undefined}>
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

const isNavTab = (tab: Tab | undefined) => tab === 'home' || tab === 'diary' || tab === 'guide'
