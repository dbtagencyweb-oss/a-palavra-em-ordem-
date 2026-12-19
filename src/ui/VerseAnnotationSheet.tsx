import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Fragment, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { editVerseMark, editVerseSpan, highlightColors, spanAt, verseKey, verseSpans, type HighlightColor, type VerseReference, type WordRange } from '../game/verseMarks'
import { bibleWords } from '../sound/bibleWords'
import { useProgress } from '../store/ProgressContext'
import { CheckIcon, CloseIcon, ShareIcon } from './icons'
import { Portrait } from '../atlas/Portrait'
import { Sheet } from './Sheet'
import { useToast } from './Toast'
import { VerseConnections } from './VerseConnections'
import type { CrossRef } from '../content/crossRefs'
import './VerseAnnotationSheet.css'

export const verseHighlightPalette: Record<HighlightColor, { name: string; purpose: string; fill: string; border: string }> = {
  amarelo: { name: 'Amarelo', purpose: 'Memorizar', fill: '#F7E3A3', border: '#C69427' },
  verde: { name: 'Verde', purpose: 'Praticar', fill: '#DCE9BA', border: '#77954B' },
  azul: { name: 'Azul', purpose: 'Estudar', fill: '#D1E6F4', border: '#487D9B' },
  rosa: { name: 'Rosa', purpose: 'Orar', fill: '#F2D6DC', border: '#B66B81' },
}

/** A person, place or event the verse names, linked to the Almanaque. */
export interface VerseMention { id: string; name: string; kind: string; type: string; recordId: string; open(): void }

interface Props {
  reference: VerseReference
  label: string
  text?: string
  /** People and places named in the verse (reader only). */
  mentions?: VerseMention[]
  /** Offered when the verse has words with a reviewed or aligned original term. */
  original?: { on: boolean; toggle(): void }
  /** Plays the narration starting at this verse (reader only, when audio is available). */
  onListen?(): void
  /** Opens straight on the note (editing from the Diário). */
  startWithNote?: boolean
  /** Shows the verse's cross-references and opens the one tapped (reader only). */
  onOpenConnection?(ref: CrossRef): void
  /** Opens on a stretch of the verse instead of the whole of it (word positions). */
  initialRange?: WordRange
  onClose(): void
}

/**
 * What a reader can do with one verse: mark it with a purpose (memorize, practice, study, pray),
 * mark only some of its words, write a note that lands in the Diário, share or copy it, read its words in the original and
 * open the people and places it names in the Almanaque.
 */
