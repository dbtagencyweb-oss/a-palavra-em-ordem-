// Reader chrome: reading preferences, the glass control that morphs into its panel,
// and the "Aa" panel itself (size, spacing, theme, reading mode, extras).
import { AnimatePresence, motion, useReducedMotion, type Transition } from 'framer-motion'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { SPRING } from './motion'

export const FONT_SIZES = [16, 18, 20, 22, 24, 26]
export const LEADINGS = [
  { id: 'compacto', label: 'Espaçamento compacto', value: 1.55, gap: 3 },
  { id: 'padrao', label: 'Espaçamento padrão', value: 1.75, gap: 4.5 },
  { id: 'amplo', label: 'Espaçamento amplo', value: 2, gap: 6 },
] as const
export const READER_THEMES = [
  { id: 'auto', label: 'Automático' },
  { id: 'claro', label: 'Claro' },
  { id: 'pergaminho', label: 'Pergaminho' },
  { id: 'noite', label: 'Noite' },
] as const

export type ReaderTheme = (typeof READER_THEMES)[number]['id']
export type ReaderLeading = (typeof LEADINGS)[number]['id']
export type ReaderMode = 'corrido' | 'versiculo'

const KEYS = { size: 'pao:leitor:tamanho', leading: 'pao:leitor:espaco', theme: 'pao:leitor:tema', mode: 'pao:leitor:modo', original: 'pao:leitor:original' }

function read<T>(key: string, accept: (value: string) => T | undefined, fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    return (value !== null && accept(value)) || fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Preferences still apply to the open reader.
  }
}

const darkQuery = '(prefers-color-scheme: dark)'
function subscribeDark(change: () => void) {
  const media = window.matchMedia?.(darkQuery)
  media?.addEventListener('change', change)
  return () => media?.removeEventListener('change', change)
}
const prefersDark = () => !!window.matchMedia?.(darkQuery).matches

/** Reading preferences, kept on the device and shared by every reader. */
export function useReaderPrefs() {
  const [fontSize, setFontSize] = useState(() => read(KEYS.size, (v) => FONT_SIZES.find((size) => size === Number(v)), 18))
  const [leading, setLeadingState] = useState<ReaderLeading>(() => read(KEYS.leading, (v) => LEADINGS.find((item) => item.id === v)?.id, 'padrao'))
  const [theme, setThemeState] = useState<ReaderTheme>(() => read(KEYS.theme, (v) => READER_THEMES.find((item) => item.id === v)?.id, 'claro'))
  const [mode, setModeState] = useState<ReaderMode>(() => read(KEYS.mode, (v) => (v === 'versiculo' || v === 'corrido' ? v : undefined), 'corrido'))
  const [original, setOriginalState] = useState(() => read(KEYS.original, (v) => v === '1', false))
  const dark = useSyncExternalStore(subscribeDark, prefersDark, () => false)

  return {
    fontSize,
    changeFont(step: number) {
      const next = FONT_SIZES[FONT_SIZES.indexOf(fontSize) + step]
      if (!next) return
      setFontSize(next)
      write(KEYS.size, String(next))
    },
    leading,
    leadingValue: LEADINGS.find((item) => item.id === leading)!.value,
    setLeading(next: ReaderLeading) { setLeadingState(next); write(KEYS.leading, next) },
    theme,
    resolvedTheme: (theme === 'auto' ? (dark ? 'noite' : 'claro') : theme) as Exclude<ReaderTheme, 'auto'>,
    setTheme(next: ReaderTheme) { setThemeState(next); write(KEYS.theme, next) },
    mode,
    setMode(next: ReaderMode) { setModeState(next); write(KEYS.mode, next) },
    original,
    setOriginal(next: boolean) { setOriginalState(next); write(KEYS.original, next ? '1' : '0') },
  }
}

type ViewTransitionDocument = Document & { startViewTransition?: (update: () => void) => { ready: Promise<void>; finished: Promise<void> } }

/** Runs a theme change as a circular reveal from the tapped control, where the browser supports it. */
export function revealChange(origin: HTMLElement | null, reduced: boolean, change: () => void) {
  const doc = document as ViewTransitionDocument
  if (reduced || !origin || !doc.startViewTransition) {
    change()
    return
  }
  const box = origin.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  document.documentElement.dataset.readerReveal = ''
  const transition = doc.startViewTransition(() => flushSync(change))
  transition.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 560, easing: 'cubic-bezier(.32,.72,0,1)', pseudoElement: '::view-transition-new(root)' },
    )
  }).catch(() => undefined)
  // Keep the default cross-fade off until the whole transition is gone, or it flashes at the end.
  transition.finished.catch(() => undefined).finally(() => { delete document.documentElement.dataset.readerReveal })
}

const MORPH: Transition = SPRING

function useMorph() {
  const reduced = useReducedMotion()
  return { reduced: !!reduced, transition: reduced ? { duration: .15 } : MORPH }
}

