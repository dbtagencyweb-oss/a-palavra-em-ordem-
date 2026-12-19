// The tools section's hologram: a lamp-light projector throws a translucent panel into the air.
// The panel is keyed by the tool, so every change replays the entrance: the glyph draws itself
// stroke by stroke (pathLength 1 + CSS dash), then the title and the three chips light up in turn.
// Pure CSS motion; with reduced motion everything is shown still (see lp-v3.css).
import type { ReactNode } from 'react'

// Brand shapes from the logo (logo-base1.svg: the shield; logo-base2.svg: the open book).
const SHIELD = 'M0.78 4.19c0.26,-2.07 0.8,-2.95 2.76,-3.34 5.65,-1.13 20.37,-1.13 26.02,0 1.96,0.39 2.5,1.27 2.76,3.34 0.52,3.97 0.78,6.46 0.78,11.27 0,0.56 -0.12,1.05 -0.39,1.54 -3.35,6.02 -14.03,5.61 -15.93,12.2 -0.03,0.09 -0.07,0.34 -0.19,0.34 -0.11,0 -0.15,-0.26 -0.18,-0.34 -2.3,-6.46 -11.22,-6.4 -15.7,-11.74 -0.47,-0.57 -0.71,-1.24 -0.71,-2.01 0,-4.8 0.26,-7.29 0.78,-11.26z'
const BOOK = 'M32.68 0.38c-0.13,2.11 -0.32,4.12 -0.55,5.96 -0.27,2.07 -0.81,2.95 -2.77,3.34 -5.66,1.14 -20.39,1.14 -26.04,0 -1.97,-0.39 -2.5,-1.27 -2.77,-3.34 -0.24,-1.84 -0.42,-3.85 -0.55,-5.96 -0.01,-0.13 0.05,-0.25 0.15,-0.32 0.1,-0.07 0.22,-0.08 0.33,-0.02 4.97,2.72 14.38,1.07 15.57,8.22 0.08,0.6 0.5,0.62 0.59,0.01 1.19,-7.15 10.58,-5.51 15.55,-8.23 0.11,-0.06 0.23,-0.05 0.34,0.02 0.1,0.07 0.15,0.19 0.15,0.32z'

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', pathLength: 1 } as const

export const hologramTools: { name: string; chips: [string, string, string]; glyph: ReactNode }[] = [
  {
    name: 'Leitura e marcações',
    chips: ['Destaques coloridos', 'Anotações no versículo', 'Marcadores salvos'],
    glyph: <><path d="M10 12h28v34H10z" {...line} /><path d="M16 20h16M16 26h16M16 32h10" {...line} /><path d="M30 8v14l4-3 4 3V8" {...line} /></>,
  },
  {
    name: 'Hebraico e Strong',
    chips: ['Palavra no original', 'Número Strong', 'Sentido e usos'],
    glyph: <><path d="M13 13l22 24M33 13c-1 7-5 10-11 11M15 37c1-6 4-9 9-10" {...line} /><path d="M8 44h32" {...line} /></>,
  },
  {
    name: 'Bíblia narrada',
    chips: ['Capítulos narrados', 'Velocidade ajustável', 'Ouça enquanto lê'],
    glyph: <><path d="M10 19v10h7l9 8V11l-9 8z" {...line} /><path d="M31 18c2.4 3.4 2.4 8.6 0 12M35.5 14c4.6 5.6 4.6 14.4 0 20" {...line} /></>,
  },
  {
    name: 'Trilhas sonoras',
    chips: ['Trilha de leitura', 'Ambientação por época', 'Reprodução contínua'],
    glyph: <><path d="M18 34V12l20-4v22" {...line} /><circle cx="13.5" cy="34" r="4.5" {...line} /><circle cx="33.5" cy="30" r="4.5" {...line} /><path d="M18 18l20-4" {...line} /></>,
  },
  {
    name: 'Diário espiritual',
    chips: ['Novo registro', 'Destaques da semana', 'Seu progresso'],
    glyph: <><path d="M12 8h20a4 4 0 0 1 4 4v28H16a4 4 0 0 1-4-4z" {...line} /><path d="M12 36a4 4 0 0 1 4-4h20" {...line} /><path d="M19 16h10M19 22h7" {...line} /></>,
  },
  {
    name: 'GuiaVerbo',
    chips: ['Por onde começo?', 'Atalhos para a leitura', 'Ordem de leitura'],
    glyph: <><path d="M8 12h32v20H22l-8 7v-7H8z" {...line} /><path d="M15 20h18M15 26h11" {...line} /></>,
  },
  {
    name: 'Planos e progresso',
    chips: ['Ordem de leitura', 'Progresso por livro', 'Lâmpada e sequência'],
    glyph: <><path d="M8 40h32" {...line} /><path d="M12 40V30h6v10M21 40V22h6v18M30 40V13h6v27" {...line} /><path d="M11 22l8-7 7 4 10-10" {...line} /></>,
  },
  {
    name: 'Coleção de símbolos',
    chips: ['Um símbolo por lição', 'Coleção no perfil', 'Conquistas da jornada'],
    glyph: <><path d="M24 7l4.5 11.5L40 20l-9 7.5L34 40l-10-6.5L14 40l3-12.5L8 20l11.5-1.5z" {...line} /><circle cx="24" cy="24" r="4" {...line} /></>,
  },
  {
    name: 'Devocionais e estudos',
    chips: ['Estudos por livro', 'Profecias messiânicas', 'Reflexão e oração'],
    glyph: <><path d="M24 16c-4-4-9-5-16-5v26c7 0 12 1 16 5 4-4 9-5 16-5V11c-7 0-12 1-16 5z" {...line} /><path d="M24 16v26" {...line} /></>,
  },
  {
    name: 'Célula e igreja',
    chips: ['Convite por link', 'Lâmpada coletiva', 'Minha igreja'],
    glyph: <><path d="M24 5v10M20 9h8" {...line} /><path d="M12 42V25l12-10 12 10v17z" {...line} /><path d="M20 42v-9a4 4 0 0 1 8 0v9M6 42h36" {...line} /></>,
  },
]

