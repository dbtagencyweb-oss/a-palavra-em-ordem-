import { describe, expect, it } from 'vitest'
import { mergeEntitlements, type Entitlement } from './logic-access'
import { acceptInvite, giftDaysLeft, inviteStatus, isReleased, newInvites, refusal, sowerInviteMessage, sowerLive, type SowerInvite } from './logic-invites'
import { canAccess, canBuyPlan, currentPlan, extras, isFounderSeat, lessonsPerDay } from '../../../src/access/rules'

const NOW = new Date('2026-12-17T12:00:00Z')
const after = (days: number) => new Date(NOW.getTime() + days * 86_400_000)
const SOWER = 'marta@exemplo.com'
const GUEST = 'ana@exemplo.com'
let n = 0
const random = (max: number) => n++ % max

const bought = (email: string, product_code: Entitlement['product_code'], extra: Partial<Entitlement> = {}): Entitlement => ({
  user_id: null, email, product_code, origem: 'compra', status: 'ativo', starts_at: NOW.toISOString(), expires_at: after(365).toISOString(),
  provider: 'hotmart', order_id: `T-${email}-${product_code}`, subscription_id: null, grupo_id: null, preco_fundador: product_code === 'fundador', ...extra,
})
const invites = () => newInvites(SOWER, [], NOW, random)
const asGuest = (entitlements: Entitlement[] = [], email = GUEST) => ({ email, entitlements })

describe('Semeador invites', () => {
  it('gives 3 invites of 60 days with distinct 8-character codes, once', () => {
    const list = invites()
    expect(list).toHaveLength(3)
    expect(new Set(list.map((i) => i.codigo)).size).toBe(3)
    for (const i of list) {
      expect(i.codigo).toMatch(/^[2-9a-hjkmnp-z]{8}$/)
      expect(i.status).toBe('disponivel')
      expect(i.expira_convite_em).toBe(after(60).toISOString())
    }
    expect(newInvites(SOWER, list, NOW, random)).toEqual([]) // renewal, upgrade, repeated webhook
  })

  it('comes only from a live Founder seat that was bought', () => {
    expect(sowerLive([bought(SOWER, 'fundador')], NOW)).toBe(true)
    expect(sowerLive([bought(SOWER, 'fundador')], after(366))).toBe(false)
    expect(sowerLive([bought(SOWER, 'fundador', { status: 'reembolsado' })], NOW)).toBe(false)
    expect(sowerLive([bought(SOWER, 'fundador', { preco_fundador: false })], NOW)).toBe(false)
    expect(sowerLive([bought(SOWER, 'fundador', { origem: 'convite_familia' })], NOW)).toBe(false)
    expect(sowerLive([bought(SOWER, 'anual')], NOW)).toBe(false)
  })

  it('runs the whole gift: accept, 30 days, back to free, and then a purchase', () => {
    const [invite] = invites()
    expect(refusal(invite, asGuest(), [invite], true, NOW)).toBeNull()
    const { invite: used, entitlement } = acceptInvite(invite, GUEST, NOW)
    expect(used).toMatchObject({ status: 'aceito', email_convidado: GUEST, acesso_ate: after(30).toISOString() })

    const mine = mergeEntitlements([], [entitlement])
    expect(currentPlan(mine, after(29.9)).kind).toBe('convidado')
    for (const open of ['trilha-jesus-em-ordem', 'biblia-em-ordem', 'mapa-exploracao', 'conexoes-biblicas', 'modo-audio-completo', 'guia-atlas', 'estudo-romanos'] as const)
      expect(canAccess(open, mine, after(29.9)), open).toBe(true)
    for (const closed of ['louvores', 'acesso-antecipado', 'download-mapa-impresso', 'igreja-cadastro'] as const)
      expect(canAccess(closed, mine, NOW), closed).toBe(false)
    expect(isFounderSeat(mine, NOW)).toBe(false) // no seal, no launch renewal price
    expect(extras(mine, NOW)).toEqual([])
    expect(canBuyPlan(currentPlan(mine, NOW))).toBe(true)
    expect(giftDaysLeft(entitlement.expires_at!, NOW)).toBe(30)
    expect(giftDaysLeft(entitlement.expires_at!, after(29.5))).toBe(1)

    expect(currentPlan(mine, after(30)).kind).toBe('gratuito')
    expect(canAccess('trilha-jesus-em-ordem', mine, after(30))).toBe(false)
    expect(canAccess('trilha-mapa-7-dias', mine, after(30))).toBe(true)
    expect(giftDaysLeft(entitlement.expires_at!, after(31))).toBe(0)

    const stayed = [...mine, bought(GUEST, 'fundador')]
    expect(currentPlan(stayed, NOW).kind).toBe('fundador')
    expect(canAccess('louvores', stayed, NOW)).toBe(true)
    expect(canBuyPlan(currentPlan(stayed, NOW))).toBe(false)
  })

  it('refuses kindly: paid before, had a gift, expired, used, own invite, inactive Semeador, unknown code', () => {
    const [a, b, c] = invites()
    const used = acceptInvite(a, GUEST, NOW).invite
    const all: SowerInvite[] = [used, b, c]
    expect(refusal(b, asGuest([bought('x@exemplo.com', 'anual', { status: 'reembolsado' })], 'x@exemplo.com'), all, true, NOW)).toBe('ja_teve')
    expect(refusal(b, asGuest([bought('x@exemplo.com', 'fundador', { origem: 'convite_familia' })], 'x@exemplo.com'), all, true, NOW)).toBe('ja_teve')
    expect(refusal(b, asGuest(), all, true, NOW)).toBe('ja_teve')
    expect(refusal(used, asGuest([], 'bia@exemplo.com'), all, true, NOW)).toBe('usado')
    expect(refusal(b, asGuest([], 'bia@exemplo.com'), all, true, after(60))).toBe('expirado')
    expect(inviteStatus(b, after(60))).toBe('expirado')
    expect(inviteStatus(used, after(60))).toBe('aceito')
    expect(refusal(b, asGuest([], SOWER), all, true, NOW)).toBe('proprio')
    expect(refusal(b, asGuest([], 'bia@exemplo.com'), all, false, NOW)).toBe('inativo')
    expect(refusal(undefined, asGuest(), all, true, NOW)).toBe('inexistente')
  })

  it('writes the WhatsApp message, with or without a name', () => {
    expect(sowerInviteMessage('Marta', 'https://x/convite/abc')).toBe(
      'Marta te convidou para 30 dias da jornada completa do A Palavra em Ordem: a Bíblia inteira em ordem, 5 minutos por dia. Seu convite: https://x/convite/abc',
    )
    expect(sowerInviteMessage(null, 'L')).toMatch(/^Quero te convidar para 30 dias/)
  })
})