/** The glass behind a header control. While its panel is open, the glass belongs to the panel. */
export function GlassTrigger({ morphId, open, className = '', children, ...button }: {
  morphId: string
  open: boolean
  className?: string
  children: ReactNode
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'>) {
  const { reduced, transition } = useMorph()
  return (
    <button type="button" {...button} aria-expanded={open} className={`reader-trigger reader-press ${className}`}>
      {(!open || reduced) && <motion.span layoutId={reduced ? undefined : morphId} className="reader-glass" style={{ borderRadius: 999 }} transition={transition} aria-hidden="true" />}
      <span className="reader-trigger-content">{children}</span>
    </button>
  )
}

/** A panel that grows out of its trigger's glass (shared layout) and melts back into it on close. */
export function GlassPanel({ morphId, open, onClose, label, side, children }: {
  morphId: string
  open: boolean
  onClose(): void
  label: string
  side: 'left' | 'right'
  children: ReactNode
}) {
  const { reduced, transition } = useMorph()
  const panel = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    opener.current = document.activeElement as HTMLElement | null
    const frame = requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }))
    return () => {
      cancelAnimationFrame(frame)
      opener.current?.focus({ preventScroll: true })
    }
  }, [open])

  return (
    <AnimatePresence>
      {open && <>
        <motion.div key="scrim" className="reader-scrim" onPointerDown={onClose} aria-hidden="true"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .2 }} />
        <div key="panel" ref={panel} role="dialog" aria-label={label} tabIndex={-1} data-side={side} className="reader-panel"
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            event.stopPropagation()
            onClose()
          }}>
          <motion.span layoutId={reduced ? undefined : morphId} className="reader-glass reader-glass-panel" style={{ borderRadius: 26 }} aria-hidden="true"
            initial={reduced ? { opacity: 0 } : undefined} animate={reduced ? { opacity: 1 } : undefined}
            exit={reduced ? { opacity: 0 } : undefined} transition={transition} />
          <motion.div className="reader-panel-content"
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: .94, filter: 'blur(7px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: .96, filter: 'blur(5px)', transition: { duration: .14 } }}
            transition={reduced ? { duration: .15 } : { delay: .05, duration: .3, ease: [0.22, 1, 0.36, 1] }}>
            {children}
          </motion.div>
        </div>
      </>}
    </AnimatePresence>
  )
}

export function AaIcon() {
  return <span aria-hidden="true" className="reader-aa">A<small>a</small></span>
}

function LinesIcon({ gap }: { gap: number }) {
  const top = 12 - gap * 1.5
  return <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    {[0, 1, 2, 3].map((row) => <path key={row} d={`M5 ${top + row * gap}h14`} />)}
  </svg>
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange(next: boolean): void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="reader-row reader-press">
      <span className="min-w-0 flex-1 text-left">
        <span className="block">{label}</span>
        {hint && <small className="reader-row-hint">{hint}</small>}
      </span>
      <span className="reader-switch" aria-hidden="true"><i /></span>
    </button>
  )
}

export function ReaderSettings({ prefs, onTheme, showOriginal, showAtlas, atlasLinks, onAtlasLinks, onOffline }: {
  prefs: ReturnType<typeof useReaderPrefs>
  onTheme(theme: ReaderTheme, origin: HTMLElement): void
  showOriginal: boolean
  showAtlas: boolean
  atlasLinks: boolean
  onAtlasLinks(next: boolean): void
  onOffline(): void
}) {
  const index = FONT_SIZES.indexOf(prefs.fontSize)
  const step = (delta: number) => prefs.changeFont(delta)

  return <>
    <div className="reader-segment reader-size" role="group" aria-label="Tamanho da letra">
      <button type="button" aria-label="Diminuir letra" disabled={index <= 0} onClick={() => step(-1)} className="reader-press"><span className="text-[13px]">A</span></button>
      <span aria-live="polite" className="reader-size-value">{prefs.fontSize} pt</span>
      <button type="button" aria-label="Aumentar letra" disabled={index >= FONT_SIZES.length - 1} onClick={() => step(1)} className="reader-press"><span className="text-[21px]">A</span></button>
    </div>

    <div className="reader-segment" role="radiogroup" aria-label="Espaçamento entre linhas">
      {LEADINGS.map((item) => (
        <button key={item.id} type="button" role="radio" aria-checked={prefs.leading === item.id} aria-label={item.label}
          onClick={() => prefs.setLeading(item.id)} className="reader-press">
          {prefs.leading === item.id && <motion.span layoutId="reader-leading-pill" className="reader-pill" transition={MORPH} />}
          <LinesIcon gap={item.gap} />
        </button>
      ))}
    </div>

    <div className="reader-themes" role="radiogroup" aria-label="Tema de leitura">
      {READER_THEMES.map((item) => (
        <button key={item.id} type="button" role="radio" aria-checked={prefs.theme === item.id}
          onClick={(event) => onTheme(item.id, event.currentTarget)} className="reader-theme reader-press" data-theme-swatch={item.id}>
          <span className="reader-swatch" aria-hidden="true" />
          <small>{item.label}</small>
        </button>
      ))}
    </div>

    <div className="reader-segment reader-modes" role="radiogroup" aria-label="Modo de leitura">
      {([['corrido', 'Texto corrido'], ['versiculo', 'Um versículo por vez']] as const).map(([id, label]) => (
        <button key={id} type="button" role="radio" aria-checked={prefs.mode === id} onClick={() => prefs.setMode(id)} className="reader-press">
          {prefs.mode === id && <motion.span layoutId="reader-mode-pill" className="reader-pill" transition={MORPH} />}
          <span className="relative">{label}</span>
        </button>
      ))}
    </div>

    <div className="reader-rows">
      {showOriginal && <Toggle label="Palavras no original" hint="Grego e hebraico ao tocar na palavra" checked={prefs.original} onChange={prefs.setOriginal} />}
      {showAtlas && <Toggle label="Nomes no Atlas" hint="Pessoas e lugares abrem fichas" checked={atlasLinks} onChange={onAtlasLinks} />}
      <button type="button" className="reader-row reader-press" onClick={onOffline}>
        <span className="min-w-0 flex-1 text-left">
          <span className="block">Versão e leitura offline</span>
          <small className="reader-row-hint">Bíblia Livre · baixar para ler sem internet</small>
        </span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
      </button>
    </div>
    <p className="reader-tip">Toque no número do versículo para marcar ou anotar.</p>
  </>
}
