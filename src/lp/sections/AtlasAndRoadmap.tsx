import { useRef, useState } from 'react'
import { CheckIcon, NavStudies, StarIcon } from '../../ui/icons'
import { lpEvent } from '../track'
import { OFERTA, useOffer } from '../oferta'
import { useReveal } from '../useReveal'

const atlas = [
  { id: 'character', title: 'Personagens', images: ['/media/personagens/debora-500.webp', '/media/personagens/abraao-500.webp', '/media/personagens/paulo-500.webp'], detail: 'Mais de 200 personagens ilustrados, com referências, relações e genealogias disponíveis.' },
  { id: 'people', title: 'Povos e civilizações', images: ['/media/atlas/peoples/egipcios.webp', '/media/atlas/peoples/cananeus.webp', '/media/atlas/peoples/romanos.webp'], detail: 'Contexto para entender os povos citados nas Escrituras.' },
  { id: 'place', title: 'Cidades e regiões', images: ['/media/atlas/places/jerusalem.webp', '/media/atlas/places/galileia.webp', '/media/atlas/places/babilonia.webp'], detail: 'Lugares ligados às jornadas e às passagens bíblicas.' },
  { id: 'event', title: 'Acontecimentos', images: ['/media/atlas/events/travessia-do-mar.webp', '/media/atlas/events/ressurreicao.webp', '/media/atlas/events/pentecostes.webp'], detail: 'Cenas que ajudam a situar os acontecimentos na história.' },
]

export function AtlasOverview() {
  const [paused, setPaused] = useState(false)
  return <section id="atlas" className="bg-ink px-5 py-16 text-paper md:py-24" aria-labelledby="atlas-title">
    <div className="mx-auto max-w-6xl">
      <p className="text-xs font-bold uppercase tracking-widest text-gold-soft">Atlas Bíblico</p>
      <h2 id="atlas-title" className="mt-3 max-w-3xl text-balance font-display text-4xl leading-tight md:text-5xl">As Escrituras têm um mundo inteiro por trás de cada página.</h2>
      <p className="mt-3 text-lg text-paper/80">Agora você pode explorá-lo.</p>
      <ul data-paused={paused} className="lp-atlas-cards mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {atlas.map(({ id, title, images, detail }, index) => <li key={id} data-category={id} className="lp-atlas-card overflow-hidden rounded-card">
          <div className="lp-atlas-scenes relative aspect-[8/5] overflow-hidden">
            {images.map((image) => <img key={image} src={image} alt="" width={480} height={300} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />)}
          </div>
          <div className="p-4">
            <p className="lp-atlas-label text-xs font-semibold uppercase tracking-wider">{index === 0 ? 'Coleção inicial' : 'Prévia ilustrada'}</p>
            <h3 className="mt-1 text-balance font-display text-xl">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-paper/80">{detail}</p>
          </div>
        </li>)}
      </ul>
      <button type="button" aria-pressed={paused} onClick={() => setPaused(!paused)}
        className="mt-2 min-h-11 text-xs font-semibold text-paper/75 underline underline-offset-4 motion-reduce:hidden">Pausar troca de imagens</button>
      <p className="mt-6 text-balance text-paper/85">Explore os personagens e suas referências bíblicas no Atlas. As coleções de povos, cidades e acontecimentos serão liberadas conforme a revisão de cada ficha.</p>
    </div>
  </section>
}

// Counts checked against content/: 765 chapters in content/bible-audio, 203 entries in personagens.json.
const roadStops = [
  {
    id: 'agora', stage: 'Agora · disponível', title: 'Já está no app', icon: <CheckIcon size={24} />,
    text: 'Mapa da Bíblia em 7 Dias, Biblioteca, Atlas de personagens e a etapa inicial de Jesus em Ordem. Bíblia em texto e capítulos narrados.',
    stats: [['765', 'capítulos narrados'], ['200+', 'personagens no Atlas'], ['7', 'dias de Mapa da Bíblia']],
  },
  {
    id: 'seguida', stage: 'Em seguida', title: 'Expansão das bibliotecas', icon: <NavStudies />,
    text: 'Novos personagens e coleções de povos, cidades e acontecimentos, conforme as fichas sejam publicadas.',
  },
  {
    id: 'horizonte', stage: 'No horizonte', title: 'Novos mundos para explorar', icon: <StarIcon size={24} />,
    text: 'Reinos, arqueologia, artefatos, cultura, costumes, rotas, milagres, parábolas e Igreja e Comunidade.',
  },
] as const

