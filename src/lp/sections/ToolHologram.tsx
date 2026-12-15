// The tools section's hologram: a lamp-light projector throws a translucent panel into the air.
// The panel is keyed by the tool, so every change replays the entrance: the glyph draws itself
// stroke by stroke (pathLength 1 + CSS dash), then the title and the three chips light up in turn.
// Pure CSS motion; with reduced motion everything is shown still (see lp-v3.css).
import type { ReactNode } from 'react'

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
]

export function ToolHologram({ index }: { index: number }) {
  const tool = hologramTools[index]
  return (
    <div className="holo-stage">
      <div className="holo-halo" aria-hidden="true" />
      <div className="holo-beam" aria-hidden="true" />
      <div className="holo-dust" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--d': i } as React.CSSProperties} />)}</div>
      <div key={index} className="holo-panel">
        <span className="holo-scan" aria-hidden="true" />
        <span className="holo-corner" aria-hidden="true" />
        <span className="holo-kicker">Ferramenta {String(index + 1).padStart(2, '0')} / {String(hologramTools.length).padStart(2, '0')}</span>
        <svg className="holo-glyph" viewBox="0 0 48 48" aria-hidden="true">{tool.glyph}</svg>
        <strong>{tool.name}</strong>
        <ul>{tool.chips.map((chip, i) => <li key={chip} style={{ '--c': i } as React.CSSProperties}>{chip}</li>)}</ul>
      </div>
      <div className="holo-ring" aria-hidden="true"><i /><i /><i /></div>
      <div className="holo-base" aria-hidden="true"><span /></div>
    </div>
  )
}
