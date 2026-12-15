import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Logo } from './Logo'

describe('Logo', () => {
  it('uses the official vertical artwork on dark backgrounds', () => {
    const { getByRole } = render(<Logo />)
    expect(getByRole('img', { name: 'A Palavra em Ordem' }).getAttribute('src')).toBe('/icons/brand-vertical-dark.svg')
  })

  it('uses the brand symbol without an accessible name when decorative', () => {
    const { container } = render(<Logo variant="mark" title={null} />)
    const image = container.querySelector('img')
    expect(image?.getAttribute('aria-hidden')).toBe('true')
    expect(image?.getAttribute('src')).toBe('/icons/brand-mark.svg')
  })

  it('chooses the dark lettering for the horizontal logo on a light background', () => {
    const { getByRole } = render(<Logo layout="horizontal" background="light" />)
    expect(getByRole('img').getAttribute('src')).toBe('/icons/brand-horizontal.svg')
  })
})
