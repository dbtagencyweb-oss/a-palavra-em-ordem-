import { describe, expect, it } from 'vitest'
import {
  churchProblems, cleanChurch, contactActions, emptyChurch, eventDateParts, instagramHandle, nextMeeting, phoneDigits, safeUrl,
  upcomingEvents, type ChurchProfile,
} from './logic-church'

const church = (over: Partial<ChurchProfile> = {}): ChurchProfile => ({
  ...emptyChurch('c1'), nome: 'Igreja Esperança', endereco: 'Rua da Esperança, 120', cidade: 'São Paulo', uf: 'SP', ...over,
})

describe('contacts', () => {
  it('normalizes Brazilian phones', () => {
    expect(phoneDigits('(11) 98765-4321')).toBe('5511987654321')
    expect(phoneDigits('11 3456-7890')).toBe('551134567890')
    expect(phoneDigits('+55 11 98765-4321')).toBe('5511987654321')
    expect(phoneDigits('98765-4321')).toBeNull()
    expect(phoneDigits('')).toBeNull()
  })

  it('reads Instagram handles and links', () => {
    expect(instagramHandle('@igreja.esperanca')).toBe('igreja.esperanca')
    expect(instagramHandle('https://www.instagram.com/igreja_esperanca/?hl=pt')).toBe('igreja_esperanca')
    expect(instagramHandle('igreja esperança')).toBeNull()
  })

  it('opens only web links', () => {
    expect(safeUrl('youtube.com/@igreja')).toBe('https://youtube.com/@igreja')
    expect(safeUrl('http://igreja.org.br')).toBe('http://igreja.org.br/')
    expect(safeUrl('javascript:alert(1)')).toBeNull()
    expect(safeUrl('igreja')).toBeNull()
  })

  it('lists only the actions with a usable contact', () => {
    const actions = contactActions(church({ contatos: { whatsapp: '11 98765-4321', instagram: '@igreja', youtube: 'ftp://x.com' } }))
    expect(actions.map((a) => a.id)).toEqual(['rota', 'whatsapp', 'instagram'])
    expect(actions[0].href).toContain('google.com/maps/search/?api=1')
    expect(decodeURIComponent(actions[0].href.replace(/\+/g, ' '))).toContain('Igreja Esperança, Rua da Esperança, 120, São Paulo - SP')
    expect(actions[1].href).toBe('https://wa.me/5511987654321')
    expect(contactActions(church({ endereco: '', cidade: '', uf: '' }))).toEqual([])
  })

  it('points the route to the Google place when there is one', () => {
    expect(contactActions(church({ placeId: 'ChIJ123' }))[0].href).toContain('query_place_id=ChIJ123')
  })
})

describe('meetings and events', () => {
  const horarios = [
    { dia: 0, hora: '09:00', nome: 'Escola Bíblica' },
    { dia: 0, hora: '19:00', nome: 'Culto de celebração' },
    { dia: 3, hora: '20:00', nome: 'Culto de oração' },
  ]
  // 2026-12-16 is a Wednesday.
  it('finds the next meeting today, later this week or next week', () => {
    expect(nextMeeting(horarios, new Date(2026, 11, 16, 10, 0))?.label).toBe('Hoje, 20:00')
    expect(nextMeeting(horarios, new Date(2026, 11, 16, 21, 0))?.label).toBe('Domingo, 09:00')
    expect(nextMeeting(horarios, new Date(2026, 11, 19, 21, 0))?.label).toBe('Amanhã, 09:00')
    expect(nextMeeting(horarios, new Date(2026, 11, 20, 12, 0))?.meeting.nome).toBe('Culto de celebração')
    expect(nextMeeting([{ dia: 3, hora: '20:00', nome: 'Oração' }], new Date(2026, 11, 16, 21, 0))?.label).toBe('Quarta, 20:00')
    expect(nextMeeting([], new Date())).toBeNull()
  })

  it('lists upcoming events, soonest first', () => {
    const eventos = [
      { id: 'a', data: '2026-12-23', hora: '19:30', nome: 'Conferência', tipo: '' },
      { id: 'b', data: '2026-12-10', hora: '', nome: 'Passado', tipo: '' },
      { id: 'c', data: '2026-12-16', hora: '22:00', nome: 'Vigília', tipo: '' },
    ]
    expect(upcomingEvents(eventos, '2026-12-16').map((e) => e.id)).toEqual(['c', 'a'])
    expect(eventDateParts(eventos[0])).toEqual({ dia: '23', mes: 'dez.', quando: 'quarta-feira, 19:30' })
  })
})

describe('validation', () => {
  it('accepts a complete profile', () => {
    expect(churchProblems(church({ horarios: [{ dia: 0, hora: '09:00', nome: 'Culto' }] }), 'oficial')).toEqual([])
  })

  it('asks for a name and valid contacts', () => {
    const problems = churchProblems(church({ nome: 'Ig', uf: 'São Paulo', contatos: { telefone: '123', site: 'javascript:x' } }), 'declarada')
    expect(problems).toHaveLength(4)
  })

  it('keeps events for the church leadership only', () => {
    const withEvent = church({ eventos: [{ id: 'e', data: '2026-12-20', hora: '', nome: 'Culto', tipo: '' }] })
    expect(churchProblems(withEvent, 'oficial')).toEqual([])
    expect(churchProblems(withEvent, 'declarada')).toEqual(['Só a liderança da igreja publica eventos.'])
    expect(cleanChurch(withEvent, 'declarada').eventos).toEqual([])
  })

  it('rejects malformed meetings', () => {
    expect(churchProblems(church({ horarios: [{ dia: 7, hora: '25:00', nome: '' }] }), 'oficial')).toHaveLength(1)
  })

  it('cleans before saving', () => {
    const clean = cleanChurch(church({ nome: '  Igreja  ', uf: 'sp', contatos: { instagram: ' @igreja ', telefone: '  ' } }), 'oficial')
    expect(clean.nome).toBe('Igreja')
    expect(clean.uf).toBe('SP')
    expect(clean.contatos).toEqual({ instagram: '@igreja' })
  })
})
