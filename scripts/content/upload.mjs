// npm run content:upload -- <trilha>   e.g. content:upload -- jesus-em-ordem
// Sends published paid lessons or protected map/guide datasets to premium_lessons.
// Needs, in the terminal (never in .env files that reach the app):
//   SUPABASE_URL=https://SEU-PROJETO.supabase.co  SUPABASE_SERVICE_ROLE_KEY=...
import { readFileSync } from 'node:fs'
import { loadTrail, mediaIdSet, trailIds, validateTrail } from './lib.mjs'

const [id] = process.argv.slice(2)
const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
const datasets = new Map([
  ['mapa-exploracao', 'content/mapa-exploracao.json'],
  ['guia-atlas', 'content/personagens-atlas.json'],
])
if (!id || (!trailIds().includes(id) && !datasets.has(id))) {
  console.error(`Uso: npm run content:upload -- <conteúdo>. Opções: ${[...trailIds(), ...datasets.keys()].join(', ')}`)
  process.exit(1)
}
if (id === 'mapa-7-dias') {
  console.error('A Trilha 1 é grátis e vai no próprio app; não precisa de upload.')
  process.exit(1)
}
if (!url || !key) {
  console.error('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no terminal antes de rodar.')
  process.exit(1)
}
async function upload(rows) {
  const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/premium_lessons?on_conflict=trilha,dia`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows),
  })
  if (!res.ok) {
    console.error(`Falhou (${res.status}): ${await res.text()}`)
    process.exit(1)
  }
}
const dataset = datasets.get(id)
if (dataset) {
  const data = JSON.parse(readFileSync(dataset, 'utf8'))
  if (id === 'guia-atlas' && data.knowledge) {
    const characters = JSON.parse(readFileSync('content/personagens.json', 'utf8'))
    const keys = new Set(characters.map(({ id }) => `character:${id}`))
    const { records, relations, contexts } = data.knowledge
    for (const record of records) {
      const key = `${record.type}:${record.id}`
      if (record.type === 'character' || record.status !== 'publicado' || keys.has(key)) {
        console.error(`Atlas: registro duplicado, legado ou não publicado (${key}). Nada foi enviado.`)
        process.exit(1)
      }
      keys.add(key)
    }
    if (relations.some(({ from, to }) => from === to || !keys.has(from) || !keys.has(to)) ||
        contexts.some(({ entities }) => entities.some((key) => !keys.has(key)))) {
      console.error('Atlas: vínculo aponta para uma ficha indisponível. Nada foi enviado.')
      process.exit(1)
    }
  }
  await upload([{ trilha: id, dia: 1, data, updated_at: new Date().toISOString() }])
  console.log(`Enviado para premium_lessons (${id}).`)
  process.exit(0)
}
const t = loadTrail(id)
const published = t.dias.filter((d) => d.dia?.status === 'publicado')
const r = validateTrail(t, published.map((d) => d.ref.n), mediaIdSet())
if (r.errors.length) {
  console.error('Nada foi enviado. Erros:\n' + r.errors.map((e) => `  ERRO   ${e}`).join('\n'))
  process.exit(1)
}
// Same key the access rules use (src/access/rules.ts, can_access in the database).
// Stages of a plan (biblia-em-ordem/etapa-XX) share the plan's key and number days across the
// whole plan: Etapa 2 starts after the last day of Etapa 1.
const [planId, stageId] = id.split('/')
let offset = 0
// Release date (Semeadores read it 7 days earlier). Sent only when the JSON has the field: null clears it.
let release = 'liberacao' in t.trilha ? { liberacao: t.trilha.liberacao } : {}
if (stageId) {
  const plano = JSON.parse(readFileSync(`content/trilhas/${planId}/plano.json`, 'utf8'))
  for (const e of plano.etapas) {
    if (e.id === stageId) {
      if ('liberacao' in e) release = { liberacao: e.liberacao }
      break
    }
    if (trailIds().includes(`${planId}/${e.id}`)) offset += loadTrail(`${planId}/${e.id}`).dias.length
  }
}
const content = stageId ? planId : id.startsWith('estudo-') ? id : `trilha-${id}`
const rows = published.map((d) => ({ trilha: content, dia: offset + d.ref.n, data: d.dia, ...release, updated_at: new Date().toISOString() }))
if (!rows.length) {
  console.log('Nenhum dia publicado para enviar.')
  process.exit(0)
}
await upload(rows)
console.log(`Enviado: ${t.trilha.titulo}, dia(s) ${rows.map((r) => r.dia).join(', ')} → premium_lessons (${content}).`)
