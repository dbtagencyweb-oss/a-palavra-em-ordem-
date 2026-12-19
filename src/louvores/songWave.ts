// The real sound wave of a song, measured when the audio was prepared (see scripts/louvores/preparar.mjs).
// Reading it at the playing time moves the player with the music without Web Audio, which would
// silence the song on phones when the screen locks.
export interface SongWave { bass: Float32Array; voice: Float32Array }
const RATE = 10

const decode = (text: string) => Float32Array.from(text, (char) => (parseInt(char, 36) || 0) / 35)

export function parseWave(raw: unknown): SongWave | null {
  const { grave, voz } = (raw ?? {}) as { grave?: unknown; voz?: unknown }
  if (typeof grave !== 'string' || typeof voz !== 'string' || !grave || !voz) return null
  return { bass: decode(grave), voice: decode(voz) }
}

function at(levels: Float32Array, time: number) {
  const x = Math.max(0, time * RATE)
  const i = Math.floor(x)
  const a = levels[i] ?? 0
  return a + ((levels[i + 1] ?? a) - a) * (x - i)
}
export const levelsAt = (wave: SongWave | null, time: number) =>
  wave ? { bass: at(wave.bass, time), voice: at(wave.voice, time) } : { bass: .35 + .2 * Math.sin(time * 5), voice: .4 + .15 * Math.sin(time * 2.3) }

/** The whole song in a few bars, for the seek bar (0 to 1, the loudest bar reaching 1). */
export function waveBars(wave: SongWave | null, count: number): number[] {
  if (!wave) return Array.from({ length: count }, (_, i) => .35 + .2 * Math.sin(i * .9) * Math.sin(i * .37))
  const size = wave.voice.length / count
  const bars = Array.from({ length: count }, (_, i) => {
    const from = Math.floor(i * size), to = Math.max(from + 1, Math.floor((i + 1) * size))
    let sum = 0
    for (let j = from; j < to; j++) sum += (wave.voice[j] ?? 0) * .7 + (wave.bass[j] ?? 0) * .3
    return sum / (to - from)
  })
  const top = Math.max(...bars, .01)
  return bars.map((bar) => bar / top)
}
