// "Conexões na Bíblia": the passages linked to one verse (cross-references), strongest first, each
// with a short preview of its text. The first few are free; the full list is part of the paid access.
import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import { useAccess } from '../access/AccessContext'
import { requestOffer } from '../access/requestOffer'
import { loadBibleText, type BibleText } from '../content/bibleText'
import { CROSS_REF_CREDIT, FREE_CROSS_REFS, crossRefsFor, type CrossRef } from '../content/crossRefs'
import type { VerseReference } from '../game/verseMarks'
import { livros } from '../content'
import { ConnectionsMapLazy, preloadConnectionsMap } from './ConnectionsMapCard'
import { ChevronIcon } from './icons'

const ArcsGlyph = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
  <path d="M3 19c0-7 4-12 9-12s9 5 9 12" /><path d="M7 19c0-3.5 1.8-6 5-6" /><path d="M14 19c0-2.6 1.4-4.4 3.5-4.4S21 16.4 21 19" /><path d="M2 19.5h20" />
</svg>
import './VerseConnections.css'

const PREVIEW_CHARS = 150
const texts = new Map<string, Promise<BibleText>>()

function bookText(bookId: string) {
  let request = texts.get(bookId)
  if (!request) {
    request = loadBibleText(bookId, new AbortController().signal)
    request.catch(() => texts.delete(bookId))
    texts.set(bookId, request)
  }
  return request
}

/** The linked passage's own words (Bíblia Livre), cut to a short preview. */
async function preview(ref: CrossRef) {
  const chapter = (await bookText(ref.book.id))[ref.chapter] ?? []
  const last = ref.endChapter ? Infinity : ref.lastVerse
  const words = chapter.filter(([number]) => number >= ref.firstVerse && number <= last).map(([, text]) => text).join(' ')
  return words.length > PREVIEW_CHARS ? `${words.slice(0, PREVIEW_CHARS).replace(/\s+\S*$/, '')}…` : words
}

export function VerseConnections({ reference, onOpen, onCount }: {
  reference: VerseReference
  onOpen(ref: CrossRef): void
  /** How many connections the verse has, once known (the sheet's shortcut shows it). */
  onCount?(count: number): void
}) {
  const reduced = useReducedMotion()
  const { podeAcessar } = useAccess()
  const full = podeAcessar('conexoes-biblicas')
  const [refs, setRefs] = useState<CrossRef[] | null>(null)
  const [previews, setTexts] = useState<Record<string, string>>({})
  const [mapOpen, setMapOpen] = useState(false)
  const bookName = livros.find((book) => book.id === reference.bookId)?.nome ?? 'este livro'

  useEffect(() => {
    let active = true
    setRefs(null)
    crossRefsFor(reference.bookId, reference.chapter, reference.verse)
      .then((list) => { if (active) setRefs(list) }, () => { if (active) setRefs([]) })
    return () => { active = false }
  }, [reference.bookId, reference.chapter, reference.verse])

  useEffect(() => { if (refs) onCount?.(refs.length) }, [refs, onCount])

  const shown = useMemo(() => (refs ? (full ? refs : refs.slice(0, FREE_CROSS_REFS)) : []), [refs, full])
  const locked = refs && !full ? refs.slice(FREE_CROSS_REFS) : []

  useEffect(() => {
    let active = true
    for (const ref of shown) {
      void preview(ref).then((words) => { if (active) setTexts((current) => ({ ...current, [ref.label]: words })) }, () => {})
    }
    return () => { active = false }
  }, [shown])

  if (refs && !refs.length) return null
  return (
    <section className="verse-links" aria-label="Conexões na Bíblia">
      <p className="verse-sheet-kicker verse-links-kicker">
        Conexões na Bíblia
        {refs && <span>{refs.length} {refs.length === 1 ? 'passagem' : 'passagens'}</span>}
      </p>
      {!refs && <p className="verse-links-loading" role="status">Buscando conexões…</p>}
      <ol className="verse-links-list">
        {shown.map((ref, index) => (
          <motion.li key={ref.label} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: .28, delay: Math.min(index, 8) * .04, ease: [.22, 1, .36, 1] }}>
            <button type="button" onClick={() => onOpen(ref)} aria-label={`Abrir ${ref.label}`}>
              <span className="verse-links-thread" aria-hidden="true" />
              <span className="verse-links-copy">
                <strong>{ref.label}</strong>
                <small>{previews[ref.label] ?? ' '}</small>
              </span>
              <ChevronIcon size={16} className="verse-links-chevron" />
            </button>
          </motion.li>
        ))}
      </ol>
      {locked.length > 0 && (
        <div className="verse-links-locked">
          <ul aria-hidden="true">
            {locked.slice(0, 2).map((ref) => <li key={ref.label}><strong>{ref.label}</strong><small>Passagem ligada a este versículo</small></li>)}
          </ul>
          <div className="verse-links-gate">
            <strong>+{locked.length} {locked.length === 1 ? 'conexão' : 'conexões'} neste versículo</strong>
            <span>A lista completa faz parte do Acesso Semeador.</span>
            <button type="button" onClick={() => requestOffer('conexoes_biblicas')}>Ver todas as conexões</button>
          </div>
        </div>
      )}
      {refs && (
        <button type="button" className="verse-links-map" onClick={() => setMapOpen(true)}
          onPointerEnter={() => void preloadConnectionsMap()} onFocus={() => void preloadConnectionsMap()}>
          <ArcsGlyph />
          <span><strong>Ver no mapa de conexões</strong><small>Todos os arcos de {bookName} pela Bíblia</small></span>
          <ChevronIcon size={16} className="verse-links-chevron" />
        </button>
      )}
      <p className="verse-links-credit">{CROSS_REF_CREDIT}</p>
      {mapOpen && <ConnectionsMapLazy initialBook={reference.bookId} onClose={() => setMapOpen(false)} />}
    </section>
  )
}
