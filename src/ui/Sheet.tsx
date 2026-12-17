import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'framer-motion'
import { SHEET_SPRING } from './motion'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  open: boolean
  onClose(): void
  /** id of the heading that names the dialog, or a plain label. */
  labelledBy?: string
  label?: string
  tone?: 'light' | 'dark'
  className?: string
  backdropClassName?: string
  centered?: boolean
  fullscreen?: boolean
  overlayClassName?: string
  portalHost?: HTMLElement | null
  animateLayout?: boolean
  expandFromCenter?: boolean
  /** The panel stays put and its children animate themselves (a balloon that leaps out of the button that opened it). */
  morph?: boolean
  children: ReactNode
}

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select, [tabindex]:not([tabindex="-1"])'
const openPanels = new Set<HTMLDivElement>()

/**
 * Bottom sheet used by every overlay (offer, book fact sheet, symbol, iPhone guide).
 * Keeps keyboard focus inside while open, closes on Esc or a tap on the backdrop,
 * and gives focus back to whatever opened it.
 */
export function Sheet({ open, onClose, labelledBy, label, tone = 'light', className = '', backdropClassName = 'bg-[rgba(20,18,14,.5)]', centered = false, fullscreen = false, overlayClassName = '', portalHost, animateLayout = false, expandFromCenter = false, morph = false, children }: Props) {
  const panel = useRef<HTMLDivElement>(null)
  const reducedMotion = useReducedMotion()
  const closeRef = useRef(onClose)
  const drag = useDragControls()
  closeRef.current = onClose

  useEffect(() => {
    if (!open || !panel.current) return
    const element = panel.current
    openPanels.add(element)
    const isTop = () => [...openPanels].at(-1) === element
    const opener = document.activeElement as HTMLElement | null
    const t = window.setTimeout(() => {
      if (!isTop() || element.contains(document.activeElement)) return
      const preferred = element.querySelector<HTMLElement>('[data-autofocus]') ?? element.querySelector<HTMLElement>(FOCUSABLE)
      preferred?.focus()
    }, 50)
    const onKey = (e: KeyboardEvent) => {
      if (!isTop()) return
      if (e.key === 'Escape') {
        e.preventDefault()
        closeRef.current()
        return
      }
      if (e.key !== 'Tab' || !panel.current) return
      const items = [...element.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => n.offsetParent !== null && n.closest('[aria-modal="true"]') === element)
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(t)
      document.removeEventListener('keydown', onKey)
      const wasTop = isTop()
      openPanels.delete(element)
      if (wasTop) opener?.focus({ preventScroll: true })
    }
  }, [open])

  const host = portalHost ?? (typeof document !== 'undefined' ? document.querySelector('.device') : null)
  const zoom = expandFromCenter && !reducedMotion
  // Bottom drawers get a grabber: pull down to close, like an iOS sheet.
  const drawer = !fullscreen && !centered && !zoom && !morph
  const closedPose = morph ? { opacity: 0 } : zoom ? { y: 9, scale: .965 } : { y: fullscreen ? 0 : centered ? (reducedMotion ? 0 : 12) : '100%' } as const
  const openPose = morph ? { opacity: 1 } : zoom ? { y: 0, scale: 1 } : { y: 0 }
  const content = (
    <AnimatePresence>
      {open && (
        <motion.div
          className={`absolute inset-0 z-20 flex ${fullscreen || centered ? 'items-center justify-center' : 'items-end'} ${backdropClassName} ${overlayClassName}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={morph ? { opacity: 0, transition: { duration: .12, delay: .2 } } : { opacity: 0 }}
          transition={morph ? { duration: .12 } : expandFromCenter ? { duration: .18, ease: 'easeOut' } : undefined}
          onClick={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            ref={panel}
            layout={animateLayout && !reducedMotion}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            aria-label={labelledBy ? undefined : label}
            className={`sheet-panel relative w-full ${fullscreen ? 'flex h-full min-h-0 flex-col overflow-hidden' : centered ? '' : 'drawer-panel max-h-[88%] overflow-y-auto rounded-t-[24px] px-6 pb-7 pt-[26px]'} ${
              tone === 'dark' ? 'bg-ink text-paper' : 'bg-paper'
            } ${className}`}
            drag={drawer && !reducedMotion ? 'y' : false}
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: .04, bottom: .9 }}
            dragMomentum={false}
            onDragEnd={(_, info) => { if (info.offset.y > 110 || info.velocity.y > 650) onClose() }}
            initial={closedPose}
            animate={openPose}
            exit={morph ? { opacity: 0, transition: { duration: .1, delay: .22 } } : closedPose}
            transition={morph ? { duration: 0 } : zoom ? { type: 'spring', stiffness: 410, damping: 36, mass: .85 }
              : drawer && !reducedMotion ? SHEET_SPRING : { duration: 0.3, ease: [0.3, 0.8, 0.3, 1] }}
          >
            {drawer && <div className="kit-grabber" data-tone={tone === 'dark' ? 'dark' : undefined} aria-hidden="true" onPointerDown={(event) => !reducedMotion && drag.start(event)} />}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
  return host ? createPortal(content, host) : content
}
