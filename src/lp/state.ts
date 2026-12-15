// Sound is off by default on the landing page and is not remembered.
import { useSyncExternalStore } from 'react'
import { HowlerBackend } from '../sound/HowlerBackend'
import { SoundManager } from '../sound/SoundManager'

export const lpSound = new SoundManager(null)
lpSound.setMuted(true)
lpSound.setBackend(new HowlerBackend())

export function useSoundOn() {
  return useSyncExternalStore(
    (fn) => lpSound.subscribe(fn),
    () => !lpSound.muted,
  )
}