export function VerseAnnotationSheet({ reference, label, text, mentions = [], original, onListen, startWithNote = false, onOpenConnection, initialRange, onClose }: Props) {
  const { progress, update } = useProgress()
  const toast = useToast()
  const reduced = useReducedMotion()
  const saved = progress.verseMarks[verseKey(reference)]
  // The whole verse (null) or some of its words. The first tap picks a word, the second one extends to it.
  const [range, setRange] = useState<WordRange | null>(initialRange ?? null)
  const [picking, setPicking] = useState(!!initialRange)
  const anchor = useRef<number | null>(null)
  const words = useMemo(() => text ? bibleWords(text) : [], [text])
  const spans = verseSpans(saved?.spans)
  const span = range ? spanAt(saved?.spans, range) : undefined
  const excerpt = (part: WordRange) => text?.slice(words[part.start]?.start, words[part.end - 1]?.end) ?? ''
  const savedNote = (range ? span?.note : saved?.note?.value) ?? ''
  const [note, setNote] = useState(savedNote)
  const [writing, setWriting] = useState(startWithNote)
  const [making, setMaking] = useState(false)
  const [linkCount, setLinkCount] = useState(0)
  const linksRef = useRef<HTMLDivElement>(null)
  const id = useId()
  const color = (range ? span?.color : saved?.color?.value) ?? null
  const quoted = text && range ? excerpt(range) : text
  const quote = quoted ? `“${quoted}” — ${label} (Bíblia Livre)` : label

  function choose(next: WordRange | null) {
    setRange(next)
    setNote((next ? spanAt(saved?.spans, next)?.note : saved?.note?.value) ?? '')
  }
  function pick(index: number) {
    if (anchor.current === null) {
      anchor.current = index
      return choose({ start: index, end: index + 1 })
    }
    choose({ start: Math.min(anchor.current, index), end: Math.max(anchor.current, index) + 1 })
    anchor.current = null
  }
  function pickWhole(whole: boolean) {
    anchor.current = null
    setPicking(!whole)
    choose(null)
  }

  function save(change: { color: HighlightColor | null } | { note: string }) {
    const updatedAt = new Date().toISOString()
    update((current) => ({ ...current, verseMarks: range
      ? editVerseSpan(current.verseMarks, reference, range, change, updatedAt)
      : editVerseMark(current.verseMarks, reference, change, updatedAt) }))
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(quote)
      toast('Versículo copiado')
    } catch {
      toast('Não foi possível copiar')
    }
  }

  async function picture() {
    if (!text || making) return
    setMaking(true)
    try {
      const { shareVerseCard } = await import('./verseCard')
      const result = await shareVerseCard({ text: quoted ?? text, label })
      if (result === 'downloaded') toast('Imagem salva')
    } catch {
      toast('Não foi possível criar a imagem')
    } finally {
      setMaking(false)
    }
  }

  async function share() {
    if (!navigator.share) return copy()
    try {
      await navigator.share({ title: label, text: quote })
    } catch {
      // The person closed the share sheet.
    }
  }

  return (
    <Sheet open onClose={onClose} label={`Destaque e nota de ${label}`} tone="dark" className="verse-sheet !px-5">
      <header className="verse-sheet-head">
        <h2>{label}</h2>
        <button type="button" onClick={onClose} aria-label="Fechar" data-autofocus className="verse-sheet-close"><CloseIcon size={17} /></button>
      </header>
      {text && !picking && <p className="verse-sheet-quote">{text}</p>}
      {text && picking && <p className="verse-sheet-quote verse-sheet-words" role="group" aria-label="Palavras do versículo">
        {words.map((word, index) => {
          const on = !!range && index >= range.start && index < range.end
          const painted = spans.find(({ start, end }) => index >= start && index < end)
          return <Fragment key={word.start}>
            {text.slice(words[index - 1]?.end ?? 0, word.start)}
            <button type="button" aria-pressed={on} onClick={() => pick(index)}
              style={painted?.color ? { '--paint': verseHighlightPalette[painted.color].fill } as CSSProperties : undefined} data-painted={painted ? true : undefined}>{word.word}</button>
          </Fragment>
        })}{text.slice(words.at(-1)?.end)}
      </p>}
      {text && words.length > 1 && <div className="verse-sheet-scope" role="group" aria-label="O que marcar">
        <button type="button" aria-pressed={!picking} onClick={() => pickWhole(true)}>Versículo inteiro</button>
        <button type="button" aria-pressed={picking} onClick={() => !picking && pickWhole(false)}>Só um trecho</button>
      </div>}
      {picking && <p className="verse-sheet-tip" aria-live="polite">{range ? `Trecho: “${excerpt(range)}”` : 'Toque na primeira palavra e depois na última.'}</p>}
      {!picking && spans.length > 0 && text && <div className="verse-sheet-spans" role="group" aria-label="Trechos marcados">
        {spans.map((item) => <button type="button" key={`${item.start}-${item.end}`} onClick={() => { setPicking(true); choose({ start: item.start, end: item.end }) }}
          style={item.color ? { '--paint': verseHighlightPalette[item.color].fill } as CSSProperties : undefined}>“{excerpt(item)}”</button>)}
      </div>}

      <p className="verse-sheet-kicker">Marcar com propósito</p>
      <div className="verse-sheet-purposes" role="group" aria-label="Cor do marca-texto">
        {highlightColors.map((key) => {
          const paint = verseHighlightPalette[key]
          const active = key === color
          return <button type="button" key={key} disabled={picking && !range} onClick={() => save({ color: active ? null : key })} aria-pressed={active}
            aria-label={`${paint.name} · ${paint.purpose}`} className="verse-purpose">
            <motion.span className="verse-purpose-swatch" aria-hidden="true" style={{ background: paint.fill, '--ring': paint.border } as CSSProperties}
              animate={reduced ? undefined : { scale: active ? 1.08 : 1 }} transition={{ type: 'spring', stiffness: 520, damping: 22 }}>
              {active && <CheckIcon size={15} />}
            </motion.span>
            {paint.purpose}
          </button>
        })}
      </div>
      {color && <button type="button" onClick={() => save({ color: null })} className="verse-sheet-clear">Remover destaque</button>}

      <div className="verse-sheet-actions">
        {onListen && <Action label="Ouvir daqui" onClick={onListen} icon={<ListenGlyph />} />}
        <Action label={savedNote ? 'Ver nota' : 'Anotar'} pressed={writing} onClick={() => picking && !range ? toast('Escolha as palavras primeiro') : setWriting(!writing)} icon={<PenGlyph />} />
        <Action label="Compartilhar" onClick={share} icon={<ShareIcon size={20} />} />
        <Action label="Copiar" onClick={copy} icon={<CopyGlyph />} />
        {text && <Action label={making ? 'Criando…' : 'Imagem'} onClick={picture} icon={<ImageGlyph />} />}
        {original && <Action label="Original" pressed={original.on} onClick={original.toggle} icon={<OriginalGlyph />} />}
        {onOpenConnection && !!linkCount && <Action label="Conexões" badge={linkCount} icon={<LinksGlyph />}
          onClick={() => linksRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })} />}
      </div>

      <AnimatePresence initial={false}>
        {writing && (!picking || range) && (
          <motion.form key="note" className="verse-sheet-note" onSubmit={(event) => {
            event.preventDefault()
            save({ note })
            toast(note.trim() ? 'Nota salva no Diário' : 'Nota removida')
            onClose()
          }} initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}>
            <label htmlFor={id}>Nota no Diário</label>
            <textarea id={id} value={note} maxLength={4000} onChange={(event) => setNote(event.target.value)} rows={3}
              placeholder="O que este versículo diz a você hoje?" />
            <button type="submit" disabled={note.trim() === savedNote} className="btn btn-sm mt-3 min-h-11 py-2 text-[15px]">Salvar nota</button>
          </motion.form>
        )}
      </AnimatePresence>

      {mentions.length > 0 && <>
        <p className="verse-sheet-kicker">Neste versículo</p>
        <ul className="verse-sheet-mentions">
          {mentions.map((mention) => <li key={mention.id}>
            <button type="button" onClick={mention.open} aria-haspopup="dialog" aria-label={`Abrir ${mention.name} no Almanaque · ${mention.kind}`}>
              {mention.type === 'character'
                ? <Portrait character={{ id: mention.recordId, nome: mention.name }} sizes="36px" className="verse-mention-face" />
                : <span className="verse-mention-tile" aria-hidden="true">{mention.type === 'place' ? <PinGlyph /> : <span>{mention.name[0]}</span>}</span>}
              <span><strong>{mention.name}</strong><small>{mention.kind}</small></span>
            </button>
          </li>)}
        </ul>
      </>}
      {onOpenConnection && <div ref={linksRef} className="verse-sheet-links-anchor">
        <VerseConnections reference={reference} onOpen={onOpenConnection} onCount={setLinkCount} />
      </div>}
    </Sheet>
  )
}

