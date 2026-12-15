import { createContext, useContext, useMemo } from 'react'
import { usePremiumDataset } from '../access/premium'
import { createAtlasIndex, type AtlasIndex, type AtlasKey, type AtlasScope, type AtlasWorld } from '../content/atlasKnowledge'
import type { AtlasData, AtlasEntry } from '../content/characters'
import { loadAtlasLocally } from './AtlasDataContext'
import { mapsForPassages, type AtlasMapId } from '../content/atlasMaps'
import type { PassageChapter } from '../content/readingLink'
import { AtlasControlIcon } from '../ui/icons'

export const AtlasLaunchContext = createContext<((entry: AtlasEntry) => void) | undefined>(undefined)

export type AtlasReaderNavigation = { index: AtlasIndex; onContext(scope: AtlasScope): void; onEntity(key: AtlasKey): void; onMaps?(mapId: AtlasMapId): void }
export type AtlasMapNavigation = AtlasReaderNavigation & { onWorld(world: AtlasWorld): void }

export function useAtlasIntegration(active: boolean, existing?: AtlasIndex) {
  const launch = useContext(AtlasLaunchContext)
  const { data } = usePremiumDataset<AtlasData>('guia-atlas', active && !!launch && !existing, loadAtlasLocally)
  const index = useMemo(() => existing ?? (data ? createAtlasIndex(data) : undefined), [existing, data])
  return { index, launch }
}

export function ScriptureMapLinks({ passages, onMap }: { passages: PassageChapter[]; onMap?: (mapId: AtlasMapId) => void }) {
  const launch = useContext(AtlasLaunchContext)
  if (!onMap && !launch) return null
  const maps = mapsForPassages(passages)
  if (!maps.length) return null
  return <div className="my-2 flex flex-wrap gap-2" aria-label="Mapas relacionados à passagem">
    {maps.map(({ id, title }) => <button key={id} type="button" aria-haspopup="dialog"
      className="inline-flex min-h-11 items-center gap-2 rounded-btn border border-line bg-card px-3 text-left font-sans text-xs font-bold text-gold-ink"
      onClick={() => onMap ? onMap(id) : launch?.({ map: { id } })}>
      <AtlasControlIcon kind="map" size={17} /> {title}
    </button>)}
  </div>
}

export function ExploreScriptureContext({ scope, atlas, index, launch }: {
  scope: AtlasScope; atlas?: AtlasReaderNavigation; index?: AtlasIndex; launch?: (entry: AtlasEntry) => void
}) {
  if (!index?.forScripture(scope).length || (!atlas && !launch)) return null
  return <div className="mb-3">
    <button type="button" className="min-h-11 rounded-btn border border-line bg-card px-3 text-sm font-bold text-gold-ink"
      onClick={() => atlas ? atlas.onContext(scope) : launch?.({ context: scope })}>Explore o contexto <span aria-hidden="true">›</span></button>
  </div>
}
