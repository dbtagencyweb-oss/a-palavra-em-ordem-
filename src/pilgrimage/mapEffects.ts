// Map effects (haze, floating lamp, pulsing pins): on by default, switched off in Perfil.
// Kept on the device; open maps follow a change at once.
import { useSyncExternalStore } from 'react'

export const MAP_EFFECTS_KEY = 'pao:mapa-efeitos'
const EVENT = 'pao:mapa-efeitos'

export function mapEffectsOn() {
  try {
    return localStorage.getItem(MAP_EFFECTS_KEY) !== '0'
  } catch {
    return true
  }
}

export function setMapEffects(on: boolean) {
  try {
    localStorage.setItem(MAP_EFFECTS_KEY, on ? '1' : '0')
  } catch {
    /* Without storage the choice lasts for this visit only. */
  }
  window.dispatchEvent(new Event(EVENT))
}

function subscribe(change: () => void) {
  window.addEventListener(EVENT, change)
  window.addEventListener('storage', change)
  return () => {
    window.removeEventListener(EVENT, change)
    window.removeEventListener('storage', change)
  }
}

export function useMapEffects() {
  return useSyncExternalStore(subscribe, mapEffectsOn, () => true)
}
