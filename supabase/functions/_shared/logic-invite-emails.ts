// The e-mails of the Semeador invites: subject, plain text and HTML. Who gets which one, and when,
// is decided by public.sower_emails_due (supabase/migrations/*_sower_invite_emails.sql).
// Wording rule: "semente", "semear" and "colher" speak of the Word and never appear near a price.
// Pure functions, shared by the Edge Function (convites-emails) and its tests.

export type InviteEmailKind = 'convite' | 'boas_vindas' | 'dia25' | 'dia30' | 'semeador_fim'

/** A row of public.sower_emails_due. */
export interface InviteEmailDue {
  convite_id: string
  tipo: InviteEmailKind
  email: string
  /** First name of who receives it. */
  nome: string | null
  /** First name of the other person: who invited, or (semeador_fim) who was invited. */
  outro_nome: string | null
  codigo: string
  /** Account of who receives it; null for the invitation, sent before there is one. */
  usuario: string | null
  /** Until when the invite (convite) or the gift (the others) is valid. */
  prazo: string
}

/** The plan offered to a guest: a Semeador seat while there are any, the Premium after that. */
export interface GuestOffer {
  semeador: boolean
  preco: number
  link: string
}

export interface InviteEmailOptions {
  /** Address of the app, without the final slash. */
  app: string
  oferta: GuestOffer
  /** Checkout of the Acesso Família. */
  familia: string
  now: Date
}

const DAY = 86_400_000

/** Seats left → Semeador at the launch price; otherwise the Premium. Without a checkout link, the app shows the offer. */
export function guestOffer(
  sold: number,
  oferta: { fundadorLimite: number; fundadorPreco: number; precoApos: number },
  links: { semeador: string; premium: string; app: string },
): GuestOffer {
  const semeador = sold < oferta.fundadorLimite
  return { semeador, preco: semeador ? oferta.fundadorPreco : oferta.precoApos, link: (semeador ? links.semeador : links.premium) || links.app }
}

/** Ties the purchase to the account (xcod on Hotmart, s1 on Kiwify), as the app's checkoutUrl does. */
export function trackedCheckout(link: string, userId: string | null, placement: string): string {
  const url = new URL(link)
  if (!/(^|\.)(hotmart|kiwify)\.com(\.br)?$/.test(url.hostname)) return link
  if (userId) url.searchParams.set(url.hostname.includes('kiwify') ? 's1' : 'xcod', userId)
  url.searchParams.set('sck', placement)
  return url.toString()
}

