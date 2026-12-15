import { useRef, useState } from 'react'
import { CheckIcon, NavStudies, StarIcon } from '../../ui/icons'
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

export function Roadmap() {
  const root = useRef<HTMLElement>(null)
  useReveal(root)
  return <section id="expansoes" ref={root} className="bg-paper px-5 pb-8 pt-16 text-ink md:pb-12 md:pt-20" aria-labelledby="expansoes-title">
    <div className="mx-auto max-w-6xl">
      <h2 id="expansoes-title" className="text-balance font-display text-4xl leading-tight md:text-5xl">Uma jornada que continua crescendo.</h2>
      <div className="mt-7 grid gap-4 md:grid-cols-3">
        <article data-reveal className="lp-pillar lp-roadmap-card rounded-card p-5">
          <span aria-hidden="true" className="lp-pillar-icon"><CheckIcon size={22} /></span>
          <h3 className="mt-3 text-balance font-display text-2xl">Disponível no catálogo atual</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-2">Mapa da Bíblia em 7 Dias, Biblioteca, Atlas de personagens e a etapa inicial de Jesus em Ordem. Bíblia em texto e capítulos já narrados.</p>
        </article>
        <article data-reveal className="lp-pillar lp-roadmap-card rounded-card p-5">
          <span aria-hidden="true" className="lp-pillar-icon"><NavStudies /></span>
          <h3 className="mt-3 text-balance font-display text-2xl">Expansão das bibliotecas</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-2">Novos personagens e coleções de povos, cidades e acontecimentos, conforme as fichas sejam publicadas.</p>
        </article>
        <article data-reveal className="lp-pillar lp-roadmap-card rounded-card p-5">
          <span aria-hidden="true" className="lp-pillar-icon"><StarIcon /></span>
          <h3 className="mt-3 text-balance font-display text-2xl">Horizonte de expansão</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-2">Reinos, arqueologia, artefatos, cultura, costumes, rotas, milagres, parábolas e Igreja e Comunidade.</p>
        </article>
      </div>
      <p className="mt-7 border-l-2 border-gold/60 pl-4 text-balance font-serif text-xl italic">Você está fazendo parte do começo de uma grande história.</p>
    </div>
  </section>
}
