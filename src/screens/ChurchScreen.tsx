// /minha-igreja: the person's church.
//  - In a cell (Licença Igreja): the church page kept by the cell's leader, marked "Célula oficial".
//  - Premium without a cell: they may declare the church they attend ("Congrego aqui").
//  - Or: "Sou cristão, sem igreja local no momento". The app never pushes anyone.
// Rules in supabase/functions/_shared/logic-church.ts; data in src/access/church.ts.
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  contactActions, emptyChurch, eventDateParts, fullAddress, nextMeeting, sortedMeetings, upcomingEvents, WEEKDAYS,
  type ChurchEvent, type ChurchMeeting, type ChurchProfile, type ContactAction, type MyChurch,
} from '../../supabase/functions/_shared/logic-church'
import { useMyChurch } from '../access/church'
import { groupInviteCode } from '../access/GroupCard'
import { requestOffer } from '../access/requestOffer'
import { useProgress } from '../store/ProgressContext'
import { BackIcon, CheckIcon, CloseIcon, PlusIcon, StarIcon } from '../ui/icons'
import { Sheet } from '../ui/Sheet'
import { useToast } from '../ui/Toast'
import './church.css'

interface Props {
  onBack(): void
  /** A cell invite code: opens the existing join flow. */
  onInvite(code: string): void
  onSignIn(): void
}

export function ChurchScreen({ onBack, onInvite, onSignIn }: Props) {
  const { church, loading, unavailable, canDeclare, signedIn, save, setNoChurch, clearTie } = useMyChurch()
  const [editing, setEditing] = useState(false)
  const toast = useToast()

  async function leaveTie(message: string) {
    if (!window.confirm(message)) return
    await clearTie()
    toast('Pronto')
  }

  let body: ReactNode
  if (loading) body = <p className="church-note" aria-live="polite">Carregando…</p>
  else if (!signedIn || !church.vinculo) body = <Chooser available={!unavailable} signedIn={signedIn} onSignIn={onSignIn} canDeclare={canDeclare} onInvite={onInvite} onDeclare={() => setEditing(true)} onNoChurch={() => void setNoChurch()} />
  else if (church.vinculo === 'sem_igreja') body = (
    <section className="church-card">
      <h2 className="church-card-title">Sem igreja local no momento</h2>
      <p className="church-card-text">Tudo bem. A sua jornada continua igual. Quando quiser, você liga o app a uma igreja ou a uma célula.</p>
      <button type="button" className="church-link" onClick={() => void leaveTie('Voltar a escolher a sua igreja?')}>Escolher uma igreja</button>
    </section>
  )
  else if (!church.igreja) body = church.podeEditar ? (
    <section className="church-card">
      <h2 className="church-card-title">Monte a página da sua igreja</h2>
      <p className="church-card-text">Quem está na {church.celula ?? 'sua célula'} vai ver endereço, contatos, horários e eventos aqui, com um toque para ligar ou chegar.</p>
      <button type="button" className="btn-shine church-cta" onClick={() => setEditing(true)}>Preencher a página</button>
    </section>
  ) : (
    <section className="church-card">
      <h2 className="church-card-title">{church.celula ?? 'Sua célula'}</h2>
      <p className="church-card-text">A liderança da célula ainda não preencheu a página da igreja. Quando preencher, ela aparece aqui.</p>
    </section>
  )
  else body = (
    <ChurchPage church={church} igreja={church.igreja}
      onEdit={church.podeEditar ? () => setEditing(true) : undefined}
      onLeave={church.vinculo === 'declarada' ? () => void leaveTie('Tirar esta igreja do seu perfil? Você pode cadastrar outra depois.') : undefined} />
  )

  return (
    <section className="screen church-screen bg-paper pb-[calc(90px+env(safe-area-inset-bottom))]" data-testid="minha-igreja">
      <header className="flex items-center gap-2 px-3 pt-3">
        <button type="button" onClick={onBack} aria-label="Voltar" className="grid h-11 w-11 place-items-center rounded-full text-ink-2"><BackIcon /></button>
      </header>
      <div className="px-5 pb-3">
        <small className="eyebrow block">Igreja e comunidade</small>
        <h1 className="font-display text-[30px] leading-tight">Minha igreja</h1>
      </div>
      {body}
      {editing && (
        <ChurchEditor
          initial={church.igreja ?? emptyChurch()}
          official={church.vinculo === 'oficial'}
          onClose={() => setEditing(false)}
          onSave={async (profile) => {
            await save(profile)
            setEditing(false)
            toast('Página da igreja salva')
          }}
        />
      )}
    </section>
  )
}

// ---------- No tie yet ----------

