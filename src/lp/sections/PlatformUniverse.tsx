import platform from '../../../content/lp-plataforma.json'
import { CheckIcon } from '../../ui/icons'
import { SowerMedal } from '../../ui/SowerMedal'

const featureCards = [
  { eyebrow: 'BIBLIOTECA VIVA', title: 'Leia, marque e conecte os 66 livros.', text: 'Uma leitura limpa com favoritos, marcações, áudio, anotações e uma organização que mostra onde cada livro se encaixa na grande história.', image: '/media/lp/app-licao.webp' },
  { eyebrow: 'ATLAS BÍBLICO', title: 'Pessoas, povos e lugares deixam de ser nomes distantes.', text: 'Explore personagens, genealogias, civilizações, cidades e acontecimentos com imagens, relações e referências bíblicas.', image: '/media/atlas/peoples/egipcios.webp' },
  { eyebrow: 'MAPAS BÍBLICOS', title: 'Entenda onde cada jornada aconteceu.', text: 'Mapas temáticos apresentam Terra Santa, Êxodo, impérios, Evangelhos e viagens de Paulo com contexto geográfico.', image: '/media/atlas/maps/regiao-terra-santa-1600.webp' },
  { eyebrow: 'EXPERIÊNCIA 3D', title: 'Caminhe pelo Templo de Salomão.', text: 'Uma reconstrução interativa ajuda a compreender espaços, proporções e elementos que o texto descreve.', image: '/media/video/d5-templo.poster.webp' },
  { eyebrow: 'JORNADAS GUIADAS', title: 'Da visão geral à vida de Jesus, passo a passo.', text: 'Comece pelo Mapa da Bíblia em 7 Dias e avance por Jesus em Ordem, Bíblia em Ordem, estudos por livro e profecias messiânicas.', image: '/media/img/capa-jesus-em-ordem.webp' },
  { eyebrow: 'ESTUDO E CONSTÂNCIA', title: 'Ferramentas para aprofundar e continuar.', text: 'Termos originais, áudio, trilhas, diário, GuiaVerbo, progresso e símbolos transformam intenção em uma prática diária.', image: '/media/lp/app-diario.webp' }
]

export function PlatformUniverse() {
  return <>
    <section className="lp-platform-intro bg-paper px-5 py-16 text-ink md:py-24" aria-labelledby="platform-title">
      <div className="mx-auto max-w-6xl">
        <p className="text-center text-xs font-bold uppercase tracking-[.18em] text-gold-ink">Uma plataforma. Uma história. Um universo de descobertas.</p>
        <h2 id="platform-title" className="mx-auto mt-4 max-w-4xl text-balance text-center font-display text-4xl leading-tight md:text-6xl">Tudo o que você precisa para compreender a Bíblia como um todo.</h2>
        <p className="mx-auto mt-5 max-w-2xl text-center text-lg leading-relaxed text-ink-2">Não é apenas uma Bíblia digital. É um ecossistema de leitura, exploração, estudo e formação espiritual construído para conectar aquilo que antes parecia fragmentado.</p>
        <ul className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {platform.metricas.map(([value, , label]) => <li key={label} className="rounded-card border border-gold/25 bg-card p-4 shadow-card"><strong className="block font-display text-3xl text-gold-ink">{value}</strong><span className="mt-1 block text-xs leading-snug text-ink-2">{label}</span></li>)}
        </ul>
      </div>
    </section>

    <section className="bg-paper-2 px-5 py-16 text-ink md:py-24">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-5 md:grid-cols-2">
          {featureCards.map((card, index) => <article key={card.title} className={`lp-feature-card relative min-h-[420px] overflow-hidden rounded-[24px] text-paper shadow-card ${index === 0 || index === 3 ? 'md:col-span-2' : ''}`}>
            <img src={card.image} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-[linear-gradient(to_top,rgba(25,25,36,.97)_0%,rgba(25,25,36,.72)_38%,rgba(25,25,36,.08)_78%)]" />
            <div className="absolute inset-x-0 bottom-0 p-6 md:p-8">
              <p className="text-[11px] font-bold tracking-[.18em] text-gold-soft">{card.eyebrow}</p>
              <h3 className="mt-2 max-w-2xl font-display text-3xl leading-tight md:text-4xl">{card.title}</h3>
              <p className="mt-3 max-w-2xl leading-relaxed text-paper/80">{card.text}</p>
            </div>
          </article>)}
        </div>
      </div>
    </section>

    <section className="bg-ink px-5 py-20 text-paper md:py-28" aria-labelledby="resources-title">
      <div className="mx-auto max-w-6xl">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-gold-soft">O que o Semeador recebe</p>
        <h2 id="resources-title" className="mt-3 max-w-3xl text-balance font-display text-4xl leading-tight md:text-5xl">Um ambiente completo para ler, entender, explorar e viver as Escrituras.</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {platform.recursos.map((group, index) => <article key={group.grupo} className="rounded-[22px] border border-white/10 bg-white/[.045] p-5 md:p-7">
            <span className="font-display text-4xl text-gold/45">0{index + 1}</span>
            <h3 className="mt-1 font-display text-2xl text-gold-soft">{group.grupo}</h3>
            <ul className="mt-4 space-y-3">{group.itens.map(item => <li key={item} className="flex gap-3 text-sm leading-relaxed text-paper/80"><span className="mt-0.5 text-gold"><CheckIcon size={16} /></span>{item}</li>)}</ul>
          </article>)}
        </div>
      </div>
    </section>

    <section className="overflow-hidden bg-paper px-5 py-20 text-ink md:py-28">
      <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-[.8fr_1.2fr]">
        <div className="relative mx-auto w-full max-w-[330px]">
          <div className="absolute inset-8 rounded-full bg-gold/25 blur-3xl" />
          <SowerMedal className="relative w-full drop-shadow-[0_28px_32px_rgba(70,38,25,.3)]" label="Medalha Semeador" />
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-gold-ink">Edição de lançamento</p>
          <h2 className="mt-3 text-balance font-display text-4xl leading-tight md:text-5xl">Você não está comprando apenas acesso. Está entrando no começo desta história.</h2>
          <p className="mt-5 text-lg leading-relaxed text-ink-2">Os primeiros 500 Semeadores recebem 12 meses de acesso à plataforma e acompanham a expansão das coleções durante o período, sem cobrança automática.</p>
          <div className="mt-7 grid gap-3 sm:grid-cols-2">{platform.pilares.map(([title, text]) => <div key={title} className="border-l-2 border-gold pl-4"><h3 className="font-display text-xl">{title}</h3><p className="mt-1 text-sm leading-relaxed text-ink-2">{text}</p></div>)}</div>
          <a href="#oferta" className="lp-shine mt-8 grid min-h-[56px] max-w-md place-items-center rounded-btn bg-ember-button px-6 text-center font-bold text-white shadow-card">Quero ser um dos 500 Semeadores</a>
        </div>
      </div>
    </section>
  </>
}
