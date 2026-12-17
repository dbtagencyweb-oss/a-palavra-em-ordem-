import { addDays, toDateKey, type DateKey } from '../game/dates'

// Dev-only day offset, so the 7-day unlock can be tested in minutes.
const OFFSET_KEY = 'pao:dev-day-offset'

export function getDevDayOffset(): number {
  if (!import.meta.env.DEV) return 0
  try {
    return Number(localStorage.getItem(OFFSET_KEY)) || 0
  } catch {
    return 0
  }
}

export function setDevDayOffset(offset: number): void {
  if (!import.meta.env.DEV) return
  try {
    if (offset) localStorage.setItem(OFFSET_KEY, String(offset))
    else localStorage.removeItem(OFFSET_KEY)
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn())
}

const listeners = new Set<() => void>()
/** Tells when the dev day offset changes (never in production). */
export function subscribeDevClock(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** The current moment, with the dev day offset: access that ends in N days can be tested in seconds. */
export function now(): Date {
  return new Date(Date.now() + getDevDayOffset() * 86_400_000)
}

export function today(): DateKey {
  return addDays(toDateKey(new Date()), getDevDayOffset())
}
