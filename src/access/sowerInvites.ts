// Semeador invites on the app side. With Supabase, everything goes through the database functions
// in supabase/migrations/*_sower_invites.sql (they enforce the rules). In development without
// Supabase, a local simulator follows the same rules (_shared/logic-invites.ts), with one account
// for the Semeador and another for the guest (devAccount.ts).
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import {
  acceptInvite as acceptRule,
  inviteStatus,
  newInvites,
  refusal,
  sowerLive,
  giftDaysLeft,
  GIFT_ENDING_DAYS,
  type InviteRefusal,
  type SowerInvite,
  type SowerInviteStatus,
} from '../../supabase/functions/_shared/logic-invites'
import type { Entitlement } from '../../supabase/functions/_shared/logic-access'
import { useAuth } from '../auth/AuthContext'
import { cloudEnabled, getSupabase } from '../lib/supabase'
import { now, today } from '../store/clock'
import { PROGRESS_KEY } from '../store/LocalProgressStore'
import { useAccess } from './AccessContext'
import { devAccount, devFirstName, devKey, devSignedIn } from './devAccount'
import { addDevEntitlement, readDevEntitlements, readDevEntitlementsOf } from './devPayments'

/** An invite as its Semeador sees it. About the guest: the first name and today's lamp, nothing else. */
export interface MyInvite {
  id: string
  codigo: string
  status: SowerInviteStatus
  expira_convite_em: string
  acesso_ate: string | null
  email_enviado: string | null
  convidado_nome: string | null
  lampada_hoje: boolean | null
}

export interface InvitePreview {
  tipo: 'semeador' | 'familia'
  /** First name of who invites, when they gave one. */
  nome: string | null
  estado: 'valido' | 'meu' | 'usado' | 'expirado' | 'inativo' | 'inexistente'
}

export type AcceptResult = { ok: true; nome: string | null; acesso_ate: string } | { ok: false; motivo: InviteRefusal; nome?: string | null }

export const simulated = !cloudEnabled && import.meta.env.DEV

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const sb = getSupabase()
  if (!sb) throw new Error('sem conta')
  const { data, error } = await (await sb).rpc(name, args)
  if (error) throw new Error(error.message)
  return data as T
}

// ---------- Development simulator ----------

const DEV_KEY = 'pao:dev-sower-invites'
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
let raw = ''
let cache: SowerInvite[] = []
function devRead(): SowerInvite[] {
  if (!simulated) return cache
  const stored = localStorage.getItem(DEV_KEY) ?? '[]'
  if (stored !== raw) {
    raw = stored
    cache = JSON.parse(stored) as SowerInvite[]
  }
  return cache
}
function devWrite(list: SowerInvite[]) {
  localStorage.setItem(DEV_KEY, JSON.stringify(list))
  listeners.forEach((fn) => fn())
}
export const devResetSowerInvites = () => devWrite([])

const random = (max: number) => crypto.getRandomValues(new Uint32Array(1))[0] % max
/** What the database trigger does when the purchase arrives. */
function devEnsure() {
  const me = devAccount()
  if (!sowerLive(readDevEntitlements(), now())) return
  const created = newInvites(me, devRead(), now(), random)
  if (created.length) devWrite([...devRead(), ...created])
}
function devLampToday(email: string): boolean {
  try {
    return JSON.parse(localStorage.getItem(devKey(PROGRESS_KEY, email)) ?? '{}').lastStreakDate === today()
  } catch {
    return false
  }
}
function devView(i: SowerInvite): MyInvite {
  const status = inviteStatus(i, now())
  const guest = status === 'aceito' ? i.email_convidado : null
  return {
    id: i.id, codigo: i.codigo, status, expira_convite_em: i.expira_convite_em, acesso_ate: i.acesso_ate,
    email_enviado: status === 'enviado' ? i.email_convidado : null,
    convidado_nome: guest && devFirstName(guest), lampada_hoje: guest ? devLampToday(guest) : null,
  }
}

// ---------- Semeador ----------

