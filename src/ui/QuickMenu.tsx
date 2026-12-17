// The "Menu" tab: every main function one tap away (profile, GuiaVerbo, the Bible, the church,
// studies, symbols, downloads) and the quick settings. It opens as a drop that leaps out of the
// tab and swells into a balloon still pointing at it, and it is sucked back in when it closes.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, type ReactNode } from 'react'
import { useAccess } from '../access/AccessContext'
import { useChurchGroup } from '../access/group'
import { soundManager } from '../sound/SoundManager'
import { useNarrationOn } from '../sound/useNarration'
import { useMuted } from '../sound/useSound'
import { BookOpenAnim, BookmarkBookAnim, GroupAnim, IconRun, NoteAnim, SparkleAnim, StepsAnim } from './AnimatedIcons'
import { Switch } from './Glass'
import { BalloonGlass, useBalloon } from './Balloon'
import { ChevronIcon, DownloadIcon, NavGuideVerbo } from './icons'
import './QuickMenu.css'

export type MenuDestination = 'profile' | 'guia_verbo' | 'biblia' | 'minha_igreja' | 'estudos' | 'collection' | 'downloads' | 'grupo' | 'louvores'

const PLAN_LABEL = {
  gratuito: 'Plano gratuito',
  fundador: 'Acesso Semeador',
  vitalicio: 'Semeador Vitalício',
  anual: 'Acesso anual',
  mensal: 'Plano mensal',
  igreja: 'Licença Igreja',
  convidado: 'Presente de 30 dias',
} as const

interface PanelProps {
  onClose(): void
  onNavigate(destination: MenuDestination): void
}

export function QuickMenu({ open, ...props }: PanelProps & { open: boolean }) {
  return <AnimatePresence>{open && <MenuBalloon key="quick-menu" {...props} />}</AnimatePresence>
}

function MenuBalloon({ onClose, onNavigate }: PanelProps) {
  const reduced = Boolean(useReducedMotion())
  const { plano } = useAccess()
  const { group } = useChurchGroup()
  const muted = useMuted()
  const narrationOn = useNarrationOn()
  const { panel, glass, content, isPresent } = useBalloon({ anchor: () => document.querySelector('[data-tab="menu"]'), reduced })
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close.current()
    window.addEventListener('keydown', onKey)
    const focus = window.setTimeout(() => content.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }), reduced ? 50 : 420)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(focus)
    }
  }, [content, reduced])
  const go = (destination: MenuDestination) => {
    onClose()
    onNavigate(destination)
  }

  const tiles: { id: MenuDestination; label: string; tone: string; icon: ReactNode }[] = [
    { id: 'guia_verbo', label: 'GuiaVerbo', tone: 'ember', icon: <NavGuideVerbo active /> },
    { id: 'biblia', label: 'Bíblia', tone: 'sky', icon: <BookOpenAnim /> },
    { id: 'minha_igreja', label: 'Minha igreja', tone: 'olive', icon: <GroupAnim /> },
    { id: 'estudos', label: 'Estudos por livro', tone: 'plum', icon: <BookmarkBookAnim /> },
    { id: 'collection', label: 'Símbolos', tone: 'wine', icon: <SparkleAnim /> },
    { id: 'louvores', label: 'Louvores', tone: 'gold', icon: <NoteAnim /> },
    { id: 'downloads', label: 'Downloads', tone: 'ink', icon: <DownloadIcon size={22} /> },
  ]
  if (group.papel === 'lider' && group.ativo) tiles.push({ id: 'grupo', label: 'Painel do grupo', tone: 'gold', icon: <StepsAnim /> })

  return (
    <>
      <motion.button type="button" className="quick-menu-backdrop" aria-label="Fechar menu" tabIndex={-1} onClick={onClose}
        initial={{ opacity: 0 }} animate={{ opacity: isPresent ? 1 : 0 }} transition={{ duration: .2 }} />
      {/* Not a motion element: an animated opacity on the glass's parent would switch its blur off. */}
      <div ref={panel} id="menu-rapido" role="dialog" aria-modal="true" aria-label="Menu" className="quick-menu"
        style={reduced ? { opacity: isPresent ? 1 : 0, transition: 'opacity .15s' } : undefined}>
        <BalloonGlass glass={glass} />
        <div ref={content} className="quick-menu-clip">
          <div className="quick-menu-content">
            <button type="button" className="quick-menu-profile" onClick={() => go('profile')}>
              <span className="quick-menu-avatar" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="8.5" r="4" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></svg>
              </span>
              <span className="min-w-0 flex-1">
                <strong>Meu perfil</strong>
                <small>{PLAN_LABEL[plano.kind]} · progresso, família e ajustes</small>
              </span>
              <ChevronIcon size={16} />
            </button>

            <h2 className="quick-menu-title">Acesso rápido</h2>
            <ul className="quick-menu-grid">
              {tiles.map((tile, index) => (
                <li key={tile.id}>
                  <motion.button type="button" className="quick-menu-tile" data-tone={tile.tone} onClick={() => go(tile.id)}
                    initial={reduced ? false : { opacity: 0, y: 22, scale: .7 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ delay: reduced ? 0 : .2 + index * .04, type: 'spring', stiffness: 420, damping: 19, mass: .8 }}>
                    <span className="quick-menu-icon" aria-hidden="true"><span className="kit-shape"><IconRun run={1}>{tile.icon}</IconRun></span></span>
                    <span>{tile.label}</span>
                  </motion.button>
                </li>
              ))}
            </ul>

            <h2 className="quick-menu-title">Ajustes rápidos</h2>
            <div className="quick-menu-settings">
              <div className="quick-menu-setting">
                <span>Som</span>
                <Switch label="Som" checked={!muted} onChange={() => {
                  soundManager.toggleMuted()
                  if (muted) soundManager.play('tap')
                }} />
              </div>
              <div className="quick-menu-setting">
                <span>Narração em voz</span>
                <Switch label="Narração em voz" checked={narrationOn} onChange={() => soundManager.setNarration(!narrationOn)} />
              </div>
              <button type="button" className="quick-menu-more" onClick={() => go('profile')}>Todos os ajustes <ChevronIcon size={14} /></button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
