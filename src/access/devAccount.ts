// Development only (without Supabase): more than one person on the same browser, to play the
// Semeador and the guest of an invite. Each account has its own purchases and its own progress; the
// default one keeps the storage keys the simulator always used.
const KEY = 'pao:dev-account'
export const DEV_EMAIL = 'voce@exemplo.dev'

function stored(): string | null {
  if (!import.meta.env.DEV) return null
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export const devAccount = () => stored() ?? DEV_EMAIL
/** An account was chosen on purpose (the invite screen asks for one, like the real sign-in). */
export const devSignedIn = () => stored() !== null

/** Storage key of an account. */
export const devKey = (base: string, email = devAccount()) => (email === DEV_EMAIL ? base : `${base}:${email}`)

/** Switches account and reopens the app, as a sign-in link would. */
export function devSignIn(email: string, path = window.location.pathname) {
  try {
    localStorage.setItem(KEY, email.trim().toLowerCase())
  } catch {
    /* ignore */
  }
  window.location.assign(path)
}

/** The simulator has no profiles: the first name comes from the made-up address. */
export function devFirstName(email = devAccount()): string {
  const local = email === DEV_EMAIL ? 'marta' : email.split('@')[0].split(/[._-]/)[0]
  return local.charAt(0).toUpperCase() + local.slice(1)
}