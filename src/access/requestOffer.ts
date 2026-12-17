// Lets deep components (the Bible reader, sheets) open the offer without threading a callback
// through every screen: they fire this event and App opens the offer for that origin.
const EVENT = 'pao:offer'

export function requestOffer(origem: string) {
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: origem }))
}

export function onOfferRequest(open: (origem: string) => void) {
  const listener = (event: Event) => open((event as CustomEvent<string>).detail)
  window.addEventListener(EVENT, listener)
  return () => window.removeEventListener(EVENT, listener)
}