export function Roadmap() {
  const root = useRef<HTMLElement>(null)
  useReveal(root)
  return <section id="expansoes" ref={root} className="lp-road px-5 text-ink" aria-labelledby="expansoes-title">
    <div className="mx-auto max-w-6xl">
      <div className="lp-road-heading">
        <span className="premium-kicker">O QUE VEM PELA FRENTE</span>
        <h2 id="expansoes-title" className="font-display font-semibold">Uma jornada que continua crescendo.</h2>
      </div>
      <ol className="lp-road-line">
        {roadStops.map((stop, index) => <li key={stop.id} data-reveal data-now={index === 0} className="lp-road-stop">
          <span className="lp-road-mark" aria-hidden="true">{stop.icon}</span>
          <div className="lp-road-body">
            <span className="lp-road-stage">{stop.stage}</span>
            <h3 className="font-display">{stop.title}</h3>
            <p>{stop.text}</p>
            {'stats' in stop && <dl className="lp-road-stats">
              {stop.stats.map(([value, label]) => <div key={label}><dt className="lp-num">{value}</dt><dd>{label}</dd></div>)}
            </dl>}
          </div>
        </li>)}
      </ol>
      <FounderPromise />
      <p data-reveal className="lp-road-close">
        <img src="/icons/brand-icon.svg" alt="" width={28} height={28} />
        <span>Você está fazendo parte do começo de uma grande história.</span>
      </p>
    </div>
  </section>
}

const brl = (value: number) => value.toLocaleString('pt-BR', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2 })
const founderPerks = ['Materiais devocionais', 'Novas trilhas', 'Playlists', 'Quiz', 'Estudos por livro', 'Mapa para imprimir', 'Modo áudio completo', 'Novas coleções do Atlas']

/** Founder promise: every premium feature and paid expansion included, renewing at the Founder price. Hidden once the seats are gone. */
function FounderPromise() {
  const offer = useOffer()
  if (offer.fechada) return null
  return <aside data-reveal className="lp-road-founder" aria-labelledby="road-founder-title">
    <div className="lp-road-founder-copy">
      <span className="lp-road-founder-kicker">Exclusivo dos {OFERTA.fundadorLimite} Fundadores</span>
      <h3 id="road-founder-title" className="font-display">Tudo o que vier pela frente, incluso para quem chegou primeiro.</h3>
      <p>Os recursos premium e as expansões que depois serão vendidos à parte entram no seu Acesso Fundador, e você renova pelo mesmo preço de Fundador enquanto mantiver o acesso ativo.</p>
      <ul className="lp-road-founder-perks">{founderPerks.map((perk) => <li key={perk}><CheckIcon size={14} />{perk}</li>)}</ul>
    </div>
    <div className="lp-road-founder-price">
      <span className="lp-road-founder-label">Premium previsto</span>
      <p className="lp-road-founder-was"><s>R$ {brl(OFERTA.precoApos)}/ano</s> <span>ou R$ {brl(OFERTA.premiumMensalPrevisto)}/mês</span></p>
      <span className="lp-road-founder-label">Fundador</span>
      <p className="lp-road-founder-now"><strong className="lp-num">R$ {brl(OFERTA.fundadorPreco)}</strong><span>/ano</span></p>
      <a href="#oferta" className="lp-shine premium-family-cta lp-road-founder-cta" onClick={() => lpEvent('lp_click', { tipo: 'ver_oferta', origem: 'roadmap' })}><span>Garantir minha vaga</span></a>
    </div>
  </aside>
}