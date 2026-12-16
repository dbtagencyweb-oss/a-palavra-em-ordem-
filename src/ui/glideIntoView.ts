/**
 * Scrolls a target into view inside its `.screen` scroller with a short glide instead of one long
 * smooth scroll. A long smooth scroll sweeps across the home map (a heavy composited layer): phones
 * cannot paint it in time, so the screen flashes dark and stutters. Here the scroller jumps to just
 * short of the target and animates only the last stretch.
 */
export function glideIntoView(target: HTMLElement, block: 'start' | 'center', smooth: boolean) {
  const scroller = target.closest<HTMLElement>('.screen')
  if (!scroller) {
    target.scrollIntoView({ block, behavior: smooth ? 'smooth' : 'instant' })
    return
  }
  const box = target.getBoundingClientRect()
  const frame = scroller.getBoundingClientRect()
  const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0
  const offset = block === 'center' ? (frame.height - box.height) / 2 : margin
  const max = scroller.scrollHeight - scroller.clientHeight
  const top = Math.max(0, Math.min(max, scroller.scrollTop + box.top - frame.top - offset))
  const distance = top - scroller.scrollTop
  const lead = scroller.clientHeight * 0.3
  if (smooth && Math.abs(distance) > lead) scroller.scrollTo({ top: top - Math.sign(distance) * lead, behavior: 'instant' })
  scroller.scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' })
}
