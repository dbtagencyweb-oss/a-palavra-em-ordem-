// "Minha igreja": the church profile and the person's tie to a church, as pure functions.
// The database keeps the same rules in supabase/migrations/*_church_profiles.sql; these mirror them
// for the app, the dev simulator and the tests.
//
// Ties (vinculo):
//  - oficial: the person is in a cell (Licença Igreja group) whose leader keeps the church profile.
//  - declarada: a Premium person said "I attend here" and filled the basics themselves.
//  - sem_igreja: a Christian without a local church right now. The app never pushes them.

export type ChurchTie = 'oficial' | 'declarada' | 'sem_igreja'

export interface ChurchContacts {
  telefone?: string
  whatsapp?: string
  instagram?: string
  youtube?: string
  aoVivo?: string
  site?: string
}

/** A weekly meeting. dia: 0 = domingo … 6 = sábado; hora "HH:MM". */
export interface ChurchMeeting { dia: number; hora: string; nome: string }

/** A dated event. data "YYYY-MM-DD"; hora "HH:MM" or empty. */
export interface ChurchEvent { id: string; data: string; hora: string; nome: string; tipo: string }

export interface ChurchProfile {
  id: string
  nome: string
  endereco: string
  cidade: string
  uf: string
  /** Google Places id, once the search is on (optional). */
  placeId: string | null
  contatos: ChurchContacts
  horarios: ChurchMeeting[]
  eventos: ChurchEvent[]
}

export interface MyChurch {
  vinculo: ChurchTie | null
  igreja: ChurchProfile | null
  /** The cell the person came from (oficial only). */
  celula: string | null
  /** Leader of the cell (oficial) or the person who declared it (declarada). */
  podeEditar: boolean
}

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'] as const
const WEEKDAYS_LOWER = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'] as const
const MONTHS = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'] as const

export const LIMITS = { nome: 80, endereco: 140, cidade: 60, evento: 60, reuniao: 40, horarios: 14, eventos: 12 } as const
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

export const emptyChurch = (id = ''): ChurchProfile => ({
  id, nome: '', endereco: '', cidade: '', uf: '', placeId: null, contatos: {}, horarios: [], eventos: [],
})

// ---------- Contacts ----------

/** Brazilian phone to digits with the country code ("5511987654321"), or null. */
export function phoneDigits(value: string | undefined): string | null {
  const digits = (value ?? '').replace(/\D/g, '')
  if (digits.length === 10 || digits.length === 11) return `55${digits}`
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) return digits
  return null
}

/** "@igreja", "igreja" or an Instagram link, to the profile handle, or null. */
export function instagramHandle(value: string | undefined): string | null {
  const text = (value ?? '').trim()
  if (!text) return null
  const fromUrl = /instagram\.com\/([A-Za-z0-9._]{1,30})/i.exec(text)?.[1]
  const handle = fromUrl ?? text.replace(/^@/, '')
  return /^[A-Za-z0-9._]{1,30}$/.test(handle) ? handle : null
}

/** A web address the app may open (http/https only; "site.com" gets https). */
export function safeUrl(value: string | undefined): string | null {
  const text = (value ?? '').trim()
  if (!text) return null
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`
  try {
    const url = new URL(withScheme)
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || !url.hostname.includes('.')) return null
    return url.toString()
  } catch {
    return null
  }
}

export const fullAddress = (church: Pick<ChurchProfile, 'endereco' | 'cidade' | 'uf'>) =>
  [church.endereco, [church.cidade, church.uf].filter(Boolean).join(' - ')].filter(Boolean).join(', ')

export interface ContactAction { id: 'rota' | 'ligar' | 'whatsapp' | 'aoVivo' | 'instagram' | 'youtube' | 'site'; label: string; href: string }

/** The action buttons of the church page: only the ones with a usable contact. */
export function contactActions(church: ChurchProfile): ContactAction[] {
  const actions: ContactAction[] = []
  const address = fullAddress(church)
  if (address) {
    const params = new URLSearchParams({ api: '1', query: `${church.nome}, ${address}` })
    if (church.placeId) params.set('query_place_id', church.placeId)
    actions.push({ id: 'rota', label: 'Rota', href: `https://www.google.com/maps/search/?${params}` })
  }
  const phone = phoneDigits(church.contatos.telefone)
  if (phone) actions.push({ id: 'ligar', label: 'Ligar', href: `tel:+${phone}` })
  const whatsapp = phoneDigits(church.contatos.whatsapp)
  if (whatsapp) actions.push({ id: 'whatsapp', label: 'WhatsApp', href: `https://wa.me/${whatsapp}` })
  const live = safeUrl(church.contatos.aoVivo)
  if (live) actions.push({ id: 'aoVivo', label: 'Ao vivo', href: live })
  const instagram = instagramHandle(church.contatos.instagram)
  if (instagram) actions.push({ id: 'instagram', label: 'Instagram', href: `https://www.instagram.com/${instagram}/` })
  const youtube = safeUrl(church.contatos.youtube)
  if (youtube) actions.push({ id: 'youtube', label: 'YouTube', href: youtube })
  const site = safeUrl(church.contatos.site)
  if (site) actions.push({ id: 'site', label: 'Site', href: site })
  return actions
}

// ---------- Meetings and events ----------

const minutesOf = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5))

