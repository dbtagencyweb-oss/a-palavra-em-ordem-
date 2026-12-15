export const ADS_CONSENT_KEY = 'pao:ads-consent:v1'
const CONSENT_AGE = 180 * 24 * 60 * 60 * 1000
export type AdsChoice = 'accepted' | 'rejected'

export function readAdsChoice(): AdsChoice | null {
  try {
    const raw = localStorage.getItem(ADS_CONSENT_KEY)
    if (!raw) return null
    const { choice, at } = JSON.parse(raw)
    const age = Date.now() - at
    return (choice === 'accepted' || choice === 'rejected') &&
      typeof at === 'number' && age >= 0 && age < CONSENT_AGE ? choice : null
  } catch {
    return null
  }
}

export function saveAdsChoice(choice: AdsChoice) {
  try {
    localStorage.setItem(ADS_CONSENT_KEY, JSON.stringify({ choice, at: Date.now() }))
    return true
  } catch {
    return false
  }
}
