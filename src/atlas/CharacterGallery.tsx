import { memo, useLayoutEffect, useId, useRef, useState, type PointerEvent } from 'react'
import type { Character } from '../content/characters'
import { Portrait } from './Portrait'

const holdDuration = 560
const movementLimit = 10

type Ripple = 'center' | 'near' | 'far' | undefined

function tileAt(target: EventTarget | null) {
  return target instanceof Element ? target.closest<HTMLButtonElement>('.atlas-gallery-tile') : null
}

/** One portrait. Memoised: moving the pointer re-renders only the handful of tiles whose ripple changes. */
const GalleryTile = memo(function GalleryTile({ character, index, letter, ripple, holding, origin, hint, onFocusTile, onBlurTile, onOpen }: {
  character: Character
  index: number
  letter?: string
  ripple: Ripple
  holding: boolean
  origin: string
  hint: string
  onFocusTile(id: string): void
  onBlurTile(): void
  onOpen(id: string): void
}) {
  const active = ripple === 'center'
  return <li data-ripple={ripple} data-az-letter={letter}>
    <button type="button" className="atlas-gallery-tile" data-atlas-character={character.id}
      aria-label={`Explorar ${character.nome}`} aria-describedby={hint}
      onFocus={(event) => {
        if (event.currentTarget.matches(':focus-visible')) onFocusTile(character.id)
      }}
      onBlur={onBlurTile}
      onClick={(event) => { if (event.detail === 0) onOpen(character.id) }}>
      <span className={`atlas-gallery-frame${active ? ' continue-glow' : ''}`}
        data-holding={active && holding || undefined} style={{ transformOrigin: origin }}>
        <Portrait character={character} sizes="(min-width: 1120px) 290px, (min-width: 610px) 255px, (min-width: 376px) 50vw, 75vw"
          priority={index < 6} />
        <span className="atlas-gallery-shade" aria-hidden="true" />
        <span className="atlas-gallery-caption" aria-hidden="true">{character.nome}</span>
      </span>
    </button>
  </li>
})

export function CharacterGallery({ characters, anchors, onSelect }: {
  characters: Character[]; anchors?: Map<string, string>; onSelect(character: Character): void
}) {
  const hint = useId()
  const grid = useRef<HTMLUListElement>(null)
  const press = useRef<{ id: number; tile: HTMLButtonElement; x: number; y: number; timer: number }>()
  const [columns, setColumns] = useState(2)
  const [pointed, setPointed] = useState<string>()
  const [focused, setFocused] = useState<string>()
  const [holding, setHolding] = useState(false)
  // Stable callbacks for the memoised tiles.
  const latest = useRef({ characters, onSelect })
  latest.current = { characters, onSelect }
  const callbacks = useRef({
    focus: (id: string) => setFocused(id),
    blur: () => setFocused(undefined),
    open: (id: string) => {
      const character = latest.current.characters.find((item) => item.id === id)
      if (character) latest.current.onSelect(character)
    },
  }).current

  useLayoutEffect(() => {
    const gallery = grid.current
    if (!gallery) return
    const updateColumns = () => setColumns(Number(getComputedStyle(gallery).getPropertyValue('--atlas-columns')) || 2)
    updateColumns()
    const observer = new ResizeObserver(updateColumns)
    observer.observe(gallery)
    return () => {
      observer.disconnect()
      window.clearTimeout(press.current?.timer)
    }
  }, [])

  function cancelHold() {
    window.clearTimeout(press.current?.timer)
    setHolding(false)
  }

  /** Moving inside the same portrait sets the same id, which React skips: only real changes re-render. */
  function pointAt(id: string | null) {
    setPointed(id ?? undefined)
  }

  function startPress(event: PointerEvent<HTMLUListElement>) {
    if (!event.isPrimary || event.button !== 0) return
    const tile = tileAt(event.target)
    const character = characters.find(({ id }) => id === tile?.dataset.atlasCharacter)
    if (!tile || !character) return

    cancelHold()
    pointAt(character.id)
    setHolding(true)
    const timer = window.setTimeout(() => {
      if (tile.isConnected) onSelect(character)
    }, holdDuration)
    press.current = { id: event.pointerId, tile, x: event.clientX, y: event.clientY, timer }
  }

  function trackPointer(event: PointerEvent<HTMLUListElement>) {
    if (!event.isPrimary) return
    const start = press.current?.id === event.pointerId ? press.current : undefined
    if (event.pointerType !== 'mouse' && !start) return
    // A finger keeps implicit capture on the first tile, so follow the screen position.
    const tile = tileAt(event.pointerType === 'mouse' ? event.target : document.elementFromPoint(event.clientX, event.clientY))
    if (start && (start.tile !== tile || Math.hypot(event.clientX - start.x, event.clientY - start.y) > movementLimit)) cancelHold()
    // Crossing the gap between two portraits keeps the last one: no flicker back to the flat grid.
    if (tile && grid.current?.contains(tile)) pointAt(tile.dataset.atlasCharacter ?? null)
  }

  function endPress(event: PointerEvent<HTMLUListElement>) {
    if (press.current?.id !== event.pointerId) return
    cancelHold()
    press.current = undefined
    if (event.pointerType !== 'mouse') pointAt(null)
  }

  const selected = characters.findIndex(({ id }) => id === (pointed ?? focused))
  const selectedRow = Math.floor(selected / columns)
  const selectedColumn = selected % columns
  const lastRow = Math.ceil(characters.length / columns) - 1

  return <>
    <p className="atlas-gallery-hint" id={hint}>Segure o retrato para abrir a ficha.</p>
    <ul className="atlas-gallery" aria-describedby={hint} ref={grid} data-highlighted={selected >= 0 || undefined}
      onPointerDown={startPress} onPointerMove={trackPointer} onPointerOver={trackPointer}
      onPointerUp={endPress} onPointerCancel={endPress} onLostPointerCapture={endPress}
      onPointerLeave={(event) => {
        if (!event.isPrimary) return
        endPress(event)
        pointAt(null)
      }}
      onContextMenu={(event) => event.preventDefault()}>
      {characters.map((character, index) => {
        const row = Math.floor(index / columns)
        const column = index % columns
        const rowDistance = Math.abs(row - selectedRow)
        const columnDistance = Math.abs(column - selectedColumn)
        const adjacent = selected >= 0 && rowDistance <= 1 && columnDistance <= 1
        const ripple: Ripple = selected === index ? 'center' : adjacent ? (rowDistance + columnDistance === 1 ? 'near' : 'far') : undefined
        const originX = column === 0 ? 'left' : column === columns - 1 ? 'right' : 'center'
        const originY = row === 0 ? 'top' : row === lastRow ? 'bottom' : 'center'

        return <GalleryTile key={character.id} character={character} index={index} letter={anchors?.get(character.id)} ripple={ripple}
          holding={ripple === 'center' && holding} origin={`${originX} ${originY}`} hint={hint}
          onFocusTile={callbacks.focus} onBlurTile={callbacks.blur} onOpen={callbacks.open} />
      })}
    </ul>
  </>
}