export function useSowerInvites() {
  const { session } = useAuth()
  const { entitlements } = useAccess()
  const dev = useSyncExternalStore(subscribe, devRead)
  const [cloud, setCloud] = useState<MyInvite[]>([])
  // Anyone who ever bought a seat: the invites already accepted stay on screen after it ends.
  const sower = entitlements.some((e) => e.origem === 'compra' && e.preco_fundador !== false && (e.product_code === 'fundador' || e.product_code === 'vitalicio'))
  const uid = session?.user.id

  const load = useCallback(async () => {
    if (simulated) return devEnsure()
    if (sower && uid) setCloud(await rpc<MyInvite[]>('my_sower_invites'))
  }, [sower, uid])
  useEffect(() => { void load().catch(() => {}) }, [load, entitlements])

  const send = useCallback(async (id: string, email?: string) => {
    if (simulated) {
      const address = email?.trim().toLowerCase()
      devWrite(devRead().map((i) => i.id !== id ? i : {
        ...i, status: 'enviado', enviado_em: i.enviado_em ?? now().toISOString(), email_convidado: address || i.email_convidado,
      }))
      return
    }
    await rpc('send_sower_invite', { p_id: id, p_email: email ?? null })
    await load()
  }, [load])

  const invites = !sower ? [] : simulated ? dev.filter((i) => i.semeador === devAccount()).map(devView) : cloud
  return { invites, send }
}

/** First name to sign the WhatsApp message with. */
export function useOwnFirstName(): string | null {
  const { name } = useAuth()
  return simulated ? devFirstName() : name.split(' ')[0] || null
}

// ---------- Guest ----------

export async function previewInvite(codigo: string): Promise<InvitePreview> {
  if (!simulated) return rpc<InvitePreview>('invite_preview', { p_code: codigo })
  const inv = devRead().find((i) => i.codigo === codigo.toLowerCase())
  if (!inv) return { tipo: 'semeador', nome: null, estado: 'inexistente' }
  const status = inviteStatus(inv, now())
  return {
    tipo: 'semeador',
    nome: devFirstName(inv.semeador),
    estado: status === 'aceito' ? (devSignedIn() && inv.email_convidado === devAccount() ? 'meu' : 'usado')
      : status === 'expirado' ? 'expirado'
      : sowerLive(readDevEntitlementsOf(inv.semeador), now()) ? 'valido' : 'inativo',
  }
}

export async function acceptSowerInvite(codigo: string): Promise<AcceptResult> {
  if (!simulated) return rpc<AcceptResult>('accept_sower_invite', { p_code: codigo })
  const all = devRead()
  const inv = all.find((i) => i.codigo === codigo.toLowerCase())
  const email = devAccount()
  const nome = inv ? devFirstName(inv.semeador) : null
  if (inv?.status === 'aceito' && inv.email_convidado === email) return { ok: true, nome, acesso_ate: inv.acesso_ate! }
  const motivo = refusal(inv, { email, entitlements: readDevEntitlements() }, all, Boolean(inv && sowerLive(readDevEntitlementsOf(inv.semeador), now())), now())
  if (motivo) return { ok: false, motivo, nome }
  const accepted = acceptRule(inv!, email, now())
  devWrite(all.map((i) => (i.id === inv!.id ? accepted.invite : i)))
  addDevEntitlement(accepted.entitlement)
  return { ok: true, nome, acesso_ate: accepted.invite.acesso_ate! }
}

/** The gift: who gave it, days left, and whether it ended without a plan in its place. */
export interface Gift {
  nome: string | null
  acessoAte: string
  dias: number
  acabando: boolean
  terminou: boolean
}

const GIVER_KEY = 'pao:presente-de'

export function useGift(): Gift | null {
  const { session } = useAuth()
  const { entitlements, plano } = useAccess()
  const dev = useSyncExternalStore(subscribe, devRead)
  const uid = session?.user.id
  const entry = entitlements.find((e: Entitlement) => e.product_code === 'convidado' && e.expires_at)
  // The name changes nothing in the access: kept on the device so the Home shows it offline too.
  const [giver, setGiver] = useState<string | null>(() => localStorageGet(GIVER_KEY))
  useEffect(() => {
    if (simulated || !uid || !entry) return
    let alive = true
    void rpc<{ nome: string | null } | null>('my_gift').then((gift) => {
      if (!alive || !gift) return
      setGiver(gift.nome)
      try {
        localStorage.setItem(GIVER_KEY, gift.nome ?? '')
      } catch {
        /* ignore */
      }
    }).catch(() => {})
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, entry?.order_id])

  return useMemo(() => {
    if (!entry?.expires_at) return null
    if (plano.kind !== 'convidado' && plano.kind !== 'gratuito') return null // bought a plan: nothing to say
    const mine = simulated ? dev.find((i) => i.status === 'aceito' && i.email_convidado === devAccount()) : undefined
    const dias = giftDaysLeft(entry.expires_at, now())
    return {
      nome: simulated ? (mine ? devFirstName(mine.semeador) : null) : giver || null,
      acessoAte: entry.expires_at, dias, acabando: dias > 0 && dias <= GIFT_ENDING_DAYS, terminou: plano.kind === 'gratuito',
    }
  }, [entry, plano, dev, giver])
}

function localStorageGet(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}