function Action({ label, icon, onClick, pressed, badge }: { label: string; icon: ReactNode; onClick(): void; pressed?: boolean; badge?: number }) {
  return <button type="button" className="verse-action" onClick={onClick} aria-pressed={pressed}
    aria-label={badge ? `${label}: ${badge}` : undefined}>
    <span className="verse-action-icon" aria-hidden="true">
      <span className="verse-action-tile">{icon}</span>
      {!!badge && <span className="verse-action-badge">{badge}</span>}
    </span>
    {label}
  </button>
}

const glyph = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const
const PenGlyph = () => <svg {...glyph}><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></svg>
const CopyGlyph = () => <svg {...glyph}><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>
const OriginalGlyph = () => <svg {...glyph}><path d="M4 6h9M8.5 4v2M6 6c.5 3 3 5.5 6 6.5M11 6c-.6 3.2-3.2 6-6.5 7" /><path d="m13 20 3.5-8 3.5 8M14.2 17.3h4.6" /></svg>
const PinGlyph = () => <svg {...glyph} width={17} height={17}><path d="M12 21s-6-5.6-6-11a6 6 0 1 1 12 0c0 5.4-6 11-6 11z" /><circle cx="12" cy="10" r="2.3" /></svg>
const ImageGlyph = () => <svg {...glyph}><rect x="3.5" y="4.5" width="17" height="15" rx="3" /><circle cx="9" cy="10" r="1.6" /><path d="m4.5 18 5-5 3 3 2.5-2.5 4.5 4.5" /></svg>
/** Two verses joined by an arc: the connections. */
const LinksGlyph = () => <svg {...glyph}><path d="M5.5 17c1-6.5 4-10 6.5-10s5.5 3.5 6.5 10" /><circle cx="5.5" cy="18" r="1.8" /><circle cx="18.5" cy="18" r="1.8" /></svg>
const ListenGlyph = () => <svg {...glyph}><path d="M8 5.5v13l10-6.5z" /></svg>
