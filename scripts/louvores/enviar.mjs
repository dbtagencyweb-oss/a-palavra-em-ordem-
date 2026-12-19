// npm run louvores:enviar [-- <slug>]: sends the prepared audio and lyrics (private/audio/louvores/**)
// to the private "louvores" bucket, same paths (livre/, semeador/, rascunho/).
// Needs, in the terminal: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Covers are public files and ship with the app.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = 'private/audio/louvores'
const only = process.argv[2]
const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no terminal antes de rodar.')
  process.exit(1)
}
const TYPES = { '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.json': 'application/json' }
function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) yield* files(path)
    else yield path
  }
}
let sent = 0
for (const file of files(ROOT)) {
  const path = relative(ROOT, file).replace(/\\/g, '/')
  const type = Object.entries(TYPES).find(([ext]) => path.endsWith(ext))?.[1]
  if (!type || (only && !path.split('/').pop().startsWith(`${only}.`))) continue
  const res = await fetch(`${url.replace(/\/$/, '')}/storage/v1/object/louvores/${path}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': type, 'x-upsert': 'true' },
    body: readFileSync(file),
  })
  if (!res.ok) {
    console.error(`${path}: falhou (${res.status}) ${await res.text()}`)
    process.exit(1)
  }
  console.log(`${path}: enviado`)
  sent++
}
console.log(sent ? `${sent} arquivo(s) enviados.` : 'Nada para enviar (rode louvores:preparar antes).')
