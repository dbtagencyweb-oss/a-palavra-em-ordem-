import media from '../../content/atlas/mapas-media.json'
import type { Area, MapAsset, Point } from '../pilgrimage/territories'
import type { AtlasMapId } from './atlasMaps'

type ArtId = keyof typeof media
export const mapArt: Record<ArtId, MapAsset> = media

export const templeMapLandmark = {
  id: 'templo-de-salomao',
  name: 'Templo de Salomão',
  poster: '/media/video/d5-templo.poster.webp',
  region: 'davi-e-salomao',
  overviewPoint: [.711, .667],
  regionPoint: [.617, .679],
} as const

type Placements = Readonly<Record<string, Point>>
type Route = { title: string; reference: string; stops: string[] }
type Scene = {
  art: ArtId
  bounds: Area
  points: Placements
  routes?: Route[]
}

const terraSanta = {
  canaa: [.54, .51], galileia: [.52, .24], samaria: [.55, .43],
  jerusalem: [.64, .61], jerico: [.71, .58], moabe: [.83, .72],
  berseba: [.53, .77], hebron: [.58, .69], betel: [.61, .53], siquem: [.57, .38],
} as const

// Coordenadas normalizadas em cada ilustração. Os recortes representam áreas de interesse no panorama.
export const overviewPoints: Placements = {
  roma: [.14, .18], galileia: [.665, .61], jerusalem: [.666, .666], canaa: [.64, .642],
  egito: [.608, .755], babilonia: [.871, .681], sinai: [.654, .838], moabe: [.698, .701],
  jerico: [.681, .656], belem: [.66, .679], nazare: [.651, .614], cafarnaum: [.678, .605],
  cana: [.653, .599], samaria: [.656, .634], betania: [.686, .676], emaus: [.645, .662],
  damasco: [.705, .568], antioquia: [.713, .473], chipre: [.624, .51], efeso: [.464, .352],
  filipos: [.425, .232], atenas: [.395, .36], corinto: [.367, .385], hara: [.789, .462],
  ur: [.913, .738], hebron: [.659, .698], berseba: [.642, .723], ninive: [.866, .489],
  susa: [.944, .648], siquem: [.67, .632], betel: [.676, .646],
}

const levant = {
  canaa: [.49, .59], siquem: [.54, .56], betel: [.56, .62], hebron: [.57, .745],
  berseba: [.535, .81], jerusalem: [.575, .688], galileia: [.55, .435], damasco: [.641, .374],
} as const

