import { CheckIcon } from '../../ui/icons'
import { checkoutHref, freeHref, hasCheckout } from '../links'
import { OFERTA, useOffer } from '../oferta'
import { lpEvent, onBuyClick } from '../track'

// Free 7-day journey vs. the Founder offer vs. the planned annual price after the Founder seats.
// Prices come from content/oferta.json (fundadorPreco, precoApos); what each plan opens follows
// docs/06-produtos-e-esteira.md and src/access/rules.ts.
const brl = (value: number, cents = 0) =>
  new Intl.NumberFormat('pt-BR', { minimumFractionDigits: cents, maximumFractionDigits: cents }).format(value)

type Feature = { text: string; off?: boolean }

const freeFeatures: Feature[] = [
  { text: 'Mapa da Bíblia em 7 dias, completo' },
  { text: 'Cenas, atividades e um símbolo a cada dia' },
  { text: 'Lâmpada acesa e Diário de reflexões' },
  { text: 'Direto no navegador, sem baixar aplicativo' },
]
const founderFeatures: Feature[] = [
  { text: 'Tudo do plano Gratuito' },
  { text: 'Jesus em Ordem: os 4 Evangelhos em 30 dias' },
  { text: 'A Bíblia em Ordem: plano cronológico em etapas' },
  { text: 'Exploração regional e mapas imersivos' },
  { text: 'Atlas Bíblico, estudos por livro e guias digitais' },
  { text: 'Mapa para imprimir e Modo Áudio, conforme publicados' },
  { text: '3 convites para presentear: 30 dias da jornada completa' },
  { text: 'Biblioteca de louvores e acesso antecipado de 7 dias' },
  { text: 'Selo e medalha de Semeador no perfil' },
]
const annualFeatures: Feature[] = [
  { text: 'Tudo do plano Gratuito' },
  { text: 'Jesus em Ordem e A Bíblia em Ordem' },
  { text: 'Exploração regional e mapas imersivos' },
  { text: 'Atlas, estudos, guias e Modo Áudio à parte', off: true },
  { text: 'Convites, louvores e acesso antecipado', off: true },
]

function Features({ items }: { items: Feature[] }) {
  return <ul className="plan-features">{items.map((item) => <li key={item.text} data-off={item.off || undefined}>
    {item.off ? <span className="plan-off" aria-hidden="true">–</span> : <CheckIcon size={16} />}<span>{item.text}</span>
  </li>)}</ul>
}

export function PlanCompare() {
  const offer = useOffer()
  const founder = OFERTA.fundadorPreco
  const after = OFERTA.precoApos
  const months = OFERTA.duracaoMeses
  const buy = (origin: string) => (event: React.MouseEvent<HTMLAnchorElement>) => { event.currentTarget.href = onBuyClick(origin, checkoutHref()) }

  return <section id="planos" className="plan-compare" aria-labelledby="plans-title">
    <div className="premium-shell">
      <header className="plan-compare-head">
        <span className="premium-kicker">COMPARE OS ACESSOS</span>
        <h2 id="plans-title">Comece grátis. <em>Vá além quando quiser.</em></h2>
        <p>A jornada de 7 dias é gratuita para sempre. O Acesso Semeador libera o restante da plataforma com a condição de lançamento.</p>
      </header>

      <div className="plan-grid">
        <article className="plan-card">
          <header><h3>Gratuito</h3><p>Para conhecer a grande história</p></header>
          <div className="plan-price"><span className="plan-currency">R$</span><strong>0</strong><span className="plan-period">para sempre</span></div>
          <p className="plan-sub">Sem cartão de crédito</p>
          <a className="plan-btn plan-btn-outline" href={freeHref()} onClick={() => lpEvent('lp_click', { tipo: 'comecar_gratis', origem: 'planos' })}>Começar grátis</a>
          <Features items={freeFeatures} />
        </article>

        <article className="plan-card plan-card-featured" data-closed={offer.fechada || undefined}>
          <span className="plan-badge">{offer.fechada ? 'Vagas preenchidas' : `Vagas limitadas · ${OFERTA.fundadorLimite}`}</span>
          <header><h3>Acesso Semeador</h3><p>Para quem quer entrar agora</p></header>
          <div className="plan-price"><span className="plan-currency">R$</span><strong>{brl(founder)}</strong><span className="plan-period">/ano</span></div>
          <p className="plan-sub">Equivale a R$ {brl(founder / months, 2)} por mês · pagamento único</p>
          <p className="plan-save">Economize R$ {brl(after - founder)} em relação ao Premium anual</p>
          {!offer.fechada && hasCheckout()
            ? <a className="lp-shine plan-btn" href={checkoutHref()} onClick={buy('planos')}><span>Quero ser um Semeador</span></a>
            : <button type="button" className="plan-btn plan-btn-outline" disabled>{offer.fechada ? 'Vagas de Semeador preenchidas' : 'Checkout em preparação'}</button>}
          <Features items={founderFeatures} />
        </article>

        <article className="plan-card">
          <header><h3>Premium anual</h3><p>Depois das vagas de Semeador</p></header>
          <div className="plan-price"><span className="plan-currency">R$</span><strong>{brl(after)}</strong><span className="plan-period">/ano</span></div>
          <p className="plan-sub">Preço planejado após o lote de Semeadores</p>
          {offer.fechada && hasCheckout()
            ? <a className="lp-shine plan-btn" href={checkoutHref()} onClick={buy('planos')}><span>Garantir meu acesso anual</span></a>
            : <button type="button" className="plan-btn plan-btn-outline" disabled>Disponível após as vagas</button>}
          <Features items={annualFeatures} />
        </article>
      </div>
      <p className="plan-foot">Planos anuais sem renovação automática. Garantia de {OFERTA.garantiaDias} dias.</p>
    </div>
  </section>
}
