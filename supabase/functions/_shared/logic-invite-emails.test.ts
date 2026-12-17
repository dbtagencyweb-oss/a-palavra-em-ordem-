import { describe, expect, it } from 'vitest'
import { guestOffer, inviteEmail, safeName, trackedCheckout, type InviteEmailDue, type InviteEmailKind, type InviteEmailOptions } from './logic-invite-emails'
import oferta from '../../../content/oferta.json'

const NOW = new Date('2026-12-17T15:00:00Z')
const days = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString()
const links = { semeador: 'https://pay.hotmart.com/SEM?off=abc', premium: 'https://pay.hotmart.com/PRE', app: 'https://app.exemplo' }
const options = (sold = 10): InviteEmailOptions => ({ app: links.app, oferta: guestOffer(sold, oferta, links), familia: 'https://pay.hotmart.com/FAM', now: NOW })
const due = (tipo: InviteEmailKind, extra: Partial<InviteEmailDue> = {}): InviteEmailDue => ({
  convite_id: 'c1', tipo, email: 'ana@exemplo.com', nome: 'Ana', outro_nome: 'Marta', codigo: 'abcd2345', usuario: 'u-1', prazo: days(5), ...extra,
})

describe('offer to the guest', () => {
  it('is the Semeador seat while there are any, then the Premium', () => {
    expect(guestOffer(499, oferta, links)).toEqual({ semeador: true, preco: 97, link: links.semeador })
    expect(guestOffer(500, oferta, links)).toEqual({ semeador: false, preco: 167, link: links.premium })
  })
  it('opens the app when there is no checkout link', () => {
    expect(guestOffer(500, oferta, { ...links, premium: '' }).link).toBe(links.app)
  })
  it('ties the purchase to the account, only on the checkout', () => {
    expect(trackedCheckout(links.semeador, 'u-1', 'x')).toBe('https://pay.hotmart.com/SEM?off=abc&xcod=u-1&sck=x')
    expect(trackedCheckout('https://pay.kiwify.com.br/abc', 'u-1', 'x')).toBe('https://pay.kiwify.com.br/abc?s1=u-1&sck=x')
    expect(trackedCheckout(links.app, 'u-1', 'x')).toBe(links.app)
  })
})

describe('e-mails', () => {
  it('invitation: who invites, the link and no account data', () => {
    const mail = inviteEmail(due('convite', { nome: null, usuario: null }), options())
    expect(mail.subject).toBe('Marta te deu 30 dias da jornada completa')
    expect(mail.text).toContain('https://app.exemplo/convite/abcd2345')
    expect(mail.text).not.toContain('R$')
  })
  it('welcome, without any offer', () => {
    const mail = inviteEmail(due('boas_vindas', { prazo: days(30) }), options())
    expect(mail.text).toContain('Ana, seu presente está aberto.')
    expect(mail.text).toContain('Com o convite de Marta, a jornada completa do A Palavra em Ordem é sua até 16 de janeiro.')
    expect(mail.text).not.toContain('R$')
    expect(inviteEmail(due('boas_vindas', { nome: null, outro_nome: null }), options()).text).toContain('Seu presente está aberto.\n\nA jornada completa')
  })
  it('day 25 offers the Semeador, or the Premium when the seats are gone', () => {
    const open = inviteEmail(due('dia25'), options())
    expect(open.subject).toBe('Faltam 5 dias do seu presente.')
    expect(open.text).toContain('Seja um Semeador · R$\u00a097: https://pay.hotmart.com/SEM?off=abc&xcod=u-1&sck=email_convite_dia25')
    const closed = inviteEmail(due('dia25'), options(500))
    expect(closed.text).toContain('Continuar com o Premium · R$\u00a0167')
    expect(closed.text).not.toContain('Semeador')
    expect(inviteEmail(due('dia25', { prazo: days(0.5) }), options()).subject).toBe('Falta 1 dia do seu presente.')
  })
  it('day 30: the progress is saved and the free plan is one tap away', () => {
    const mail = inviteEmail(due('dia30', { prazo: days(0) }), options())
    expect(mail.subject).toBe('Seu presente terminou. Seu progresso continua salvo.')
    expect(mail.text).toContain('Continuar no plano gratuito: https://app.exemplo')
    expect(mail.html).toContain('Continuar no plano gratuito</a>')
  })
  it('end for the Semeador suggests the Acesso Família, with no price', () => {
    const mail = inviteEmail(due('semeador_fim', { nome: 'Marta', outro_nome: 'Ana' }), options())
    expect(mail.text).toContain('Os 30 dias de Ana terminaram.')
    expect(mail.text).toContain('https://pay.hotmart.com/FAM?xcod=u-1&sck=email_convite_familia')
    expect(mail.text).not.toContain('R$')
  })
  it('a name can never carry a link or markup', () => {
    for (const bad of ['Evil.com', '<b>Ana</b>', 'http://x', 'a'.repeat(31), '']) expect(safeName(bad)).toBeNull()
    for (const good of ['Ana', 'João', "D'Ávila", 'Ana-Lia']) expect(safeName(good)).toBe(good)
    expect(inviteEmail(due('convite', { outro_nome: 'golpe.com' }), options()).html).not.toContain('golpe')
  })
  it('never joins the seed with the offer, promises blessings or says Fundador', () => {
    for (const tipo of ['convite', 'boas_vindas', 'dia25', 'dia30', 'semeador_fim'] as const) {
      for (const sold of [10, 500]) {
        const { subject, text } = inviteEmail(due(tipo), options(sold))
        expect(`${subject} ${text}`).not.toMatch(/semente|semear|colh(er|eita)|bênção|abundância|fundador|undefined|null/i)
      }
    }
  })
})