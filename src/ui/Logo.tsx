import type { CSSProperties } from 'react'

interface Props {
  variant?: 'full' | 'mark' | 'icon'
  layout?: 'horizontal' | 'vertical'
  background?: 'light' | 'dark'
  className?: string
  style?: CSSProperties
  title?: string | null
}

export function Logo({
  variant = 'full', layout = 'vertical', background = 'dark', className, style, title = 'A Palavra em Ordem',
}: Props) {
  const source = variant === 'full'
    ? `brand-${layout}${background === 'dark' ? '-dark' : ''}.svg`
    : variant === 'mark' ? 'brand-mark.svg' : 'brand-icon.svg'

  return (
    <img src={`/icons/${source}`} alt={title ?? ''} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}
      className={className} style={style} draggable={false} />
  )
}
