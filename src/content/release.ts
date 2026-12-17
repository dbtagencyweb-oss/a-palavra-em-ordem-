// Early access: a trail, study or stage can carry `liberacao` (YYYY-MM-DD) in its JSON. Everyone
// opens it on that date; Semeadores, 7 days earlier. The server checks the same rule for the
// lessons themselves (premium_lessons.liberacao). AccessProvider says who has the early access.
import { isReleased } from '../../supabase/functions/_shared/logic-invites'
import { today } from '../store/clock'

let early = false
export function setEarlyAccess(on: boolean) {
  early = on
}
export const released = (liberacao: string | null | undefined) => isReleased(liberacao, today(), early)