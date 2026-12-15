// 0 · Preloader (max 1.2s): on ink, the brand mark lights up; its glow then
// opens a hole in the ink that grows until the hero is uncovered. Reduced motion: a short fade.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Logo } from '../../ui/Logo'
import { gsap, markReady, reducedMotion } from '../motion'

export function Preloader() {
  const root = useRef<HTMLDivElement>(null)
  const [gone, setGone] = useState(false)

  useLayoutEffect(() => {
    const el = root.current!
    const q = gsap.utils.selector(el)
    if (reducedMotion()) {
      const tl = gsap.timeline({ onComplete: () => (setGone(true), markReady()) })
      tl.to(el, { opacity: 0, duration: 0.3, delay: 0.25 })
      return () => void tl.kill()
    }
    const tl = gsap.timeline({ onComplete: () => setGone(true) })
    tl.from(q('.pl-art'), { opacity: 0, scale: 0.78, duration: 0.5, ease: 'power2.out' }, 0)
      .fromTo(q('.pl-glow'), { scale: 0.3, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'power2.out' }, 0.24)
      // The glow opens the screen: the ink gets a growing transparent hole around the flame.
      .to(el, { '--hole': '160vmax', duration: 0.5, ease: 'power2.in', onStart: markReady }, 0.7)
      .to(q('.pl-mark'), { scale: 1.6, opacity: 0, duration: 0.45, ease: 'power2.in' }, 0.72)
    return () => void tl.kill()
  }, [])

  // Never keep the page locked if something above throws.
  useEffect(() => {
    const id = window.setTimeout(() => (setGone(true), markReady()), 2500)
    return () => window.clearTimeout(id)
  }, [])

  if (gone) return null
  return (
    <div
      ref={root}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[100] grid place-items-center"
      style={{
        ['--hole' as string]: '0vmax',
        background: 'radial-gradient(circle at 50% 46%, transparent var(--hole), #222231 calc(var(--hole) + 1px))',
      }}
    >
      <div className="pl-mark relative -mt-[8vh] size-24">
        <div className="pl-glow absolute -inset-16 rounded-full bg-[radial-gradient(circle,rgba(229,180,151,.45),rgba(169,104,69,.16)_45%,transparent_70%)] opacity-0" />
        <Logo variant="mark" title={null} className="pl-art relative size-full object-contain" />
      </div>
    </div>
  )
}
