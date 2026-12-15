import { useEffect, useRef, useState, type FormEvent } from 'react'
import { getSupabase } from '../lib/supabase'

type Entry = {
  id: string
  product_code: string
  status: string
  provider: string
  order_id: string
  updated_at: string
  email?: string
  origem?: string
  expires_at?: string | null
}
type Access = {
  account: { email: string; confirmed: boolean } | null
  products: { code: string; name: string }[]
  entries: Entry[]
}
const field = 'min-h-11 w-full rounded-btn border border-line bg-paper px-3 text-sm'
const date = (value: string) => new Date(value).toLocaleDateString('pt-BR')

export function AdminCommercial({ section, initialEmail = '' }: { section: 'sales' | 'access'; initialEmail?: string }) {
  const sales = section === 'sales'
  const [email, setEmail] = useState(initialEmail)
  const [searched, setSearched] = useState('')
  const [data, setData] = useState<Entry[] | Access | null>(null)
  const [product, setProduct] = useState('fundador')
  const [days, setDays] = useState('30')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const request = useRef(0)

  async function load(address: string) {
    const current = ++request.current
    setBusy(true)
    setMessage('')
    setData(null)
    try {
      const client = getSupabase()
      if (!client) throw new Error()
      const { data: result, error } = await (await client).rpc('admin_commercial', { p_section: section, p_email: address || null })
      if (error) throw error
      if (request.current !== current) return
      setSearched(address)
      setData(result as Entry[] | Access)
    } catch {
      if (request.current === current) setMessage('Não foi possível consultar o painel. Confira sua permissão e a configuração do Supabase.')
    } finally {
      if (request.current === current) setBusy(false)
    }
  }

  useEffect(() => {
    if (sales || initialEmail) void load(initialEmail)
    return () => { request.current++ }
    // Each section is mounted with a distinct key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function changeAccess(action: 'grant' | 'revoke', entry?: Entry) {
    if (busy || !searched) return
    if (entry && !window.confirm(`Revogar a cortesia de ${entry.product_code} para ${searched}?`)) return
    setBusy(true)
    setMessage('')
    try {
      const client = getSupabase()
      if (!client) throw new Error()
      const { error } = await (await client).rpc('admin_manage_courtesy', {
        p_action: action, p_email: searched, p_product: entry?.product_code ?? product,
        p_days: action === 'grant' ? Number(days) : null, p_id: entry?.id ?? null,
      })
      if (error) throw error
      await load(searched)
    } catch {
      setMessage('Não foi possível alterar a cortesia. Verifique a conta e tente novamente.')
      setBusy(false)
    }
  }

  const access = data && !Array.isArray(data) ? data : null
  const entries = Array.isArray(data) ? data : access?.entries
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!busy) void load(email.trim().toLowerCase())
  }

  return (
    <section className="mx-5 space-y-4">
      <form onSubmit={search} className="flex flex-wrap items-end gap-3 rounded-card border border-line bg-card p-4">
        <label className="min-w-[200px] flex-1 text-sm font-semibold">
          {sales ? 'Filtrar por e-mail do comprador' : 'E-mail exato da conta'}
          <input className={`${field} mt-1`} type="email" value={email} required={!sales} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <button type="submit" disabled={busy} className="min-h-11 rounded-btn bg-ink px-4 text-sm font-semibold text-paper disabled:opacity-50">{sales ? 'Filtrar' : 'Buscar conta'}</button>
      </form>
      {sales && <p className="text-sm text-ink-2">Até 100 registros de compra recentes por produto, conforme recebidos das integrações.</p>}
      {busy && <p role="status" className="text-sm">Carregando…</p>}
      {message && <p role="alert" className="text-sm text-ember-ink">{message}</p>}
      {access && (
        <div className="rounded-card border border-line bg-card p-4">
          <h3 className="break-all text-lg">{searched}</h3>
          <p className="mt-1 text-sm text-ink-2">{access.account ? (access.account.confirmed ? 'E-mail confirmado' : 'E-mail ainda sem confirmação') : 'Nenhuma conta cadastrada com este e-mail'}</p>
          {access.account?.confirmed && (
            <form onSubmit={(event) => { event.preventDefault(); void changeAccess('grant') }} className="mt-4 flex flex-wrap items-end gap-3">
              <label className="min-w-[170px] flex-1 text-sm font-semibold">Produto
                <select className={`${field} mt-1`} value={product} onChange={(event) => setProduct(event.target.value)}>
                  {access.products.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
                </select>
              </label>
              <label className="w-24 text-sm font-semibold">Dias
                <input className={`${field} mt-1`} type="number" min="1" max="365" required value={days} onChange={(event) => setDays(event.target.value)} />
              </label>
              <button type="submit" disabled={busy} className="min-h-11 rounded-btn bg-olive px-4 text-sm font-semibold text-white disabled:opacity-50">Conceder cortesia</button>
            </form>
          )}
        </div>
      )}
      {entries && (
        <div className="overflow-x-auto rounded-card border border-line bg-card">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="bg-paper-2"><tr>
              <th scope="col" className="p-3">Produto</th>
              <th scope="col" className="p-3">{sales ? 'Comprador' : 'Origem'}</th>
              <th scope="col" className="p-3">Estado</th>
              <th scope="col" className="p-3">{sales ? 'Transação' : 'Validade'}</th>
              <th scope="col" className="p-3">{sales ? 'Atualizado' : 'Ação'}</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {entries.length === 0 && <tr><td colSpan={5} className="p-3">Nenhum registro encontrado.</td></tr>}
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className="p-3 font-semibold">{access?.products.find((item) => item.code === entry.product_code)?.name ?? entry.product_code}</td>
                  <td className="p-3">{sales ? entry.email : entry.origem}</td>
                  <td className="p-3">{entry.expires_at && new Date(entry.expires_at) <= new Date() && entry.status === 'ativo' ? 'expirado' : entry.status}</td>
                  <td className="p-3">{sales ? `${entry.provider} · ${entry.order_id}` : entry.expires_at ? date(entry.expires_at) : 'Sem vencimento'}</td>
                  <td className="p-3">{sales ? date(entry.updated_at) : entry.provider === 'manual' && entry.origem === 'cortesia' && entry.status === 'ativo' ? (
                    <button type="button" disabled={busy} onClick={() => void changeAccess('revoke', entry)} className="min-h-11 font-semibold text-ember-ink underline">Revogar</button>
                  ) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