export const atlasScenes: Record<AtlasMapId, Scene> = {
  'relevo-terra-santa': { art: 'regiao-terra-santa', bounds: [.62, .54, .71, .76], points: terraSanta },
  exodo: {
    art: 'regiao-exodo', bounds: [.535, .61, .73, .9],
    points: { egito: [.235, .276], sinai: [.48, .76], moabe: [.76, .35], jerico: [.725, .247], canaa: [.68, .168] },
    routes: [
      { title: 'Saída do Egito e chegada ao Sinai', reference: 'Êxodo 12:31–42; Êxodo 19:1–8', stops: ['egito', 'sinai'] },
      { title: 'De Moabe à entrada em Canaã', reference: 'Números 22:1; Josué 3:14–17; Josué 6:1–7', stops: ['moabe', 'jerico'] },
    ],
  },
  tribos: { art: 'regiao-terra-santa', bounds: [.633, .57, .7, .73], points: terraSanta },
  'davi-e-salomao': {
    art: 'regiao-levante', bounds: [.62, .51, .735, .745], points: levant,
    routes: [{ title: 'De Hebrom a Jerusalém', reference: '2 Samuel 5:1–10', stops: ['hebron', 'jerusalem'] }],
  },
  assiria: {
    art: 'regiao-assiria', bounds: [.622, .365, .928, .695],
    points: { ninive: [.749, .385], hara: [.588, .36], damasco: [.426, .535], samaria: [.401, .63], jerusalem: [.405, .69] },
  },
  'babilonia-e-egito': {
    art: 'regiao-babilonia', bounds: [.52, .44, .94, .83],
    points: { egito: [.112, .833], jerusalem: [.281, .685], babilonia: [.823, .63], ur: [.889, .755] },
    routes: [{ title: 'De Jerusalém ao exílio babilônico', reference: '2 Reis 25:8–21', stops: ['jerusalem', 'babilonia'] }],
  },
  persia: {
    art: 'regiao-mesopotamia', bounds: [.616, .39, .966, .835],
    points: { susa: [.75, .48], babilonia: [.49, .56], ninive: [.41, .24] },
  },
  roma: {
    art: 'regiao-romana', bounds: [.117, .126, .75, .805],
    points: { roma: [.15, .25], atenas: [.396, .445], corinto: [.368, .462], efeso: [.5, .47], antioquia: [.76, .52],
      jerusalem: [.725, .74], chipre: [.693, .575], egito: [.66, .82] },
  },
  'mundo-antigo': {
    art: 'regiao-oriente', bounds: [.515, .39, .968, .865],
    points: { ur: [.841, .64], hara: [.563, .334], canaa: [.368, .618], babilonia: [.78, .54], egito: [.25, .844], ninive: [.737, .325] },
    routes: [{ title: 'De Ur a Harã e Canaã', reference: 'Gênesis 11:27–32; Gênesis 12:4–9', stops: ['ur', 'hara', 'canaa'] }],
  },
  canaa: {
    art: 'regiao-levante', bounds: [.603, .56, .711, .748], points: levant,
    routes: [{ title: 'Siquém, Betel e Hebrom', reference: 'Gênesis 12:6–9; Gênesis 13:14–18', stops: ['siquem', 'betel', 'hebron'] }],
  },
  evangelhos: {
    art: 'regiao-evangelhos', bounds: [.63, .563, .711, .717],
    points: { belem: [.613, .68], nazare: [.578, .294], galileia: [.536, .245], cafarnaum: [.64, .223], cana: [.578, .251],
      samaria: [.518, .462], jerico: [.681, .565], jerusalem: [.605, .625], betania: [.644, .637], emaus: [.536, .605] },
    routes: [
      { title: 'De Nazaré a Belém', reference: 'Lucas 2:1–7', stops: ['nazare', 'belem'] },
      { title: 'Caminho de Emaús', reference: 'Lucas 24:13–35', stops: ['jerusalem', 'emaus'] },
    ],
  },
  jerusalem: {
    art: 'regiao-jerusalem', bounds: [.661, .647, .681, .678],
    points: { jerusalem: [.553, .413], belem: [.51, .635], betania: [.624, .449] },
    routes: [{ title: 'De Betânia a Jerusalém', reference: 'Marcos 11:1–11', stops: ['betania', 'jerusalem'] }],
  },
  paulo: {
    art: 'regiao-paulo', bounds: [.119, .153, .754, .696],
    points: { damasco: [.823, .745], antioquia: [.823, .56], chipre: [.743, .599], efeso: [.55, .46],
      filipos: [.446, .287], atenas: [.433, .495], corinto: [.403, .514], roma: [.159, .269] },
    routes: [
      { title: 'Primeira viagem · Antioquia e Chipre', reference: 'Atos 13:1–12', stops: ['antioquia', 'chipre'] },
      { title: 'Segunda viagem · Filipos, Atenas e Corinto', reference: 'Atos 16:11–15; Atos 17:15–17; Atos 18:1–4', stops: ['filipos', 'atenas', 'corinto'] },
    ],
  },
  'relevo-jordao': {
    art: 'regiao-jordao', bounds: [.655, .583, .72, .724],
    points: { galileia: [.526, .262], cafarnaum: [.564, .205], jerico: [.53, .64], jerusalem: [.405, .68], moabe: [.676, .804] },
  },
}

const localityArt = {
  antioquia: 'antioquia', atenas: 'atenas', cafarnaum: 'cafarnaum', corinto: 'corinto', emaus: 'emaus',
  efeso: 'efeso', jerico: 'jerico', jerusalem: 'jerusalem', moabe: 'moabe', filipos: 'filipos', roma: 'roma',
  siquem: 'siquem', susa: 'susa', ur: 'ur', betania: 'betania', belem: 'belem', cana: 'cana', hara: 'hara',
  sinai: 'sinai', nazare: 'nazare', damasco: 'damasco', egito: 'egito', chipre: 'chipre',
} satisfies Record<string, ArtId>

export function artForLocality(place: string) {
  return Object.hasOwn(localityArt, place) ? mapArt[localityArt[place as keyof typeof localityArt]] : undefined
}
