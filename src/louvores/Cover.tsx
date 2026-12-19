import { useState } from 'react'
import { coverUrl, type Cover as CoverRef } from './catalog'

/**
 * A square cover: the 320 px thumbnail in lists, the full image on big screens, loaded lazily.
 * While the file is missing it shows a visible placeholder with the catalog id (project rule).
 */
export function Cover({ cover, id, size = 'thumb', className = '', eager = false }: {
  cover: CoverRef | null
  /** The catalog id shown on the placeholder. */
  id: string
  size?: 'thumb' | 'full'
  className?: string
  eager?: boolean
}) {
  const [failed, setFailed] = useState<string | null>(null)
  const key = cover ? `${cover.kind}/${cover.name}` : ''
  if (!cover || failed === key) {
    return (
      <span className={`lv-cover lv-cover-missing ${className}`} aria-hidden="true">
        <span>{cover?.name ?? id}</span>
      </span>
    )
  }
  const thumb = coverUrl(cover, 'thumb')
  const full = coverUrl(cover, 'full')
  return (
    <span className={`lv-cover ${className}`} aria-hidden="true">
      <img src={size === 'thumb' ? thumb : full} srcSet={`${thumb} 320w, ${full} 1200w`}
        sizes={size === 'thumb' ? '(min-width: 900px) 160px, 96px' : '(min-width: 900px) 420px, 80vw'}
        alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false}
        onError={() => setFailed(key)} />
    </span>
  )
}
