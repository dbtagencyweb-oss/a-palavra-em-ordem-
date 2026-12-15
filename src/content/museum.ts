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
  /** Model id: served from /__immersive/<modelo>.glb while the models stay local. */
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

/** 3D models are served by the dev server only until they get a public home. */
export const modelsAvailable = import.meta.env.DEV

export const isOpen = (piece: MuseumPiece) => piece.status === 'disponivel' && Boolean(piece.modelo) && modelsAvailable

export const modelUrl = (piece: MuseumPiece) => `/__immersive/${piece.modelo}.glb`

export const piecesOf = (collection: MuseumCollectionId) => museum.pecas.filter((piece) => piece.colecao === collection)

export const getPiece = (id: string) => museum.pecas.find((piece) => piece.id === id)