/** Weekly meetings by weekday, then time. */
export function sortedMeetings(horarios: ChurchMeeting[]): ChurchMeeting[] {
  return [...horarios].sort((a, b) => a.dia - b.dia || minutesOf(a.hora) - minutesOf(b.hora))
}

/** The next weekly meeting from `now` (local time), with a label like "Hoje, 20:00". */
export function nextMeeting(horarios: ChurchMeeting[], now: Date): { meeting: ChurchMeeting; label: string } | null {
  if (!horarios.length) return null
  const today = now.getDay()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  let best: { meeting: ChurchMeeting; wait: number } | null = null
  for (const meeting of horarios) {
    let days = (meeting.dia - today + 7) % 7
    if (days === 0 && minutesOf(meeting.hora) < nowMinutes) days = 7
    const wait = days * 1440 + minutesOf(meeting.hora) - nowMinutes
    if (!best || wait < best.wait) best = { meeting, wait }
  }
  if (!best) return null
  const days = Math.floor((best.wait + nowMinutes) / 1440)
  const when = days === 0 ? 'Hoje' : days === 1 ? 'Amanhã' : WEEKDAYS[best.meeting.dia]
  return { meeting: best.meeting, label: `${when}, ${best.meeting.hora}` }
}

/** Events from `today` ("YYYY-MM-DD") on, soonest first. */
export function upcomingEvents(eventos: ChurchEvent[], today: string, limit = 4): ChurchEvent[] {
  return eventos
    .filter((event) => event.data >= today)
    .sort((a, b) => a.data.localeCompare(b.data) || a.hora.localeCompare(b.hora))
    .slice(0, limit)
}

/** "13", "nov." and "sexta-feira, 22:00" for an event row. */
export function eventDateParts(event: ChurchEvent): { dia: string; mes: string; quando: string } {
  const [year, month, day] = event.data.split('-').map(Number)
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return {
    dia: String(day),
    mes: MONTHS[month - 1],
    quando: event.hora ? `${WEEKDAYS_LOWER[weekday]}, ${event.hora}` : WEEKDAYS_LOWER[weekday],
  }
}

// ---------- Validation ----------

/** What is wrong with a profile before saving (empty = fine). Messages in pt-BR for the form. */
export function churchProblems(church: ChurchProfile, tie: ChurchTie): string[] {
  const problems: string[] = []
  const nome = church.nome.trim()
  if (nome.length < 3 || nome.length > LIMITS.nome) problems.push('Escreva o nome da igreja (3 a 80 letras).')
  if (church.endereco.trim().length > LIMITS.endereco) problems.push('O endereço passou de 140 letras.')
  if (church.cidade.trim().length > LIMITS.cidade) problems.push('O nome da cidade passou de 60 letras.')
  if (church.uf && !/^[A-Za-z]{2}$/.test(church.uf.trim())) problems.push('Use a sigla do estado, com 2 letras (ex.: SP).')
  const { telefone, whatsapp, instagram, youtube, aoVivo, site } = church.contatos
  if (telefone && !phoneDigits(telefone)) problems.push('Confira o telefone, com DDD.')
  if (whatsapp && !phoneDigits(whatsapp)) problems.push('Confira o WhatsApp, com DDD.')
  if (instagram && !instagramHandle(instagram)) problems.push('Confira o Instagram (ex.: @suaigreja).')
  for (const [label, value] of [['YouTube', youtube], ['Ao vivo', aoVivo], ['Site', site]] as const)
    if (value && !safeUrl(value)) problems.push(`Confira o link de ${label}.`)
  if (church.horarios.length > LIMITS.horarios) problems.push('Use no máximo 14 horários.')
  if (church.horarios.some((m) => !Number.isInteger(m.dia) || m.dia < 0 || m.dia > 6 || !TIME.test(m.hora) || !m.nome.trim() || m.nome.trim().length > LIMITS.reuniao))
    problems.push('Cada horário precisa de dia, hora e nome (até 40 letras).')
  if (tie === 'oficial') {
    if (church.eventos.length > LIMITS.eventos) problems.push('Use no máximo 12 eventos.')
    if (church.eventos.some((e) => !DATE.test(e.data) || (e.hora && !TIME.test(e.hora)) || !e.nome.trim() || e.nome.trim().length > LIMITS.evento || e.tipo.length > 30))
      problems.push('Cada evento precisa de data e nome (até 60 letras).')
  } else if (church.eventos.length) {
    problems.push('Só a liderança da igreja publica eventos.')
  }
  return problems
}

/** Trimmed copy ready to save. Events stay only for the church's leadership. */
export function cleanChurch(church: ChurchProfile, tie: ChurchTie): ChurchProfile {
  const trimmed = (value?: string) => value?.trim() || undefined
  return {
    ...church,
    nome: church.nome.trim(),
    endereco: church.endereco.trim(),
    cidade: church.cidade.trim(),
    uf: church.uf.trim().toUpperCase(),
    contatos: Object.fromEntries(Object.entries(church.contatos).map(([k, v]) => [k, trimmed(v)]).filter(([, v]) => v)) as ChurchContacts,
    horarios: sortedMeetings(church.horarios.map((m) => ({ ...m, nome: m.nome.trim() }))),
    eventos: tie === 'oficial' ? church.eventos.map((e) => ({ ...e, nome: e.nome.trim(), tipo: e.tipo.trim() })) : [],
  }
}
