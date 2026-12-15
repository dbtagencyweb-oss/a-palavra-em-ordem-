import { useEffect, useState } from 'react'
import { ADS_CONSENT_KEY, readAdsChoice, saveAdsChoice, type AdsChoice } from './adsConsent'
import { adsAvailable, syncMetaConsent } from './pixel'
import { growthConsent, setGrowthConsent } from '../analytics/growth'

export function CommercialPrivacy() {
  const [choice, setChoice] = useState(readAdsChoice)
  const [error, setError] = useState(false)
  const [measurement, setMeasurement] = useState(growthConsent)
  const [open, setOpen] = useState(() => adsAvailable() && !readAdsChoice())

  useEffect(() => {
    syncMetaConsent()
    const onStorage = (event: StorageEvent) => {
      if (event.key !== ADS_CONSENT_KEY && event.key !== null) return
      setChoice(readAdsChoice())
      syncMetaConsent()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  function choose(next: AdsChoice) {
    const saved = saveAdsChoice(next)
    setError(!saved)
    if (saved) setChoice(next)
    syncMetaConsent()
  }

  return (
    <details className="mt-5 text-sm text-paper/85" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer underline underline-offset-4">Privacidade e preferências de anúncios</summary>
      <p className="mt-2 max-w-prose">
        Você pode permitir que a A Palavra em Ordem associe visitas, cadastros e compras à origem da campanha por 30 dias usando um código aleatório. A Hotmart processa pagamentos e informa a confirmação para liberar o acesso.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" className="min-h-11 rounded-btn border border-gold/60 px-4" onClick={() => { setGrowthConsent(false); setMeasurement(growthConsent()) }}>Recusar medição comercial</button>
        <button type="button" className="min-h-11 rounded-btn border border-gold/60 px-4" onClick={() => { setGrowthConsent(true); setMeasurement(growthConsent()) }}>Permitir medição comercial</button>
      </div>
      <p className="mt-2" role="status">{measurement === 'off' ? 'Medição comercial recusada.' : measurement ? 'Medição comercial permitida.' : 'Aguardando sua escolha para medição comercial.'}</p>
      <p className="mt-2 max-w-prose">
        Ao aceitar anúncios, a Meta pode usar cookies e receber a visita a esta página e dados técnicos do navegador para medir anúncios. O rastreamento publicitário fica restrito a esta página comercial. Sua escolha fica salva neste navegador por até 180 dias e pode ser alterada aqui a qualquer momento.
      </p>
      <p className="mt-2 max-w-prose">Para dúvidas sobre privacidade, escreva para <a className="underline" href="mailto:contato@apalavraemordem.com.br">contato@apalavraemordem.com.br</a>.</p>
      {adsAvailable() && <>
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" className="min-h-11 rounded-btn border border-gold/60 px-4" onClick={() => choose('rejected')}>Recusar anúncios</button>
          <button type="button" className="min-h-11 rounded-btn border border-gold/60 px-4" onClick={() => choose('accepted')}>Aceitar anúncios</button>
        </div>
        <p className="mt-2" role="status">
          {error ? 'Não foi possível salvar sua preferência.' :
            choice === 'accepted' ? 'Medição de anúncios permitida.' :
            choice === 'rejected' ? 'Medição de anúncios recusada.' : 'Escolha se deseja permitir a medição de anúncios.'}
        </p>
      </>}
    </details>
  )
}
