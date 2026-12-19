// Results of a word search over the whole Bible: the glossary card, the people and places of the
// Almanaque with that name, how many times it appears and in which books, and the verses themselves.
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { livros } from '../content'
import { collections, entityKey } from '../content/atlasKnowledge'
import { useAtlasIntegration } from '../atlas/AtlasIntegration'
import { ChevronIcon, CloseIcon } from '../ui/icons'
import { allVerses, highlight, prepareSearch, searchReady, searchVerses } from './bibleSearch'
import { findTerm, nameKey, termById } from './glossary'
import './bible-search.css'

const PAGE = 40
const book = new Map(livros.map((item) => [item.id, item]))
const number = new Intl.NumberFormat('pt-BR')

export function BibleSearchResults({ query, onQuery, onOpen, onBack, onClose }: {
  query: string
  onQuery(query: string): void
  onOpen(reference: string): void
  onBack(): void
  onClose(): void
}) {
  const [draft, setDraft] = useState(query)
  const [loaded, setLoaded] = useState(0)
  const [ready, setReady] = useState(searchReady)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [only, setOnly] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE)
  const list = useRef<HTMLDivElement>(null)
  const { index, launch } = useAtlasIntegration(true)

  useEffect(() => {
    if (ready) return
    const controller = new AbortController()
    setFailed(false)
    prepareSearch(controller.signal, (books) => { if (!controller.signal.aborted) setLoaded(books) })
      .then(() => setReady(true))
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [ready, attempt])

  useEffect(() => {
    setDraft(query)
    setOnly(null)
    setShown(PAGE)
    list.current?.scrollTo({ top: 0 })
  }, [query])

  const term = findTerm(query)
  // A term may go by another word in this translation ("Sinédrio" is "supremo conselho").
  const wanted = useDeferredValue(term?.busca ?? query)
  const result = useMemo(() => ready ? searchVerses(allVerses(), wanted) : null, [ready, wanted])
  const records = useMemo(() => {
    const key = nameKey(query)
    if (!index || !launch || !key) return []
    return index.records.filter((record) => [record.name, record.name.split(',')[0], ...(record.aliases ?? [])].some((name) => nameKey(name) === key)).slice(0, 6)
  }, [index, launch, query])
  const hits = result?.hits.filter(({ bookId }) => !only || bookId === only) ?? []
  const singleWord = !!result && result.occurrences > result.hits.length

  return (
    <div className="bible-search">
      <header className="bible-search-head">
        <button type="button" onClick={onBack} aria-label="Voltar à busca" className="bible-search-icon"><ChevronIcon size={20} className="rotate-180" /></button>
        <form role="search" onSubmit={(event) => {
          event.preventDefault()
          ;(document.activeElement as HTMLElement | null)?.blur()
          if (draft.trim()) onQuery(draft.trim())
        }}>
          <input type="search" aria-label="Procurar na Bíblia inteira" enterKeyHint="search" autoComplete="off" value={draft} onChange={(event) => setDraft(event.target.value)} />
        </form>
        <button type="button" onClick={onClose} aria-label="Fechar busca" className="bible-search-icon"><CloseIcon size={17} /></button>
      </header>

      <div ref={list} className="bible-search-body" tabIndex={0} role="region" aria-label={`Resultados para ${query}`}>
        {term && (
          <article className="bible-search-term" aria-label={`Glossário: ${term.nome}`}>
            <p className="bible-search-kicker">{term.tipo}{term.status !== 'publicado' && <span> · rascunho, em revisão</span>}</p>
            <h2>{term.nome}</h2>
            <p className="bible-search-lead">{term.resumo}</p>
            <p>{term.texto}</p>
            <p className="bible-search-label">Onde ler</p>
            <div className="bible-search-chips">
              {term.referencias.map((reference) => <button type="button" key={reference} onClick={() => onOpen(reference)}>{reference}</button>)}
            </div>
            {term.relacionados.length > 0 && <>
              <p className="bible-search-label">Veja também</p>
              <div className="bible-search-chips">
                {term.relacionados.flatMap((id) => termById(id) ?? []).map(({ id, nome }) => <button type="button" key={id} onClick={() => onQuery(nome)}>{nome}</button>)}
              </div>
            </>}
          </article>
        )}

        {records.length > 0 && (
          <section aria-label="No Almanaque" className="bible-search-records">
            <p className="bible-search-label">No Almanaque</p>
            {records.map((record) => (
              <button type="button" key={entityKey(record)} aria-haspopup="dialog" onClick={() => launch?.({ entity: entityKey(record) })}>
                <span><strong>{record.name}</strong><small>{collections[record.type]}</small></span>
                <ChevronIcon size={16} />
              </button>
            ))}
          </section>
        )}

        <div aria-live="polite" className="bible-search-status">
          {failed ? <p>Não foi possível carregar a Bíblia inteira. Confira sua conexão.{' '}
            <button type="button" onClick={() => setAttempt((value) => value + 1)}>Tentar de novo</button></p>
            : !result ? <p>Preparando a Bíblia inteira: {loaded} de {livros.length} livros…</p>
            : result.hits.length ? <p><strong>{number.format(singleWord ? result.occurrences : result.hits.length)}</strong>{' '}
              {singleWord ? `citações em ${number.format(result.hits.length)} versículos` : result.hits.length === 1 ? 'versículo' : 'versículos'}
              {' '}· {result.byBook.length} {result.byBook.length === 1 ? 'livro' : 'livros'}</p>
            : <p>Nenhum versículo com “{query}” nesta tradução. Tente outra palavra ou só uma parte da frase.</p>}
          {result && term?.busca && <p>Na Bíblia Livre, procuramos por “{term.busca.replace(/"/g, '')}”.</p>}
        </div>

        {result && result.byBook.length > 1 && (
          <div className="bible-search-books" role="group" aria-label="Filtrar por livro">
            <button type="button" aria-pressed={!only} onClick={() => { setOnly(null); setShown(PAGE) }}>Todos</button>
            {result.byBook.map(({ bookId, verses }) => (
              <button type="button" key={bookId} aria-pressed={only === bookId} onClick={() => { setOnly(only === bookId ? null : bookId); setShown(PAGE) }}>
                {book.get(bookId)?.nome} <small>{verses}</small>
              </button>
            ))}
          </div>
        )}

        <ol className="bible-search-hits">
          {hits.slice(0, shown).map((hit) => {
            const reference = `${book.get(hit.bookId)?.nome} ${hit.chapter}:${hit.verse}`
            return <li key={`${hit.bookId}:${hit.chapter}:${hit.verse}`}>
              <button type="button" onClick={() => onOpen(reference)}>
                <strong>{reference}</strong>
                <span>{highlight(hit.text, wanted).map((piece, i) => piece.match ? <mark key={i}>{piece.text}</mark> : piece.text)}</span>
              </button>
            </li>
          })}
        </ol>
        {hits.length > shown && <button type="button" className="bible-search-more" onClick={() => setShown(shown + PAGE)}>
          Mostrar mais ({number.format(hits.length - shown)})
        </button>}
        {!!result?.hits.length && <p className="bible-search-source">Texto: Bíblia Livre, edição de 2018 · CC BY 4.0</p>}
      </div>
    </div>
  )
}