describe('daily limit', () => {
  const mapa = { id: 'mapa-7-dias', maxPerDay: 3 }
  const jesus = { id: 'jesus-em-ordem', maxPerDay: 2 }
  it('uses the limit of each trail for the guest and the plans; one for the free plan', () => {
    for (const kind of ['convidado', 'anual', 'mensal', 'igreja'] as const) {
      expect(lessonsPerDay(kind, mapa)).toBe(3)
      expect(lessonsPerDay(kind, jesus)).toBe(2)
    }
    expect(lessonsPerDay('gratuito', mapa)).toBe(1)
    expect(lessonsPerDay('gratuito', { id: 'estudo-romanos', maxPerDay: 2 })).toBe(1)
  })
  it('takes nothing from Semeadores: Mapa and studies stay without a limit', () => {
    expect(lessonsPerDay('fundador', mapa)).toBe(Infinity)
    expect(lessonsPerDay('vitalicio', { id: 'estudo-romanos', maxPerDay: 2 })).toBe(Infinity)
    expect(lessonsPerDay('fundador', jesus)).toBe(2)
  })
})

describe('early access', () => {
  it('opens on the date, and 7 days earlier for Semeadores', () => {
    expect(isReleased(undefined, '2026-12-17', false)).toBe(true)
    expect(isReleased('2026-12-24', '2026-12-17', false)).toBe(false)
    expect(isReleased('2026-12-24', '2026-12-17', true)).toBe(true)
    expect(isReleased('2026-12-25', '2026-12-17', true)).toBe(false)
    expect(isReleased('2026-12-24', '2026-12-24', false)).toBe(true)
  })
})