/**
 * Honest reputation stats.
 *
 * Every public rating, review count, and completed-order count is derived from
 * actual on-platform rows (reviews + completed orders) instead of stored
 * baseline counters. This guarantees that gig pages, seller profiles, cards,
 * and dashboards can never contradict each other (e.g. "48 reviews" next to
 * "Reviews (0)", or "0.0 ★" next to "342 delivered").
 */

export interface ReviewStatRow {
  gigId: string | null
  targetId: string
  role: string
  rating: number
}

export interface CompletedOrderRow {
  sellerId: string
}

export interface RatingAgg {
  rating: number
  count: number
}

export interface ReputationIndex {
  gigReviews: Map<string, RatingAgg>
  sellerReviews: Map<string, RatingAgg>
  clientReviews: Map<string, RatingAgg>
  sellerCompleted: Map<string, number>
}

function addRating(map: Map<string, RatingAgg>, key: string, rating: number) {
  const cur = map.get(key) ?? { rating: 0, count: 0 }
  map.set(key, { rating: cur.rating + rating, count: cur.count + 1 })
}

function finalize(map: Map<string, RatingAgg>) {
  for (const [k, v] of map) {
    map.set(k, { rating: v.count ? Math.round((v.rating / v.count) * 10) / 10 : 0, count: v.count })
  }
}

export function buildReputationIndex(reviewRows: ReviewStatRow[], completedOrders: CompletedOrderRow[]): ReputationIndex {
  const idx: ReputationIndex = {
    gigReviews: new Map(),
    sellerReviews: new Map(),
    clientReviews: new Map(),
    sellerCompleted: new Map(),
  }
  for (const r of reviewRows) {
    if (r.role === 'freelancer') {
      if (r.gigId) addRating(idx.gigReviews, r.gigId, r.rating)
      addRating(idx.sellerReviews, r.targetId, r.rating)
    } else if (r.role === 'client') {
      addRating(idx.clientReviews, r.targetId, r.rating)
    }
  }
  finalize(idx.gigReviews)
  finalize(idx.sellerReviews)
  finalize(idx.clientReviews)
  for (const o of completedOrders) {
    idx.sellerCompleted.set(o.sellerId, (idx.sellerCompleted.get(o.sellerId) ?? 0) + 1)
  }
  return idx
}

export function honestGigStats(idx: ReputationIndex, gigId: string): { rating: number; reviewCount: number } {
  const agg = idx.gigReviews.get(gigId)
  return { rating: agg?.rating ?? 0, reviewCount: agg?.count ?? 0 }
}

export interface HonestUserStats {
  sellerRating: number
  sellerReviewCount: number
  clientRating: number
  clientReviewCount: number
  completedOrders: number
}

export function honestUserStats(idx: ReputationIndex, userId: string): HonestUserStats {
  const s = idx.sellerReviews.get(userId)
  const c = idx.clientReviews.get(userId)
  return {
    sellerRating: s?.rating ?? 0,
    sellerReviewCount: s?.count ?? 0,
    clientRating: c?.rating ?? 0,
    clientReviewCount: c?.count ?? 0,
    completedOrders: idx.sellerCompleted.get(userId) ?? 0,
  }
}

/** Seller level label that never claims "Top Rated" without real on-platform reviews. */
export function honestSellerLevel(level: string, stats: Pick<HonestUserStats, 'sellerReviewCount' | 'completedOrders'>): string {
  if (stats.sellerReviewCount === 0 && stats.completedOrders === 0) return 'New'
  return level
}
