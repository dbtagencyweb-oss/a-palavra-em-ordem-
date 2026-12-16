export type Placement = { x: number; y: number; width: number; hidden?: boolean }
export type SceneLayer = {
  id: string
  asset: string
  desktop: Placement
  mobile: Placement
  scale: number
  z: number
  opacity: number
  depth: number
  delay: number
  filter?: string
  soften?: number
  cloud?: boolean
  contact?: boolean
}

const place = (x: number, y: number, width: number, hidden = false): Placement => ({ x, y, width, hidden })
type LayerInput = Omit<SceneLayer, 'asset' | 'scale' | 'opacity' | 'z'> & Partial<Pick<SceneLayer, 'asset' | 'opacity' | 'z'>>

export const sceneOptions = {
  particles: true,
  connections: true,
  annotations: true,
  background: 'fundo-desk',
  mobileBackground: null as string | null,
  reference: '/lp/hero/Captura de tela 2026-12-01 030536.png',
}

// Coordinates refer to the visible bounds of the trimmed WebP layers.
// The Photoshop order defines depth; the two Jerusalem filenames describe opposite artworks.
export const sceneLayers: SceneLayer[] = ([
  { id: 'nova-jerusalem', asset: 'hero-jerusalem', desktop: place(76.2, 31.8, 9.5), mobile: place(70, 33, 12), depth: 6, delay: 1.3 },
  { id: 'nuvem-distante', asset: 'hero-nuvens-nova-jerusalem', desktop: place(59, 43, 22), mobile: place(42, 42, 32), depth: 5, delay: .6, opacity: .84, cloud: true },
  { id: 'nuvem-direita', asset: 'hero-nuvens-nova-jerusalem', desktop: place(90, 42, 24), mobile: place(76, 40, 41), depth: 6, delay: .7, opacity: .76, cloud: true },
  { id: 'nuvem-vale', asset: 'hero-nuvens-nova-jerusalem', desktop: place(47, 55, 18), mobile: place(23, 62, 31, true), depth: 8, delay: .8, opacity: .67, cloud: true },
  { id: 'moises', asset: 'hero-moises', desktop: place(74.5, 44.1, 6.6), mobile: place(69, 48, 12), depth: 11, delay: 1, soften: 12 },
  { id: 'sinai', asset: 'hero-sinai', desktop: place(83, 46.5, 17), mobile: place(78, 54, 34), depth: 8, delay: .8, filter: 'brightness(.94) saturate(.91)', soften: 14 },
  { id: 'calvario', asset: 'hero-calvario', desktop: place(68.5, 47.4, 9.3), mobile: place(58, 43.5, 19), depth: 8, delay: 1.2, soften: 14 },
  { id: 'piramides', desktop: place(49.5, 43, 15), mobile: place(27, 56, 28), depth: 10, delay: .8, soften: 12 },
  { id: 'paulo', asset: 'hero-paulo', desktop: place(92, 43, 6.8), mobile: place(89, 54, 10, true), depth: 11, delay: 1, soften: 11 },
  { id: 'livros', asset: 'hero-artefatos', desktop: place(41.5, 49, 6.4), mobile: place(14, 67, 15, true), depth: 4, delay: .25, contact: true, filter: 'brightness(.9)', soften: 8 },
  { id: 'farao', asset: 'hero-farao', desktop: place(45.8, 44, 5.5), mobile: place(20.5, 61, 11), depth: 12, delay: .95, soften: 12 },
  { id: 'babilonia', asset: 'hero-babilonia', desktop: place(89.8, 51.5, 15), mobile: place(84, 63, 25), depth: 9, delay: .9, soften: 15 },
  { id: 'manuscritos', asset: 'hero-manuscritos', desktop: place(45.4, 53.8, 8), mobile: place(22, 65, 19, true), depth: 4, delay: .25, contact: true },
  { id: 'centuriao', asset: 'hero-centuriao', desktop: place(81.9, 48, 6.4), mobile: place(77, 59, 11, true), depth: 13, delay: 1.05, soften: 10 },
  { id: 'jerusalem', asset: 'hero-nova-jerusalem', desktop: place(70.8, 50.2, 13), mobile: place(57, 66, 24), depth: 9, delay: .8, soften: 13 },
  { id: 'nuvem-frontal', asset: 'hero-nuvens-nova-jerusalem', desktop: place(72, 53, 15), mobile: place(57, 61, 27, true), depth: 8, delay: 1, opacity: .62, cloud: true },
  { id: 'roma', asset: 'hero-roma', desktop: place(75.7, 51.6, 12), mobile: place(72, 68, 26), depth: 10, delay: .85, soften: 14 },
  { id: 'cotidiano', asset: 'hero-cotidiano-biblico', desktop: place(73.2, 62.2, 20.5), mobile: place(70, 68, 27), depth: 5, delay: .55, soften: 15, filter: 'brightness(.99)' },
  { id: 'jesus', asset: 'hero-jesus', desktop: place(61.5, 55.6, 21), mobile: place(51.5, 59.4, 34.9), depth: 6, delay: 1.1, soften: 8 },
  { id: 'ester', desktop: place(47.5, 64.7, 13.2), mobile: place(33, 71, 21), depth: 12, delay: 1, soften: 9 },
  { id: 'biblia', asset: 'hero-biblia-aberta2', desktop: place(60.9, 79.3, 43.5), mobile: place(51, 81, 84), depth: 0, delay: .15, contact: true },
  { id: 'pergaminhos', asset: 'hero-pergaminhos', desktop: place(84.5, 78.8, 23), mobile: place(81, 85, 35), depth: 4, delay: .25, contact: true },
  { id: 'lamparina', asset: 'hero-lamparina', desktop: place(52.6, 85, 10.7), mobile: place(53, 91, 21), z: 51, depth: 0, delay: .25, contact: true },
] satisfies LayerInput[]).map((layer, index) => ({ scale: 1, opacity: 1, asset: layer.id, z: index + 1, ...layer }))

export const sceneAsset = (asset: string, small = false) => `/lp/hero/web/${asset}${small ? '-small' : ''}.webp`

