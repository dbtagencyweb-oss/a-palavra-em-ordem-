// "Minha igreja" on the app side. With Supabase, everything goes through the database functions in
// supabase/migrations/*_church_profiles.sql (they enforce who may edit). In development without
// Supabase, a local simulator follows the same rules (supabase/functions/_shared/logic-church.ts):
// a Licença Igreja group (DEV panel) makes the tie "oficial", and its leader keeps the profile.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { cleanChurch, churchProblems, type ChurchProfile, type MyChurch } from '../../supabase/functions/_shared/logic-church'
import { useAuth } from '../auth/AuthContext'
import { cloudEnabled, getSupabase } from '../lib/supabase'
import { useAccess } from './AccessContext'
import { useChurchGroup } from './group'

const NONE: MyChurch = { vinculo: null, igreja: null, celula: null, podeEditar: false }

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const sb = getSupabase()
  if (!sb) throw new Error('sem conta')
  const { data, error } = await (await sb).rpc(name, args)
  if (error) throw Object.assign(new Error(error.message), { code: error.code })
  return data as T
}

// ---------- Development simulator ----------

interface DevChurch {
  /** Your own tie, when you are not in a cell. */
  vinculo: 'declarada' | 'sem_igreja' | null
  declarada: ChurchProfile | null
  /** The church of the dev cell (kept by its leader). */
  celula: ChurchProfile | null
}
const DEV_KEY = 'pao:dev-church'
const devEmpty = (): DevChurch => ({ vinculo: null, declarada: null, celula: null })
const listeners = new Set<() => void>()
let cache: DevChurch | null = null
function devRead(): DevChurch {
  if (cache) return cache
  try {
    cache = { ...devEmpty(), ...JSON.parse(localStorage.getItem(DEV_KEY) ?? 'null') }
  } catch {
    cache = devEmpty()
  }
  return cache!
}
function devWrite(next: DevChurch) {
  cache = next
  try {
    localStorage.setItem(DEV_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn())
}
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const useDev = !cloudEnabled && import.meta.env.DEV

// ---------- Hook ----------

export function useMyChurch() {
  const { session } = useAuth()
  const userId = session?.user.id
  const { podeAcessar } = useAccess()
  const { group } = useChurchGroup()
  const dev = useSyncExternalStore(subscribe, devRead)
  const [cloud, setCloud] = useState<{ userId: string; church: MyChurch } | null>(null)
  const [loading, setLoading] = useState(!useDev)
  const [tick, setTick] = useState(0)
  /** The church migration is not on this database yet: the screen says so instead of failing. */
  const [unavailable, setUnavailable] = useState(false)
  const refresh = useCallback(() => setTick((n) => n + 1), [])

  useEffect(() => {
    if (useDev) return
    let alive = true
    setLoading(true)
    rpc<MyChurch>('my_church')
      .then((church) => alive && userId && setCloud({ userId, church: { ...NONE, ...church } }))
      .catch((problem: { code?: string }) => alive && setUnavailable(problem.code === 'PGRST202'))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [userId, tick])

  const inCell = Boolean(group.papel && group.ativo)
  let church: MyChurch
  if (useDev) {
    church = inCell
      ? { vinculo: 'oficial', igreja: dev.celula, celula: group.nome ?? null, podeEditar: group.papel === 'lider' }
      : { vinculo: dev.vinculo, igreja: dev.vinculo === 'declarada' ? dev.declarada : null, celula: null, podeEditar: dev.vinculo === 'declarada' }
  } else {
    church = cloud && cloud.userId === userId ? cloud.church : NONE
  }

  /** Declaring a church is Premium; keeping the cell's church is the leader's (license) job. */
  const canDeclare = podeAcessar('igreja-cadastro')

  return {
    church,
    loading,
    unavailable,
    canDeclare,
    signedIn: useDev || Boolean(userId),
    refresh,
    /** Saves the profile (the cell's church for its leader, otherwise the declared one). */
    async save(profile: ChurchProfile) {
      const tie = church.vinculo === 'oficial' ? 'oficial' : 'declarada'
      const problems = churchProblems(profile, tie)
      if (problems.length) throw new Error(problems[0])
      const clean = cleanChurch(profile, tie)
      if (useDev) {
        const id = clean.id || crypto.randomUUID()
        if (tie === 'oficial') {
          if (!church.podeEditar) throw new Error('Só o líder da célula edita a igreja.')
          return devWrite({ ...devRead(), celula: { ...clean, id } })
        }
        if (!canDeclare) throw new Error('Cadastrar a igreja faz parte do Premium.')
        return devWrite({ ...devRead(), vinculo: 'declarada', declarada: { ...clean, id } })
      }
      const saved = await rpc<MyChurch>('save_my_church', { p: clean })
      if (userId) setCloud({ userId, church: { ...NONE, ...saved } })
    },
    async setNoChurch() {
      if (useDev) return devWrite({ ...devRead(), vinculo: 'sem_igreja' })
      const saved = await rpc<MyChurch>('set_no_church')
      if (userId) setCloud({ userId, church: { ...NONE, ...saved } })
    },
    async clearTie() {
      if (useDev) return devWrite({ ...devRead(), vinculo: null, declarada: null })
      const saved = await rpc<MyChurch>('clear_church_tie')
      if (userId) setCloud({ userId, church: { ...NONE, ...saved } })
    },
  }
}
