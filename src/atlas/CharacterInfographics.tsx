import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import type { characterConnections, Character, CharacterPlace } from '../content/characters'
import { useAtlasDetails } from './AtlasDataContext'
import { Portrait } from './Portrait'

type Relation = ReturnType<typeof characterConnections>[number]
type OnRead = (reference: string) => void

export const familyRelations = (relations: Relation[]) =>
  relations.filter(({ kind }) => ['Família', 'Casamento', 'Descendência'].includes(kind))

export function ScriptureButton({ reference, onRead, title }: { reference: string; onRead: OnRead; title?: string }) {
  return <button type="button" onClick={() => onRead(reference)} className="atlas-scripture" aria-haspopup="dialog">
    {title && <strong>{title}</strong>}
    <span>{reference}</span><span aria-hidden="true">›</span>
  </button>
}

export function FamilyTree({ character, relations, onCharacter, onRead }: {
  character: Character; relations: Relation[]; onCharacter(id: string): void; onRead: OnRead
}) {
  const [branches, setBranches] = useState<string[]>([])
  const { characterConnections } = useAtlasDetails()
  const groups = [
    { title: 'Ascendentes', accepts: /^(Pai|Mãe|Bisavó)$/ },
    { title: 'Cônjuge', accepts: /^(Marido|Esposa)$/ },
    { title: 'Irmãos', accepts: /^(Irmão|Irmã)$/ },
    { title: 'Descendentes', accepts: /^(Filho|Filha|Bisneto)$/ },
  ]
  return (
    <div className="atlas-tree">
      <div className="atlas-tree-root"><Portrait character={character} sizes="56px" /> <strong>{character.nome}</strong></div>
      {groups.map(({ title, accepts }) => {
        const entries = relations.filter(({ label }) => accepts.test(label))
        if (!entries.length) return null
        return (
          <div key={title} className="atlas-tree-branch">
            <h4>{title}</h4>
            <ul>{entries.map((item) => {
              const descendants = title === 'Descendentes'
                ? familyRelations(characterConnections(item.character.id)).filter(({ label }) => /^(Filho|Filha)$/.test(label)) : []
              const opened = branches.includes(item.character.id)
              return <li key={item.character.id}>
                <RelationButton relation={item} onCharacter={onCharacter} />
                <ScriptureButton reference={item.reference} onRead={onRead} />
                {descendants.length > 0 && <div className="atlas-descendants">
                  <button type="button" className="atlas-action" aria-expanded={opened} onClick={() => {
                    setBranches((current) => opened ? current.filter((id) => id !== item.character.id) : [...current, item.character.id])
                  }}>{opened ? 'Recolher' : 'Ver'} descendentes de {item.character.nome}</button>
                  {opened && <ul>{descendants.map((descendant) => <li key={descendant.character.id}>
                    <RelationButton relation={descendant} onCharacter={onCharacter} />
                    <ScriptureButton reference={descendant.reference} onRead={onRead} />
                  </li>)}</ul>}
                </div>}
              </li>
            })}</ul>
          </div>
        )
      })}
    </div>
  )
}

export function PersonalTimeline({ events, onRead, eventLink }: {
  events: { title: string; place?: string; reference: string }[]; onRead: OnRead
  eventLink?(reference: string): { name: string; open(): void } | undefined
}) {
  const { characterPlace } = useAtlasDetails()
  return <ol className="atlas-timeline">{events.map((event) => {
    const link = eventLink?.(event.reference)
    const place = event.place ? characterPlace(event.place)?.name : undefined
    return <li key={event.reference}>
      <ScriptureButton reference={event.reference} title={event.title} onRead={onRead} />
      {(place || link) && <div className="atlas-timeline-foot">
        {place && <p className="atlas-timeline-place"><PinGlyph />{place}</p>}
        {link && <button type="button" className="atlas-timeline-event" onClick={link.open}>{link.name} <span aria-hidden="true">›</span></button>}
      </div>}
    </li>
  })}</ol>
}

