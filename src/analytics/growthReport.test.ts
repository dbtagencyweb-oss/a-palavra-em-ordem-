import { describe, expect, it } from 'vitest'
import { growthTags } from './growthTags'
import { costHeader, csvCell, previewGrowthCosts, summarizeGrowth, type Cost, type Fact } from './growthReport'

const cost: Cost={day:'2026-12-08',channel:'meta',campaign:'fundador',adset:'',creative:'',amount:30,impressions:200,clicks:10}
const sale: Fact={day:cost.day,kind:'purchase',offer:'fundador',currency:'BRL',channel:'meta',campaign:'fundador',
  adset:'a',creative:'v1',partner:'',medium:'paid_social',after_signup:false,sale_day:cost.day,quantity:1,amount:97,priced:1,granted:1}

describe('Growth Analytics',()=>{
  it('accepts commercial tags while dropping IDs, email addresses and audience preferences',()=>{
    const tags=growthTags(new URLSearchParams('utm_source=Meta&utm_id=42&utm_term=pessoa%40exemplo.com&utm_content=publico-crente&partner_code=igreja-01&fbclid=x&other=y'))
    expect(tags).toEqual({utm_source:'meta',utm_id:'42',partner_code:'igreja-01'})
  })
  it('computes media ROI operands using only paid, matching sales and unique buyers',()=>{
    const stats=summarizeGrowth({facts:[sale,{...sale,kind:'refunded'},{...sale,medium:'organic'},{...sale,partner:'p1'}],costs:[cost]},1)
    expect(stats).toMatchObject({gross:291,returned:97,netAfterRefunds:194,roas:97/30,roasNet:0,cpa:30,ctr:.05,cpc:3})
  })
  it('reconciles the five-sale homologation fixture and one full refund',()=>{
    const budget = {...cost,amount:100}
    const orders = {...sale,quantity:5,amount:485,priced:5,granted:5}
    expect(summarizeGrowth({facts:[orders],costs:[budget]},5)).toMatchObject({
      spend:100,approved:5,gross:485,cpa:20,roas:4.85,
    })
    const fullRefund = {...sale,kind:'refunded',granted:0}
    const result = summarizeGrowth({facts:[{...orders,reversed:1},fullRefund],costs:[budget]},5)
    expect(result).toMatchObject({gross:485,returned:97,netAfterRefunds:388,refunds:1,refundRate:.2,cpa:20,roasNet:3.88})
    expect(result.approved-result.refunds).toBe(4)
    const withOtherChannels = summarizeGrowth({facts:[orders,{...sale,medium:'organic'},
      {...sale,channel:'nao_atribuido',campaign:'',medium:''}],costs:[budget]},5)
    expect(withOtherChannels).toMatchObject({gross:679,cpa:20,roas:4.85})
  })
  it('drops unexpanded ad-platform macros and accepts resolved commercial codes',()=>{
    expect(growthTags(new URLSearchParams('campaign_id={{campaign.id}}&adset_id=%7B%7Badset.id%7D%7D&ad_id=123456789012345&placement=Instagram_Stories')))
      .toEqual({ad_id:'123456789012345',placement:'instagram_stories'})
  })
  it('keeps unsupported currency and unmatched paid reversals out of monetary estimates',()=>{
    expect(summarizeGrowth({facts:[{...sale,currency:'USD'}],costs:[cost]}).gross).toBeNull()
    const stats=summarizeGrowth({facts:[sale,{...sale,kind:'chargeback',sale_day:'2026-11-01'}],costs:[cost]})
    expect(stats.roasNet).toBeNull()
    expect(stats.cpa).toBeNull()
  })
  it('rejects overlapping cost grains and duplicate rows while keeping decimal precision',()=>{
    const row='2026-12-08;meta;fundador;;;30,25;200;10'
    const list=previewGrowthCosts([costHeader,row,row,'2026-12-08;meta;fundador;a;v1;3;10;1'].join('\n'))
    expect(list.rows[0].amount).toBe(30.25)
    expect(list.errors).toHaveLength(2)
    expect(csvCell('=1+2')).toBe('"\'=1+2"')
  })
})
