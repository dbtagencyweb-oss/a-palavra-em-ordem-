import landing from '../../../content/landing.json'
import { CheckIcon } from '../../ui/icons'
import { SowerMedal } from '../../ui/SowerMedal'
import { checkoutHref, hasCheckout } from '../links'
import { OFERTA, useOffer } from '../oferta'
import { onBuyClick } from '../track'

export function PremiumOffer() {
  const offer = useOffer()
  const copy = landing.oferta
  const commercial = offer.fechada ? OFERTA.blocoFechado : OFERTA.bloco
  const essentials = copy.grupos.flatMap(group => group.itens).slice(0, 7)

  return <section id="oferta" className="premium-offer" data-oferta={offer.fechada ? 'anual' : 'fundador'}>
    <div className="premium-shell premium-offer-grid">
      <div className="premium-offer-story">
        <span className="premium-kicker">{commercial.selo}</span>
        <div className="premium-offer-medal"><SowerMedal className="w-full" label="Medalha exclusiva Semeador" /></div>
        <h2>{offer.fechada ? 'Continue a sua jornada.' : 'Você fará parte do começo desta história.'}</h2>
        <p>{offer.fechada ? commercial.texto : 'Os primeiros Semeadores entram com uma condição especial, uma identidade exclusiva no perfil e acesso à evolução do núcleo da plataforma durante a vigência.'}</p>
        {!offer.fechada && <p className="premium-offer-note">Uma edição criada para quem quer explorar agora e acompanhar o universo crescer.</p>}
      </div>

      <div className="premium-offer-commerce">
        <p className="premium-offer-label">{offer.fechada ? OFERTA.nomeApos : 'ACESSO SEMEADOR'}</p>
        <h3>12 meses de acesso</h3>
        <div className="premium-offer-pricebox">
          {!offer.fechada && <p className="premium-offer-anchor"><s>R$ {OFERTA.precoApos.toLocaleString('pt-BR')}/ano</s><span>preço após as vagas de Semeador</span></p>}
          <div className="premium-offer-price"><span className="premium-offer-currency">R$</span><strong>{offer.preco.toLocaleString('pt-BR')}</strong><span className="premium-offer-period">/ano</span></div>
          <p className="premium-offer-permonth">Equivale a R$ {(offer.preco / OFERTA.duracaoMeses).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} por mês</p>
          {!offer.fechada && <span className="premium-offer-save">Economize R$ {(OFERTA.precoApos - offer.preco).toLocaleString('pt-BR')}</span>}
        </div>
        <p className="premium-offer-condition">Pagamento único · sem renovação automática</p>
        <ul>{essentials.map(item => <li key={item}><CheckIcon size={17} /><span>{item}</span></li>)}</ul>
        {hasCheckout() ? <a href={checkoutHref()} onClick={event => { event.currentTarget.href = onBuyClick('oferta', checkoutHref()) }}>Garantir meu {offer.fechada ? 'acesso anual' : 'Acesso Semeador'}</a> : <button type="button" disabled>Checkout em preparação</button>}
        <div className="premium-offer-security"><span>Pagamento seguro pela Hotmart</span><span>Garantia de {OFERTA.garantiaDias} dias</span></div>
        <p className="premium-offer-fineprint">Após a confirmação, entre com o mesmo e-mail usado no pagamento. O acesso pago termina ao vencer e você decide se quer renovar.</p>
      </div>
    </div>
  </section>
}
