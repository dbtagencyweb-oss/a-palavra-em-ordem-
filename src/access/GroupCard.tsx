// Home card of the Licença Igreja (docs/07, Prompt 10).
//  - Member: "Você está lendo com [grupo]" and the group's collective lamp (lamps lit today out of
//    everyone), which glows brighter the more of the group has read.
//  - Leader: the same, and it opens the panel (/grupo).
import { motion, useReducedMotion } from 'framer-motion'
import { useState } from 'react'
import { LampIcon } from '../ui/icons'
import { GroupAnim } from '../ui/AnimatedIcons'
import { MedalButton } from '../ui/MedalButton'
import { Sheet } from '../ui/Sheet'
import { ChurchWeeklyPostCard } from './ChurchWeeklyPostCard'
import { useChurchGroup } from './group'

export function GroupCard({ onOpenPanel, onInvite }: { onOpenPanel(): void; onInvite(code: string): void }) {
  const { group, weeklyPost } = useChurchGroup()
  const reduced = useReducedMotion()
  if (!group.papel || !group.ativo) return <CommunityInvite onInvite={onInvite} />
  const { acesas = 0, total = 0 } = group.lampada ?? {}
  const ratio = total ? acesas / total : 0
  const leader = group.papel === 'lider'

  const body = (
    <>
      {/* Collective lamp: the glow grows with the share of the group that read today. */}
      <span className="relative grid h-14 w-14 flex-none place-items-center" aria-hidden="true">
        <motion.span
          className="absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(232,170,137,0.85),rgba(232,170,137,0)_70%)]"
          style={{ opacity: 0.15 + ratio * 0.85, scale: 0.6 + ratio * 0.5 }}
          animate={reduced || !acesas ? undefined : { opacity: [0.15 + ratio * 0.7, 0.15 + ratio * 0.85, 0.15 + ratio * 0.7] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
        />
        <LampIcon className={`relative h-8 w-8 ${acesas ? 'text-gold-soft' : 'text-paper/35'}`} />
      </span>
      <span className="min-w-0 flex-1">
        <small className="block text-[10.5px] font-bold uppercase tracking-[0.14em] text-gold-soft/80">{leader ? 'Painel do grupo' : 'Seu grupo'}</small>
        <strong className="block font-display text-[17px] leading-tight">
          {leader ? group.nome : `Você está lendo com ${group.nome}`}
        </strong>
        <span className="text-[12.5px] text-paper/70">
          {acesas} de {total} {total === 1 ? 'lâmpada acesa' : 'lâmpadas acesas'} hoje
        </span>
      </span>
      {leader && (
        <span className="text-gold-soft" aria-hidden="true">
          ›
        </span>
      )}
    </>
  )

  const cls = 'mx-5 mb-3 mt-2 flex flex-none items-center gap-3 rounded-card bg-ink p-3.5 text-left text-paper shadow-card'
  return (
    <>
      {leader ? (
        <button type="button" onClick={onOpenPanel} className={`${cls} w-[calc(100%-2.5rem)]`} data-testid="cartao-grupo" data-papel="lider">
          {body}
        </button>
      ) : (
        <div className={cls} data-testid="cartao-grupo" data-papel="membro" role="group" aria-label={`Você está lendo com ${group.nome}: ${acesas} de ${total} lâmpadas acesas hoje`}>
          {body}
        </div>
      )}
      {weeklyPost && <ChurchWeeklyPostCard post={weeklyPost} />}
    </>
  )
}

function CommunityInvite({ onInvite }: { onInvite(code: string): void }) {
  const [open, setOpen] = useState(false)
  const [invite, setInvite] = useState('')
  const [invalid, setInvalid] = useState(false)

  function continueWithInvite() {
    const value = invite.trim()
    let code = /^[\w-]+$/.test(value) ? value : undefined
    if (!code) {
      try {
        const url = new URL(value, window.location.origin)
        if (url.protocol === 'https:' || url.protocol === 'http:') code = /^\/igreja\/([\w-]+)\/?$/.exec(url.pathname)?.[1]
      } catch {
        /* The form reports malformed links along with missing codes. */
      }
    }
    if (!code) return setInvalid(true)
    setOpen(false)
    onInvite(code)
  }

  return (
    <>
      <div className="mx-5 mb-3 mt-3 flex-none">
        <MedalButton onClick={() => { setInvalid(false); setOpen(true) }} aria-haspopup="dialog" tone="sky" image="/media/img/d7-cidade-540.webp" imagePosition="50% 52%"
          icon={<GroupAnim />} title="Igreja e comunidade" text="Leia a Bíblia com seu grupo" />
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} label="Igreja e comunidade">
        <h2 className="font-display text-2xl">Igreja e comunidade</h2>
        <p className="mt-2 text-sm text-ink-2">Entre com um convite da sua igreja, célula ou grupo de estudo. Você acompanha a leitura em grupo e seu diário fica privado.</p>
        <form className="mt-4" onSubmit={(event) => { event.preventDefault(); continueWithInvite() }}>
          <label className="block text-sm font-bold">
            Link ou código do convite
            <input value={invite} onChange={(event) => { setInvite(event.target.value); setInvalid(false) }}
              data-autofocus autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={invalid}
              aria-describedby={invalid ? 'erro-convite-grupo' : undefined}
              className="mt-1.5 block min-h-11 w-full rounded-btn border border-line bg-card px-3 text-base font-normal" />
          </label>
          {invalid && <p id="erro-convite-grupo" role="alert" className="mt-2 text-sm text-ember-ink">Cole um link de convite ou digite o código do grupo.</p>}
          <button type="submit" className="btn-shine mt-3 min-h-11 w-full rounded-btn px-4 text-sm font-bold">Continuar com convite</button>
        </form>
        <button type="button" onClick={() => setOpen(false)} className="mt-1 min-h-11 text-sm font-bold text-ink-2">Voltar</button>
      </Sheet>
    </>
  )
}
