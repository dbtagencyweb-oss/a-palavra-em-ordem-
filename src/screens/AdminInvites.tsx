// The Semeador invites in /admin: created, sent, accepted, expired, and how many guests bought.
import { useEffect, useState } from 'react'
import { cloudEnabled, getSupabase } from '../lib/supabase'

interface InviteNumbers { criados: number; enviados: number; aceitos: number; expirados: number; compraram: number }
/** Development without Supabase: example numbers, under the panel's "Dados de exemplo" notice. */
const SAMPLE: InviteNumbers = { criados: 90, enviados: 61, aceitos: 38, expirados: 9, compraram: 7 }
const num = (v: number) => v.toLocaleString('pt-BR')

export function AdminInvites({ from, to }: { from: string; to: string }) {
  const [data, setData] = useState<InviteNumbers | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (!cloudEnabled) {
      if (import.meta.env.DEV) setData(SAMPLE)
      return
    }
    let alive = true
    setError(false)
    void (async () => {
      const end = new Date(`${to}T00:00:00`)
      end.setDate(end.getDate() + 1)
      const r = await (await getSupabase()!).rpc('admin_sower_invites', { p_from: new Date(`${from}T00:00:00`).toISOString(), p_to: end.toISOString() })
      if (!alive) return
      if (r.error) setError(true)
      else setData(r.data as InviteNumbers)
    })().catch(() => alive && setError(true))
    return () => { alive = false }
  }, [from, to])

  const rate = data && data.aceitos > 0 ? `${(data.compraram / data.aceitos * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : 'Sem dados'
  return (
    <>
      <h3 className="px-5 pb-2 pt-6 text-lg">Convites dos Semeadores</h3>
      <div className="mx-5 rounded-card bg-card p-4 shadow-card" data-testid="admin-convites">
        {error ? <p role="alert" className="text-[13px] text-ember-ink">Não deu para carregar os convites.</p> : !data ? <p className="text-[14px] text-ink-3">Carregando…</p> : (
          <>
            <dl className="grid grid-cols-2 gap-3 text-[13.5px] sm:grid-cols-5">
              {([['Criados', num(data.criados)], ['Enviados', num(data.enviados)], ['Aceitos', num(data.aceitos)], ['Expirados', num(data.expirados)], ['Convidados que compraram', `${num(data.compraram)} · ${rate}`]] as const).map(([label, value]) => (
                <div key={label} className="last:col-span-2 sm:last:col-span-1">
                  <dt className="text-[12px] text-ink-3">{label}</dt>
                  <dd className="font-display text-[20px] font-semibold leading-tight">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[12px] text-ink-3">A conversão é sobre quem aceitou no período. Os filtros de UTM não se aplicam aqui.</p>
          </>
        )}
      </div>
    </>
  )
}