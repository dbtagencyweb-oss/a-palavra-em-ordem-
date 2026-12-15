import { parsePassage, type PassageChapter } from './readingLink'

export const atlasMaps = [
  {
    id: 'relevo-terra-santa', number: 1, title: 'Geografia da Terra Santa', color: '#266951',
    references: ['Deuteronômio 11:10–12'],
    places: ['canaa', 'galileia', 'samaria', 'jerusalem', 'jerico', 'moabe'],
  },
  {
    id: 'exodo', number: 2, title: 'Do Egito a Canaã', color: '#9c5a21',
    references: ['Êxodo 12–20', 'Números 20–22', 'Josué 2–6'],
    places: ['egito', 'sinai', 'moabe', 'jerico', 'canaa'],
  },
  {
    id: 'tribos', number: 3, title: 'Terras das tribos', color: '#76529a',
    references: ['Josué 13–19'],
    places: ['canaa', 'berseba', 'hebron', 'jerusalem', 'jerico', 'betel', 'siquem', 'galileia'],
  },
  {
    id: 'davi-e-salomao', number: 4, title: 'Reinos de Davi e Salomão', color: '#a04650',
    references: ['2 Samuel 5:1–12', '1 Reis 4:20–25', '1 Reis 8'],
    places: ['hebron', 'jerusalem', 'berseba', 'galileia', 'damasco'],
  },
  {
    id: 'assiria', number: 5, title: 'Mundo assírio', color: '#276e8d',
    references: ['2 Reis 17:1–6', '2 Reis 19:32–37', 'Jonas 3'],
    places: ['ninive', 'hara', 'damasco', 'samaria', 'jerusalem'],
  },
  {
    id: 'babilonia-e-egito', number: 6, title: 'Babilônia, Egito e Judá', color: '#885476',
    references: ['2 Reis 24–25', 'Jeremias 43'],
    places: ['egito', 'jerusalem', 'babilonia', 'ur'],
  },
  {
    id: 'persia', number: 7, title: 'Mundo persa', color: '#68761f',
    references: ['Esdras 1', 'Ester 1', 'Neemias 1–2'],
    places: ['susa', 'babilonia', 'ninive', 'jerusalem'],
  },
  {
    id: 'roma', number: 8, title: 'Mediterrâneo romano', color: '#a14330',
    references: ['Lucas 2:1–7', 'Atos 28:11–16'],
    places: ['roma', 'atenas', 'corinto', 'efeso', 'antioquia', 'jerusalem', 'chipre', 'egito'],
  },
  {
    id: 'mundo-antigo', number: 9, title: 'Do Eufrates ao Mediterrâneo', color: '#456b3d',
    references: ['Gênesis 10–12'],
    places: ['ur', 'hara', 'canaa', 'babilonia', 'egito', 'ninive'],
  },
  {
    id: 'canaa', number: 10, title: 'Canaã e os patriarcas', color: '#876412',
    references: ['Gênesis 12:4–9', 'Gênesis 13', 'Gênesis 23', 'Gênesis 28:10–22'],
    places: ['canaa', 'siquem', 'betel', 'hebron', 'berseba', 'jerusalem'],
  },
  {
    id: 'evangelhos', number: 11, title: 'Lugares dos Evangelhos', color: '#207684',
    references: ['Mateus 2–4', 'Marcos 1–2', 'Lucas 1–4', 'Lucas 18–24', 'João 2–4', 'João 11–12'],
    places: ['belem', 'nazare', 'galileia', 'cafarnaum', 'cana', 'samaria', 'jerico', 'jerusalem', 'betania', 'emaus'],
  },
  {
    id: 'jerusalem', number: 12, title: 'Jerusalém nos Evangelhos', color: '#864446',
    references: ['Mateus 21:1–17', 'Marcos 11:1–11', 'João 18–20'],
    places: ['jerusalem', 'belem', 'betania'],
  },
  {
    id: 'paulo', number: 13, title: 'Viagens de Paulo', color: '#3d5fa9',
    references: ['Atos 9:1–25', 'Atos 11:19–30', 'Atos 13–21', 'Atos 27–28'],
    places: ['damasco', 'antioquia', 'chipre', 'efeso', 'filipos', 'atenas', 'corinto', 'roma'],
  },
  {
    id: 'relevo-jordao', number: 14, title: 'Vale do Jordão e relevo', color: '#427a59',
    references: ['Josué 3:14–17', 'Marcos 1:4–11'],
    places: ['galileia', 'cafarnaum', 'jerico', 'jerusalem', 'moabe'],
  },
] as const

export type AtlasMapId = (typeof atlasMaps)[number]['id']

const ranges = atlasMaps.map((map) => ({
  map,
  ranges: map.references.flatMap((reference) => parsePassage(reference) ?? []),
}))

export function mapsForPassages(passages: readonly PassageChapter[]) {
  return ranges.filter(({ ranges }) => ranges.some((range) => passages.some((passage) =>
    passage.book.id === range.book.id && passage.chapter === range.chapter &&
    (passage.firstVerse ?? 1) <= (range.lastVerse ?? Infinity) &&
    (range.firstVerse ?? 1) <= (passage.lastVerse ?? Infinity)
  ))).map(({ map }) => map)
}
