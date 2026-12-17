// What the signed-in person has access to. Source of the entitlements:
//  - Supabase (when configured and signed in): the `entitlements` table, which RLS limits to the
//    person's own rows; refreshed when the app comes back to the foreground (e.g. from checkout).
//  - In development without Supabase: the payment simulator (src/access/devPayments.ts).
//  - Otherwise: none (free content only).
import { devUnlockAll } from '../dev/unlockAll'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { Entitlement } from '../../supabase/functions/_shared/logic-access'
import { useAuth } from '../auth/AuthContext'
import { setEarlyAccess } from '../content/release'
import { cloudEnabled, getSupabase } from '../lib/supabase'
import { getDevDayOffset, now as clockNow, subscribeDevClock } from '../store/clock'
import { readDevEntitlements, subscribeDevEntitlements } from './devPayments'
import { canAccess, currentPlan, extras, lessonsPerDay, type ContentKey, type Plan } from './rules'

interface AccessApi {
  ready: boolean
  entitlements: Entitlement[]
  podeAcessar(content: ContentKey): boolean
  plano: Plan
  /** Can finish more than one lesson of the Mapa on the same day. */
  canAdvanceMapToday: boolean
  /** How many lessons of this trail the person can finish today. */
  licoesPorDia(trail: { id: string; maxPerDay: number }): number
  /** Live bumps and studies. */
  extras: Entitlement[]
  refresh(): void
}

const Ctx = createContext<AccessApi | null>(null)
const cacheKey = (userId: string) => `pao:entitlements:${userId}`
const useDevStore = !cloudEnabled && import.meta.env.DEV

export function AccessProvider({ children }: { children: ReactNode }) {
  const { session, ready: authReady } = useAuth()
  const userId = session?.user.id ?? null
  const dev = useSyncExternalStore(subscribeDevEntitlements, readDevEntitlements)
  const [cloud, setCloud] = useState(() => ({ userId, entries: readCache(userId), checked: false }))
  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => {
    setCloud((previous) => ({ ...previous, checked: false }))
    setTick((n) => n + 1)
  }, [])

  useEffect(() => {
    const sb = getSupabase()
    if (!sb || !userId) {
      setCloud({ userId, entries: [], checked: false })
      return
    }
    setCloud((previous) => previous.userId === userId ? previous : { userId, entries: readCache(userId), checked: false })
    let cancelled = false
    let sequence = 0
    const load = async () => {
      const request = ++sequence
      // my_entitlements: the person's rows, with family access marked expired once the owner's ends.
      let list: Entitlement[] | null = null
      try {
        const { data, error } = await (await sb).rpc('my_entitlements')
        if (!error) list = (data ?? []) as Entitlement[]
      } catch {
        // Keep this account's cached access when offline.
      }
      if (cancelled || request !== sequence) return
      if (!list) {
        setCloud((previous) => ({ ...previous, checked: true }))
        return
      }
      setCloud({ userId, entries: list, checked: true })
      try {
        localStorage.setItem(cacheKey(userId), JSON.stringify(list))
      } catch {
        /* ignore */
      }
    }
    void load()
    // Coming back from the checkout tab: check again.
    const onVisible = () => document.visibilityState === 'visible' && void load()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId, tick])

  const ready = !cloudEnabled || (authReady && (!userId || (cloud.userId === userId && cloud.checked)))
  // Development: access that ends in N days follows the simulated date.
  const clockOffset = useSyncExternalStore(subscribeDevClock, getDevDayOffset)
  const entitlements = useDevStore ? dev : userId && cloud.userId === userId ? cloud.entries : []
  const api = useMemo<AccessApi>(() => {
    const now = clockNow()
    const plano = currentPlan(entitlements, now)
    setEarlyAccess(canAccess('acesso-antecipado', entitlements, now))
    return {
      ready,
      entitlements,
      podeAcessar: (content) => devUnlockAll() || canAccess(content, entitlements, clockNow()),
      plano,
      canAdvanceMapToday: plano.kind !== 'gratuito',
      licoesPorDia: (trail) => lessonsPerDay(plano.kind, trail),
      extras: extras(entitlements, now),
      refresh,
    }
    // clockOffset: read through clockNow()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, entitlements, refresh, clockOffset])

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

/** Outside the provider (isolated component tests): free content only. */
const NONE: AccessApi = {
  ready: true,
  entitlements: [],
  podeAcessar: (content) => canAccess(content, []),
  plano: currentPlan([]),
  canAdvanceMapToday: false,
  licoesPorDia: () => 1,
  extras: [],
  refresh: () => {},
}

export function useAccess(): AccessApi {
  return useContext(Ctx) ?? NONE
}

function readCache(userId: string | null): Entitlement[] {
  if (!userId) return []
  try {
    return JSON.parse(localStorage.getItem(cacheKey(userId)) ?? '[]') as Entitlement[]
  } catch {
    return []
  }
}
