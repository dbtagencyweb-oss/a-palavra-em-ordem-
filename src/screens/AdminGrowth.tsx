import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { GROWTH_FIELDS, growthTags } from '../analytics/growthTags'
import { costHeader, csvCell, parseGrowthCost, previewGrowthCosts, ratio, summarizeGrowth, type Cost, type GrowthReport } from '../analytics/growthReport'
import { getSupabase } from '../lib/supabase'

const input = 'block w-full min-w-0 rounded-btn border border-line bg-paper px-2 py-2 text-sm text-ink'
const button = 'rounded-btn border border-line px-3 py-2 text-sm font-semibold'
const card = 'rounded-card border border-line bg-card p-4'
const num = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2})
const brl = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'})
const value = (n: number | null, kind: 'money' | 'pct' | 'x' | 'num' = 'num') =>
  n === null ? 'Sem dados' : kind === 'money' ? brl.format(n) : kind === 'pct' ? num.format(n*100)+'%' : num.format(n)+(kind==='x'?'×':'')
const dateKey = (date: Date) => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(date)
const offsetDay = (date: string, offset: number) => {
  const d = new Date(date + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate()+offset)
  return d.toISOString().slice(0,10)
}

function download(name: string, url: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
}

function csvDownload(name: string, rows: (string | number | null)[][]) {
  const url = URL.createObjectURL(new Blob(['\ufeff', rows.map((r)=>r.map(csvCell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
  download(name,url)
  setTimeout(()=> URL.revokeObjectURL(url),1000)
}

type Group = { channel: string; campaign: string; creative: string; totals: ReturnType<typeof summarizeGrowth> }
function grouping(data: GrowthReport, creative: boolean) {
  const groups = new Map<string, { channel:string; campaign:string; creative:string; data:GrowthReport }>()
  function group(channel: string, campaign: string, asset: string) {
    const creativeId = creative ? asset : ''
    const key = JSON.stringify([channel,campaign,creativeId])
    const current = groups.get(key) ?? { channel,campaign,creative:creativeId,data:{facts:[],costs:[]}}
    groups.set(key,current)
    return current.data
  }
  for (const f of data.facts) group(f.channel,f.campaign,f.creative).facts.push(f)
  for (const c of data.costs) group(c.channel,c.campaign,c.creative).costs.push(c)
  return Array.from(groups.values(), ({data: report,...keys})=>({...keys, totals:summarizeGrowth(report,
    data.buyers?.find((r)=>r.day===null&&r.channel===keys.channel&&r.campaign===keys.campaign&&r.creative===(creative?keys.creative:null))?.quantity ?? null)}))
}

const columns: {heading:string; read:(g:Group)=>number|null; style?:'money'|'pct'|'x'}[] = [
  {heading:'Investimento',read:g=>g.totals.spend,style:'money'},
  {heading:'Impressões',read:g=>g.totals.impressions},
  {heading:'Cliques de anúncios',read:g=>g.totals.clicks},
  {heading:'CTR',read:g=>g.totals.ctr,style:'pct'},
  {heading:'CPC',read:g=>g.totals.cpc,style:'money'},
  {heading:'Visitas',read:g=>g.totals.visits},
  {heading:'Cadastros',read:g=>g.totals.signups},
  {heading:'Cliques no checkout',read:g=>g.totals.checkout},
  {heading:'Vendas',read:g=>g.totals.approved},
  {heading:'Faturamento',read:g=>g.totals.gross,style:'money'},
  {heading:'CPL',read:g=>g.totals.cpl,style:'money'},
  {heading:'CPA',read:g=>g.totals.cpa,style:'money'},
  {heading:'ROAS bruto',read:g=>g.totals.roas,style:'x'},
]

export function AdminGrowth() {
  const today = dateKey(new Date())
  const [from,setFrom] = useState(offsetDay(today,-29))
  const [to,setTo] = useState(today)
  const [model,setModel] = useState<'first'|'last'>('last')
  const [days,setDays] = useState(30)
  const [view,setView] = useState<'results'|'costs'|'links'>('results')
  const [data,setData] = useState<GrowthReport | null>(null)
  const [revision,setRevision] = useState(0)
  const [error,setError] = useState('')
  const [filters,setFilters] = useState({channel:'',campaign:'',creative:'',partner:'',offer:''})
  const [creative,setCreative] = useState(false)
  const [order,setOrder] = useState({index:9, ascending:false})
  useEffect(() => {
    let active = true
    setError('')
    setData(null)
    if (!from || !to || to<from) { setError('Selecione um período válido.'); return }
    void (async () => {
      try {
        const sb = await getSupabase()
        if (!sb) throw new Error('Supabase indisponível.')
        const response = await sb.rpc('admin_growth_report',{p_from:from,p_to:to,p_model:model,p_days:days,p_filters:filters})
        if (response.error) throw new Error(response.error.message)
        if (active) setData(response.data as GrowthReport)
      } catch (e) { if (active) setError(e instanceof Error ? e.message : 'Falha ao carregar dados.') }
    })()
    return ()=> { active=false }
  },[from,to,days,model,revision,filters])

  const filtered = useMemo<GrowthReport>(()=>({
    facts:(data?.facts ?? []).filter((row)=> Object.entries(filters).every(([key,v])=>!v || row[key as keyof typeof filters]===v)),
    costs:filters.partner || filters.offer ? [] : (data?.costs ?? []).filter((row)=>
      (!filters.channel || row.channel===filters.channel) && (!filters.campaign || row.campaign===filters.campaign) &&
      (!filters.creative || row.creative===filters.creative)),
    buyers: data?.buyers,
  }),[data,filters])
  const stats = summarizeGrowth(filtered)
  const groups = grouping(filtered,creative).sort((a,b)=>{
    const x=columns[order.index].read(a), y=columns[order.index].read(b)
    if (x===null) return y===null ? 0 : 1
    if (y===null) return -1
    return (x-y)*(order.ascending?1:-1)
  })
  const periods = [['Hoje',0,0],['Ontem',-1,-1],['7 dias',-6,0],['15 dias',-14,0],['30 dias',-29,0],['Mês atual',null,0]] as const
  const filterNames = {channel:'Canal',campaign:'Campanha',creative:'Criativo',partner:'Parceiro',offer:'Oferta'}
  const metrics = [
    ['Faturamento bruto',value(stats.gross,'money')],['Receita após reembolsos',value(stats.netAfterRefunds,'money')],
    ['Receita líquida conhecida','Sem dados'],['Investimento em mídia',value(stats.spend,'money')],
    ['Vendas aprovadas',value(stats.approved)],['Reembolsos e chargebacks',value(stats.refunds)],
    ['Taxa de devolução das vendas',value(stats.refundRate,'pct')],
    ['Ticket médio',value(stats.average,'money')],['Cadastros gratuitos',value(stats.signups)],
    ['Conversão da landing page',value(ratio(data?.cohort?.signups ?? null,data?.cohort?.visitors ?? null),'pct')],['CPL',value(stats.cpl,'money')],['CPA',value(stats.cpa,'money')],
    ['ROAS bruto',value(stats.roas,'x')],['ROAS após reembolsos',value(stats.roasNet,'x')],
    ['ROI','Sem dados'],['Margem de contribuição','Sem dados'],['Vendas atribuídas',value(stats.attributed,'pct')],
  ]
  return <section className="mx-5 space-y-4 pb-12" aria-label="Growth Analytics">
    <div className="rounded-card bg-ink p-4 text-paper">
      <h2 className="text-2xl font-display text-gold-soft">Growth Analytics</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {(['results','costs','links'] as const).map((k)=><button type="button" key={k} className={button+' aria-pressed:bg-gold-soft aria-pressed:text-ink'}
          aria-pressed={k===view} onClick={()=>setView(k)}>{ {results:'Resultados',costs:'Investimento',links:'Links e UTMs'}[k]}</button>)}
      </div>
    </div>
    {view==='costs' ? <GrowthCosts onSaved={()=>setRevision((x)=>x+1)} /> : view==='links' ? <GrowthLinks /> : <>
      <div className={card}>
        <div className="flex flex-wrap gap-1.5">
          {periods.map(([label,start,end])=><button key={label} type="button" className={button}
            onClick={()=>{setFrom(start===null?today.slice(0,7)+'-01':offsetDay(today,start));setTo(offsetDay(today,end))}}>{label}</button>)}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
          <label>De<input className={input} type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
          <label>Até<input className={input} type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
          <label>Atribuição<select className={input} value={model} onChange={e=>setModel(e.target.value==='first'?'first':'last')}><option value="last">Última origem</option><option value="first">Primeira origem</option></select></label>
          <label>Janela<select className={input} value={days} onChange={e=>setDays(Number(e.target.value))}><option value="30">30 dias</option><option value="15">15 dias</option><option value="7">7 dias</option></select></label>
          {(Object.keys(filterNames) as (keyof typeof filters)[]).map(k=>{
            const options = Array.from(new Set([filters[k],...(data?.facts ?? []).map(f=>f[k]),...(data?.costs ?? []).map(c=>k==='partner'||k==='offer'?'':c[k])].filter((v):v is string=>Boolean(v)))).sort()
            return <label key={k}>{filterNames[k]}<select className={input} value={filters[k]} onChange={e=>setFilters({...filters,[k]:e.target.value})}>
              <option value="">Todos</option>{options.map(v=><option key={v} value={v}>{v==='nao_atribuido'?'Não atribuído':v}</option>)}</select></label>
          })}
        </div>
        <p className="mt-2 text-xs text-ink-3">Datas no horário de São Paulo. Métricas de mídia dependem de investimento importado na granularidade correspondente.</p>
      </div>
      {error ? <p role="alert">{error}</p> : !data ? <p role="status">Carregando relatório…</p> : <>
        <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {metrics.map(([label,result])=><div key={label} className={card}><dt className="text-xs text-ink-3">{label}</dt><dd className="mt-1 text-lg font-semibold">{result}</dd></div>)}
        </dl>
        <div className={card}>
          <h3 className="font-semibold">Etapas comerciais no período</h3>
          <p className="mt-1 text-sm">Visitas {stats.visits} · Cadastros {stats.signups} · Cliques no checkout {stats.checkout} · Vendas {stats.approved} · Semeador liberado {stats.founderAccess}</p>
          <p className="mt-2 text-sm">Vendas com cadastro anterior identificado {stats.signupSales} · Com origem e sem cadastro anterior identificado {stats.directSales} · Sem origem identificada {stats.unattributed}</p>
          <p className="mt-2 text-xs text-ink-3">As etapas são contagens por data do evento. A conversão da landing considera visitantes com cadastro vinculado no período.</p>
        </div>
        <GrowthDaily data={filtered} />
        <div className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{creative?'Criativos':'Campanhas'}</h3>
            <div className="flex gap-2">
              <button className={button} type="button" onClick={()=>setCreative(!creative)}>{creative?'Ver campanhas':'Ver criativos'}</button>
              <button className={button} type="button" disabled={!groups.length} onClick={()=>csvDownload('growth-analytics.csv',[
                ['Canal','Campanha',...(creative?['Criativo']:[]),...columns.map(c=>c.heading)],
                ...groups.map(g=>[g.channel,g.campaign,...(creative?[g.creative]:[]),...columns.map(c=>c.read(g))]),
              ])}>Exportar CSV</button>
            </div>
          </div>
          {!groups.length ? <p className="mt-3">Sem dados no período selecionado.</p> : <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr><th className="p-2">Canal</th><th className="p-2">Campanha</th>{creative&&<th className="p-2">Criativo</th>}
                {columns.map((c,i)=><th key={c.heading} className="whitespace-nowrap p-2" aria-sort={order.index===i?order.ascending?'ascending':'descending':'none'}>
                  <button type="button" onClick={()=>setOrder({index:i,ascending:order.index===i&&!order.ascending})}>{c.heading}</button></th>)}
              </tr></thead>
              <tbody>{groups.map((g)=><tr key={JSON.stringify([g.channel,g.campaign,g.creative])} className="border-t border-line">
                <td className="p-2">{g.channel==='nao_atribuido'?'Não atribuído':g.channel}</td><td className="p-2">{g.campaign||'—'}</td>{creative&&<td className="p-2">{g.creative||'—'}</td>}
                {columns.map(c=><td key={c.heading} className="whitespace-nowrap p-2">{value(c.read(g),c.style)}</td>)}</tr>)}</tbody>
            </table>
          </div>}
        </div>
      </>}
    </>}
  </section>
}

function GrowthDaily({data}:{data:GrowthReport}) {
  const daily = Array.from(new Set([...data.facts.map(f=>f.day),...data.costs.map(c=>c.day)])).sort()
    .map(day=>({day,...summarizeGrowth({facts:data.facts.filter(f=>f.day===day),costs:data.costs.filter(c=>c.day===day)},
      data.buyers?.find((b)=>b.day===day && b.channel===null)?.quantity ?? null)}))
  if (!daily.length) return null
  const max = Math.max(1,...daily.flatMap(r=>[r.gross??0,r.spend??0]))
  return <div className={card}>
    <h3 className="font-semibold">Receita e mídia por dia</h3>
    <p className="mb-3 text-xs text-ink-3">Verde para faturamento bruto. Dourado para investimento em mídia.</p>
    <div className="max-h-80 space-y-3 overflow-auto">
      {daily.map(r=><div key={r.day} className="grid gap-1 text-xs sm:grid-cols-[6rem_1fr_12rem]">
        <time dateTime={r.day}>{r.day.split('-').reverse().join('/')}</time>
        <div aria-label={value(r.gross,'money')+' de receita e '+value(r.spend,'money')+' de mídia'}>
          <div className="mb-1 h-2 rounded bg-emerald-700" style={{width:100*(r.gross??0)/max+'%'}}/>
          <div className="h-2 rounded bg-amber-600" style={{width:100*(r.spend??0)/max+'%'}}/>
        </div>
        <span>{r.approved} vendas · {value(r.refundRate,'pct')} devolvidas · {value(r.attributed,'pct')} atribuídas · CPA {value(r.cpa,'money')} · ROAS {value(r.roas,'x')}</span>
      </div>)}
    </div>
    <h4 className="mt-4 text-sm font-semibold">Vendas por canal</h4>
    <ul className="mt-2 space-y-2 text-xs">{Array.from(new Set(data.facts.filter(f=>f.kind==='purchase').map(f=>f.channel))).sort().map(channel=>{
      const sales = data.facts.filter(f=>f.kind==='purchase' && f.channel===channel).reduce((n,f)=>n+f.quantity,0)
      const total = data.facts.filter(f=>f.kind==='purchase').reduce((n,f)=>n+f.quantity,0)
      return <li key={channel}><span>{channel==='nao_atribuido'?'Não atribuído':channel} · {sales}</span>
        <div className="h-2 rounded bg-emerald-700" style={{width:100*sales/total+'%'}} /></li>
    })}</ul>
  </div>
}

function GrowthCosts({onSaved}:{onSaved:()=>void}) {
  const names=['Data','Canal','Campanha','Conjunto','Criativo','Valor BRL','Impressões','Cliques']
  const [csv,setCsv] = useState('')
  const [preview,setPreview] = useState<ReturnType<typeof previewGrowthCosts> | null>(null)
  const [replace,setReplace] = useState(false)
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState('')
  async function save(rows: Cost[]) {
    setBusy(true)
    setMessage('')
    try {
      const sb = await getSupabase()
      if (!sb) throw new Error('Supabase indisponível.')
      const result = await sb.rpc('admin_growth_save_costs',{p_rows:rows,p_replace:replace})
      if (result.error) throw new Error(result.error.message)
      setMessage(String(result.data)+' registro(s) salvo(s).')
      setPreview(null)
      onSaved()
    } catch (e) { setMessage(e instanceof Error?e.message:'Falha ao salvar.') }
    finally { setBusy(false) }
  }
  function manual(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    try { void save([parseGrowthCost(names.map((_,i)=>String(fields.get('cost'+i)??'')))]) }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Dados inválidos.') }
  }
  return <div className={card}>
    <h3 className="font-semibold">Investimento em mídia</h3>
    <p className="my-2 text-sm">Use os mesmos códigos do link da campanha. Registre cada campanha e data em um único nível de detalhe.</p>
    <label className="mb-3 flex gap-2 text-sm"><input type="checkbox" checked={replace} onChange={e=>setReplace(e.target.checked)} />Substituir valores de chaves existentes</label>
    <form onSubmit={manual} className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {names.map((n,i)=><label key={n} className="text-sm">{n}
        <input className={input} name={'cost'+i} type={i===0?'date':'text'} required={[0,1,2,5].includes(i)} maxLength={80}/></label>)}
      <button className={button} type="submit" disabled={busy}>Salvar investimento</button>
    </form>
    <div className="mt-5 border-t border-line pt-4">
      <label className="block text-sm">Importar CSV
        <input className="mt-2 block max-w-full" type="file" accept=".csv,text/csv" onChange={async e=>{
          const f=e.target.files?.[0]
          if (!f) return
          if (f.size>150_000) { setMessage('Arquivo excede 150 KB.'); return }
          const content=await f.text(); setCsv(content); setPreview(previewGrowthCosts(content))
        }}/></label>
      <code className="mt-3 block break-all text-xs">{costHeader}</code>
      <textarea aria-label="Conteúdo CSV" className={input+' mt-2'} rows={4} value={csv} onChange={e=>{setCsv(e.target.value);setPreview(null)}}/>
      <button className={button+' mt-2'} type="button" onClick={()=>setPreview(previewGrowthCosts(csv))}>Prévia</button>
      {preview && <div className="mt-3 text-sm">
        <p>{preview.rows.length} linhas válidas</p>
        {preview.errors.length>0 && <ul>{preview.errors.map(err=><li key={err}>{err}</li>)}</ul>}
        {preview.rows.length>0 && <ul>{preview.rows.slice(0,5).map((r,i)=><li key={i}>{r.day} · {r.channel} · {r.campaign} · {value(r.amount,'money')}</li>)}</ul>}
        <button className={button+' mt-2'} type="button" disabled={busy||!!preview.errors.length||!preview.rows.length}
          onClick={()=>void save(preview.rows)}>Confirmar importação</button>
      </div>}
    </div>
    {message && <p role="status" className="mt-3 text-sm">{message}</p>}
  </div>
}

const templates = [
  ['Meta Ads','meta','paid_social'],['Google Ads','google','paid_search'],['Instagram orgânico','instagram','organic'],
  ['WhatsApp','whatsapp','messaging'],['YouTube','youtube','organic'],['Igrejas parceiras','parceiro','partner'],
  ['Afiliados','afiliado','affiliate'],['Eventos presenciais','evento','offline'],
]
type SavedLink = {id:string;label:string;url:string}
function GrowthLinks() {
  const [template,setTemplate] = useState(0)
  const [link,setLink] = useState('')
  const [label,setLabel] = useState('')
  const [message,setMessage] = useState('')
  const [saved,setSaved] = useState<SavedLink[]>([])
  const [qr,setQr] = useState('')
  const [busy,setBusy] = useState(false)
  useEffect(()=>{
    let alive=true
    void (async ()=>{
      const sb=await getSupabase()
      const result=await sb?.from('growth_links').select('id,label,url').order('created_at',{ascending:false}).limit(100)
      if (alive && result?.error) setMessage(result.error.message)
      else if (alive && result?.data) setSaved(result.data)
    })()
    return ()=>{alive=false}
  },[])
  async function displayQr(url:string) {
    setQr('')
    const {toDataURL} = await import('qrcode')
    setQr(await toDataURL(url,{width:900,margin:4,errorCorrectionLevel:'M'}))
  }
  function generate(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setMessage('')
    setLink('')
    setQr('')
    const fields = new FormData(e.currentTarget)
    try {
      const url = new URL(String(fields.get('destination')))
      if (!['https://apalavraemordem.com.br','https://app.apalavraemordem.com.br'].includes(url.origin) || url.username || url.password)
        throw new Error('Use um destino HTTPS da A Palavra em Ordem.')
      if (!['/','/lp','/lp/'].includes(url.pathname)) throw new Error('Use a página de vendas ou a entrada do app.')
      url.search=''
      url.hash=''
      const candidate=new URLSearchParams({
        utm_source:String(fields.get('source')||templates[template][1]),
        utm_medium:templates[template][2],utm_campaign:String(fields.get('campaign')??''),
        adset_id:String(fields.get('adset')??''),creative_id:String(fields.get('creative')??''),
        partner_code:String(fields.get('partner')??''),
      })
      const tags=growthTags(candidate)
      if ([...candidate].some(([k,v])=>v.trim() && !tags[k as (typeof GROWTH_FIELDS)[number]])) throw new Error('Use códigos alfanuméricos sem dados pessoais.')
      for(const [k,v] of Object.entries(tags)) url.searchParams.set(k,v)
      setLink(url.href)
      setLabel(String(fields.get('label')).trim())
      void displayQr(url.href).catch(()=>setMessage('O link foi criado. Não foi possível gerar o QR Code.'))
    } catch (err) { setMessage(err instanceof Error?err.message:'Destino inválido.') }
  }
  async function save() {
    setBusy(true)
    try {
      const sb=await getSupabase()
      if (!sb) throw new Error('Supabase indisponível.')
      const result=await sb.from('growth_links').insert({label,url:link}).select('id,label,url').single()
      if (result.error) throw new Error(result.error.message)
      setSaved((current)=>[result.data,...current])
      setMessage('Link salvo.')
    } catch (e) {setMessage(e instanceof Error?e.message:'Falha ao salvar.')}
    finally {setBusy(false)}
  }
  return <div className={card}>
    <h3 className="font-semibold">Central de links e UTMs</h3>
    <form className="mt-3 grid grid-cols-2 gap-2" onSubmit={generate}>
      <label>Canal<select className={input} value={template} onChange={e=>setTemplate(Number(e.target.value))}>{templates.map(([n],i)=><option key={n} value={i}>{n}</option>)}</select></label>
      <label>Identificação interna<input className={input} name="label" maxLength={100} required/></label>
      <label className="col-span-2">Destino<input className={input} name="destination" type="url" defaultValue="https://apalavraemordem.com.br/lp/" required/></label>
      {[['Origem','source'],['Campanha','campaign'],['Conjunto','adset'],['Criativo','creative'],['Código do parceiro','partner']].map(([n,k])=><label key={k}>{n}
        <input className={input} name={k} maxLength={80} required={k==='campaign'}/></label>)}
      <button className={button} type="submit">Gerar link</button>
    </form>
    {link && <div className="mt-4 space-y-2">
      <input className={input} aria-label="Link gerado" value={link} readOnly/>
      <button className={button} type="button" onClick={()=>void navigator.clipboard.writeText(link).then(()=>setMessage('Link copiado.')).catch(()=>setMessage('Selecione e copie o endereço.'))}>Copiar</button>
      <button className={button+' ml-2'} type="button" disabled={busy} onClick={()=>void save()}>Salvar no histórico</button>
      {qr && <div><img src={qr} width={160} height={160} alt="QR Code do link comercial"/>
        <button className={button} type="button" onClick={()=>download('campanha-apeo.png',qr)}>Baixar QR Code</button></div>}
    </div>}
    {message && <p role="status" className="mt-3">{message}</p>}
    {saved.length>0 && <ul className="mt-4 space-y-2">{saved.map(r=><li key={r.id} className="break-all text-sm">
      <button type="button" className="font-semibold underline" onClick={()=>{setLink(r.url);setLabel(r.label);void displayQr(r.url).catch(()=>setMessage('Falha ao gerar QR Code.'))}}>{r.label}</button> · {r.url}
    </li>)}</ul>}
  </div>
}