function Chooser({ available, signedIn, onSignIn, canDeclare, onInvite, onDeclare, onNoChurch }: { available: boolean; signedIn: boolean; onSignIn(): void; canDeclare: boolean; onInvite(code: string): void; onDeclare(): void; onNoChurch(): void }) {
  const [invite, setInvite] = useState('')
  const [invalid, setInvalid] = useState(false)
  return (
    <div className="grid gap-3 px-5">
      <p className="text-[14.5px] leading-relaxed text-ink-2">Ligue o app à sua igreja para ver horários, eventos e contatos num só lugar. Seu diário continua só seu.</p>
      <section className="church-card church-option">
        <h2 className="church-card-title">Tenho um convite da minha célula</h2>
        <p className="church-card-text">Quem entra pelo convite da liderança aparece como <strong>célula oficial</strong> da igreja.</p>
        <form className="mt-3 grid gap-2" onSubmit={(event) => {
          event.preventDefault()
          const code = groupInviteCode(invite)
          if (!code) return setInvalid(true)
          onInvite(code)
        }}>
          <label className="text-sm font-bold" htmlFor="church-invite">Link ou código do convite</label>
          <input id="church-invite" value={invite} onChange={(event) => { setInvite(event.target.value); setInvalid(false) }}
            autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={invalid} aria-describedby={invalid ? 'church-invite-error' : undefined}
            className="church-input" />
          {invalid && <p id="church-invite-error" role="alert" className="text-sm text-ember-ink">Cole o link do convite ou digite o código.</p>}
          <button type="submit" className="btn-shine church-cta">Entrar com o convite</button>
        </form>
      </section>
      <section className="church-card church-option">
        <h2 className="church-card-title">Cadastrar a igreja onde congrego</h2>
        <p className="church-card-text">Endereço e horários à mão, com rota e contatos. Se a liderança entrar no app depois, a página vira oficial.</p>
        {!available ? (
          <p className="church-premium mt-3">Em breve. Por enquanto, entre pelo convite da sua célula.</p>
        ) : !signedIn ? (
          <div className="mt-3 grid gap-2">
            <p className="church-premium">Entre na sua conta para cadastrar a sua igreja.</p>
            <button type="button" className="church-cta church-cta-ghost" onClick={onSignIn}>Entrar na conta</button>
          </div>
        ) : canDeclare ? (
          <button type="button" className="btn-shine church-cta mt-3" onClick={onDeclare}>Cadastrar minha igreja</button>
        ) : (
          <div className="mt-3 grid gap-2">
            <p className="church-premium">Faz parte do Premium e do Acesso Fundador.</p>
            <button type="button" className="church-cta church-cta-ghost" onClick={() => requestOffer('igreja_cadastro')}>Ver os planos</button>
          </div>
        )}
      </section>
      {available && <button type="button" className="church-option-plain" onClick={signedIn ? onNoChurch : onSignIn}>
        <strong>Sou cristão, sem igreja local no momento</strong>
        <span>Sua jornada continua igual. Você muda isso quando quiser.</span>
      </button>}
    </div>
  )
}

// ---------- The church page ----------

