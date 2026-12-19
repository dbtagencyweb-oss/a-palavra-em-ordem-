// The Museu Bíblico on the landing page: the Temple as the featured room, then the whole collection
// from content/museu.json. A piece gets the "3D" tag once its room is open (status + modelo).
import { useState } from 'react'
import { getPiece, isOpen, museum, piecesOf, type MuseumCollectionId } from '../../content/museum'
import { freeHref, templeHref } from '../links'
import { lpEvent } from '../track'
import { Rail } from './PremiumExperience'

const temple = getPiece('templo-de-salomao')!
/** The catalogue points at thumbnails; the landing cards are larger. */
const cardImage = (path: string) => path.replace(/-thumb(?=\.webp$)/, '').replace('/jerusalem-360.webp', '/regiao-jerusalem-640.webp')

// The temple rises out of the card: the full scene is clipped by the card, while the cut-out temple
// shares the same frame unclipped, so its towers cross the top edge. Both layers come from the same
// render (media-bruta/lp-templo), so they line up pixel for pixel.
function TempleCard() {
  const open = isOpen(temple)
  return <div className="premium-temple-card">
    <div className="premium-temple-stage" aria-hidden="true">
      <div className="premium-temple-bg"><div className="premium-temple-frame"><img src="/media/lp/templo/lp-templo-cena.webp" alt="" loading="lazy" decoding="async" /></div></div>
      <div className="premium-temple-frame premium-temple-rise"><img src="/media/lp/templo/lp-templo-recorte.webp" alt="" loading="lazy" decoding="async" /></div>
    </div>
    <div className="premium-temple-copy"><span className="premium-kicker">SALA EM DESTAQUE</span><h3>Entre no Templo de Salomão.</h3><p>Gire, aproxime e visite o pátio, o Lugar Santo e o Santo dos Santos em uma visita guiada.</p>
      {open
        ? <a href={templeHref()} onClick={() => lpEvent('lp_click', { tipo: 'imersivo', origem: 'templo-3d' })}><span>Explorar o Templo em 3D</span></a>
        : <a href={freeHref()} onClick={() => lpEvent('lp_click', { tipo: 'comecar_gratis', origem: 'templo-3d' })}><span>Começar grátis</span></a>}
    </div>
  </div>
}

export function MuseumExperience() {
  const [collection, setCollection] = useState<MuseumCollectionId>('construcoes')
  const current = museum.colecoes.find(({ id }) => id === collection)!
  return <section id="templo-3d" className="premium-temple lp-museum" aria-labelledby="museum-title"><div className="premium-shell">
    <header className="premium-heading-row"><div><span className="premium-kicker">MUSEU BÍBLICO</span><h2 id="museum-title">Entre nos lugares que você só conhecia pelo texto.</h2></div><p>Construções, objetos sagrados e cidades das Escrituras reunidos em um museu, cada peça com a passagem em que aparece.</p></header>
    <TempleCard />
    <div className="premium-category-tabs lp-museum-tabs" role="tablist" aria-label="Coleções do museu">
      {museum.colecoes.map(({ id, nome }) => <button key={id} type="button" role="tab" aria-selected={id === collection} aria-controls="museum-panel" onClick={() => setCollection(id)}>{nome} <small>{piecesOf(id).length}</small></button>)}
    </div>
    <div id="museum-panel" role="tabpanel" aria-label={current.nome}>
      <p className="lp-museum-intro">{current.descricao}</p>
      <Rail key={collection} id="museum-rail">{piecesOf(collection).map((piece) => <article key={piece.id} className="lp-museum-piece">
        <img src={cardImage(piece.imagem)} alt="" loading="lazy" decoding="async" />
        {isOpen(piece) && <span className="lp-museum-tag">3D</span>}
        <div><h4>{piece.nome}</h4><p>{piece.referencia}</p></div>
      </article>)}</Rail>
    </div>
  </div></section>
}
