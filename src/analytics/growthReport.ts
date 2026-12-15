export type Fact = {
  day: string; kind: string; offer: string | null; currency: string | null; channel: string
  campaign: string; adset: string; creative: string; partner: string; medium: string; after_signup: boolean; sale_day: string | null
  quantity: number; amount: number | null; priced: number; granted: number; reversed?: number
}
export type Cost = {
  day: string; channel: string; campaign: string; adset: string; creative: string
  amount: number; impressions: number | null; clicks: number | null
}
export type BuyerCount = {day: string | null; channel: string | null; campaign: string | null; creative: string | null; quantity: number}
export type GrowthReport = { facts: Fact[]; costs: Cost[]; buyers?: BuyerCount[]; cohort?: {visitors:number;signups:number} }
export const ratio = (a: number | null, b: number | null) => a !== null && b !== null && b > 0 ? a / b : null
const count = (facts: Fact[]) => facts.reduce((n, row) => n + row.quantity, 0)
const paidMedium = /^(paid|paid_social|paid_search|display|cpc|ppc|cpm)$/
const compatible = (f: Fact, c: Cost) => f.channel === c.channel && f.campaign === c.campaign &&
  (!c.adset || f.adset === c.adset) && (!c.creative || f.creative === c.creative) && (f.sale_day ?? f.day) === c.day

const moneySum = (rows: Fact[]) => rows.some((f) => f.currency !== 'BRL' || f.priced !== f.quantity)
  ? null : rows.reduce((n, f) => n + Math.round(Number(f.amount ?? 0) * 100), 0) / 100
const mediaAmount = (rows: Cost[]) => rows.length ? rows.reduce((n, c) => n + Math.round(Number(c.amount) * 100), 0) / 100 : null
const knownCount = (rows: Cost[], key: 'clicks' | 'impressions') =>
  rows.length && rows.every((c) => c[key] != null) ? rows.reduce((n, c) => n + Number(c[key]), 0) : null

export function summarizeGrowth({ facts, costs, buyers }: GrowthReport, buyerCount = buyers?.find((r)=>r.day===null&&r.channel===null)?.quantity ?? null) {
  const sales = facts.filter((f) => f.kind === 'purchase')
  const refunds = facts.filter((f) => f.kind === 'refunded' || f.kind === 'chargeback')
  const signups = facts.filter((f) => f.kind === 'growth_signup_completed')
  const visits = facts.filter((f) => f.kind === 'growth_landing_view')
  const paid = (f: Fact) => !f.partner && paidMedium.test(f.medium)
  const paidSales = sales.filter((f) => paid(f) && costs.some((c) => compatible(f, c)))
  const paidRefunds = refunds.filter((f) => paid(f) && costs.some((c) => compatible(f,c)))
  const paidSignups = signups.filter((f) => paid(f) && costs.some((c) => compatible(f,c)))
  const spend = mediaAmount(costs)
  const gross = moneySum(sales)
  const returned = moneySum(refunds)
  const paidGross = moneySum(paidSales)
  const incompleteRefundMatch = refunds.some(f=>paid(f) && costs.some(c=>c.channel===f.channel && c.campaign===f.campaign) && !paidRefunds.includes(f))
  const paidReturned = incompleteRefundMatch ? null : moneySum(paidRefunds)
  const impressions = knownCount(costs, 'impressions')
  const clicks = knownCount(costs, 'clicks')
  return {
    gross, returned, netAfterRefunds: gross !== null && returned !== null ? gross - returned : null,
    spend, approved: count(sales), refunds: count(refunds), signups: count(signups), visits: count(visits),
    checkout: count(facts.filter((f) => f.kind === 'growth_checkout_clicked')),
    founderAccess: sales.filter((f) => f.offer === 'fundador').reduce((n,f) => n+f.granted,0),
    directSales: count(sales.filter((f) => !f.after_signup && f.channel !== 'nao_atribuido')),
    signupSales: count(sales.filter((f) => f.after_signup)),
    unattributed: count(sales.filter((f) => !f.after_signup && f.channel === 'nao_atribuido')),
    attributed: ratio(count(sales.filter((f) => f.channel !== 'nao_atribuido')), count(sales)),
    refundRate: ratio(sales.reduce((n,f)=>n+(f.reversed ?? 0),0),count(sales)),
    average: ratio(gross, count(sales)), cpl: ratio(spend, count(paidSignups)),
    cpa: ratio(spend, buyerCount), roas: ratio(paidGross, spend),
    roasNet: ratio(paidGross !== null && paidReturned !== null ? paidGross - paidReturned : null, spend),
    impressions, clicks, ctr: ratio(clicks, impressions), cpc: ratio(spend, clicks),
  }
}

const label = /^[a-z0-9][a-z0-9._-]{0,79}$/
export function parseGrowthCost(fields: string[]): Cost {
  if (fields.length !== 8) throw new Error('São esperadas oito colunas.')
  const [day, channel, campaign, adset, creative, amount, impressions, clicks] = fields.map((s) => s.trim().toLowerCase())
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0,10) !== day)
    throw new Error('Data inválida.')
  if (!label.test(channel) || !label.test(campaign) || (adset && !label.test(adset)) ||
    (creative && (!label.test(creative) || !adset))) throw new Error('Identificador ou nível inválido.')
  if (!/^\d{1,9}([.,]\d{1,2})?$/.test(amount)) throw new Error('Valor em BRL inválido.')
  const integer = (v: string) => {
    if (!v) return null
    if (!/^\d{1,10}$/.test(v) || Number(v)>1_000_000_000) throw new Error('Contagem inválida.')
    return Number(v)
  }
  const seen = integer(impressions)
  const clicked = integer(clicks)
  if (seen !== null && clicked !== null && clicked > seen) throw new Error('Cliques excedem impressões.')
  return { day, channel, campaign, adset, creative, amount:Number(amount.replace(',','.')), impressions:seen, clicks:clicked }
}

export const costHeader = 'data;canal;campanha;conjunto;criativo;valor_brl;impressoes;cliques'
export function previewGrowthCosts(csv: string) {
  const lines = csv.replace(/^\uFEFF/, '').trim().split(/\r?\n/)
  if (lines[0]?.toLowerCase() !== costHeader || lines.length<2 || lines.length>301)
    return { rows: [], errors: ['Use o cabeçalho do modelo e de 1 a 300 linhas.'] }
  const rows: Cost[] = []
  const errors: string[] = []
  const seen = new Set<string>()
  const levels = new Map<string,string>()
  lines.slice(1).forEach((line,i) => {
    try {
      const row = parseGrowthCost(line.split(';'))
      const group = [row.day,row.channel,row.campaign].join('/')
      const key = [group,row.adset,row.creative].join('/')
      const level = row.creative ? 'creative' : row.adset ? 'adset' : 'campaign'
      if (seen.has(key)) throw new Error('Linha duplicada.')
      if (levels.has(group) && levels.get(group)!==level) throw new Error('Custos em níveis diferentes.')
      seen.add(key)
      levels.set(group,level)
      rows.push(row)
    } catch (error) { errors.push('Linha ' + (i+2) + ' · ' + (error instanceof Error ? error.message : 'dados inválidos')) }
  })
  return { rows, errors }
}

export function csvCell(value: string | number | null) {
  const text = String(value ?? '')
  return '"' + (/^[=+@\t\r-]/.test(text) && typeof value === 'string' ? "'" : '') + text.replace(/"/g,'""') + '"'
}
