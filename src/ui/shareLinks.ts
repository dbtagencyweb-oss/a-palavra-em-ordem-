// Links the share sheet makes. Kept apart from the sheet so the app shell can read the passage
// parameter without loading the sheet (and its QR library).

/** Query parameter that opens a passage when the app starts (?trecho=João 3:16). */
export const PASSAGE_PARAM = 'trecho'

export function passageLink(reference: string, origin = window.location.origin) {
  const url = new URL('/', origin)
  url.searchParams.set(PASSAGE_PARAM, reference)
  url.searchParams.set('utm_source', 'compartilhar')
  return url.toString()
}

export function inviteLink(origin = window.location.origin) {
  const url = new URL('/', origin)
  url.searchParams.set('utm_source', 'compartilhar')
  return url.toString()
}
