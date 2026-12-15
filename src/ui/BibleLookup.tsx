import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useId, useRef, useState } from 'react'
import { livros } from '../content'
import { findBibleBook, parseBibleLookup } from '../content/readingLink'
import type { Livro } from '../content/types'
import { BibleReader } from './BibleReader'
import { ChevronIcon, CloseIcon } from './icons'
import { SPRING } from './motion'
import { Sheet } from './Sheet'

/** Shared by the search button's glass (BottomNav) and this panel's background. */
export const SEARCH_GLASS = 'search-glass'

/** References people look up most; tapping one opens it straight away. */
const QUICK = ['Gênesis 1', 'Salmos 23', 'João 3', 'Romanos 8']

interface Props {
  open: boolean
  /** A passage to open straight away (a shared link). */
  reference?: string | null
  onClose(): void
  onToday(): void
}

export function BibleLookup({ open, reference, onClose, onToday }: Props) {
  const [book, setBook] = useState('')
  const [chapter, setChapter] = useState('')
  const [verse, setVerse] = useState('')
  const [result, setResult] = useState<{ book: Livro; passage?: NonNullable<ReturnType<typeof parseBibleLookup>> } | null>(null)
  const [invalid, setInvalid] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const reduced = useReducedMotion()

  useEffect(() => {
    if (open && !result) input.current?.focus()
  }, [open, result])

  useEffect(() => {
    if (open && reference) openPassage(parseBibleLookup(reference))
  }, [open, reference])

  function openPassage(passage: ReturnType<typeof parseBibleLookup>, bookOnly?: Livro) {
    const matchedBook = passage?.chapters[0].book ?? bookOnly
    setInvalid(!matchedBook)
    if (matchedBook) setResult({ book: matchedBook, passage: passage ?? undefined })
  }

  function close() {
    onClose()
    setInvalid(false)
    setResult(null)
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      label={result ? `Leitor da Bíblia: ${result.passage?.reference ?? result.book.nome}` : 'Buscar na Bíblia'}
      animateLayout
      morph={!result}
      overlayClassName={result ? undefined : 'bible-lookup-overlay'}
      backdropClassName={result ? undefined : 'bg-[linear-gradient(to_top,rgba(12,11,10,.98)_calc(60px+env(safe-area-inset-bottom)),rgba(16,14,13,.84)_calc(104px+env(safe-area-inset-bottom)),transparent_calc(12rem+env(safe-area-inset-bottom)))]'}
      className={result
        ? '!flex h-[95%] flex-col !overflow-hidden !p-0'
        : 'bible-lookup-panel mx-auto !w-[calc(100%-24px)] mb-[calc(28px+env(safe-area-inset-bottom))] rounded-[26px] !px-4 !pb-3 !pt-4 text-paper'}
    >
      {result ? (
        <BibleReader book={result.book} open={open} onClose={close} passage={result.passage} embedded onBackToSearch={() => setResult(null)} />
      ) : (
        <>
          {/* The search button's glass grows into this panel and shrinks back into the button on close, like the reader's Aa panel. */}
          <motion.span layoutId={reduced ? undefined : SEARCH_GLASS} className="search-glass search-glass-panel" style={{ borderRadius: 26 }} aria-hidden="true"
            initial={reduced ? { opacity: 0 } : undefined} animate={reduced ? { opacity: 1 } : undefined} transition={reduced ? { duration: .15 } : SPRING} />
          <motion.div className="relative"
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: .94, filter: 'blur(7px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: .96, filter: 'blur(5px)', transition: { duration: .14 } }}
            transition={reduced ? { duration: .15 } : { delay: .05, duration: .3, ease: [0.22, 1, 0.36, 1] }}>
          <div className="bible-lookup-head">
            <span className="bible-lookup-mark kit-shape" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 4.5 4.5" /></svg>
            </span>
            <div className="min-w-0 flex-1">
              <h2>Buscar na Bíblia</h2>
              <p>Livro, capítulo e versículo</p>
            </div>
            <button type="button" onClick={close} aria-label="Fechar busca" className="bible-lookup-close"><CloseIcon /></button>
          </div>
          <form onSubmit={(event) => {
            event.preventDefault()
            const parts = `${book.trim()} ${chapter.trim()}${verse.trim() ? `:${verse.trim()}` : ''}`
            openPassage(parseBibleLookup(book) ?? (chapter.trim() ? parseBibleLookup(parts) : null), !chapter.trim() && !verse.trim() ? findBibleBook(book) : undefined)
          }}>
            <label htmlFor={inputId} className="bible-lookup-field bible-lookup-book">
              <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 4.5 4.5" /></svg>
              <span className="bible-lookup-label">Livro</span>
              <input
                ref={input}
                id={inputId}
                data-autofocus
                list={`${inputId}-books`}
                enterKeyHint="search"
                autoComplete="off"
                placeholder="Ex.: Êxodo ou João 3:16"
                value={book}
                onChange={(event) => { setBook(event.target.value); setInvalid(false) }}
                aria-describedby={`${inputId}-hint`}
              />
            </label>
            <datalist id={`${inputId}-books`}>
              {livros.map((entry) => <option key={entry.id} value={entry.nome} />)}
            </datalist>
            <div className="bible-lookup-row">
              <label className="bible-lookup-field">
                <span className="bible-lookup-label">Capítulo</span>
                <input aria-label="Capítulo" inputMode="numeric" enterKeyHint="search" placeholder="20" value={chapter}
                  onChange={(event) => { setChapter(event.target.value); setInvalid(false) }} />
              </label>
              <label className="bible-lookup-field">
                <span className="bible-lookup-label">Versículo</span>
                <input aria-label="Versículo (opcional)" inputMode="numeric" enterKeyHint="search" placeholder="12" value={verse}
                  onChange={(event) => { setVerse(event.target.value); setInvalid(false) }} />
              </label>
              <button type="submit" className="bible-lookup-go kit-press-soft" disabled={!book.trim()}>
                Buscar
                <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
              </button>
            </div>
            <p id={`${inputId}-hint`} role={invalid ? 'alert' : undefined} className="bible-lookup-hint" data-invalid={invalid || undefined}>
              {invalid ? 'Confira a referência. Digite “Esdras” ou preencha os campos como em Êxodo 20:12.' : 'Só o livro abre no capítulo 1. Sem versículo, abre o capítulo inteiro.'}
            </p>
          </form>
          <div className="bible-lookup-quick" role="group" aria-label="Atalhos de leitura">
            {QUICK.map((reference) => (
              <button key={reference} type="button" onClick={() => openPassage(parseBibleLookup(reference))}>{reference}</button>
            ))}
          </div>
          <button type="button" className="bible-lookup-today" onClick={() => {
            close()
            onToday()
          }}>
            <span className="bible-lookup-today-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3.5c.6 2.6 3.6 4.4 3.6 8a3.6 3.6 0 0 1-7.2 0c0-1.6.8-2.6 1.6-3.4.2 1.2.8 1.9 1.6 2.2-.4-2.4-.2-4.6.4-6.8z" /><path d="M5 20.5h14" /></svg>
            </span>
            <span className="flex-1 text-left">Abrir a lição de hoje</span>
            <ChevronIcon size={14} />
          </button>
          </motion.div>
        </>
      )}
    </Sheet>
  )
}
