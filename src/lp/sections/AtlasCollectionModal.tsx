// The Atlas collection popup on the landing page (loaded on demand by AtlasMuseum). It shows the
// real records behind each collection — name, era, first reference and picture: a short preview, and the
// rest blurred behind an invitation to the Founder access.
import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { atlasPreview, type AtlasPreviewItem } from '../atlasPreviewData'
import { freeHref } from '../links'
import { scrollToEl } from '../motion'
import { lpEvent, onFreeClick } from '../track'

export type AtlasScene = keyof typeof atlasPreview

export type AtlasModalCollection = {
  scene: AtlasScene
  name: string
  index: number
  title: string
  background: string
}

// Flame and book of the brand mark (public/icons/brand-mark.svg, same viewBox).
const MARK_FLAME = 'M218.86 325.06c78.03,-119.03 1.38,-168.93 -2.14,-242.13 -0.54,-11.72 -78.44,54.9 -49.57,144.95 2.71,8.45 6.14,16.66 9.72,24.84 1.32,3.01 4.56,2.69 4.54,-0.6 -0.17,-41.15 19.05,-69.89 19.6,-64.03 3.41,36.47 31.23,58.57 12.42,134.02 -2.44,9.78 2.77,7 5.43,2.95z'
const MARK_BOOK = 'M420.3 298.39c-1.64,26.93 -3.98,52.64 -7.01,76.09 -3.41,26.42 -10.27,37.66 -35.37,42.69 -72.26,14.49 -260.37,14.49 -332.63,0 -25.09,-5.03 -31.95,-16.27 -35.36,-42.69 -3.03,-23.45 -5.37,-49.16 -7.01,-76.09 -0.11,-1.69 0.59,-3.19 1.89,-4.13 1.31,-0.93 2.86,-1.03 4.26,-0.26 63.51,34.77 183.69,13.65 198.9,104.98 1.04,7.69 6.41,7.88 7.45,0.2 15.22,-91.34 135.21,-70.41 198.72,-105.18 1.4,-0.76 2.96,-0.67 4.26,0.26 1.31,0.94 2,2.44 1.9,4.13z'

// The whole symbol: the plate around the flame (from the same file).
const MARK_SHIELD = 'M9.93 53.56c3.41,-26.42 10.27,-37.66 35.36,-42.69 72.26,-14.49 260.37,-14.49 332.63,0 25.09,5.03 31.96,16.27 35.37,42.69 6.56,50.74 9.86,82.67 9.92,144.06 0.01,7.25 -1.58,13.47 -5.03,19.68 -42.78,77 -179.32,71.77 -203.69,156.07 -0.31,1.07 -0.88,4.34 -2.35,4.32 -1.47,-0.02 -1.94,-3.32 -2.32,-4.38 -29.36,-82.52 -143.52,-81.76 -200.71,-150.13 -6.1,-7.3 -9.12,-15.77 -9.11,-25.61 0.06,-61.38 3.37,-93.28 9.93,-144.01z'
const maskOf = (...paths: string[]) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 423.22 428.04'>${paths.map((d) => `<path d='${d}'/>`).join('')}</svg>`)}")`
const SYMBOL_MASK = maskOf(MARK_SHIELD, MARK_BOOK)
const FLAME_MASK = maskOf(MARK_FLAME)

// Chronological order of the eras, as the app's journey tells them.
const ERA_ORDER = ['Origens', 'Patriarcas', 'Êxodo e deserto', 'Terra, juízes e reis', 'Exílio e retorno', 'Jesus e os Evangelhos', 'Igreja primitiva']

