import data from '../../content/museu.json'

export type MuseumCollectionId = 'construcoes' | 'objetos' | 'cenarios'

export interface MuseumHotspot {
  id: string
  titulo: string
  texto: string
  referencia?: string
  /** Point inside the model's bounding box, as fractions (x, y, z) from its minimum corner. */
  posicao: [number, number, number]
  /** Camera distance when visiting the point, as a fraction of the model's radius. */
  distancia?: number
  /** Direction (x, y, z) from the point to the camera; defaults to the front, from above. */
  vista?: [number, number, number]
}

export interface MuseumPiece {
  id: string
  colecao: MuseumCollectionId
  nome: string
  referencia: string
  resumo?: string
  imagem: string
  poster?: string
  /** Model id: the file is <models base>/<modelo>.glb (see modelsBase). */
  modelo?: string
  status: 'disponivel' | 'em-breve'
  nota?: string
  pontos?: MuseumHotspot[]
}

export interface MuseumCollection { id: MuseumCollectionId; nome: string; descricao: string }

export const museum = data as {
  titulo: string
  subtitulo: string
  colecoes: MuseumCollection[]
  pecas: MuseumPiece[]
}

/** Where the 3D models live: the dev server locally, VITE_MUSEUM_MODELS_URL in production (rooms stay closed without it). */
const modelsBase = import.meta.env.DEV ? '/__immersive' : ((import.meta.env.VITE_MUSEUM_MODELS_URL as string | undefined) ?? '').replace(/\/$/, '')
export const modelsAvailable = modelsBase !== ''

export const isOpen = (piece: MuseumPiece) => piece.status === 'disponivel' && Boolean(piece.modelo) && modelsAvailable

export const modelUrl = (piece: MuseumPiece) => `${modelsBase}/${piece.modelo}.glb`

export const piecesOf = (collection: MuseumCollectionId) => museum.pecas.filter((piece) => piece.colecao === collection)

export const getPiece = (id: string) => museum.pecas.find((piece) => piece.id === id)
