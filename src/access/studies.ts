// Checkout links for individual studies and guides.
import checkout from '../../config/checkout.json'
import { checkoutUrl } from '../auth/useFounder'
import { checkoutEnabled } from '../lp/oferta'

const LINKS: Record<string, { checkout: string }> = { ...checkout.estudos, ...checkout.guias }

/** The checkout for this study and price, or null while it isn't on sale yet. */
export function studyCheckout(id: string, userId: string | null): string | null {
  const base = LINKS[id]?.checkout
  return base && checkoutEnabled() ? checkoutUrl(base, userId, `loja_${id}`) : null
}

export const formatBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