function ChurchPage({ church, igreja, onEdit, onLeave }: { church: MyChurch; igreja: ChurchProfile; onEdit?(): void; onLeave?(): void }) {
  const { today } = useProgress()
  const actions = useMemo(() => contactActions(igreja), [igreja])
  const next = nextMeeting(igreja.horarios, new Date())
  const events = upcomingEvents(igreja.eventos, today)
  const meetings = sortedMeetings(igreja.horarios)
  const address = fullAddress(igreja)
  const official = church.vinculo === 'oficial'

  return (
    <div className="grid gap-3 px-5">
      <section className="church-hero">
        <span className="church-hero-eyebrow"><StarIcon size={13} /> Minha igreja</span>
        <h2 className="church-hero-name">{igreja.nome}</h2>
        {address && <p className="church-hero-address">{address}</p>}
        <span className={`church-tie ${official ? 'is-official' : ''}`}>
          {official ? <><CheckIcon size={13} /> Célula oficial{church.celula ? ` · ${church.celula}` : ''}</> : 'Congrego aqui'}
        </span>
      </section>

      {actions.length > 0 && (
        <nav className="church-actions" aria-label="Falar com a igreja">
          {actions.map((action) => (
            <a key={action.id} href={action.href} className="church-action" target={action.href.startsWith('tel:') ? undefined : '_blank'} rel="noopener noreferrer">
              <span className={`church-action-icon ${action.id === 'rota' ? 'is-primary' : ''}`} aria-hidden="true"><ActionIcon id={action.id} /></span>
              <span>{action.label}</span>
            </a>
          ))}
        </nav>
      )}

      {next && (
        <section className="church-card church-next" aria-label="Próximo encontro">
          <span className="church-next-dot" aria-hidden="true" />
          <span>
            <small>Próximo encontro</small>
            <strong>{next.label} · {next.meeting.nome}</strong>
          </span>
        </section>
      )}

      {events.length > 0 && (
        <section className="church-card">
          <h3 className="church-section-title">Próximos eventos</h3>
          <ul className="church-events">
            {events.map((event) => {
              const parts = eventDateParts(event)
              return (
                <li key={event.id}>
                  <span className="church-event-date"><strong>{parts.dia}</strong><small>{parts.mes}</small></span>
                  <span><strong>{event.nome}</strong><small>{event.tipo ? `${event.tipo} · ` : ''}{parts.quando}</small></span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {meetings.length > 0 && (
        <section className="church-card">
          <h3 className="church-section-title">Horários</h3>
          <dl className="church-hours">
            {WEEKDAYS.map((day, index) => {
              const list = meetings.filter((m) => m.dia === index)
              if (!list.length) return null
              return (
                <div key={day} className="church-hours-day">
                  <dt>{day}</dt>
                  <dd>{list.map((m) => <span key={`${m.hora}-${m.nome}`}><b>{m.hora}</b> {m.nome}</span>)}</dd>
                </div>
              )
            })}
          </dl>
        </section>
      )}

      {!official && <p className="church-note">Informações enviadas por você. Só você vê esta página.</p>}
      <div className="flex flex-wrap gap-x-5">
        {onEdit && <button type="button" className="church-link" onClick={onEdit}>Editar informações</button>}
        {onLeave && <button type="button" className="church-link is-muted" onClick={onLeave}>Trocar de igreja</button>}
      </div>
    </div>
  )
}

function ActionIcon({ id }: { id: ContactAction['id'] }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  switch (id) {
    case 'rota': return <svg {...common}><path d="M12 2.8 21.2 12 12 21.2 2.8 12Z" /><path d="M9 14v-2.5a1.5 1.5 0 0 1 1.5-1.5H15m-2-2 2 2-2 2" /></svg>
    case 'ligar': return <svg {...common}><path d="M5 4h3l1.5 4-2 1.3a11 11 0 0 0 5.2 5.2l1.3-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" /></svg>
    case 'whatsapp': return <svg {...common}><path d="M4 20l1.3-3.8A8 8 0 1 1 8 19Z" /><path d="M9 9.5c.3 1.8 2.2 3.8 4 4.4l1.2-1 1.6.8c-.2 1-1 1.6-2 1.6-3 0-5.8-2.8-5.8-5.8 0-1 .6-1.8 1.6-2l.8 1.6Z" /></svg>
    case 'aoVivo': return <svg {...common}><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3" /></svg>
    case 'instagram': return <svg {...common}><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r=".6" fill="currentColor" /></svg>
    case 'youtube': return <svg {...common}><rect x="2.5" y="5.5" width="19" height="13" rx="4" /><path d="m10 9.5 4.5 2.5-4.5 2.5Z" fill="currentColor" /></svg>
    default: return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>
  }
}

// ---------- Editor ----------

const newEvent = (): ChurchEvent => ({ id: crypto.randomUUID(), data: '', hora: '', nome: '', tipo: '' })
const newMeeting = (): ChurchMeeting => ({ dia: 0, hora: '19:00', nome: '' })

function ChurchEditor({ initial, official, onClose, onSave }: { initial: ChurchProfile; official: boolean; onClose(): void; onSave(profile: ChurchProfile): Promise<void> }) {
  const [draft, setDraft] = useState<ChurchProfile>(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = <K extends keyof ChurchProfile>(key: K, value: ChurchProfile[K]) => setDraft((d) => ({ ...d, [key]: value }))
  const setContact = (key: keyof ChurchProfile['contatos'], value: string) => setDraft((d) => ({ ...d, contatos: { ...d.contatos, [key]: value } }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await onSave(draft)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Não foi possível salvar. Tente de novo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open onClose={onClose} label="Página da igreja">
      <form className="church-editor" onSubmit={submit} noValidate>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">{official ? 'Página da igreja' : 'Minha igreja'}</h2>
            <p className="mt-1 text-[13px] text-ink-3">{official ? 'Todos da célula veem estas informações.' : 'Só você vê. Se a liderança entrar no app, a página vira oficial.'}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="grid h-11 w-11 flex-none place-items-center rounded-full text-ink-2"><CloseIcon /></button>
        </div>

        <fieldset>
          <legend>Igreja</legend>
          <Field label="Nome da igreja" value={draft.nome} onChange={(v) => set('nome', v)} maxLength={80} required />
          <Field label="Endereço" value={draft.endereco} onChange={(v) => set('endereco', v)} maxLength={140} placeholder="Rua, número, bairro" />
          <div className="grid grid-cols-[1fr_72px] gap-2">
            <Field label="Cidade" value={draft.cidade} onChange={(v) => set('cidade', v)} maxLength={60} />
            <Field label="UF" value={draft.uf} onChange={(v) => set('uf', v.toUpperCase())} maxLength={2} placeholder="SP" />
          </div>
        </fieldset>

        <fieldset>
          <legend>Contatos</legend>
          <Field label="Telefone" value={draft.contatos.telefone ?? ''} onChange={(v) => setContact('telefone', v)} inputMode="tel" placeholder="(11) 3456-7890" />
          <Field label="WhatsApp" value={draft.contatos.whatsapp ?? ''} onChange={(v) => setContact('whatsapp', v)} inputMode="tel" placeholder="(11) 98765-4321" />
          <Field label="Instagram" value={draft.contatos.instagram ?? ''} onChange={(v) => setContact('instagram', v)} placeholder="@suaigreja" />
          <Field label="YouTube" value={draft.contatos.youtube ?? ''} onChange={(v) => setContact('youtube', v)} inputMode="url" placeholder="youtube.com/@suaigreja" />
          <Field label="Link da transmissão ao vivo" value={draft.contatos.aoVivo ?? ''} onChange={(v) => setContact('aoVivo', v)} inputMode="url" />
          <Field label="Site" value={draft.contatos.site ?? ''} onChange={(v) => setContact('site', v)} inputMode="url" />
        </fieldset>

        <fieldset>
          <legend>Horários da semana</legend>
          {draft.horarios.map((meeting, index) => (
            <div key={index} className="church-row">
              <select aria-label={`Dia do horário ${index + 1}`} value={meeting.dia} className="church-input"
                onChange={(e) => set('horarios', draft.horarios.map((m, i) => i === index ? { ...m, dia: Number(e.target.value) } : m))}>
                {WEEKDAYS.map((day, d) => <option key={day} value={d}>{day}</option>)}
              </select>
              <input type="time" aria-label={`Hora do horário ${index + 1}`} value={meeting.hora} className="church-input"
                onChange={(e) => set('horarios', draft.horarios.map((m, i) => i === index ? { ...m, hora: e.target.value } : m))} />
              <input aria-label={`Nome do horário ${index + 1}`} value={meeting.nome} maxLength={40} placeholder="Culto, EBD…" className="church-input church-row-wide"
                onChange={(e) => set('horarios', draft.horarios.map((m, i) => i === index ? { ...m, nome: e.target.value } : m))} />
              <button type="button" className="church-row-remove" aria-label={`Tirar o horário ${index + 1}`}
                onClick={() => set('horarios', draft.horarios.filter((_, i) => i !== index))}><CloseIcon size={16} /></button>
            </div>
          ))}
          {draft.horarios.length < 14 && (
            <button type="button" className="church-add" onClick={() => set('horarios', [...draft.horarios, newMeeting()])}><PlusIcon size={16} /> Adicionar horário</button>
          )}
        </fieldset>

        {official && (
          <fieldset>
            <legend>Eventos</legend>
            {draft.eventos.map((event, index) => (
              <div key={event.id} className="church-row">
                <input type="date" aria-label={`Data do evento ${index + 1}`} value={event.data} className="church-input"
                  onChange={(e) => set('eventos', draft.eventos.map((v) => v.id === event.id ? { ...v, data: e.target.value } : v))} />
                <input type="time" aria-label={`Hora do evento ${index + 1}`} value={event.hora} className="church-input"
                  onChange={(e) => set('eventos', draft.eventos.map((v) => v.id === event.id ? { ...v, hora: e.target.value } : v))} />
                <input aria-label={`Nome do evento ${index + 1}`} value={event.nome} maxLength={60} placeholder="Vigília, conferência…" className="church-input church-row-wide"
                  onChange={(e) => set('eventos', draft.eventos.map((v) => v.id === event.id ? { ...v, nome: e.target.value } : v))} />
                <button type="button" className="church-row-remove" aria-label={`Tirar o evento ${index + 1}`}
                  onClick={() => set('eventos', draft.eventos.filter((v) => v.id !== event.id))}><CloseIcon size={16} /></button>
              </div>
            ))}
            {draft.eventos.length < 12 && (
              <button type="button" className="church-add" onClick={() => set('eventos', [...draft.eventos, newEvent()])}><PlusIcon size={16} /> Adicionar evento</button>
            )}
          </fieldset>
        )}

        {error && <p role="alert" className="text-[13.5px] font-semibold text-ember-ink">{error}</p>}
        <button type="submit" className="btn-shine church-cta" disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</button>
      </form>
    </Sheet>
  )
}

function Field({ label, value, onChange, ...input }: { label: string; value: string; onChange(value: string): void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return (
    <label className="church-field">
      <span>{label}</span>
      <input {...input} value={value} onChange={(e) => onChange(e.target.value)} className="church-input" />
    </label>
  )
}
