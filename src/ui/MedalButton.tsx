import { useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { IconRun, useIconReplay } from './AnimatedIcons'
import { ChevronIcon } from './icons'

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title'> & {
  /** Ideally an animated icon (ui/AnimatedIcons): it plays when the bar comes into view and on hover or touch. */
  icon: ReactNode
  title: string
  text?: ReactNode
  /** Shown in the round badge at the end (a count, a number); a chevron when omitted. */
  badge?: ReactNode
  tone?: 'copper' | 'night' | 'olive' | 'bordeaux' | 'sky'
  /** A picture laid over the right side of the bar, fading out toward the left. */
  image?: string
  /** CSS background-position for the picture (default: center). */
  imagePosition?: string
}

/** A wide action: the icon sits in a tile of the brand's shape on the left, a badge closes the bar on the right. */
export function MedalButton({ icon, title, text, badge, tone = 'copper', image, imagePosition, className = '', type = 'button', onPointerEnter, ...rest }: Props) {
  const toneClass = tone === 'copper' ? '' : ` btn-${tone}`
  const ref = useRef<HTMLButtonElement>(null)
  const { run, replay } = useIconReplay(ref)

  return (
    <button ref={ref} type={type} className={`btn-medal kit-press-soft${toneClass} ${className}`}
      onPointerEnter={(event) => { replay(); onPointerEnter?.(event) }} {...rest}>
      {image && <span className="btn-medal-art" aria-hidden="true" style={{ backgroundImage: `url(${image})`, backgroundPosition: imagePosition }} />}
      <span className="btn-medal-coin" aria-hidden="true">
        <IconRun run={run}>{icon}</IconRun>
      </span>
      <span className="btn-medal-copy">
        <strong>{title}</strong>
        {text && <small>{text}</small>}
      </span>
      <span className="btn-medal-end" aria-hidden="true">
        <i />
        <b>{badge ?? <ChevronIcon />}</b>
      </span>
    </button>
  )
}
