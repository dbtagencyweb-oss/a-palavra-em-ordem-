import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useWide } from '../useWide'
import { HeroConnectionNetwork } from './HeroConnectionNetwork'
import { sceneAsset, sceneLayers, sceneOptions, type SceneLayer } from './scene'
import './hero.css'

type View = 'desktop' | 'mobile'
type Settings = typeof sceneOptions
const optionalArt = import.meta.glob<string>('./assets/*.webp', { eager: true, query: '?url', import: 'default' })

export function HeroScene({ onBackgroundError }: { onBackgroundError(): void }) {
  const wide = useWide()
  const root = useRef<HTMLDivElement>(null)
  const visible = useRef(false)
  const [running, setRunning] = useState(false)
  const debug = import.meta.env.DEV && new URLSearchParams(window.location.search).get('heroDebug') === '1'
  const [mode, setMode] = useState<View | null>(null)
  const [layers, setLayers] = useState(sceneLayers)
  const [settings, setSettings] = useState(sceneOptions)
  const [paused, setPaused] = useState(false)
  const [reference, setReference] = useState(0)
  const view = mode ?? (wide ? 'desktop' : 'mobile')

  useEffect(() => {
    const element = root.current
    if (!element) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const pointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    let frame = 0
    let x = 0, y = 0, nextX = 0, nextY = 0
    const tick = () => {
      frame = 0
      x += (nextX - x) * .09
      y += (nextY - y) * .09
      element.style.setProperty('--hero-pointer-x', `${x}px`)
      element.style.setProperty('--hero-pointer-y', `${y}px`)
      if (Math.abs(nextX - x) + Math.abs(nextY - y) > .01) frame = requestAnimationFrame(tick)
    }
    const move = (event: PointerEvent) => {
      if (!visible.current || paused || view === 'mobile' || motion.matches || !pointer.matches) return
      const rect = element.getBoundingClientRect()
      nextX = (event.clientX - rect.left) / rect.width * 2 - 1
      nextY = (event.clientY - rect.top) / rect.height * 2 - 1
      if (!frame) frame = requestAnimationFrame(tick)
    }
    const reset = () => {
      nextX = 0
      nextY = 0
      if (!frame && visible.current) frame = requestAnimationFrame(tick)
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible.current = entry.isIntersecting
      setRunning(entry.isIntersecting)
      if (!entry.isIntersecting) {
        cancelAnimationFrame(frame)
        frame = 0
      }
    })
    observer.observe(element)
    const area = element.parentElement
    if (!paused) {
      area?.addEventListener('pointermove', move)
      area?.addEventListener('pointerleave', reset)
    }
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      element.style.removeProperty('--hero-pointer-x')
      element.style.removeProperty('--hero-pointer-y')
      area?.removeEventListener('pointermove', move)
      area?.removeEventListener('pointerleave', reset)
    }
  }, [paused, view])

  const desktop = view === 'desktop'
  const background = (!desktop && settings.mobileBackground) || settings.background
  const visibleLayers = layers.filter((layer) => !layer[view].hidden && (layer.id !== 'cotidiano' || everydayArt(layer, view)))
  const book = layers.find(({ id }) => id === 'biblia')
  const bookPlacement = book?.[view]
  const bookY = book && bookPlacement && (desktop
    ? `min(${bookPlacement.y}%, calc(100% - ${bookPlacement.width * book.scale * 225 / 2300}vw - 6px))`
    : `${bookPlacement.y}%`)

  return <>
    <div ref={root} className="hero-scene" data-view={view} data-running={running && !paused} data-paused={paused}
      style={{ '--hero-book-y': bookY, '--hero-book-x': bookPlacement && `${bookPlacement.x}%` } as CSSProperties} aria-hidden="true">
      <div className="hero-scene-bg">
        <img src={sceneAsset(background, !desktop)} alt="" {...{ fetchpriority: 'high' }} decoding="async" onError={onBackgroundError} />
      </div>
      <div className="hero-light hero-light-sun" />
      {visibleLayers.map((layer) => <HeroLayer key={layer.id} layer={layer} view={view} particles={settings.particles} />)}
      <div className="hero-light hero-light-book" />
      {bookPlacement && !bookPlacement.hidden && <div className="hero-light hero-beam hero-beam-book" />}
      <HeroConnectionNetwork layers={visibleLayers} view={view} running={running && !paused}
        connections={settings.connections} annotations={settings.annotations} />
      {settings.particles && <HeroParticles />}
      {debug && reference > 0 && <img src={settings.reference} className="hero-reference" style={{ opacity: reference }} alt="" />}
    </div>
    {debug && <SceneEditor view={view} setView={setMode} layers={layers} setLayers={setLayers}
      settings={settings} setSettings={setSettings} paused={paused} setPaused={setPaused}
      reference={reference} setReference={setReference} />}
  </>
}

const everydayArt = (layer: SceneLayer, view: View) => optionalArt[`./assets/${layer.asset}${view === 'mobile' ? '-small' : ''}.webp`]

