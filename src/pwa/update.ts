import { registerSW } from 'virtual:pwa-register'

const CHECK_INTERVAL = 30 * 60_000
const listeners = new Set<() => void>()
let available = false

registerSW({
  immediate: true,
  onNeedReload() {
    // Reload after this window has explicitly requested and received the new controller.
  },
  onNeedRefresh() {
    available = true
    listeners.forEach((listener) => listener())
  },
  onRegisteredSW(_url, registration) {
    if (!registration) return
    const check = () => {
      if (document.visibilityState === 'visible' && navigator.onLine && !registration.installing && !registration.waiting) {
        void registration.update().catch(() => {})
      }
    }
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', check)
    window.setInterval(check, CHECK_INTERVAL)
  },
})

export const hasAppUpdate = () => available

export function subscribeToAppUpdate(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export async function applyAppUpdate() {
  const registration = await navigator.serviceWorker.getRegistration()
  const waiting = registration?.waiting
  if (waiting) {
    const serviceWorker = navigator.serviceWorker
    await new Promise<void>((resolve, reject) => {
      let reply: MessagePort | undefined
      const cleanup = () => {
        window.clearTimeout(timeout)
        window.clearInterval(retry)
        serviceWorker.removeEventListener('controllerchange', activated)
        waiting.removeEventListener('statechange', activated)
        reply?.close()
      }
      const activated = () => {
        if (serviceWorker.controller !== waiting && waiting.state !== 'activated') return
        cleanup()
        resolve()
      }
      const timeout = window.setTimeout(() => {
        cleanup()
        reject(new Error('The app update did not activate in time.'))
      }, 15_000)
      serviceWorker.addEventListener('controllerchange', activated)
      waiting.addEventListener('statechange', activated)
      const activate = () => {
        if (waiting.state !== 'installed') return
        reply?.close()
        const channel = new MessageChannel()
        reply = channel.port1
        waiting.postMessage({ type: 'SKIP_WAITING' }, [channel.port2])
      }
      const retry = window.setInterval(activate, 1000)
      activate()
      activated()
    })
  }
  window.location.reload()
}
