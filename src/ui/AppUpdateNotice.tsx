import { useState, useSyncExternalStore } from 'react'
import { applyAppUpdate, hasAppUpdate, subscribeToAppUpdate } from '../pwa/update'
import { Logo } from './Logo'

export function AppUpdateNotice({ hidden }: { hidden: boolean }) {
  const available = useSyncExternalStore(subscribeToAppUpdate, hasAppUpdate)
  const [dismissed, setDismissed] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState(false)

  if (hidden || !available || dismissed) return null

  async function update() {
    setUpdating(true)
    setError(false)
    try {
      await applyAppUpdate()
    } catch {
      setUpdating(false)
      setError(true)
    }
  }

  return (
    <aside aria-label="Atualização do app" className="pointer-events-none absolute inset-x-0 top-[calc(12px+env(safe-area-inset-top))] z-20 flex justify-center px-4">
      <div className="pointer-events-auto w-full max-w-sm rounded-card border border-gold/40 bg-card p-3 shadow-2xl">
        <div className="flex items-center gap-3">
          <Logo variant="icon" title={null} className="size-11 shrink-0 object-contain" />
          <div role="status">
            <p className="text-sm font-bold text-ink">Nova versão disponível</p>
            <p className="mt-0.5 text-xs text-ink-2">{error ? 'Tente novamente ou feche todas as janelas do app e abra de novo.' : 'Atualize para carregar as novidades.'}</p>
          </div>
        </div>
        <div className="mt-1 flex flex-wrap justify-end gap-2">
          <button type="button" disabled={updating} onClick={() => setDismissed(true)} className="min-h-11 px-2 text-sm font-semibold text-ink-2 disabled:opacity-50">Depois</button>
          <button type="button" disabled={updating} onClick={() => void update()} className="btn btn-night btn-sm min-h-11 w-auto py-2 text-[14px]">
            {updating ? 'Atualizando…' : 'Atualizar agora'}
          </button>
        </div>
      </div>
    </aside>
  )
}