function HeroLayer({ layer, view, particles }: { layer: SceneLayer; view: View; particles: boolean }) {
  const { x, y, width } = layer[view]
  const small = view === 'mobile'
  const src = layer.id === 'cotidiano'
    ? everydayArt(layer, view)
    : sceneAsset(layer.asset, small)
  if (!src) return null
  const style = {
    left: `${x}%`, top: layer.id === 'biblia' ? 'var(--hero-book-y)' : `${y}%`, width: `${width}%`, zIndex: layer.z,
    '--hero-depth': layer.depth, '--hero-scale': layer.scale, '--hero-alpha': layer.opacity,
    '--hero-delay': `${layer.delay * .4}s`, '--hero-drift': `${25 + layer.z % 4 * 5}s`,
    '--hero-fade-start': `${100 - (layer.soften ?? 0)}%`,
  } as CSSProperties
  return <div className="hero-layer" data-layer={layer.id} data-cloud={layer.cloud} data-contact={layer.contact} style={style}>
    <div className="hero-layer-arrival">
      {layer.id === 'nova-jerusalem' && <>
        <div className="hero-light hero-light-city" />
        <div className="hero-light hero-beam hero-beam-city" />
      </>}
      {layer.id === 'jesus' && <div className="hero-light hero-light-jesus"><div className="hero-light-rays" /></div>}
      {layer.id === 'jesus' && particles && <HeroParticles backdrop />}
      {layer.id === 'cotidiano' && <div className="hero-layer-mist" />}
      {layer.id === 'lamparina' && <div className="hero-light hero-light-reflection" />}
      <img className={layer.soften ? 'hero-layer-softened' : undefined}
        src={src} alt="" draggable={false}
        {...{ fetchpriority: layer.id === 'biblia' || layer.id === 'jesus' ? 'auto' : 'low' }}
        decoding="async" style={{ '--hero-art-filter': layer.filter ?? 'brightness(1)' } as CSSProperties} />
      {layer.id === 'lamparina' && <div className="hero-light hero-light-lamp" />}
    </div>
  </div>
}

function HeroParticles({ backdrop = false }: { backdrop?: boolean }) {
  return <div className={backdrop ? 'hero-particles hero-particles-backdrop' : 'hero-particles'}>
    {Array.from({ length: backdrop ? 4 : 18 }, (_, index) => <i key={index} style={{
      '--particle-x': `${(index * 17 % 37) - 18}px`,
      '--particle-drift': `${(index * 23 % 53) - 26}px`,
      '--particle-size': `${(backdrop ? 1 : 2) + index % (backdrop ? 3 : 5)}px`,
      '--particle-delay': `${index * -.49}s`,
    } as CSSProperties} />)}
  </div>
}

function SceneEditor({ view, setView, layers, setLayers, settings, setSettings, paused, setPaused, reference, setReference }: {
  view: View
  setView(view: View | null): void
  layers: SceneLayer[]
  setLayers(layers: SceneLayer[]): void
  settings: Settings
  setSettings(settings: Settings): void
  paused: boolean
  setPaused(value: boolean): void
  reference: number
  setReference(value: number): void
}) {
  const [selected, setSelected] = useState('biblia')
  const layer = layers.find(({ id }) => id === selected) ?? layers[0]
  const update = (patch: Partial<SceneLayer>) => setLayers(layers.map((item) => item.id === layer.id ? { ...item, ...patch } : item))
  const position = layer[view]
  return <details className="hero-editor" data-lenis-prevent>
    <summary>Calibrar Hero</summary>
    <div className="hero-editor-fields">
      <label>Enquadramento<select value={view} onChange={(event) => setView(event.target.value as View)}>
        <option value="desktop">Desktop</option><option value="mobile">Mobile</option>
      </select></label>
      <label>Camada<select value={layer.id} onChange={(event) => setSelected(event.target.value)}>
        {layers.map(({ id }) => <option key={id}>{id}</option>)}
      </select></label>
      {(['x', 'y', 'width'] as const).map((key) => <label key={key}>{key === 'width' ? 'Largura (%)' : key.toUpperCase()}
        <input type="number" step="0.1" value={position[key]} onChange={(event) =>
          update({ [view]: { ...position, [key]: Number(event.target.value) } })} /></label>)}
      {(['scale', 'opacity', 'z', 'depth'] as const).map((key) => <label key={key}>
        {{ scale: 'Escala', opacity: 'Opacidade', z: 'Ordem Z', depth: 'Parallax (px)' }[key]}
        <input type="number" step={key === 'scale' || key === 'opacity' ? '.05' : '1'} value={layer[key]}
          onChange={(event) => update({ [key]: Number(event.target.value) })} /></label>)}
      <label className="hero-editor-wide">Filtro CSS<input value={layer.filter ?? ''} onChange={(event) => update({ filter: event.target.value })} /></label>
      <label><input type="checkbox" checked={!position.hidden} onChange={(event) => update({ [view]: { ...position, hidden: !event.target.checked } })} /> Visível</label>
      <label><input type="checkbox" checked={paused} onChange={(event) => setPaused(event.target.checked)} /> Pausar</label>
      {(['particles', 'connections', 'annotations'] as const).map((key) => <label key={key}>
        <input type="checkbox" checked={settings[key]} onChange={(event) => setSettings({ ...settings, [key]: event.target.checked })} />
        {{ particles: 'Partículas', connections: 'Conexões', annotations: 'Balões' }[key]}
      </label>)}
      <label className="hero-editor-wide">Sobreposição Photoshop<input type="range" min="0" max="1" step=".05"
        value={reference} onChange={(event) => setReference(Number(event.target.value))} /></label>
      <button type="button" className="hero-editor-wide" onClick={() => {
        const url = URL.createObjectURL(new Blob([JSON.stringify({ settings, layers }, null, 2)], { type: 'application/json' }))
        const link = document.createElement('a')
        link.href = url
        link.download = 'biblia-viva.json'
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      }}>Exportar JSON</button>
    </div>
  </details>
}
