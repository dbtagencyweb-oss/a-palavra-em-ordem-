import { useRef, type CSSProperties, type ReactNode } from 'react'
import { IconRun, useIconReplay } from '../ui/AnimatedIcons'

/** One aged tone per kind of section, so a section keeps its colour on every profile. */
const tones = {
  copper: ['#b47f66', '#93604c'],
  ochre: ['#b8924a', '#94712f'],
  plum: ['#86587c', '#68405f'],
  teal: ['#4f8580', '#3a6762'],
  olive: ['#6f7d45', '#535f31'],
  sky: ['#6f9fc8', '#4f7ea8'],
  bordeaux: ['#8a4446', '#6a2f33'],
  midnight: ['#465275', '#2c3552'],
  sand: ['#a08a6e', '#7d6a52'],
} as const
type Tone = keyof typeof tones

const byTitle: [RegExp, Tone][] = [
  [/vis[aã]o geral/i, 'copper'],
  [/contexto/i, 'ochre'],
  [/linha do tempo|cronolog/i, 'plum'],
  [/trajet|lugar|mapa/i, 'teal'],
  [/genealog|fam[ií]lia/i, 'olive'],
  [/conex|relacionad/i, 'sky'],
  [/escritura|refer[eê]ncia|livros/i, 'bordeaux'],
  [/jornada/i, 'midnight'],
  [/fontes|observa/i, 'sand'],
]
const cycle = Object.keys(tones) as Tone[]

function toneOf(title: ReactNode): Tone {
  const text = typeof title === 'string' ? title : ''
  const match = byTitle.find(([pattern]) => pattern.test(text))
  if (match) return match[1]
  // Other sections (collections, custom texts) still get a stable tone of their own.
  let hash = 0
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return cycle[hash % cycle.length]
}

/**
 * A profile section whose heading carries a brand-shaped icon tile. The icon plays when the heading
 * scrolls in (the heading, not the section: a section taller than the screen would never be 60% visible).
 */
export function ProfileSection({ title, icon, children }: { title: ReactNode; icon: ReactNode; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const { run, replay } = useIconReplay(heading)
  const [light, deep] = tones[toneOf(title)]
  return (
    <section className="atlas-profile-section" onPointerEnter={replay}>
      <h2 ref={heading} className="atlas-section-title">
        <span className="atlas-section-icon kit-shape" aria-hidden="true"
          style={{ '--section-tone': light, '--section-tone-deep': deep } as CSSProperties}>
          <IconRun run={run}>{icon}</IconRun>
        </span>
        <span>{title}</span>
      </h2>
      {children}
    </section>
  )
}
