// App-wide controls in the reader's language: a large title that folds into a glass bar,
// a segmented control with a sliding pill, and a glass menu that replaces native selects.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { PageEdge } from './PageEdge'
import { SPRING } from './motion'

/** Large title (eyebrow, title, subtitle). Once it scrolls away, a glass bar with the title takes its place. */
export function ScreenHeader({ eyebrow, title, subtitle, as: Heading = 'h1', leading, children, className = '' }: {
  eyebrow?: ReactNode
  title: string
  subtitle?: ReactNode
  as?: 'h1' | 'h2'
  /** Shown above the eyebrow (an avatar, an emblem). */
  leading?: ReactNode
  children?: ReactNode
  className?: string
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [folded, setFolded] = useState(false)

  useEffect(() => {
    const element = heading.current
    const root = element?.closest('.screen')
    if (!element || !root || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      const rootTop = entry.rootBounds?.top ?? 0
      setFolded(!entry.isIntersecting && entry.boundingClientRect.top < rootTop)
    }, { root, rootMargin: '-46px 0px 0px 0px', threshold: 0 })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return <>
    <div className="kit-bar-anchor" aria-hidden="true">
      <div className="kit-bar" data-shown={folded || undefined}>{title}</div>
    </div>
    <div className="kit-header-frame">
      <header className={`kit-header ${className}`}>
        {leading}
        {eyebrow && <p className="kit-eyebrow">{eyebrow}</p>}
        <Heading ref={heading} className="kit-title">{title}</Heading>
        {subtitle && <p className="kit-subtitle">{subtitle}</p>}
        {children}
        <PageEdge shape="nav" color="var(--kit-header-bg)" className="kit-header-edge" />
      </header>
    </div>
  </>
}

/** Segmented control. As tabs, each item controls a panel; as a radio group, it picks a value. */
export function Segmented<T extends string>({ items, value, onChange, label, kind = 'tabs', className = '' }: {
  items: readonly { id: T; label: ReactNode; ariaLabel?: string; controls?: string }[]
  value: T
  onChange(next: T): void
  label: string
  kind?: 'tabs' | 'radio'
  className?: string
}) {
  const reduced = useReducedMotion()
  const pillId = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const tabs = kind === 'tabs'

  function move(from: number, delta: number) {
    const next = (from + delta + items.length) % items.length
    refs.current[next]?.focus()
    onChange(items[next].id)
  }

  return (
    <div role={tabs ? 'tablist' : 'radiogroup'} aria-label={label} className={`kit-segment ${className}`}>
      {items.map((item, index) => {
        const on = item.id === value
        return (
          <button key={item.id} ref={(node) => { refs.current[index] = node }} type="button"
            role={tabs ? 'tab' : 'radio'} aria-label={item.ariaLabel} aria-controls={item.controls}
            {...(tabs ? { 'aria-selected': on } : { 'aria-checked': on })}
            tabIndex={on ? 0 : -1}
            onClick={() => !on && onChange(item.id)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); move(index, 1) }
              if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); move(index, -1) }
            }}>
            {on && <motion.span layoutId={reduced ? undefined : pillId} className="kit-pill" transition={SPRING} aria-hidden="true" />}
            <span>{item.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/** iOS-like switch: the knob springs across. Sound is left to the caller (data-sound="none"). */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange(): void; label: string }) {
  const reduced = useReducedMotion()
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} data-sound="none" onClick={onChange} className="kit-switch">
      <motion.span layout transition={reduced ? { duration: 0 } : SPRING} aria-hidden="true" />
    </button>
  )
}

/** Progress meter whose fill springs to its new width. Decorative: give the value to assistive tech elsewhere. */
export function Meter({ value, from, tone, className = '' }: { value: number; from?: number; tone?: 'dark'; className?: string }) {
  const reduced = useReducedMotion()
  const pct = (v: number) => `${Math.max(0, Math.min(1, v)) * 100}%`
  return (
    <div className={`kit-meter ${className}`} data-tone={tone} aria-hidden="true">
      <motion.i initial={from === undefined || reduced ? false : { width: pct(from) }} animate={{ width: pct(value) }} transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 160, damping: 24 }} />
    </div>
  )
}

const Chevron = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
)

export interface GlassOption<T extends string> { value: T; label: string }

