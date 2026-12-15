import { useState } from 'react'
import portraits from '../../content/personagens-retratos.json'
import type { Character } from '../content/characters'
import './portrait.css'

const available: Record<string, number[]> = portraits
const failed = new Set<string>()
// Project rule 5: Jesus's face never appears. His portrait stays the symbolic tile until an approved
// image that respects the rule (from behind, hands, silhouette, distance) replaces the current one.
const symbolOnly = new Set(['jesus'])

export function Portrait({ character, sizes, className = '', priority = false, descriptive = false, variant = 'default' }: {
  character: Pick<Character, 'id' | 'nome'>
  sizes: string
  className?: string
  priority?: boolean
  descriptive?: boolean
  variant?: 'default' | 'profile'
}) {
  const [error, setError] = useState<string>()
  const preferred = variant === 'profile' ? `${character.id}-perfil` : character.id
  const id = symbolOnly.has(character.id) ? undefined
    : [preferred, character.id].find((key) => available[key]?.length && !failed.has(key) && error !== key)
  const asset = (id: string, width: number) => `/media/personagens/${id}-${width}.webp`

  return (
    <span className={`atlas-portrait ${className}`} data-portrait={id ? 'image' : 'initial'}
      data-tint={id ? undefined : Array.from(character.id).reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) % 6, 0)}>
      <span aria-hidden="true">{character.nome[0]}</span>
      {id ? (
        <img
          src={asset(id, available[id][0])}
          srcSet={available[id].map((width) => `${asset(id, width)} ${width}w`).join(', ')}
          sizes={sizes}
          width={500}
          height={500}
          alt={descriptive ? `Retrato ilustrativo de ${character.nome}` : ''}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => {
            failed.add(id)
            setError(id)
          }}
        />
      ) : descriptive ? <span className="sr-only">Retrato indisponível</span> : null}
    </span>
  )
}
