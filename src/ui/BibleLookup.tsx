import { useReducedMotion } from 'framer-motion'
import { lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { livros } from '../content'
import { findBibleBook, parseBibleLookup } from '../content/readingLink'
import type { Livro } from '../content/types'
import { BibleReader } from './BibleReader'
import { BalloonGlass, useBalloon } from './Balloon'
import { ChevronIcon, CloseIcon, FlameSearchIcon } from './icons'
import { Sheet } from './Sheet'

const BibleSearchResults = lazy(() => import('../search/BibleSearchResults').then((module) => ({ default: module.BibleSearchResults })))

/** The bottom bar's little shield swells into the search panel; the flame fades as it opens. */
function SearchBalloon({ children }: { children: ReactNode }) {
  const reduced = Boolean(useReducedMotion())
  const { panel, glass, content, seed } = useBalloon({ anchor: () => document.querySelector('.nav-search'), reduced, shield: true })
  return (
    <div ref={panel} className="bible-lookup-balloon">
      <BalloonGlass glass={glass} />
      <div ref={seed} className="bible-lookup-flame" aria-hidden="true"><FlameSearchIcon className="h-full w-full" /></div>
      <div ref={content} className="bible-lookup-content">{children}</div>
    </div>
  )
}

/** On touch screens focusing a field raises the keyboard, which would cover the balloon's leap: there it waits for a tap. */
const typesRightAway = () => !window.matchMedia('(pointer: coarse)').matches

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
  /** A word or sentence to look for in the whole Bible; it stays while one of its verses is open. */
  const [words, setWords] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const inputId = useId()

  useEffect(() => {
    if (open && !result && typesRightAway()) input.current?.focus()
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
    setWords(null)
  }

  const searching = !result && words !== null
  const typed = book.trim()

  return (
    <Sheet
      open={open}
      onClose={close}
      label={result ? `Leitor da Bíblia: ${result.passage?.reference ?? result.book.nome}` : searching ? `Busca na Bíblia inteira: ${words}` : 'Buscar na Bíblia'}
      animateLayout
      morph={!result && !searching}
      overlayClassName={result || searching ? undefined : 'bible-lookup-overlay'}
      backdropClassName={result || searching ? undefined : 'bg-[rgb(20_18_24/.34)]'}
      className={result || searching
        ? '!flex h-[95%] flex-col !overflow-hidden !p-0'
        : 'bible-lookup-panel !p-0 text-paper'}
    >
      {result ? (
        <BibleReader book={result.book} open={open} onClose={close} passage={result.passage} embedded onBackToSearch={() => setResult(null)} />
      ) : searching ? (
        <Suspense fallback={<p role="status" className="p-6">Abrindo a busca…</p>}>
          <BibleSearchResults query={words} onQuery={setWords} onOpen={(reference) => openPassage(parseBibleLookup(reference))}
            onBack={() => setWords(null)} onClose={close} />
        </Suspense>
      ) : (
        <SearchBalloon>
          <div className="bible-lookup-head">
            <span className="bible-lookup-mark kit-shape" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 4.5 4.5" /></svg>
            </span>
            <div className="min-w-0 flex-1">
              <h2>Buscar na Bíblia</h2>
              <p>Referência, palavra ou assunto</p>
            </div>
            <button type="button" onClick={close} aria-label="Fechar busca" className="bible-lookup-close"><CloseIcon /></button>
          </div>
          <form onSubmit={(event) => {
            event.preventDefault()
            const known = parseBibleLookup(book) || findBibleBook(book)
            if (!known && !chapter.trim() && !verse.trim() && /\p{L}{2}/u.test(typed)) return setWords(typed)
            const parts = `${book.trim()} ${chapter.trim()}${verse.trim() ? `:${verse.trim()}` : ''}`
            openPassage(parseBibleLookup(book) ?? (chapter.trim() ? parseBibleLookup(parts) : null), !chapter.trim() && !verse.trim() ? findBibleBook(book) : undefined)
          }}>
            <label htmlFor={inputId} className="bible-lookup-field bible-lookup-book">
              <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 4.5 4.5" /></svg>
              <span className="bible-lookup-label">Livro ou palavra</span>
              <input
                ref={input}
                id={inputId}
                data-autofocus={typesRightAway() || undefined}
                list={`${inputId}-books`}
                enterKeyHint="search"
                autoComplete="off"
                placeholder="Ex.: João 3:16 ou fariseus"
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
              {invalid ? 'Confira a referência. Digite “Esdras” ou preencha os campos como em Êxodo 20:12.' : 'Digite um livro para ler, ou uma palavra para procurar na Bíblia inteira.'}
            </p>
          </form>
          {/\p{L}{2}/u.test(typed) && !parseBibleLookup(typed) && (
            <button type="button" className="bible-lookup-words" onClick={() => setWords(typed)}>
              <span className="min-w-0 truncate">Procurar “{typed}” na Bíblia inteira</span><ChevronIcon size={14} />
            </button>
          )}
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
        </SearchBalloon>
      )}
    </Sheet>
  )
}