/**
 * Select-only combobox: a glass pill that opens a glass menu grown from it, like an iOS menu.
 * Keyboard: arrows, Home/End, Enter/Space to pick, Esc or Tab to close.
 */
export function GlassSelect<T extends string>({ label, value, options, onChange, tone = 'light', className = '', placeholder }: {
  label: string
  value: T
  options: readonly GlassOption<T>[]
  onChange(next: T): void
  tone?: 'light' | 'dark' | 'bare'
  className?: string
  placeholder?: string
}) {
  const reduced = useReducedMotion()
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [place, setPlace] = useState<{ left: number; top?: number; bottom?: number; minWidth: number; up: boolean } | null>(null)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const selected = options.find((option) => option.value === value)

  useLayoutEffect(() => {
    if (!open || !button.current) return
    const device = (button.current.closest('.device') as HTMLElement | null) ?? document.body
    const frame = device.getBoundingClientRect()
    const box = button.current.getBoundingClientRect()
    const up = box.top - frame.top > frame.bottom - box.bottom
    const minWidth = Math.max(box.width, 190)
    const left = Math.min(Math.max(8, box.left - frame.left), frame.width - minWidth - 8)
    setHost(device)
    setPlace(up
      ? { left, bottom: frame.bottom - box.top + 6, minWidth, up }
      : { left, top: box.bottom - frame.top + 6, minWidth, up })
    setActive(Math.max(0, options.findIndex((option) => option.value === value)))
  }, [open, options, value])

  useEffect(() => {
    if (!open || !place) return
    const frame = requestAnimationFrame(() => menu.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [open, place])

  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  function close(refocus = true) {
    setOpen(false)
    if (refocus) button.current?.focus({ preventScroll: true })
  }

  function pick(index: number) {
    const option = options[index]
    if (option && option.value !== value) onChange(option.value)
    close()
  }

  const menuNode = open && place && host && [
      <div key="scrim" className="kit-menu-scrim" onPointerDown={() => close()} aria-hidden="true" />,
      <motion.div key="menu" ref={menu} id={listId} role="listbox" aria-label={label} tabIndex={-1}
        aria-activedescendant={`${listId}-${active}`} data-tone={tone === 'dark' ? 'dark' : undefined}
        className="kit-menu"
        style={{ left: place.left, top: place.top, bottom: place.bottom, minWidth: place.minWidth, transformOrigin: place.up ? 'bottom left' : 'top left' }}
        initial={reduced ? { opacity: 0 } : { opacity: 0, scale: .6, filter: 'blur(8px)' }}
        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
        exit={reduced ? { opacity: 0 } : { opacity: 0, scale: .8, filter: 'blur(6px)', transition: { duration: .14 } }}
        transition={reduced ? { duration: .15 } : { ...SPRING, opacity: { duration: .16 } }}
        onKeyDown={(event) => {
          const last = options.length - 1
          if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close() }
          else if (event.key === 'Tab') close(false)
          else if (event.key === 'ArrowDown') { event.preventDefault(); setActive((i) => Math.min(last, i + 1)) }
          else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((i) => Math.max(0, i - 1)) }
          else if (event.key === 'Home') { event.preventDefault(); setActive(0) }
          else if (event.key === 'End') { event.preventDefault(); setActive(last) }
          else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(active) }
        }}>
        {options.map((option, index) => (
          <div key={option.value || '__empty'} id={`${listId}-${index}`} data-index={index} role="option"
            aria-selected={option.value === value} data-active={index === active || undefined}
            className="kit-option" onPointerEnter={() => setActive(index)} onClick={() => pick(index)}>
            <i aria-hidden="true">{option.value === value ? '✓' : ''}</i>
            <span>{option.label}</span>
          </div>
        ))}
      </motion.div>,
  ]

  return <>
    <button ref={button} type="button" role="combobox" aria-label={label} aria-haspopup="listbox"
      aria-expanded={open} aria-controls={open ? listId : undefined} data-tone={tone}
      className={`kit-select ${className}`}
      onClick={() => setOpen((now) => !now)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setOpen(true) }
      }}>
      <span>{selected?.label ?? placeholder ?? ''}</span>
      <Chevron />
    </button>
    {host
      ? createPortal(<AnimatePresence>{menuNode}</AnimatePresence>, host)
      : null}
  </>
}
