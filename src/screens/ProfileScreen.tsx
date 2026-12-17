import { useEffect, useState } from 'react'
import { MyPlan } from '../access/MyPlan'
import { AnnualSwitchOffer } from '../access/PlanNotices'
import { FamilySection } from '../access/FamilySection'
import { SowerInvitesSection } from '../access/SowerInvitesSection'
import { useAuth } from '../auth/AuthContext'
import { AccountSettings } from '../auth/AccountSettings'
import { SignInForm } from '../auth/SignInForm'
import { PremiumAccountForm } from '../auth/PremiumAccountForm'
import { ProfileAvatar, saveProfileAvatar } from '../auth/ProfileAvatar'
import { TOTAL_DAYS, trilha, ui } from '../content'
import { notificationStatus, requestPermission, type NotificationStatus } from '../reminder/notifications'
import { isValidTime, type ReminderPrefs } from '../reminder/reminder'
import { soundManager, useMuted } from '../sound/useSound'
import { useNarrationOn } from '../sound/useNarration'
import { useProgress } from '../store/ProgressContext'
import { setMapEffects, useMapEffects } from '../pilgrimage/mapEffects'
import { BackIcon, ChevronIcon, LampIcon, StepsIcon } from '../ui/icons'
import { Meter, ScreenHeader, Segmented, Switch } from '../ui/Glass'
import { JourneyMedal } from '../ui/JourneyMedal'
import { InstallAppCard } from '../ui/InstallApp'
import { SavedBibleReadings } from '../ui/SavedBibleReadings'
import { eraOf } from '../ui/eras'
import { useToast } from '../ui/Toast'

interface Props {
  onBack(): void
  reminder: ReminderPrefs
  onReminderChange(prefs: ReminderPrefs): void
  onShowIosGuide(): void
  installAvailable: boolean
  onInstall(): void
  onOffer(origem: string): void
  onDownloads(): void
  onStudies(): void
}

const profileSections = [
  { id: 'jornada', label: 'Jornada' },
  { id: 'salvos', label: 'Salvos' },
  { id: 'conta', label: 'Conta' },
] as const
type ProfileSection = (typeof profileSections)[number]['id']

