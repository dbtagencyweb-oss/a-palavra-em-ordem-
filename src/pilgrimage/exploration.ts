import type { Point, Territory } from './territories'

export const layers = {
  acontecimentos: 'Acontecimentos',
  personagens: 'Personagens',
  povos: 'Povos',
} as const
export type Layer = keyof typeof layers

type Entry = Omit<Territory['hotspots'][number], 'point' | 'worldPoint'> & {
  point: number[]
  characters?: string[]
  study?: string
}

export type Discovery = Omit<Entry, 'point'> & { point: Point }
export type ExplorationData = Record<string, Partial<Record<Layer, Entry[]>>>
export const loadExplorationLocally = async (): Promise<ExplorationData> => import.meta.env.DEV
  ? (await import('../../content/mapa-exploracao.json')).default : {}

export function exploration(region: Territory, layer: Layer, data?: ExplorationData | null): Discovery[] {
  const entries = data?.[region.id]?.[layer] ?? []
  return [
    ...(layer === 'acontecimentos' ? region.hotspots : []),
    ...entries.map(({ point: [x, y], ...entry }): Discovery => ({ ...entry, point: [x, y] })),
  ]
}
