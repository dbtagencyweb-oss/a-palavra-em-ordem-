// The 30-day gift on the guest's Home: who gave it and how many days are left; in the last days and
// after the end, how to go on. Ending is never a loss: the progress stays and the free plan goes on.
import { useState } from 'react'
import { ui } from '../content'
import { GiftIcon } from '../ui/icons'
import { useGift } from './sowerInvites'

const t = ui.convites.presente
const CLOSED_KEY = 'pao:presente-encerrado'

export function GiftBanner({ onOffer }: { onOffer(origem: string): void }) {
  const gift = useGift()
  const [closed, setClosed] = useState(() => {
    try {
      return localStorage.getItem(CLOSED_KEY)
    } catch {
      return null
    }
  })
  if (!gift || (gift.terminou && closed === gift.acessoAte)) return null
  const last = gift.dias === 1
  const tpl = gift.terminou ? t.terminou : gift.nome ? (last ? t.ultimoDia : t.ativo) : last ? t.ultimoDiaSemNome : t.ativoSemNome
  const text = tpl.replace('{nome}', gift.nome ?? '').replace('{x}', String(gift.dias))

  return (
    <div role="status" data-testid="presente" data-estado={gift.terminou ? 'terminou' : gift.acabando ? 'acabando' : 'ativo'}
      className="mx-5 mt-2 flex-none rounded-card border border-gold/40 bg-gold-soft/50 p-3.5 text-gold-ink">
      <div className="flex items-center gap-3">
        <span className="grid size-10 flex-none place-items-center rounded-full bg-ink text-gold-soft" aria-hidden="true"><GiftIcon size={20} /></span>
        <p className="text-[14px] font-semibold leading-snug">
          {text}
          {gift.acabando && <span className="mt-0.5 block text-[12.5px] font-normal">{t.acabando}</span>}
        </p>
      </div>
      {(gift.acabando || gift.terminou) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          <button type="button" onClick={() => onOffer(gift.terminou ? 'presente_terminou' : 'presente_acabando')} className="btn btn-ember btn-sm min-h-11 w-auto px-5 py-2 text-[14px]">
            {t.verAcesso}
          </button>
          {gift.terminou && (
            <button type="button" className="min-h-11 text-[13.5px] font-bold underline underline-offset-2" onClick={() => {
              setClosed(gift.acessoAte)
              try {
                localStorage.setItem(CLOSED_KEY, gift.acessoAte)
              } catch {
                /* ignore */
              }
            }}>
              {t.gratis}
            </button>
          )}
        </div>
      )}
    </div>
  )
}