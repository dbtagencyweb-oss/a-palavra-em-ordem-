import { createServer } from 'vite'

const port = 5260
const origin = 'http://127.0.0.1:' + port
const prefix = '/__growth_fixture'
const email = 'homologacao@example.invalid'
const password = 'growth-fixture'
const id = '31000000-0000-4000-8000-000000000001'
const campaign = {
  channel: 'homologacao', campaign: 'apeo_growth_validation',
  creative: 'criativo_teste_001', adset: '', partner: '', medium: 'paid_social', after_signup: false,
}
let mode = 'populated'

process.env.VITE_SUPABASE_URL = origin + prefix
process.env.VITE_SUPABASE_ANON_KEY = 'fixture-public-key'
process.env.VITE_META_PAGEVIEW_ENABLED = 'false'
process.env.VITE_CAPTURE_FBCLID = 'false'
process.env.VITE_PURCHASE_ACCESS_VALIDATED = 'false'
process.env.VITE_HOTMART_CHECKOUT_FUNDADOR_V1_URL = origin + '/homologacao-growth'
process.env.VITE_HOTMART_CHECKOUT_ANUAL_V1_URL = origin + '/homologacao-growth'

function json(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'x-supabase-api-version': '2024-01-01' })
  res.end(JSON.stringify(data))
}

function session() {
  const now = Math.floor(Date.now() / 1000)
  const jwt = Buffer.from(JSON.stringify({ sub: id, email, exp: now + 3600 })).toString('base64url')
  return {
    access_token: 'eyJhbGciOiJIUzI1NiJ9.' + jwt + '.fixture', token_type: 'bearer',
    expires_in: 3600, refresh_token: 'fixture-refresh-token',
    user: { id, email, aud: 'authenticated', role: 'authenticated', app_metadata: {provider: 'email'},
      user_metadata: {name: 'Administrador de homologação'}, created_at: '2026-12-07T00:00:00Z' },
  }
}

function growth(from, to) {
  const day = to || from || new Date().toISOString().slice(0, 10)
  const purchase = {...campaign,day,kind:'purchase',offer:'fundador',currency:'BRL',sale_day:day,quantity:5,amount:485,priced:5,granted:5,reversed:1}
  const event = (kind,quantity) => ({...campaign,day,kind,offer:null,currency:null,sale_day:null,quantity,amount:null,priced:0,granted:0,reversed:0})
  return {
    facts: [purchase,{...purchase,kind:'refunded',quantity:1,amount:97,priced:1,granted:0,reversed:0},
      event('growth_landing_view',30),event('growth_signup_completed',6),event('growth_checkout_clicked',10)],
    costs: [{...campaign,day,creative:'',amount:100,impressions:2500,clicks:100}],
    buyers: [{day:null,channel:null,campaign:null,creative:null,quantity:5},
      {day,channel:null,campaign:null,creative:null,quantity:5},
      {day:null,channel:campaign.channel,campaign:campaign.campaign,creative:null,quantity:5}],
    cohort: {visitors:30,signups:6},
  }
}

async function readBody(req) {
  let body = ''
  for await (const part of req) {
    body += part
    if (body.length > 64_000) throw new Error('Fixture payload excede o limite.')
  }
  return body ? JSON.parse(body) : {}
}

async function fixture(req,res,next) {
  const url = new URL(req.url,origin)
  if (url.pathname === '/homologacao-growth') {
    const choice = url.searchParams.get('mode')
    if (['populated','empty','loading','error'].includes(choice)) {
      mode = choice
      res.writeHead(303,{location:'/admin'})
      return res.end()
    }
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
    return res.end('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Growth Analytics · Homologação</title><body style="font:18px system-ui;max-width:48rem;margin:3rem auto;padding:1rem"><h1>Growth Analytics · Homologação local</h1><p>Dados fictícios. Use <code>homologacao@example.invalid</code> e a senha <code>growth-fixture</code> no painel.</p><ul><li><a href="?mode=populated">Relatório preenchido</a></li><li><a href="?mode=empty">Sem dados</a></li><li><a href="?mode=loading">Carregando por 15 segundos</a></li><li><a href="?mode=error">Erro simulado</a></li></ul></body></html>')
  }
  if (!url.pathname.startsWith(prefix + '/')) return next()
  const path = url.pathname.slice(prefix.length)
  try {
    if (path === '/auth/v1/token') {
      const body = await readBody(req)
      return body.email === email && body.password === password ? json(res,session()) :
        json(res,{code:'invalid_credentials',msg:'Credenciais inválidas da fixture.'},400)
    }
    if (path === '/auth/v1/user') return json(res,session().user)
    if (path === '/rest/v1/rpc/admin_metrics') return json(res,{
      visitantes:0,cliques_compra:0,leads:0,dia1:0,dia2:0,dia7:0,
      vendas:[],fundadores:0,aceite:{},reembolsos:0,renovacoes:0,
    })
    if (path === '/rest/v1/rpc/admin_utm_options') return json(res,{sources:[],campaigns:[]})
    if (path === '/rest/v1/rpc/admin_growth_report') {
      const {p_from,p_to} = await readBody(req)
      const state = mode
      if (state === 'loading') await new Promise(resolve => setTimeout(resolve,15000))
      if (state === 'error') return json(res,{message:'Falha simulada na consulta do relatório.',code:'P0001'},500)
      return json(res,state === 'empty' ? {facts:[],costs:[],buyers:[],cohort:{visitors:0,signups:0}} : growth(p_from,p_to))
    }
    if (req.method !== 'GET') return json(res,{message:'Homologação visual em modo somente leitura.'},403)
    return json(res,[])
  } catch {
    return json(res,{message:'Entrada inválida na fixture de homologação.'},400)
  }
}

const server = await createServer({
  server: {host:'127.0.0.1',port,strictPort:true},
  plugins: [{
    name:'growth-homologation-local',
    configureServer(vite) { vite.middlewares.use((req,res,next)=>void fixture(req,res,next)) },
    transformIndexHtml() {
      return [{tag:'aside',attrs:{style:'position:fixed;z-index:9999;left:0;right:0;bottom:0;padding:6px;text-align:center;background:#16233b;color:#fff;font:12px system-ui;pointer-events:none'},children:'HOMOLOGAÇÃO LOCAL · DADOS FICTÍCIOS',injectTo:'body'}]
    },
  }],
})
await server.listen()
console.log('Growth Analytics · ' + origin + '/homologacao-growth')
