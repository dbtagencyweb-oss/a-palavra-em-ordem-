import { useEffect, useState } from 'react'
import { getSupabase } from '../lib/supabase'

type Users = { total: number; new_users: number; users: { email: string; confirmed: boolean; created_at: string; last_sign_in_at: string | null; map_days: number }[] }
type Retention = { started: number; finished: number; returned_next_day: number; eligible_next_day: number; progress: number[] }
const date = (value: string | null) => value ? new Date(value).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—'

export function AdminAudience({ view, onAccess }: { view: 'users' | 'retention'; onAccess(email: string): void }) {
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [days, setDays] = useState(30)
  const [data, setData] = useState<Users | Retention | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    setData(null)
    setFailed(false)
    void (async () => {
      try {
        const client = getSupabase()
        if (!client) throw new Error()
        const { data: result, error } = await (await client).rpc('admin_audience', { p_view: view, p_query: query, p_page: page, p_days: days })
        if (error || !result) throw new Error()
        if (alive) setData(result as Users | Retention)
      } catch {
        if (alive) setFailed(true)
      }
    })()
    return () => { alive = false }
  }, [view, query, page, days])

  const summary = data && 'users' in data ? data : null
  const retention = data && 'progress' in data ? data : null

  return (
    <section className="mx-5 space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-card border border-line bg-card p-4">
        {view === 'users' && (
          <form className="flex flex-1 flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); setPage(0); setQuery(input.trim()) }}>
            <label className="min-w-40 flex-1 text-sm font-semibold">Buscar por e-mail
              <input value={input} onChange={(event) => setInput(event.target.value)} type="search" className="mt-1 block min-h-11 w-full rounded-btn border border-line bg-paper px-3" />
            </label>
            <button type="submit" className="min-h-11 rounded-btn bg-ink px-4 text-sm font-bold text-paper">Buscar</button>
          </form>
        )}
        <label className="text-sm font-semibold">{view === 'users' ? 'Novos cadastros' : 'Início da jornada'}
          <select value={days} onChange={(event) => setDays(Number(event.target.value))} className="mt-1 block min-h-11 rounded-btn border border-line bg-paper px-3">
            {[7, 30, 90].map((n) => <option key={n} value={n}>Últimos {n} dias</option>)}
          </select>
        </label>
      </div>
      {failed ? <p role="alert">Não foi possível carregar os dados. Confira se a migração do painel foi aplicada.</p> : !data && <p role="status">Carregando…</p>}
      {summary && (
        <>
          <p className="text-sm"><strong>{summary.total}</strong> contas encontradas · <strong>{summary.new_users}</strong> novos cadastros no período</p>
          <div className="overflow-x-auto rounded-card border border-line bg-card">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="bg-paper-2"><tr>{['E-mail', 'Cadastro', 'Último login', 'Mapa em 7 dias', 'Acesso'].map((label) => <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {summary.users.length === 0 && <tr><td colSpan={5} className="p-3">Nenhuma conta encontrada.</td></tr>}
                {summary.users.map((row) => (
                  <tr key={row.email}>
                    <td className="p-3"><strong>{row.email}</strong>{!row.confirmed && <small className="block text-ink-2">E-mail ainda sem confirmação</small>}</td>
                    <td className="p-3">{date(row.created_at)}</td>
                    <td className="p-3">{date(row.last_sign_in_at)}</td>
                    <td className="p-3">{row.map_days} de 7</td>
                    <td className="p-3"><button type="button" onClick={() => onAccess(row.email)} className="min-h-11 font-bold text-ember-ink underline">Gerenciar</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className="min-h-11 px-2 underline disabled:opacity-40">Anterior</button>
            <span>Página {page + 1}</span>
            <button type="button" disabled={(page + 1) * 25 >= summary.total} onClick={() => setPage(page + 1)} className="min-h-11 px-2 underline disabled:opacity-40">Próxima</button>
          </div>
        </>
      )}
      {retention && (
        <>
          <p className="text-sm text-ink-2">Contas com progresso sincronizado que concluíram o Dia 1 no período. O retorno mede quem concluiu outra lição no dia seguinte ao início.</p>
          <dl className="grid grid-cols-2 gap-3">
            {[
              ['Iniciaram a jornada', String(retention.started)],
              ['Concluíram os 7 dias', String(retention.finished)],
              ['Retornaram no dia seguinte', `${retention.returned_next_day} de ${retention.eligible_next_day}`],
              ['Taxa de retorno', retention.eligible_next_day ? `${Math.round(retention.returned_next_day / retention.eligible_next_day * 100)}%` : '—'],
            ].map(([label, value]) => (
              <div key={label} className="rounded-card border border-line bg-card p-4"><dt className="text-sm text-ink-2">{label}</dt><dd className="mt-1 font-display text-2xl">{value}</dd></div>
            ))}
          </dl>
          <ol className="space-y-2 rounded-card border border-line bg-card p-4">
            {retention.progress.map((count, i) => (
              <li key={i} className="flex items-center gap-3 text-sm">
                <span className="w-11">Dia {i + 1}</span>
                <progress aria-label={`Contas que concluíram o dia ${i + 1}`} max={Math.max(retention.started, 1)} value={count} className="h-2 min-w-0 flex-1 accent-olive" />
                <strong className="min-w-8 text-right">{count}</strong>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  )
}
