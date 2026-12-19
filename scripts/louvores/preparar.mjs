// npm run louvores:preparar [-- <pasta>]: turns the files delivered for the music library into what the app serves.
// Put everything in one folder (default private/louvores-entrada/), named by the catalog ids in content/louvores.json:
//   <slug>.mp3 | .wav | .m4a | .flac   audio of a track      → private/audio/louvores/<faixa.audio>  (AAC 192k, -14 LUFS)
//   <slug>.png | .jpg | .webp          cover of a track      → public/louvores/capas/<slug>.webp + <slug>-320.webp
//   albuns/<album>.png | .jpg | .webp  cover of an album     → public/louvores/albuns/<album>.webp + <album>-320.webp
//   <slug>.txt | .lrc                  lyrics (a blank line = new stanza; [mm:ss.xx] at the start of a line syncs it)
//                                      → private/audio/louvores/<faixa.letra>; a time with no text marks where the singing pauses
// The same file gets the real sound wave of the audio ("onda": bass and voice, 10 samples a second), which moves the player.
// The real duration of each audio is written back into content/louvores.json.
// Nothing is uploaded here: npm run louvores:enviar does that, once the files are reviewed.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, basename } from 'node:path'
import ffmpeg from 'ffmpeg-static'

const SOURCE = process.argv[2] ?? 'private/louvores-entrada'
const CATALOG = 'content/louvores.json'
const PRIVATE = 'private/audio/louvores'
const AUDIO = new Set(['.mp3', '.wav', '.m4a', '.flac', '.aac', '.ogg'])
const IMAGE = new Set(['.png', '.jpg', '.jpeg', '.webp'])
const LYRICS = new Set(['.txt', '.lrc'])

if (!existsSync(SOURCE)) {
  console.error(`Pasta não encontrada: ${SOURCE}. Crie-a e coloque os arquivos com o id do catálogo no nome.`)
  process.exit(1)
}
const catalog = JSON.parse(readFileSync(CATALOG, 'utf8'))
const bySlug = new Map(catalog.faixas.map((track) => [track.slug, track]))
const albums = new Set(catalog.albuns.map((album) => album.id))
const durations = new Map()
const unknown = []

