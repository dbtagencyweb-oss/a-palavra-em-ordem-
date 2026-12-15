import { useRef } from 'react'
import { CloseIcon } from '../ui/icons'

/** The Atlas search field: magnifier, a large pill input, a clear button once there is text. */
export function AtlasSearch({ label, value, placeholder, onChange }: {
  /** Accessible name (kept off screen: the placeholder shows what to type). */
  label: string
  value: string
  placeholder: string
  onChange(value: string): void
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="atlas-search" data-filled={value ? '' : undefined}>
      <label>
        <svg className="atlas-search-icon" aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
          <circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 4.5 4.5" />
        </svg>
        <span className="sr-only">{label}</span>
        <input ref={input} type="search" value={value} placeholder={placeholder} enterKeyHint="search" autoComplete="off"
          onChange={(event) => onChange(event.target.value)} />
      </label>
      {value && <button type="button" className="atlas-search-clear" aria-label="Limpar busca"
        onClick={() => { onChange(''); input.current?.focus() }}><CloseIcon size={14} /></button>}
    </div>
  )
}