const intro: Record<AtlasScene, { lead: string; status: string; gate: string; foot: string }> = {
  people: {
    lead: 'Retratos, época e a primeira passagem de cada personagem. No app, cada ficha abre as conexões e o texto bíblico.',
    status: 'Atlas completo no Acesso Semeador',
    gate: 'Família, discípulos, lugares e passagens de cada personagem. O Atlas completo faz parte do Acesso Semeador.',
    foot: '',
  },
  peoples: { lead: 'Os povos e impérios que cercaram Israel, cada um no seu tempo e com a passagem onde aparece.', status: 'Coleção liberada em etapas', gate: '', foot: '' },
  places: { lead: 'Cidades, regiões e rotas da narrativa, para saber onde cada história acontece.', status: 'Coleção liberada em etapas', gate: '', foot: '' },
  events: { lead: 'Os grandes acontecimentos em sequência, cada um com o seu cenário e a sua referência.', status: 'Coleção liberada em etapas', gate: '', foot: '' },
}
const UPCOMING_GATE = 'Coleção em preparação. Os Semeadores recebem cada nova coleção do Atlas assim que ela é publicada, sem pagar a mais.'
const UPCOMING_FOOT = 'Comece grátis pelo Mapa da Bíblia em 7 dias e conheça o app por dentro.'

/** A few open records, one per era in turn, so the preview shows the range; the rest stay locked. */
function splitPreview(items: AtlasPreviewItem[], open: number) {
  const byEra = ERA_ORDER.map((era) => items.filter((item) => item.era === era)).filter((list) => list.length)
  const picked: AtlasPreviewItem[] = []
  for (let round = 0; picked.length < open && byEra.some((list) => list[round]); round++) {
    for (const list of byEra) if (list[round] && picked.length < open) picked.push(list[round])
  }
  const rest = [...items].filter((item) => !picked.includes(item)).sort((a, b) => rank(a) - rank(b))
  return { picked: picked.sort((a, b) => rank(a) - rank(b)), rest }
}

