// The guided visit: one stop at a time, with its picture, what happened there and a verse.
import { useEffect, useRef, useState } from 'react'
import { entityKey, type AtlasKey } from '../../content/atlasKnowledge'
import type { TourStep } from '../../content/atlasWorld'
import { loadBibleText } from '../../content/bibleText'
import { parsePassage } from '../../content/readingLink'
import { AtlasControlIcon, CloseIcon } from '../../ui/icons'

/** The text of one verse, from the free translation used by the reader. */
function useVerse(reference?: string) {
  const [verse, setVerse] = useState<{ reference: string; text: string }>()
  useEffect(() => {
    const passage = reference ? parsePassage(reference)?.[0] : undefined
    if (!reference || !passage) return
    const request = new AbortController()
    loadBibleText(passage.book.id, request.signal).then((text) => {
      const found = text[passage.chapter]?.find(([number]) => number === passage.firstVerse)?.[1]
      if (found && !request.signal.aborted) setVerse({ reference, text: found.replace(/ +,\s*/g, ', ') })
    }).catch(() => { /* Offline without this book: the reading link is still there. */ })
    return () => request.abort()
  }, [reference])
  return verse?.reference === reference ? verse?.text : undefined
}

export function WorldTour({ title, steps, at, onGo, onClose, onRead, onOpen }: {
  title: string
  steps: readonly TourStep[]
  at: number
  onGo(index: number): void
  onClose(): void
  onRead(reference: string): void
  onOpen(key: AtlasKey): void
}) {
  const step = steps[at]
  const verse = useVerse(step.quote)
  const body = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLElement>(null)
  const last = at === steps.length - 1
  const { record } = step
  // A people's or a neighbour's record lends its picture, but its summary is not about this stop.
  const summary = record && (record.type === 'event' || record.id === step.place) ? record.summary : undefined
  useEffect(() => card.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    body.current?.scrollTo(0, 0)
    // The next picture is ready before it is asked for.
    const next = steps[at + 1]?.record?.image?.path
    if (next) new Image().src = next
  }, [at, steps])

  return <section ref={card} className="world-tour" tabIndex={-1} aria-label={`Jornada guiada: ${title}`}>
    <div ref={body} className="world-tour-body">
      <div className="world-tour-art" key={step.key} aria-hidden="true">
        <AtlasControlIcon kind="map" size={34} />
        {record?.image && <img src={record.image.path} alt="" decoding="async" onError={(event) => { event.currentTarget.hidden = true }} />}
      </div>
      <div className="world-tour-heading" aria-live="polite">
        <span>Parada {at + 1} de {steps.length}</span>
        <h2>{step.title}</h2>
      </div>
      {summary && <p>{summary}</p>}
      {step.quote && <blockquote>
        {verse && <p>{verse}</p>}
        <button type="button" aria-label={`Ler ${step.quote} no contexto`} onClick={() => onRead(step.quote!)}>
          <cite>{step.quote}</cite>{verse && <small>Bíblia Livre</small>}<span>Ler no contexto ›</span>
        </button>
      </blockquote>}
      {step.fact && <aside><strong>Curiosidade</strong><p>{step.fact}</p></aside>}
      {step.related.length > 0 && <div className="world-tour-more" role="group" aria-label="Saiba mais no Atlas">
        {step.related.map((item) => <button type="button" key={entityKey(item)} aria-label={`Explorar ${item.name}`} onClick={() => onOpen(entityKey(item))}>
          {item.image && <img src={item.image.thumbnail ?? item.image.path} alt="" loading="lazy" decoding="async" />}{item.name}
        </button>)}
      </div>}
    </div>
    <button type="button" className="world-tour-close" aria-label="Encerrar a jornada guiada" onClick={onClose}><CloseIcon size={18} /></button>
    <div className="world-tour-steps">
      <progress value={at + 1} max={steps.length} aria-hidden="true" />
      <button type="button" disabled={at === 0} onClick={() => onGo(at - 1)}>Anterior</button>
      <button type="button" onClick={() => last ? onClose() : onGo(at + 1)}>{last ? 'Concluir' : 'Próxima parada'}</button>
    </div>
  </section>
}
