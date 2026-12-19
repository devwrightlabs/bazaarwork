export interface GigPackageTier {
  name: string
  description: string
  price: number
  deliveryDays: number
  revisions: number
  features: string[]
}

export interface NormalizedGigPackages {
  basic: GigPackageTier
  standard: GigPackageTier
  pro: GigPackageTier
  /** Backwards-compatible alias mirroring pro */
  premium: GigPackageTier
}

export interface PortfolioItem {
  id?: string
  title: string
  description?: string
  category?: string
  imageUrl?: string
  linkUrl?: string
  /** Backwards-compatible alias for linkUrl */
  url?: string
}

export interface InquiryAttachment {
  name: string
  mimeType: string
  size: number
  url: string
}

export type CanonicalTier = 'basic' | 'standard' | 'pro'

export function normalizeTierKey(tier: string): CanonicalTier {
  if (tier === 'basic') return 'basic'
  if (tier === 'standard') return 'standard'
  return 'pro'
}

export function normalizeGigPackages(
  raw: Record<string, GigPackageTier> | null | undefined,
): NormalizedGigPackages {
  const fallback: GigPackageTier = {
    name: 'Basic',
    description: '',
    price: 10,
    deliveryDays: 3,
    revisions: 2,
    features: [],
  }
  const basic: GigPackageTier = { ...fallback, ...(raw?.basic ?? {}), name: raw?.basic?.name || 'Basic' }
  const standard: GigPackageTier = {
    ...fallback,
    ...(raw?.standard ?? basic),
    name: raw?.standard?.name || 'Standard',
  }
  const proSource = raw?.pro ?? raw?.premium ?? standard
  const pro: GigPackageTier = {
    ...fallback,
    ...proSource,
    name: proSource?.name && proSource.name !== 'Premium' ? proSource.name : 'Pro',
  }
  return { basic, standard, pro, premium: pro }
}

export function getPackageForTier(
  raw: Record<string, GigPackageTier> | null | undefined,
  tier: string,
): GigPackageTier {
  const pkgs = normalizeGigPackages(raw)
  const key = normalizeTierKey(tier)
  return pkgs[key]
}

export interface OnTimeStats {
  onTimeDeliveryScore: number
  onTimeOrders: number
  totalDeliveredOrders: number
}

const MS_PER_DAY = 24 * 60 * 60 * 1000

export function computeOnTimeScore(
  sellerOrders: Array<{
    fundedAt: Date | string | null | undefined
    deliveredAt: Date | string | null | undefined
    deliveryDays: number
  }>,
  historicalCompletedOrders = 0,
): OnTimeStats {
  let onTime = 0
  let delivered = 0
  for (const o of sellerOrders) {
    if (!o.deliveredAt || !o.fundedAt) continue
    delivered++
    const fundedMs = new Date(o.fundedAt).getTime()
    const deliveredMs = new Date(o.deliveredAt).getTime()
    const deadlineMs = fundedMs + Math.max(1, o.deliveryDays) * MS_PER_DAY
    if (!Number.isNaN(fundedMs) && !Number.isNaN(deliveredMs) && deliveredMs <= deadlineMs) {
      onTime++
    }
  }
  if (delivered === 0) {
    // Seeded/established sellers with historical completed orders start with a 98% baseline; new sellers 100%.
    const baseline = historicalCompletedOrders > 0 ? 98 : 100
    return {
      onTimeDeliveryScore: baseline,
      onTimeOrders: historicalCompletedOrders,
      totalDeliveredOrders: historicalCompletedOrders,
    }
  }
  const score = Math.round((onTime / delivered) * 100)
  return {
    onTimeDeliveryScore: Math.max(0, Math.min(100, score)),
    onTimeOrders: onTime,
    totalDeliveredOrders: delivered,
  }
}

export function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function injectGigMetaTags(
  html: string,
  gig: { id: string; title: string; description: string; image: string; pricePi: number; sellerName: string },
  origin: string,
): string {
  const safeTitle = escapeHtmlAttr(`${gig.title} — ${gig.pricePi} π on BazaarWork`)
  const safeDesc = escapeHtmlAttr(
    `Hire ${gig.sellerName} on BazaarWork (Pi Network): ${gig.description.slice(0, 150)}`,
  )
  const safeImage = escapeHtmlAttr(gig.image)
  const safeUrl = escapeHtmlAttr(`${origin}/gig/${gig.id}`)

  const metaTags = [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="BazaarWork" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:image" content="${safeImage}" />`,
    `<meta property="og:url" content="${safeUrl}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<meta name="twitter:image" content="${safeImage}" />`,
  ].join('\n    ')

  return html.replace('</head>', `    ${metaTags}\n  </head>`)
}