export default function AtlasCollectionModal({ collection, onClose }: { collection: AtlasModalCollection; onClose(): void }) {
  const reduced = useReducedMotion()
  const items = atlasPreview[collection.scene]
  const [narrow] = useState(() => window.matchMedia('(max-width: 700px)').matches)
  const columns = narrow ? 2 : 5
  const { picked, rest } = useMemo(() => splitPreview(items, narrow ? 4 : 5), [items, narrow])
  const eraCounts = useMemo(() => ERA_ORDER.map((era) => [era, items.filter((item) => item.era === era).length] as const).filter(([, count]) => count), [items])
  const closeButton = useRef<HTMLButtonElement>(null)
  const info = intro[collection.scene]
  const gateText = info.gate || UPCOMING_GATE
  const footText = info.foot || UPCOMING_FOOT

  // Escape closes, focus moves in, and the page behind does not scroll.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const html = document.documentElement
    const overflow = html.style.overflow
    html.style.overflow = 'hidden'
    closeButton.current?.focus({ preventScroll: true })
    return () => {
      window.removeEventListener('keydown', onKey)
      html.style.overflow = overflow
      previous?.focus({ preventScroll: true })
    }
  }, [onClose])

  const goOffer = (event: React.MouseEvent) => {
    event.preventDefault()
    lpEvent('lp_click', { tipo: 'ver_oferta', origem: `atlas-${collection.scene}` })
    onClose()
    const offer = document.getElementById('oferta')
    if (offer) scrollToEl(offer)
  }

  return (
    <motion.div className="atlas-modal-backdrop" data-lenis-prevent onClick={onClose}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? .15 : .3 }}>
      <motion.div role="dialog" aria-modal="true" aria-labelledby="atlas-modal-title" className="atlas-modal" onClick={(event) => event.stopPropagation()}
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 48, scale: .98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduced ? { opacity: 0 } : { opacity: 0, y: 36, scale: .98 }}
        transition={reduced ? { duration: .15 } : { type: 'spring', stiffness: 260, damping: 30 }}>
        <header className="atlas-modal-head">
          <img src={collection.background} alt="" aria-hidden="true" decoding="async" />
          {/* The full symbol, cropped by the banner: a transparent light lifts the picture inside the
              plate and the book, the flame glows brighter, and a fine outline draws the shapes. */}
          <div className="atlas-modal-symbol" aria-hidden="true">
            <span className="atlas-modal-light" style={{ WebkitMaskImage: SYMBOL_MASK, maskImage: SYMBOL_MASK }} />
            <span className="atlas-modal-light atlas-modal-light-flame" style={{ WebkitMaskImage: FLAME_MASK, maskImage: FLAME_MASK }} />
            <svg className="atlas-modal-mark" viewBox="0 0 423.22 428.04" focusable="false">
              <path d={MARK_SHIELD} pathLength={1} />
              <path d={MARK_BOOK} pathLength={1} />
              <path d={MARK_FLAME} pathLength={1} />
            </svg>
          </div>
          <div className="atlas-modal-head-copy">
            <span className="atlas-modal-kicker">Coleção {String(collection.index + 1).padStart(2, '0')} · Atlas Bíblico</span>
            <h2 id="atlas-modal-title">{collection.name}</h2>
            <p>{info.lead}</p>
            <div className="atlas-modal-meta">
              <b>{picked.length} de {items.length} fichas nesta prévia</b>
              <i data-live={collection.scene === 'people'}>{info.status}</i>
            </div>
          </div>
          <button ref={closeButton} type="button" className="atlas-modal-close" aria-label="Fechar coleção" onClick={onClose}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          </button>
        </header>

        <ul className="atlas-modal-eras" aria-label="Fichas por época">
          {eraCounts.map(([name, count]) => <li key={name}><span>{name}</span><b>{count}</b></li>)}
        </ul>

        <div className="atlas-modal-grid" data-scene={collection.scene}>
          {picked.map((item, index) => <Card key={item.name + item.ref} item={item} index={index} reduced={!!reduced} />)}
          {rest.length > 0 && (
            <div className="atlas-modal-locked">
              <div className="atlas-modal-locked-cards" aria-hidden="true">
                {rest.slice(0, columns * 2).map((item, index) => <Card key={item.name + item.ref} item={item} index={picked.length + index} reduced={!!reduced} locked />)}
              </div>
              <motion.div className="atlas-modal-gate"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                transition={reduced ? { duration: .15 } : { duration: .5, delay: .45, ease: [.22, 1, .36, 1] }}>
                <img src="/icons/brand-icon.svg" alt="" aria-hidden="true" width={44} height={44} />
                <strong>+{rest.length} {collection.name.toLocaleLowerCase('pt-BR')} no Atlas completo</strong>
                <p>{gateText}</p>
                <a href="#oferta" onClick={goOffer} className="lp-shine atlas-modal-primary"><span>Garantir Acesso Semeador</span></a>
              </motion.div>
            </div>
          )}
        </div>

        <footer className="atlas-modal-foot">
          <p>{footText}</p>
          <div>
            <a href="#oferta" onClick={goOffer} className="lp-shine atlas-modal-secondary"><span>Ver Acesso Semeador</span></a>
            <a href={freeHref()} onClick={() => onFreeClick(`atlas-${collection.scene}`)} className="lp-shine atlas-modal-primary"><span>Começar grátis</span></a>
          </div>
        </footer>
      </motion.div>
    </motion.div>
  )
}

const rank = (item: AtlasPreviewItem) => {
  const position = ERA_ORDER.indexOf(item.era)
  return position < 0 ? ERA_ORDER.length : position
}

function Card({ item, index, reduced, locked = false }: { item: AtlasPreviewItem; index: number; reduced: boolean; locked?: boolean }) {
  return (
    <motion.article className="atlas-modal-card" data-locked={locked || undefined}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14, scale: .97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, scale: .96 }}
      transition={reduced ? { duration: .12 } : { duration: .34, delay: Math.min(index, 14) * .025, ease: [.22, 1, .36, 1] }}>
      <div className="atlas-modal-card-art"><img src={item.img} alt="" loading="lazy" decoding="async" /></div>
      <div className="atlas-modal-card-copy">
        <span>{item.era || 'Época não indicada'}</span>
        <h3>{item.name}</h3>
        {item.ref && <small>{item.ref}</small>}
      </div>
    </motion.article>
  )
}
