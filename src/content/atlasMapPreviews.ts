import type { AtlasMapId } from './atlasMaps'

/** Small aerial preview for each Bible map (Estudos rail and the Atlas map's region cards). */
const preview: Record<AtlasMapId, string> = {
  'relevo-terra-santa': 'terra-santa', exodo: 'exodo', tribos: 'terra-santa',
  'davi-e-salomao': 'jerusalem', assiria: 'assiria', 'babilonia-e-egito': 'babilonia',
  persia: 'oriente', roma: 'romana', 'mundo-antigo': 'mesopotamia', canaa: 'levante',
  evangelhos: 'evangelhos', jerusalem: 'jerusalem', paulo: 'paulo', 'relevo-jordao': 'jordao',
}

export const mapPreviewImage = (id: AtlasMapId) => `/media/atlas/maps/regiao-${preview[id]}-640.webp`