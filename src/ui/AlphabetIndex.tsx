import { useEffect, useRef, useState, type RefObject } from 'react'
import './alphabet-index.css'

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

export function initialOf(name: string) {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().charAt(0).toUpperCase()
}

/** First item of each letter (in a list already sorted by name): the anchors the index jumps to. */
export function letterAnchors(items: { id: string; nome: string }[]) {
  const anchors = new Map<string, string>()
  const seen = new Set<string>()
  for (const item of items) {
    const letter = initialOf(item.nome)
    if (seen.has(letter)) continue
    seen.add(letter)
    anchors.set(item.id, letter)
  }
  return anchors
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Sticky A–Z bar over a scrolling list. Each list item that starts a letter carries
 * `data-az-letter`; letters without a match are disabled, tapping one scrolls to it,
 * and the current letter follows the scroll.
 */
export function AlphabetIndex({ letters, scroller, className = '' }: {
  letters: Set<string>
  scroller: RefObject<HTMLElement>
  className?: string
}) {
  const bar = useRef<HTMLElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState<string>()
  const lock = useRef(0)
  const target = useRef<string>()

  function anchorOf(host: HTMLElement, letter: string) {
    return host.querySelector<HTMLElement>(`[data-az-letter="${letter}"]`)
  }
  function distance(host: HTMLElement, anchor: HTMLElement) {
    return anchor.getBoundingClientRect().top - host.getBoundingClientRect().top - (bar.current?.offsetHeight ?? 0) - 10
  }

  function jump(letter: string) {
    const host = scroller.current
    const anchor = host && anchorOf(host, letter)
    if (!host || !anchor) return
    target.current = letter
    setCurrent(letter)
    window.clearTimeout(lock.current)
    host.scrollTo({ top: Math.max(0, host.scrollTop + distance(host, anchor)), behavior: reducedMotion() ? 'auto' : 'smooth' })
    // Images load while the page glides and push the rows down: check where it
    // landed and settle on the letter. The scroll spy waits until then.
    let tries = 0
    const settle = () => {
      const off = distance(host, anchor)
      const end = host.scrollHeight - host.clientHeight
      if (Math.abs(off) > 3 && host.scrollTop < end - 1 && tries++ < 3) {
        host.scrollTo({ top: Math.max(0, host.scrollTop + off) })
        lock.current = window.setTimeout(settle, 120)
      } else {
        lock.current = 0
      }
    }
    lock.current = window.setTimeout(settle, reducedMotion() ? 30 : 650)
  }

  useEffect(() => {
    const host = scroller.current
    if (!host) return
    let frame = 0
    const spy = () => {
      if (frame || lock.current) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        const line = host.getBoundingClientRect().top + (bar.current?.offsetHeight ?? 0) + 14
        let found: string | undefined
        for (const anchor of host.querySelectorAll<HTMLElement>('[data-az-letter]')) {
          if (anchor.getBoundingClientRect().top <= line) found = anchor.dataset.azLetter
          else break
        }
        // At the very end the last letters cannot reach the top: keep the one asked for.
        const chosen = target.current && anchorOf(host, target.current)
        if (chosen && host.scrollTop >= host.scrollHeight - host.clientHeight - 2
          && chosen.getBoundingClientRect().top < host.getBoundingClientRect().bottom) found = target.current
        else target.current = undefined
        setCurrent(found)
      })
    }
    spy()
    host.addEventListener('scroll', spy, { passive: true })
    return () => {
      host.removeEventListener('scroll', spy)
      window.cancelAnimationFrame(frame)
    }
  }, [scroller, letters])

  // Keep the current letter visible inside the horizontal strip.
  useEffect(() => {
    const row = strip.current
    const button = current && row?.querySelector<HTMLElement>(`[data-letter="${current}"]`)
    if (!row || !button) return
    row.scrollTo({ left: button.offsetLeft - row.clientWidth / 2 + button.offsetWidth / 2, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }, [current])

  useEffect(() => () => window.clearTimeout(lock.current), [])

  return <nav className={`az-index ${className}`} ref={bar} aria-label="Índice de A a Z">
    <div className="az-index-letters" ref={strip}>
      {alphabet.map((letter) => {
        const available = letters.has(letter)
        return <button type="button" key={letter} data-letter={letter} disabled={!available}
          aria-current={current === letter || undefined}
          aria-label={available ? `Ir para a letra ${letter}` : `Nada com a letra ${letter}`}
          onClick={() => jump(letter)}>
          {letter}
        </button>
      })}
    </div>
  </nav>
}