export function ProfileScreen({ onBack, reminder, onReminderChange, onShowIosGuide, installAvailable, onInstall, onOffer, onDownloads, onStudies }: Props) {
  const { progress } = useProgress()
  const auth = useAuth()
  const toast = useToast()
  const muted = useMuted()
  const narrationOn = useNarrationOn()
  const mapEffects = useMapEffects()
  const [savingPhoto, setSavingPhoto] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [section, setSection] = useState<(typeof profileSections)[number]['id']>('jornada')
  const [status, setStatus] = useState<NotificationStatus>(() => notificationStatus())
  const diag = ui.diagnostico.opcoes.find((o) => o.id === progress.diagnosis)
  const done = Object.keys(progress.completedDays).length
  const displayName = auth.name || 'Meu perfil'
  const earnedSeals = new Set(progress.symbols)

  async function changePhoto(file: File) {
    const userId = auth.session?.user.id
    if (!userId || savingPhoto) return
    setPhotoError('')
    setSavingPhoto(true)
    try {
      await saveProfileAvatar(userId, file)
      toast('Foto de perfil atualizada.')
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'Não foi possível atualizar a foto.')
    } finally {
      setSavingPhoto(false)
    }
  }

  useEffect(() => {
    const refresh = () => setStatus(notificationStatus())
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [])

  async function toggleReminder() {
    if (reminder.enabled) return onReminderChange({ ...reminder, enabled: false })
    if (status === 'needs-install') return onShowIosGuide()
    const s = await requestPermission()
    setStatus(s)
    if (s === 'granted') {
      onReminderChange({ ...reminder, enabled: true })
      toast(`Lembrete diário às ${reminder.time}`)
    }
  }

  return (
    <section className="screen mx-auto w-full max-w-[1040px] pb-[calc(84px+env(safe-area-inset-bottom))]">
      <div className="profile-back relative z-[2] px-4 pt-3">
        <button type="button" onClick={onBack} aria-label="Voltar à jornada" className="kit-back">
          <BackIcon size={18} /> Jornada
        </button>
      </div>
      <ScreenHeader
        title={displayName}
        eyebrow="Seu perfil"
        subtitle={diag?.texto}
        className="profile-hero text-center"
        leading={
          <div className="relative mx-auto mb-4 w-fit">
            <span className="profile-avatar grid size-[96px] place-items-center overflow-hidden rounded-full bg-paper text-[34px] font-display text-ember-ink">
              <ProfileAvatar />
            </span>
            {auth.session && (
              <label className="kit-icon-btn absolute -bottom-1 -right-1 cursor-pointer !text-gold-ink focus-within:ring-2 focus-within:ring-gold" title="Alterar foto">
                <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Alterar foto de perfil" aria-describedby={photoError ? 'profile-photo-error' : undefined} disabled={savingPhoto} className="sr-only"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0]
                    event.currentTarget.value = ''
                    if (file) void changePhoto(file)
                  }} />
                {savingPhoto ? <span role="status" aria-label="Salvando foto">…</span> : (
                  <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
                    <path d="M4 7h4l2-3h4l2 3h4v13H4z" /><circle cx="12" cy="13" r="3" />
                  </svg>
                )}
              </label>
            )}
          </div>
        }
      />
      {photoError && <p id="profile-photo-error" role="alert" className="mx-5 mb-2 rounded-btn border border-line bg-card px-3 py-2 text-sm text-ember-ink">{photoError}</p>}

      <Segmented<ProfileSection> label="Seções do perfil" value={section} onChange={setSection} className="mx-5 mt-2"
        items={profileSections.map(({ id, label }) => ({ id, label, controls: `perfil-${id}` }))} />

      <div id="perfil-jornada" role="tabpanel" hidden={section !== 'jornada'} className="profile-journey kit-reveal pt-5">
      <dl className="mx-5 grid grid-cols-2 gap-2.5">
        <div className="kit-stat">
          <span className="kit-stat-icon"><LampIcon /></span>
          <dt>Lâmpada acesa</dt>
          <dd>{progress.streak} {progress.streak === 1 ? 'dia' : 'dias'}</dd>
        </div>
        <div className="kit-stat">
          <span className="kit-stat-icon"><StepsIcon /></span>
          <dt>Passos na jornada</dt>
          <dd>{progress.steps}</dd>
        </div>
      </dl>
      <section className="kit-stat mx-5 mt-2.5 !p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg">Mapa em 7 dias</h2>
          <span className="text-xs font-semibold text-ink-2">{done} de {TOTAL_DAYS}</span>
        </div>
        <span role="progressbar" aria-valuemin={0} aria-valuemax={TOTAL_DAYS} aria-valuenow={done} aria-label="Lições concluídas no Mapa em 7 dias" className="mb-4 mt-2.5 block">
          <Meter value={done / TOTAL_DAYS} from={0} />
        </span>
        <h3 className="mb-2 text-sm">Selos da jornada</h3>
        <ul className="grid grid-cols-7 gap-1">
          {trilha.dias.map(({ n, simbolo }) => {
            const earned = earnedSeals.has(simbolo.id)
            const label = earned ? simbolo.nome : `Selo do dia ${n} ainda não conquistado`
            return (
              <li key={n} title={label} aria-label={label} className="grid aspect-square min-w-0 place-items-center rounded-full">
                {earned ? <JourneyMedal id={simbolo.midia} n={n} era={eraOf(n)} /> : (
                  <span aria-hidden="true" className="grid h-full w-full place-items-center rounded-full border border-dashed border-line text-xs text-ink-3">{n}</span>
                )}
              </li>
            )
          })}
        </ul>
        <p className="mt-3 text-xs text-ink-2">{progress.grace} de graça disponível · {progress.diary.length} no diário</p>
      </section>

      <div className="kit-group mt-2.5">
        <button type="button" onClick={onStudies} className="kit-row font-semibold">
          Estudos por livro <ChevronIcon className="kit-row-chevron" />
        </button>
      </div>
      </div>

      <section id="perfil-salvos" role="tabpanel" hidden={section !== 'salvos'} className="kit-reveal mx-5 pt-5">
        <h2 className="mb-3 text-lg">Marcações bíblicas</h2>
        {section === 'salvos' && <SavedBibleReadings backLabel="Voltar ao perfil" />}
      </section>

      <div id="perfil-conta" role="tabpanel" hidden={section !== 'conta'} className="kit-reveal">
      {installAvailable && <InstallAppCard onOpen={onInstall} />}
      <MyPlan onOffer={() => onOffer('perfil')} onDownloads={onDownloads} />
      <SowerInvitesSection />
      <AnnualSwitchOffer />
      <FamilySection />

      {auth.enabled && (
        <section className="mx-5 mt-6" aria-labelledby="minha-conta" data-testid="minha-conta">
          <h3 id="minha-conta" className="pb-2 text-lg">Minha conta</h3>
          {!auth.ready ? (
            <p role="status" className="text-sm text-ink-2">Verificando a sessão…</p>
          ) : auth.session ? (
            <AccountSettings key={auth.session.user.id} />
          ) : (
            <>
              <p className="mb-4 text-[13.5px] leading-normal text-ink-2">
                Se você comprou um plano, entre com o e-mail usado na compra. Sua jornada gratuita fica salva neste aparelho.
              </p>
              <PremiumAccountForm origem="perfil" />
              <details className="mt-3">
                <summary className="min-h-11 cursor-pointer py-3 text-sm text-ink-2">Já entrava por link ou Google?</summary>
                <SignInForm origem="perfil_link" />
              </details>
            </>
          )}
        </section>
      )}

      <h3 className="kit-group-title">Preferências</h3>
      <div className="kit-group">
        <SwitchRow
          label="Som"
          hint="Efeitos das lições e das conquistas"
          checked={!muted}
          onChange={() => {
            soundManager.toggleMuted()
            if (muted) soundManager.play('tap')
          }}
        />
        <SwitchRow
          label="Narração em voz"
          hint={muted ? 'Com o som desligado, as cenas mostram só a legenda' : 'Um narrador conta as cenas marcantes, com legenda'}
          checked={narrationOn}
          onChange={() => soundManager.setNarration(!narrationOn)}
        />
        <SwitchRow label="Efeitos do mapa" hint="Névoa, candeia flutuando e pinos que pulsam na Jornada" checked={mapEffects} onChange={() => setMapEffects(!mapEffects)} />
        <SwitchRow label="Lembrete diário" hint={reminderHint(status, reminder.enabled)} checked={reminder.enabled} onChange={toggleReminder} />
        {reminder.enabled && (
          <label className="kit-row">
            <span>Horário do lembrete</span>
            <input
              type="time"
              value={reminder.time}
              onChange={(e) => isValidTime(e.target.value) && onReminderChange({ ...reminder, time: e.target.value })}
              className="min-h-[40px] rounded-xl border-0 bg-[rgba(120,90,60,.09)] px-3 font-bold text-ink"
            />
          </label>
        )}
        {status === 'needs-install' && (
          <button type="button" onClick={onShowIosGuide} className="kit-row font-semibold text-ember-ink">
            Como adicionar à tela inicial <ChevronIcon className="kit-row-chevron" />
          </button>
        )}
      </div>

      </div>
      <div className="h-6" />
    </section>
  )
}

function reminderHint(status: NotificationStatus, enabled: boolean) {
  if (status === 'needs-install') return 'No iPhone, funciona com o app na tela inicial'
  if (status === 'unsupported') return 'Este navegador não mostra notificações'
  if (status === 'denied') return 'Notificações bloqueadas nas configurações do navegador'
  return enabled ? 'Um aviso por dia, se a lição ainda não foi feita' : 'Um aviso gentil no horário que você escolher'
}

function SwitchRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange(): void }) {
  return (
    <div className="kit-row">
      <div>
        <div>{label}</div>
        <small>{hint}</small>
      </div>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  )
}
