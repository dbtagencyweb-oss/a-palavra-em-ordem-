import landing from '../../../content/landing.json'
import { CheckIcon } from '../../ui/icons'
import { SowerMedal } from '../../ui/SowerMedal'
import { checkoutHref, hasCheckout } from '../links'
import { fill, OFERTA, useOffer } from '../oferta'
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
        <h2>{offer.fechada ? 'Continue a sua jornada.' : commercial.titulo}</h2>
        <p>{commercial.texto}</p>
        {!offer.fechada && <p>{OFERTA.bloco.textoAcesso}</p>}
        {!offer.fechada && <div className="premium-offer-exclusive">
          <h4>{OFERTA.bloco.exclusivosTitulo}</h4>
          <ul>{OFERTA.bloco.exclusivos.map(item => <li key={item}><CheckIcon size={17} /><span>{item}</span></li>)}</ul>
        </div>}
        {/* The real counter: only when the number came from the database. */}
        {!offer.fechada && offer.vendidos !== null && <div className="premium-offer-seats" data-testid="contador-semeador">
          <div role="progressbar" aria-valuemin={0} aria-valuemax={offer.limite} aria-valuenow={offer.vendidos} aria-label="Vagas de Semeador preenchidas">
            <i style={{ width: `${Math.min(100, (offer.vendidos / offer.limite) * 100)}%` }} />
          </div>
          <p>{fill(OFERTA.bloco.contador, offer)}</p>
        </div>}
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
        {hasCheckout() ? <a href={checkoutHref()} onClick={event => { event.currentTarget.href = onBuyClick('oferta', checkoutHref()) }}>{commercial.botao}</a> : <button type="button" disabled>Checkout em preparação</button>}
        <div className="premium-offer-security"><span>Pagamento seguro pela Hotmart</span><span>Garantia de {OFERTA.garantiaDias} dias</span></div>
        <p className="premium-offer-fineprint">Após a confirmação, entre com o mesmo e-mail usado no pagamento. O acesso pago termina ao vencer e você decide se quer renovar.</p>
      </div>
    </div>
  </section>
}
