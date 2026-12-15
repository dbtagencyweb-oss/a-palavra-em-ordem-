import { useState } from 'react'
import { promptInstall, type InstallMethod } from '../pwa/install'
import { IosInstallSteps } from './IosInstallGuide'
import { Logo } from './Logo'
import { Sheet } from './Sheet'
import { ChevronIcon } from './icons'

export function InstallApp({ method, onClose, showSteps = false }: {
  method: InstallMethod
  onClose(): void
  showSteps?: boolean
}) {
  const [guide, setGuide] = useState(showSteps)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)

  async function install() {
    if (method === 'ios') {
      setGuide(true)
      return
    }
    setPending(true)
    try {
      await promptInstall()
      onClose()
    } catch {
      setError(true)
      setPending(false)
    }
  }

  return (
    <Sheet open onClose={onClose} labelledBy="install-app-title" centered overlayClassName="p-4"
      className="max-h-[90dvh] max-w-[400px] overflow-y-auto rounded-[24px] border border-gold/30 px-5 pb-4 pt-6 text-center shadow-2xl">
      <Logo variant="icon" title={null} className="mx-auto mb-4 size-[76px] object-contain" />
      <h2 id="install-app-title" className="text-[25px]">{guide ? 'Adicione à tela inicial' : 'Instale A Palavra em Ordem'}</h2>
      {guide ? (
        <div className="mt-4 text-left"><IosInstallSteps /></div>
      ) : (
        <p className="mt-2 text-sm leading-relaxed text-ink-2">{method === 'manual'
          ? <>Abra o menu do navegador e procure <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>. Se a opção estiver disponível, confirme para criar o atalho.</>
          : 'Abra sua jornada direto pelo ícone na tela inicial, em uma janela do próprio app.'}</p>
      )}
      {error && <p role="status" className="mt-3 text-sm text-ember-ink">A instalação ficou indisponível. Você pode tentar de novo pelo menu do navegador.</p>}
      {!error && <button type="button" data-autofocus disabled={pending} onClick={guide || method === 'manual' ? onClose : () => void install()} className="btn mt-5">
        {guide || method === 'manual' ? 'Entendi' : method === 'ios' ? 'Ver como instalar' : 'Instalar o app'}
      </button>}
      {!guide && method !== 'manual' && <button type="button" onClick={onClose} className="mt-1 min-h-11 px-4 text-sm font-semibold text-ink-2">Agora não</button>}
    </Sheet>
  )
}

export function InstallAppCard({ onOpen }: { onOpen(): void }) {
  return (
    <button type="button" onClick={onOpen} className="mx-5 mt-5 flex w-[calc(100%-2.5rem)] items-center gap-3 rounded-card border border-gold/35 bg-card p-3 text-left shadow-card hover:bg-gold-soft/30">
      <Logo variant="icon" title={null} className="size-14 shrink-0 object-contain" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-ink">Instalar o app</span>
        <span className="mt-0.5 block text-xs text-ink-2">Adicione A Palavra em Ordem à sua tela inicial.</span>
      </span>
      <ChevronIcon className="shrink-0 text-gold-ink" />
    </button>
  )
}