function run(args) {
  const result = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8' })
  if (result.status !== 0) throw new Error(result.stderr || `ffmpeg saiu com ${result.status}`)
}
function cover(input, folder, name) {
  mkdirSync(folder, { recursive: true })
  const square = (size) => `scale=${size}:${size}:force_original_aspect_ratio=increase,crop=${size}:${size}`
  run(['-i', input, '-vf', square(1200), '-frames:v', '1', '-c:v', 'libwebp', '-quality', '82', join(folder, `${name}.webp`)])
  run(['-i', input, '-vf', square(320), '-frames:v', '1', '-c:v', 'libwebp', '-quality', '78', join(folder, `${name}-320.webp`)])
  console.log(`capa  ${name}`)
}
function duration(file) {
  // ffmpeg-static has no ffprobe: read "Duration:" from the header, then refine with a decode pass.
  const probe = spawnSync(ffmpeg, ['-hide_banner', '-i', file, '-f', 'null', '-'], { encoding: 'utf8' })
  const times = [...probe.stderr.matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)]
  const last = times.at(-1) ?? probe.stderr.match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/)
  if (!last) return null
  return Math.round((Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3])) * 10) / 10
}
function audio(input, track) {
  const out = join(PRIVATE, track.audio)
  mkdirSync(dirname(out), { recursive: true })
  run(['-i', input, '-vn', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '44100', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out])
  const seconds = duration(out)
  durations.set(track.slug, seconds)
  if (track.letra) save(track, { onda: { grave: band(out, 'lowpass=f=180'), voz: band(out, 'highpass=f=300') } })
  console.log(`áudio ${track.slug} (${seconds ?? '?'} s)`)
}
/** Loudness of one band, 10 times a second, as one character (0 to z) per sample. */
function band(input, filter) {
  const result = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-i', input, '-vn', '-af', filter, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { maxBuffer: 2 ** 28 })
  if (result.status !== 0) throw new Error(String(result.stderr))
  const samples = new Int16Array(result.stdout.buffer, result.stdout.byteOffset, result.stdout.length >> 1)
  const levels = []
  for (let i = 0; i < samples.length; i += 800) {
    let sum = 0
    const end = Math.min(samples.length, i + 800)
    for (let j = i; j < end; j++) sum += samples[j] ** 2
    levels.push(Math.sqrt(sum / (end - i)))
  }
  const top = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.98)] || 1
  return levels.map((level) => Math.round(Math.min(1, level / top) * 35).toString(36)).join('')
}
/** Lyrics and sound wave share one private file; each step only touches its own part. */
function save(track, part) {
  const out = join(PRIVATE, track.letra)
  mkdirSync(dirname(out), { recursive: true })
  const before = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : { linhas: [] }
  writeFileSync(out, JSON.stringify({ ...before, ...part }, null, 1) + '\n')
}
function lyrics(input, track) {
  if (!track.letra) return console.warn(`letra ${track.slug}: a faixa não tem caminho "letra" no catálogo`)
  const linhas = readFileSync(input, 'utf8').replace(/^﻿/, '').split(/\r?\n/).map((raw) => {
    const match = raw.match(/^\s*\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/)
    if (match) return { t: Math.round((Number(match[1]) * 60 + Number(match[2])) * 100) / 100, texto: match[3].trim() }
    return { t: null, texto: raw.trim() }
  })
  while (linhas.length && !linhas.at(-1).texto && linhas.at(-1).t === null) linhas.pop()
  save(track, { linhas })
  const timed = linhas.filter((line) => line.texto && line.t !== null).length
  console.log(`letra ${track.slug} (${linhas.filter((line) => line.texto).length} linhas${timed ? `, ${timed} sincronizadas` : ''})`)
}

for (const file of readdirSync(SOURCE)) {
  const path = join(SOURCE, file)
  const ext = extname(file).toLowerCase()
  const slug = basename(file, extname(file))
  if (file === 'albuns') continue
  const track = bySlug.get(slug)
  if (!track) { unknown.push(file); continue }
  if (AUDIO.has(ext)) audio(path, track)
  else if (IMAGE.has(ext)) cover(path, 'public/louvores/capas', track.capa ?? slug)
  else if (LYRICS.has(ext)) lyrics(path, track)
  else unknown.push(file)
}
const albumDir = join(SOURCE, 'albuns')
if (existsSync(albumDir)) {
  for (const file of readdirSync(albumDir)) {
    const id = basename(file, extname(file))
    if (albums.has(id) && IMAGE.has(extname(file).toLowerCase())) cover(join(albumDir, file), 'public/louvores/albuns', id)
    else unknown.push(`albuns/${file}`)
  }
}

// Write the durations back, touching only the "duracao" of each track line.
if (durations.size) {
  let text = readFileSync(CATALOG, 'utf8')
  for (const [slug, seconds] of durations) {
    const line = new RegExp(`(\\{[^\\n]*"slug": "${slug}"[^\\n]*"duracao": )(null|[\\d.]+)`)
    if (line.test(text)) text = text.replace(line, `$1${seconds ?? 'null'}`)
    else console.warn(`duração de ${slug}: não achei a linha da faixa; ajuste à mão (${seconds} s)`)
  }
  JSON.parse(text)
  writeFileSync(CATALOG, text)
  console.log(`${durations.size} duração(ões) gravadas em ${CATALOG}.`)
}
if (unknown.length) {
  console.warn(`\nIgnorados (nome não bate com nenhum id do catálogo): ${unknown.join(', ')}`)
  console.warn(`Ids das faixas: ${[...bySlug.keys()].join(', ')}\nIds dos álbuns: ${[...albums].join(', ')}`)
}
