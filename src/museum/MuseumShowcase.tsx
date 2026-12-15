import { useId, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { isOpen, museum, piecesOf, type MuseumCollectionId, type MuseumPiece } from '../content/museum'
import { ChevronIcon } from '../ui/icons'
import './museum.css'

function LockGlyph() {
  return <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
}

/** The featured room: the art leans toward the pointer. */
function FeaturedRoom({ piece, onOpen }: { piece: MuseumPiece; onOpen(piece: MuseumPiece): void }) {
  const reduced = useReducedMotion()
  const card = useRef<HTMLButtonElement>(null)
  const open = isOpen(piece)
  const stops = piece.pontos?.length ?? 0

  function lean(event: PointerEvent<HTMLButtonElement>) {
    if (reduced || event.pointerType !== 'mouse' || !card.current) return
    const box = card.current.getBoundingClientRect()
    card.current.style.setProperty('--museum-tilt-x', `${((event.clientY - box.top) / box.height - .5) * -5}deg`)
    card.current.style.setProperty('--museum-tilt-y', `${((event.clientX - box.left) / box.width - .5) * 7}deg`)
  }
  function settle() {
    card.current?.style.setProperty('--museum-tilt-x', '0deg')
    card.current?.style.setProperty('--museum-tilt-y', '0deg')
  }

  return <button ref={card} type="button" className="museum-feature" aria-disabled={!open || undefined}
    aria-label={open ? `Entrar na sala ${piece.nome} em 3D` : `${piece.nome}: sala em breve`}
    onPointerMove={lean} onPointerLeave={settle} onClick={() => { if (open) onOpen(piece) }}>
    <img src={piece.imagem} alt="" decoding="async" />
    <span className="museum-feature-badge" aria-hidden="true">3D</span>
    <span className="museum-feature-copy">
      <span className="museum-feature-eyebrow">{open ? 'Em exibição' : 'Em breve'}</span>
      <strong>{piece.nome}</strong>
      <small>{piece.referencia}{stops > 0 && <> · Visita guiada com {stops} pontos</>}</small>
    </span>
    <span className="museum-feature-go" aria-hidden="true">
      {open ? <>Entrar <ChevronIcon size={12} /></> : <><LockGlyph /> Em breve</>}
    </span>
  </button>
}

export function MuseumShowcase({ onOpen }: { onOpen(piece: MuseumPiece): void }) {
  const titleId = useId()
  const reduced = useReducedMotion()
  const [collection, setCollection] = useState<MuseumCollectionId>('construcoes')
  const [notice, setNotice] = useState<string>()
  const rail = useRef<HTMLUListElement>(null)
  const featured = museum.pecas.find(isOpen) ?? museum.pecas[0]
  const opened = museum.pecas.filter(isOpen).length
  const pieces = piecesOf(collection)
  const current = museum.colecoes.find(({ id }) => id === collection)!

  function choose(next: MuseumCollectionId) {
    setCollection(next)
    setNotice(undefined)
    rail.current?.scrollTo({ left: 0 })
  }

  return <section className="study-guide-section museum" aria-labelledby={titleId}>
    <div className="museum-heading">
      <h2 id={titleId}>{museum.titulo}</h2>
      <p className="museum-count">
        <span className="museum-count-bar" aria-hidden="true">
          <span style={{ '--museum-open': opened / museum.pecas.length } as CSSProperties} />
        </span>
        {opened === 1 ? '1 sala aberta' : `${opened} salas abertas`} de {museum.pecas.length}
      </p>
    </div>
    <p className="museum-subtitle">{museum.subtitulo}</p>

    <FeaturedRoom piece={featured} onOpen={onOpen} />

    <div className="museum-tabs" role="tablist" aria-label="Coleções do museu">
      {museum.colecoes.map(({ id, nome }) => {
        const active = id === collection
        return <button type="button" role="tab" key={id} id={`${titleId}-${id}`} aria-selected={active}
          aria-controls={`${titleId}-panel`} tabIndex={active ? 0 : -1} onClick={() => choose(id)}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
            const ids = museum.colecoes.map((item) => item.id)
            const next = ids[(ids.indexOf(id) + (event.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length]
            choose(next)
            document.getElementById(`${titleId}-${next}`)?.focus()
          }}>
          {active && <motion.span className="museum-tab-pill" layoutId={`${titleId}-pill`}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 36 }} />}
          <span className="museum-tab-label">{nome}</span>
          <span className="museum-tab-count">{piecesOf(id).length}</span>
        </button>
      })}
    </div>

    <div id={`${titleId}-panel`} role="tabpanel" aria-labelledby={`${titleId}-${collection}`} className="museum-panel">
      <p className="museum-panel-intro">{current.descricao}</p>
      <AnimatePresence mode="wait" initial={false}>
        <motion.ul key={collection} ref={rail} className="museum-rail"
          initial={reduced ? { opacity: 0 } : { opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, x: -14 }} transition={{ duration: reduced ? .12 : .26, ease: [.22, 1, .36, 1] }}>
          {pieces.map((piece, index) => {
            const open = isOpen(piece)
            return <motion.li key={piece.id}
              initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: reduced ? 0 : Math.min(index, 6) * .035, duration: .3, ease: [.22, 1, .36, 1] }}>
              <button type="button" className="museum-piece" data-open={open || undefined} aria-disabled={!open || undefined}
                aria-label={open ? `${piece.nome}, entrar em 3D` : `${piece.nome}, em breve`}
                onClick={() => open ? onOpen(piece) : setNotice(`${piece.nome}: esta sala ainda está sendo montada. Em breve no ${museum.titulo}.`)}>
                <span className="museum-piece-art">
                  <img src={piece.imagem} alt="" loading="lazy" decoding="async" />
                  <span className="museum-piece-tag">{open ? '3D' : <><LockGlyph /> Em breve</>}</span>
                </span>
                <span className="museum-piece-name">{piece.nome}</span>
                <span className="museum-piece-ref">{piece.referencia}</span>
              </button>
            </motion.li>
          })}
        </motion.ul>
      </AnimatePresence>
      <p className="museum-notice" aria-live="polite">{notice}</p>
    </div>
  </section>
}
