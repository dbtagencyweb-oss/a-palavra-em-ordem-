// Play order for the song player: sequential, shuffle and repeat, as pure functions.
export type Repeat = 'off' | 'all' | 'one'

export interface Queue {
  ids: string[]
  /** Indexes into ids, in play order. */
  order: number[]
  /** Position inside order. */
  pos: number
  shuffle: boolean
  repeat: Repeat
}

function shuffled(items: number[], random: () => number) {
  const list = [...items]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

/** Shuffle keeps the current song first and mixes the rest. */
function orderFor(length: number, current: number, shuffle: boolean, random: () => number) {
  const identity = Array.from({ length }, (_, i) => i)
  if (!shuffle) return identity
  return [current, ...shuffled(identity.filter((i) => i !== current), random)]
}

export function createQueue(ids: string[], startId: string, shuffle = false, repeat: Repeat = 'off', random = Math.random): Queue {
  const start = Math.max(0, ids.indexOf(startId))
  const order = orderFor(ids.length, start, shuffle, random)
  return { ids, order, pos: order.indexOf(start), shuffle, repeat }
}

export const currentId = (queue: Queue) => queue.ids[queue.order[queue.pos]]

/** The next position, or null when the queue is over. `auto` means the song ended on its own. */
export function nextPos(queue: Queue, auto: boolean): number | null {
  if (!queue.ids.length) return null
  if (auto && queue.repeat === 'one') return queue.pos
  if (queue.pos + 1 < queue.order.length) return queue.pos + 1
  return queue.repeat === 'off' ? null : 0
}

export function prevPos(queue: Queue): number {
  if (queue.pos > 0) return queue.pos - 1
  return queue.repeat === 'all' ? queue.order.length - 1 : 0
}

export function moveTo(queue: Queue, pos: number): Queue {
  return { ...queue, pos }
}

export function setShuffle(queue: Queue, shuffle: boolean, random = Math.random): Queue {
  const current = queue.order[queue.pos] ?? 0
  const order = orderFor(queue.ids.length, current, shuffle, random)
  return { ...queue, shuffle, order, pos: order.indexOf(current) }
}

export const nextRepeat = (repeat: Repeat): Repeat => repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off'
