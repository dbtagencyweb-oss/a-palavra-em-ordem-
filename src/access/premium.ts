// Paid lessons are not bundled with the app: they come from the `premium_lessons` table, whose
// RLS policy (can_access) only returns rows to people with access. Without access the query
// simply returns nothing, so locked content never reaches the browser.
import { getSupabase } from '../lib/supabase'
import type { ContentKey } from './rules'
import { useEffect, useState } from 'react'

export async function fetchPremiumLesson<T = unknown>(trilha: ContentKey, dia: number): Promise<T | null> {
  const sb = getSupabase()
  if (!sb) return null
  const { data, error } = await (await sb).from('premium_lessons').select('data').eq('trilha', trilha).eq('dia', dia).maybeSingle()
  if (error || !data) return null
  return (data as { data: T }).data
}

/** Shared protected payload for a premium map or guide. Undefined means it is loading. */
export function usePremiumDataset<T>(key: ContentKey, allowed: boolean, loadLocal: () => Promise<T>) {
  const [data, setData] = useState<T | null>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    setData(undefined)
    if (!allowed) return
    let active = true
    const request = import.meta.env.DEV ? loadLocal() : fetchPremiumLesson<T>(key, 1)
    void request.then((result) => { if (active) setData(result) }, () => { if (active) setData(null) })
    return () => { active = false }
  }, [allowed, key, loadLocal, attempt])
  return { data: allowed ? data : undefined, retry: () => setAttempt((value) => value + 1) }
}