/** The name is typed by people and goes to others by e-mail: letters only, so it can never be a link. */
export function safeName(name: string | null): string | null {
  return name && /^\p{L}[\p{L}\p{M}'’-]{0,29}$/u.test(name) ? name : null
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const fmt = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' })

interface Letter {
  subject: string
  lines: string[]
  button: { label: string; link: string }
  /** A second, quiet way to go on. */
  other?: { label: string; link: string }
  foot: string
}

function render({ subject, lines, button, other, foot }: Letter) {
  const text = [...lines, `${button.label}: ${button.link}`, ...(other ? [`${other.label}: ${other.link}`] : []), foot, 'A Palavra em Ordem'].join('\n\n')
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#F6EEE6;font-family:Georgia,serif;color:#222231">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6EEE6;padding:32px 16px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="font-size:13px;letter-spacing:.18em;color:#8A6420;font-family:Arial,sans-serif;font-weight:bold;padding-bottom:18px">A PALAVRA EM ORDEM</td></tr>
${lines.map((l, i) => `<tr><td style="font-size:${i ? 17 : 22}px;line-height:${i ? 1.55 : 1.3};padding-bottom:14px">${escapeHtml(l)}</td></tr>`).join('\n')}
<tr><td style="padding:12px 0 22px"><a href="${escapeHtml(button.link)}" style="display:inline-block;background:#C0552D;color:#ffffff;text-decoration:none;font-family:Arial,sans-serif;font-weight:bold;font-size:16px;padding:14px 26px;border-radius:12px">${escapeHtml(button.label)}</a></td></tr>
${other ? `<tr><td style="padding:0 0 22px"><a href="${escapeHtml(other.link)}" style="color:#222231;font-family:Arial,sans-serif;font-size:15px">${escapeHtml(other.label)}</a></td></tr>\n` : ''}<tr><td style="font-size:13px;color:#6B6455;font-family:Arial,sans-serif;line-height:1.5">${escapeHtml(foot)}</td></tr>
</table></td></tr></table></body></html>`
  return { subject, text, html }
}

/** "Seja um Semeador" while there are seats, the Premium after that. */
function offerPart(d: InviteEmailDue, o: InviteEmailOptions) {
  const { semeador, preco, link } = o.oferta
  return {
    line: semeador
      ? `Para seguir com tudo aberto, seja um Semeador: acesso completo por 1 ano, por R$\u00a0${preco}.`
      : `Para seguir com tudo aberto, o Premium dá acesso completo por 1 ano, por R$\u00a0${preco}.`,
    button: { label: semeador ? `Seja um Semeador · R$\u00a0${preco}` : `Continuar com o Premium · R$\u00a0${preco}`, link: trackedCheckout(link, d.usuario, `email_convite_${d.tipo}`) },
    foot: 'Pagamento único por 1 ano, sem cobrança automática. Se preferir, continue no plano gratuito: nada será cobrado.',
  }
}

export function inviteEmail(d: InviteEmailDue, o: InviteEmailOptions) {
  const nome = safeName(d.nome)
  const outro = safeName(d.outro_nome)
  const oi = nome ? `${nome}, ` : ''
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

  if (d.tipo === 'convite') {
    return render({
      subject: outro ? `${outro} te deu 30 dias da jornada completa` : 'Você ganhou 30 dias da jornada completa',
      lines: [
        outro ? `${outro} te deu um presente: 30 dias da jornada completa.` : 'Você ganhou um presente: 30 dias da jornada completa.',
        'A Bíblia inteira em ordem, 5 minutos por dia. Sem cartão e sem cobrança.',
        `O convite é só seu e vale até ${fmt(d.prazo)}.`,
      ],
      button: { label: 'Aceitar meu presente', link: `${o.app}/convite/${d.codigo}` },
      foot: 'Você recebeu este e-mail porque alguém digitou seu endereço para te convidar. Se não quiser aceitar, é só ignorar: não enviaremos outros.',
    })
  }
  if (d.tipo === 'boas_vindas') {
    return render({
      subject: 'Seu presente está aberto',
      lines: [
        cap(`${oi}seu presente está aberto.`),
        `${outro ? `Com o convite de ${outro}, a` : 'A'} jornada completa do A Palavra em Ordem é sua até ${fmt(d.prazo)}.`,
        'Comece pelo Dia 1. São 5 minutos, e cada lição mostra onde você está na história da Bíblia.',
      ],
      button: { label: 'Abrir minha jornada', link: o.app },
      foot: 'Quem convidou vê apenas seu primeiro nome e se a sua lâmpada está acesa hoje. Seu progresso e seu diário são só seus.',
    })
  }
  if (d.tipo === 'semeador_fim') {
    return render({
      subject: outro ? `Os 30 dias de ${outro} terminaram` : 'Os 30 dias do seu convite terminaram',
      lines: [
        outro ? `Os 30 dias de ${outro} terminaram.` : 'Os 30 dias da pessoa que você convidou terminaram.',
        'Quer deixar esse acesso completo pelo ano todo? O Acesso Família permite convidar pessoas para caminhar com você.',
      ],
      button: { label: 'Conhecer o Acesso Família', link: trackedCheckout(o.familia, d.usuario, 'email_convite_familia') },
      foot: 'O progresso de quem você convidou continua salvo no plano gratuito.',
    })
  }
  const offer = offerPart(d, o)
  const free = { label: 'Continuar no plano gratuito', link: o.app }
  if (d.tipo === 'dia30') {
    return render({
      subject: 'Seu presente terminou. Seu progresso continua salvo.',
      lines: ['Seu presente terminou. Seu progresso continua salvo.', offer.line],
      button: offer.button,
      other: free,
      foot: offer.foot,
    })
  }
  const dias = Math.max(1, Math.ceil((new Date(d.prazo).getTime() - o.now.getTime()) / DAY))
  const faltam = dias === 1 ? 'Falta 1 dia do seu presente.' : `Faltam ${dias} dias do seu presente.`
  return render({
    subject: faltam,
    lines: [faltam, `A jornada completa fica aberta até ${fmt(d.prazo)}. Depois disso, seu progresso continua salvo.`, offer.line],
    button: offer.button,
    foot: offer.foot,
  })
}