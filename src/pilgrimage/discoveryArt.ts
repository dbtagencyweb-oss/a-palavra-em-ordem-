import portraits from '../../content/personagens-retratos.json'
import type { Discovery } from './exploration'
import { maps } from './territories'

const sceneThumbnails: Record<string, string> = {
  'caminho-de-emaus': '/media/img/d1-emaus-540.webp',
  'emaus-nacoes': '/media/img/d1-emaus-540.webp',
  'babel-linguas': '/media/peregrinacao/babilonia-128.webp',
  cananeus: '/media/atlas/peoples/cananeus-thumb.webp',
  'israelitas-e-egipcios': '/media/atlas/events/travessia-do-mar-thumb.webp',
  'juda-e-babilonia': '/media/atlas/events/exilio-babilonico-thumb.webp',
  'galileia-regioes': '/media/atlas/places/galileia-thumb.webp',
  'visao-da-nova-jerusalem': '/media/peregrinacao/nova-jerusalem-128.webp',
  'nacoes-na-visao': '/media/peregrinacao/nova-jerusalem-128.webp',
}

const portraitSizes: Record<string, number[]> = portraits

export function discoveryThumbnail(spot: Discovery) {
  const scene = sceneThumbnails[spot.id]
    ?? (spot.scene ? maps[spot.scene]?.preview.path : undefined)
    ?? (spot.locality ? maps[spot.locality.asset]?.preview.path : undefined)
  if (scene) return scene
  const character = spot.characters?.find((id) => portraitSizes[id]?.length)
  return character ? `/media/personagens/${character}-${portraitSizes[character][0]}.webp` : undefined
}
