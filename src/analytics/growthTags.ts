export const GROWTH_FIELDS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id',
  'campaign_id', 'adset_id', 'ad_id', 'creative_id', 'placement', 'partner_code', 'referral_code'] as const
export type GrowthTags = Partial<Record<(typeof GROWTH_FIELDS)[number], string>>

export function growthTags(params: URLSearchParams): GrowthTags {
  const tags: GrowthTags = {}
  for (const key of GROWTH_FIELDS) {
    const value = params.get(key)?.trim().toLowerCase()
    if (value && /^[a-z0-9][a-z0-9._-]{0,79}$/.test(value) &&
      !/^publico-/.test(value) && !/^\d{11}$/.test(value)) tags[key] = value
  }
  return tags
}

export function hasGrowthSource(tags: GrowthTags) {
  return Boolean(tags.utm_source || tags.partner_code || tags.referral_code)
}
