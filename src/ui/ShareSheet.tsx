// Share a passage (someone at church hears a reference and sends it on) or an invitation: to the
// app, or, for a church group leader, to their group. Each makes a link and a QR code to show; a
// passage link opens the app straight on it (?trecho=…, handled in App).
// Mount it only while open: it asks for the person's church group.
import { useEffect, useId, useMemo, useState } from 'react'
import { groupLink, useChurchGroup } from '../access/group'
import { livros } from '../content'
import { parseBibleLookup } from '../content/readingLink'
import { useProgress } from '../store/ProgressContext'
import { Segmented } from './Glass'
import { inviteLink, passageLink } from './shareLinks'
import { Sheet } from './Sheet'
import { useToast } from './Toast'
import './share-sheet.css'

type Mode = 'trecho' | 'convite'
type Invite = 'grupo' | 'app'

const APP_TEXT = 'Estou lendo a Bíblia em ordem, 5 minutos por dia, no A Palavra em Ordem. Vem comigo:'

export function ShareSheet({ open, onClose, reference: initialReference }: {
  open: boolean
  onClose(): void
  /** Passage to start from (the reader's chapter or excerpt). Defaults to the last chapter read. */
  reference?: string
}) {
  const { progress } = useProgress()
  const { group } = useChurchGroup()
  const toast = useToast()
  const inputId = useId()
  const titleId = useId()
  const [mode, setMode] = useState<Mode>('trecho')
  const [invite, setInvite] = useState<Invite>('grupo')
  const [query, setQuery] = useState(() => {
    if (initialReference) return initialReference
    const last = progress.lastBibleReading
    const book = last && livros.find(({ id }) => id === last.bookId)
    return book && last ? `${book.nome} ${last.chapter}` : ''
  })
  const passage = useMemo(() => parseBibleLookup(query), [query])
  const reference = passage?.reference
  const leader = group.papel === 'lider' && group.ativo !== false && group.codigo ? { codigo: group.codigo, nome: group.nome ?? 'sua igreja' } : null
  const toGroup = mode === 'convite' && invite === 'grupo' && leader

  const link = toGroup ? groupLink(leader.codigo) : mode === 'convite' ? inviteLink() : reference ? passageLink(reference) : null
  const text = toGroup
    ? `Entre no grupo ${leader.nome} no A Palavra em Ordem e vamos ler a Bíblia em ordem juntos:`
    : mode === 'convite' ? APP_TEXT : reference ? `Leia ${reference} comigo no A Palavra em Ordem:` : ''
  const caption = toGroup ? leader.nome : mode === 'convite' ? 'Convite para o app' : reference ?? 'Escolha um trecho'
  const qr = useQrSvg(open ? link : null)

  async function send() {
    if (!link) return
    const title = mode === 'trecho' ? reference! : 'A Palavra em Ordem'
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url: link })
        return
      } catch (error) {
        if ((error as Error).name === 'AbortError') return
      }
    }
    await copy()
  }

  async function copy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(`${text} ${link}`)
      toast('Link copiado')
    } catch {
      toast('Não foi possível copiar')
    }
  }

  return (
    <Sheet open={open} onClose={onClose} labelledBy={titleId} className="share-sheet">
      <p className="share-eyebrow">A Palavra em Ordem</p>
      <h2 id={titleId} className="share-title">Compartilhar</h2>
      <p className="share-lead">Mostre o QR code para quem está perto ou envie o link. Quem abrir vai direto para o trecho.</p>

      <Segmented<Mode> kind="radio" label="O que compartilhar" value={mode} onChange={setMode} className="share-mode"
        items={[{ id: 'trecho', label: 'Um trecho' }, { id: 'convite', label: leader ? 'Convite' : 'Convite para o app' }]} />

      {mode === 'trecho' && (
        <div className="share-field">
          <label htmlFor={inputId}>Referência</label>
          <input id={inputId} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ex.: João 3:16"
            autoComplete="off" enterKeyHint="done" data-autofocus={!query || undefined} />
          <p aria-live="polite" className={reference ? 'is-ok' : undefined}>
            {reference ? `Vai abrir ${reference}` : query.trim() ? 'Não reconheci essa referência. Tente "João 3:16" ou "Sl 23".' : 'Digite o livro, o capítulo e, se quiser, o versículo.'}
          </p>
        </div>
      )}

      {mode === 'convite' && leader && (
        <div className="share-invite" role="radiogroup" aria-label="Convidar para">
          {([['grupo', `Grupo ${leader.nome}`, 'Entra no grupo e ganha o acesso da igreja'], ['app', 'Só o app', 'Começa pela trilha grátis']] as const).map(([id, label, hint]) => (
            <button key={id} type="button" role="radio" aria-checked={invite === id} onClick={() => setInvite(id)}>
              <strong>{label}</strong>
              <small>{hint}</small>
            </button>
          ))}
        </div>
      )}

      <figure className="share-qr" data-empty={!link || undefined}>
        {link && qr
          ? <div className="share-qr-code" role="img" aria-label={`QR code: ${caption}`} dangerouslySetInnerHTML={{ __html: qr }} />
          : <div className="share-qr-code" aria-hidden="true" />}
        <figcaption>{caption}</figcaption>
      </figure>

      <div className="share-actions">
        <button type="button" className="share-send" onClick={send} disabled={!link}>Enviar</button>
        <button type="button" className="share-copy" onClick={copy} disabled={!link}>Copiar link</button>
      </div>
    </Sheet>
  )
}

/** QR code as inline SVG. The library loads only when the sheet first shows a code. */
function useQrSvg(value: string | null) {
  const [svg, setSvg] = useState<{ value: string; svg: string } | null>(null)
  useEffect(() => {
    if (!value) return
    let live = true
    import('qrcode')
      .then(({ toString }) => toString(value, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1f2233', light: '#00000000' } }))
      .then((result) => { if (live) setSvg({ value, svg: result }) })
      .catch(() => { if (live) setSvg(null) })
    return () => { live = false }
  }, [value])
  return svg?.value === value ? svg.svg : null
}
