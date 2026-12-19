import data from '../../content/glossario.json'
import { plainText, singular } from './bibleSearch'

export interface Term {
  id: string
  nome: string
  outrosNomes: string[]
  /** What to look up in the Bible text, when it differs from the name. */
  busca?: string
  tipo: string
  resumo: string
  texto: string
  referencias: string[]
  relacionados: string[]
  status: 'rascunho' | 'em_revisao' | 'publicado'
}

export const glossary = data.termos as Term[]
/** Unreviewed terms show up in development only. */
const visible = glossary.filter(({ status }) => import.meta.env.DEV || status === 'publicado')

export const nameKey = (value: string) => plainText(value).replace(/["“”]/g, '').trim().split(/\s+/).map(singular).join(' ')
const byName = new Map(visible.flatMap((term) => [term.nome, ...term.outrosNomes].map((name) => [nameKey(name), term] as const)))
const byId = new Map(visible.map((term) => [term.id, term]))

export const findTerm = (query: string) => byName.get(nameKey(query))
export const termById = (id: string) => byId.get(id)