export function ToolHologram({ index }: { index: number }) {
  const tool = hologramTools[index]
  return (
    <div className="holo-stage">
      <div className="holo-halo" aria-hidden="true" />
      <div className="holo-dust" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--d': i } as React.CSSProperties} />)}</div>
      <div key={index} className="holo-panel">
        {/* The brand shield: a masked glass fill (with scan lines) under a glowing copper outline. */}
        <span className="holo-glass" aria-hidden="true"><span className="holo-scan" /></span>
        <svg className="holo-outline" viewBox="0 0 33.1 29.54" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            {/* Light rising from the book: bright at the tip, fading towards the top. */}
            <linearGradient id="holo-rise" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0" stopColor="#fff2e0" />
              <stop offset=".42" stopColor="#ffbe8f" stopOpacity=".6" />
              <stop offset=".85" stopColor="#ffbe8f" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="holo-fill" cx=".5" cy="1" r="1" fx=".5" fy="1">
              <stop offset="0" stopColor="#ffe6c8" stopOpacity=".9" />
              <stop offset=".45" stopColor="#ffb98a" stopOpacity=".35" />
              <stop offset="1" stopColor="#ffb98a" stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* Soft filled waves in the shield's own shape grow out of the tip, one after another. */}
          {[0, 1, 2].map((wave) => <g key={wave} className="holo-wave" style={{ '--w': wave } as React.CSSProperties}><path d={SHIELD} fill="url(#holo-fill)" /></g>)}
          <path className="holo-edge" d={SHIELD} vectorEffect="non-scaling-stroke" />
          <path className="holo-edge-lit" d={SHIELD} stroke="url(#holo-rise)" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="holo-kicker">Ferramenta {String(index + 1).padStart(2, '0')} / {String(hologramTools.length).padStart(2, '0')}</span>
        <svg className="holo-glyph" viewBox="0 0 48 48" aria-hidden="true">{tool.glyph}</svg>
        <strong>{tool.name}</strong>
        <ul>{tool.chips.map((chip, i) => <li key={chip} style={{ '--c': i } as React.CSSProperties}>{chip}</li>)}</ul>
      </div>
      {/* The open book of the logo projects the shield. */}
      <svg className="holo-book" viewBox="0 0 32.68 10.53" aria-hidden="true"><defs><linearGradient id="holo-book-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6c7a4" /><stop offset=".55" stopColor="#c27f5c" /><stop offset="1" stopColor="#7d4631" /></linearGradient></defs><path d={BOOK} fill="url(#holo-book-fill)" /></svg>
    </div>
  )
}
