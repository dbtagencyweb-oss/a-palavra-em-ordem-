// node scripts/louvores/sincronizar.mjs <letra.txt> <whisper.json> <saida.lrc>: puts a time on each line of the lyrics.
// <letra.txt>     the official lyrics, one line per sung line ([Verso] marks and stage directions are dropped)
// <whisper.json>  what whisper.cpp heard in the song, with the time of every token:
//                 whisper-cli -m <model> -f <song.wav, 16 kHz> -l pt -mc 0 -ojf -nfa -dtw large.v3.turbo
//                 (without -dtw the lines after an instrumental passage start too early)
// The words heard only give the times: the text always stays the official one. Lines that were not recognised
// are placed between their neighbours and listed at the end, to be checked by ear.
// Next step: put the .lrc in private/louvores-entrada/<slug>.lrc and run npm run louvores:preparar.
import { readFileSync, writeFileSync } from 'node:fs'

const [lyricsFile, heardFile, outFile] = process.argv.slice(2)
const plain = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim()

const lines = []
for (const raw of readFileSync(lyricsFile, 'utf8').replace(/^﻿/, '').split(/\r?\n/)) {
  const text = raw.trim()
  if (!text || /^\[.*\]$/.test(text)) { if (lines.length && lines.at(-1).text) lines.push({ text: '' }) } else lines.push({ text })
}
while (lines.length && !lines.at(-1).text) lines.pop()

// Tokens to words, with start and end in seconds.
const heard = []
for (const segment of JSON.parse(readFileSync(heardFile, 'utf8')).transcription) {
  let open = false
  for (const token of segment.tokens) {
    if (/^\[_|^<\|/.test(token.text)) continue
    const text = token.text
    // With -dtw each token has the moment it is sung; a comma is not sung, so it does not stretch the word.
    const at = token.t_dtw >= 0 ? token.t_dtw / 100 : undefined
    if (at !== undefined && heard.length && !plain(text)) { heard.at(-1).text += text; continue }
    const from = at === undefined ? token.offsets.from / 1000 : Math.max(0, at - .3)
    const to = at === undefined ? token.offsets.to / 1000 : at + .4
    if (!open || text.startsWith(' ')) heard.push({ text, from, to })
    else { heard.at(-1).text += text; heard.at(-1).to = Math.max(heard.at(-1).to, to) }
    open = true
  }
}
const words = heard.map((word) => ({ ...word, key: plain(word.text) })).filter(({ key }) => key)
const sung = lines.flatMap(({ text }, line) => plain(text).split(' ').filter(Boolean).map((key, place) => ({ key, line, place })))

function likeness(a, b) {
  if (a === b) return 2
  const size = Math.max(a.length, b.length)
  if (size < 4) return -1
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return 1 - row[b.length] / size >= .6 ? 1 : -1
}
// Global alignment of the two word sequences (Needleman-Wunsch).
const GAP = -.6
const n = sung.length, m = words.length
const score = Array.from({ length: n + 1 }, () => new Float32Array(m + 1))
const step = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1))
for (let i = 1; i <= n; i++) { score[i][0] = i * GAP; step[i][0] = 1 }
for (let j = 1; j <= m; j++) { score[0][j] = j * GAP; step[0][j] = 2 }
for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
  const options = [score[i - 1][j - 1] + likeness(sung[i - 1].key, words[j - 1].key), score[i - 1][j] + GAP, score[i][j - 1] + GAP]
  const best = options.indexOf(Math.max(...options))
  score[i][j] = options[best]
  step[i][j] = best
}
for (let i = n, j = m; i > 0 && j > 0;) {
  const move = step[i][j]
  if (move === 0) {
    if (likeness(sung[i - 1].key, words[j - 1].key) > 0) sung[i - 1].heard = words[j - 1]
    i--; j--
  } else if (move === 1) i--
  else j--
}

const guessed = []
lines.forEach((line, index) => {
  if (!line.text) return
  const own = sung.filter((word) => word.line === index)
  const known = own.filter((word) => word.heard)
  line.sure = known.length / Math.max(1, own.length)
  if (!known.length) return
  // Words before the first one recognised take about a third of a second each.
  // A first word far from the second one was caught in the instruments before the line (a held "Oh" is real).
  const [one, two] = known
  const first = two && !/^o+h*$/.test(one.key) && two.heard.from - one.heard.from > 2.5 ? two : one
  line.from = Math.max(0, first.heard.from - first.place * .35)
  line.to = known.at(-1).heard.to
})
const timed = lines.filter(({ text }) => text)
timed.forEach((line, index) => {
  if (line.from !== undefined) { if (line.sure < .5) guessed.push(line); return }
  const before = timed.slice(0, index).reverse().find(({ from }) => from !== undefined)
  const after = timed.slice(index + 1).find(({ from }) => from !== undefined)
  const gap = timed.indexOf(after) - timed.indexOf(before)
  const start = before?.from ?? 0, end = after?.from ?? start + 5 * Math.max(1, timed.length - timed.indexOf(before))
  line.from = start + (end - start) * (index - timed.indexOf(before)) / (after ? gap : timed.length - timed.indexOf(before))
  line.to = line.from + 2
  guessed.push(line)
})
// Times never go back.
for (let i = 1; i < timed.length; i++) if (timed[i].from <= timed[i - 1].from) timed[i].from = timed[i - 1].from + .3

const stamp = (seconds) => `[${String(Math.floor(seconds / 60)).padStart(2, '0')}:${(seconds % 60).toFixed(2).padStart(5, '0')}]`
const out = []
let last = 0
const PAUSE = 6
for (const line of lines) {
  if (!line.text) { out.push(''); continue }
  if (line.from - last >= PAUSE) {
    // The instruments play alone: the blank line gets a time.
    if (out.length && !out.at(-1)) out.pop()
    out.push(stamp(last ? last + .4 : 0))
  }
  out.push(`${stamp(line.from)} ${line.text}`)
  last = Math.min(Math.max(line.to, line.from + .8), line.from + 14)
}
out.push(stamp(last + .6))
writeFileSync(outFile, out.join('\n') + '\n')
console.log(`${timed.length} linhas, ${Math.round(sung.filter((word) => word.heard).length / sung.length * 100)}% das palavras reconhecidas`)
for (const { from, text, sure } of guessed) console.log(`conferir ${stamp(from)} ${text} (${Math.round((sure ?? 0) * 100)}%)`)