export function TravelRoute({ places, onMap, onPlace, hasPlace }: {
  places: CharacterPlace[]; onMap(place: CharacterPlace): void; onPlace?(id: string): void; hasPlace?(id: string): boolean
}) {
  return <ol className="atlas-travel">{places.map((place, index) => (
    <li key={place.name}>
      <span className="atlas-travel-step" aria-hidden="true">{index + 1}</span>
      {place.id && hasPlace?.(place.id)
        ? <button type="button" className="atlas-travel-name" onClick={() => onPlace?.(place.id!)} aria-label={`Explorar ${place.name}`}>{place.name} <span aria-hidden="true">›</span></button>
        : <strong className="atlas-travel-name">{place.name}</strong>}
      {place.territory && <button type="button" className="atlas-travel-map" onClick={() => onMap(place)} aria-label={`Ver ${place.name} no mapa`}><PinGlyph />Ver no mapa</button>}
      {place.note && <p>{place.note}</p>}
    </li>
  ))}</ol>
}

function PinGlyph() {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0c0 5.2-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" />
  </svg>
}

function RelationButton({ relation, onCharacter }: { relation: Relation; onCharacter(id: string): void }) {
  return <button type="button" className="atlas-relation-person" onClick={() => onCharacter(relation.character.id)}>
    <Portrait character={relation.character} sizes="42px" />
    <span><strong>{relation.character.nome}</strong><small>{relation.label}</small></span>
  </button>
}

export function RelationshipNetwork({ character, relations, onCharacter, onRead }: {
  character: Character; relations: Relation[]; onCharacter(id: string): void; onRead: OnRead
}) {
  const [expanded, setExpanded] = useState(false)
  const reduced = useReducedMotion()
  const visible = expanded ? relations : relations.slice(0, 4)
  const nodes = relations.slice(0, 6)
  // Nodes sit on an ellipse around the centre: one goes right, two face each other, more start at the top.
  const start = nodes.length <= 2 ? 0 : -90
  const spots = nodes.map((_, i) => {
    const angle = ((start + (i * 360) / nodes.length) * Math.PI) / 180
    return { x: 50 + 35 * Math.cos(angle), y: 50 + 33 * Math.sin(angle) }
  })
  return (
    <>
      <div className="atlas-constellation" data-nodes={nodes.length} role="group" aria-label={`Rede de ${character.nome}`}>
        <svg className="atlas-constellation-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <ellipse cx="50" cy="50" rx="35" ry="33" className="atlas-constellation-orbit" />
          {spots.map(({ x, y }, i) => {
            // A gentle bend: the control point is pushed sideways from the straight line.
            const mx = (50 + x) / 2 + (y - 50) * 0.18
            const my = (50 + y) / 2 - (x - 50) * 0.18
            return <motion.path key={nodes[i].character.id} d={`M50 50 Q${mx} ${my} ${x} ${y}`}
              initial={reduced ? false : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.55, delay: 0.15 + i * 0.08, ease: 'easeOut' }} />
          })}
        </svg>
        <motion.div className="atlas-constellation-root" initial={reduced ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
          <span className="atlas-constellation-glow" aria-hidden="true" />
          <span className="kit-shape-ring"><Portrait character={character} sizes="96px" /></span>
          <strong>{character.nome}</strong>
        </motion.div>
        {nodes.map((item, i) => (
          <motion.button type="button" className="atlas-constellation-node" key={item.character.id} onClick={() => onCharacter(item.character.id)}
            style={{ left: `${spots[i].x}%`, top: `${spots[i].y}%` }}
            initial={reduced ? false : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 17, delay: 0.35 + i * 0.08 }}
            whileTap={reduced ? undefined : { scale: 0.93 }}>
            <span className="kit-shape-ring"><Portrait character={item.character} sizes="58px" /></span>
            <span className="atlas-constellation-label"><strong>{item.character.nome}</strong><small>{item.label}</small></span>
          </motion.button>
        ))}
      </div>
      <ul className="atlas-relation-list" aria-label="Relações e referências">
        {visible.map((item) => <li key={item.character.id}>
          <RelationButton relation={item} onCharacter={onCharacter} />
          <ScriptureButton reference={item.reference} onRead={onRead} />
        </li>)}
      </ul>
      {relations.length > 4 && <button type="button" className="atlas-action" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Mostrar menos conexões' : `Ver todas as ${relations.length} conexões`}
      </button>}
    </>
  )
}
