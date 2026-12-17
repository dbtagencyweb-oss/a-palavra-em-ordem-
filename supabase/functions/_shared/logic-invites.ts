// Semeador invites: the rules, as pure functions. The database enforces the same ones in
// supabase/migrations/*_sower_invites.sql; these mirror them for the app, the dev simulator, the
// e-mails and the tests. No imports besides the access logic.
import { isLive, type Entitlement } from './logic-access'

/** Invites each Semeador receives, once. */
export const SOWER_INVITES = 3
/** An invite nobody accepted ends after this many days (and counts as used). */
export const INVITE_DAYS = 60
/** The gift: days of the whole journey, from the acceptance. They never add up nor renew. */
export const GIFT_DAYS = 30
/** Semeadores open new trails and studies this many days before everyone else. */
export const EARLY_ACCESS_DAYS = 7
/** From this many days left, the Home says the gift is ending. */
export const GIFT_ENDING_DAYS = 5

const DAY = 86_400_000
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz'

export type SowerInviteStatus = 'disponivel' | 'enviado' | 'aceito' | 'expirado'

export interface SowerInvite {
  id: string
  codigo: string
  /** E-mail of the Semeador account (the database keeps the account id). */
  semeador: string
  /** Who it was e-mailed to; after accepting, who accepted. */
  email_convidado: string | null
  status: SowerInviteStatus
  criado_em: string
  enviado_em: string | null
  aceito_em: string | null
  expira_convite_em: string
  acesso_ate: string | null
}

export type InviteRefusal = 'inexistente' | 'expirado' | 'usado' | 'proprio' | 'inativo' | 'ja_teve'

const later = (from: Date, days: number) => new Date(from.getTime() + days * DAY).toISOString()

/** 8 characters without look-alikes (no 0/o, 1/l/i). */
export function newInviteCode(random: (max: number) => number): string {
  return Array.from({ length: 8 }, () => ALPHABET[random(ALPHABET.length)]).join('')
}

/** Holds a live Founder seat that was bought: the only access that gives invites. */
export function sowerLive(entitlements: Entitlement[], now: Date): boolean {
  return entitlements.some(
    (e) => e.origem === 'compra' && (e.product_code === 'fundador' || e.product_code === 'vitalicio') && e.preco_fundador !== false && e.status === 'ativo' && isLive(e, now),
  )
}

/** The invites to create for someone: 3 the first time, none ever after. */
export function newInvites(semeador: string, existing: SowerInvite[], now: Date, random: (max: number) => number): SowerInvite[] {
  if (existing.some((i) => i.semeador === semeador)) return []
  return Array.from({ length: SOWER_INVITES }, () => {
    const codigo = newInviteCode(random)
    return {
      id: `convite-${codigo}`, codigo, semeador, email_convidado: null, status: 'disponivel',
      criado_em: now.toISOString(), enviado_em: null, aceito_em: null, expira_convite_em: later(now, INVITE_DAYS), acesso_ate: null,
    }
  })
}

/** The status today: an invite still open past its 60 days is expired. */
export function inviteStatus(invite: SowerInvite, now: Date): SowerInviteStatus {
  const open = invite.status === 'disponivel' || invite.status === 'enviado'
  return open && new Date(invite.expira_convite_em).getTime() <= now.getTime() ? 'expirado' : invite.status
}

/** Why this person can't accept the invite, or null when they can. */
export function refusal(
  invite: SowerInvite | undefined,
  guest: { email: string; entitlements: Entitlement[] },
  all: SowerInvite[],
  semeadorLive: boolean,
  now: Date,
): InviteRefusal | null {
  if (!invite) return 'inexistente'
  const status = inviteStatus(invite, now)
  if (status === 'aceito') return 'usado'
  if (status === 'expirado') return 'expirado'
  if (invite.semeador === guest.email) return 'proprio'
  if (!semeadorLive) return 'inativo'
  const hadPaidAccess = guest.entitlements.some((e) => e.product_code !== 'free')
  const hadGift = all.some((i) => i.status === 'aceito' && i.email_convidado === guest.email)
  return hadPaidAccess || hadGift ? 'ja_teve' : null
}

/** The accepted invite and the 30-day access it gives. */
export function acceptInvite(invite: SowerInvite, email: string, now: Date): { invite: SowerInvite; entitlement: Entitlement } {
  const ends = later(now, GIFT_DAYS)
  return {
    invite: { ...invite, status: 'aceito', email_convidado: email, aceito_em: now.toISOString(), enviado_em: invite.enviado_em ?? now.toISOString(), acesso_ate: ends },
    entitlement: {
      user_id: null, email, product_code: 'convidado', origem: 'convite_semeador', status: 'ativo', starts_at: now.toISOString(), expires_at: ends,
      provider: 'manual', order_id: `convite:${invite.id}`, subscription_id: null, grupo_id: null,
    },
  }
}

/** Whole days left of the gift, counting today; 0 when it has ended. */
export function giftDaysLeft(acessoAte: string, now: Date): number {
  return Math.max(0, Math.ceil((new Date(acessoAte).getTime() - now.getTime()) / DAY))
}

/** The ready-made WhatsApp message. Without a name, the same invitation in the first person. */
export function sowerInviteMessage(nome: string | null, link: string): string {
  const who = nome ? `${nome} te convidou` : 'Quero te convidar'
  return `${who} para 30 dias da jornada completa do A Palavra em Ordem: a Bíblia inteira em ordem, 5 minutos por dia. Seu convite: ${link}`
}

/**
 * Whether content with a release date (YYYY-MM-DD) is open today. Without a date it always is;
 * Semeadores get it 7 days earlier.
 */
export function isReleased(liberacao: string | null | undefined, today: string, earlyAccess: boolean): boolean {
  if (!liberacao) return true
  if (!earlyAccess) return liberacao <= today
  const opens = new Date(`${liberacao}T12:00:00Z`)
  opens.setUTCDate(opens.getUTCDate() - EARLY_ACCESS_DAYS)
  return opens.toISOString().slice(0, 10) <= today
}
