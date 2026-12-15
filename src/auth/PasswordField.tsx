import { useState } from 'react'

export const accountInput = 'mt-1.5 min-h-[52px] w-full rounded-btn border border-line bg-card px-4 text-base font-normal text-ink outline-none focus:border-gold'

export function PasswordField({ id, label, value, disabled, onChange, autoComplete = 'new-password', required }: {
  id?: string
  label: string
  autoComplete?: 'current-password' | 'new-password'
  required?: boolean
  value: string
  disabled: boolean
  onChange(value: string): void
}) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="relative">
      <label className="block text-sm font-semibold">
        {label}
        <input
          type={visible ? 'text' : 'password'}
          id={id}
          autoComplete={autoComplete}
          required={required}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className={accountInput + ' pr-12'}
        />
      </label>
      <button
        type="button"
        className="absolute bottom-0 right-0 flex h-[52px] w-11 items-center justify-center rounded-xl text-ink-2"
        aria-label={visible ? `Ocultar: ${label}` : `Mostrar: ${label}`}
        disabled={disabled}
        onClick={() => setVisible((previous) => !previous)}
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
          <circle cx="12" cy="12" r="2.5" />
          {visible && <path d="M3 3l18 18" />}
        </svg>
      </button>
    </div>
  )
}
