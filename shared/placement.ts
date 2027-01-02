import { compareOnTimeScores } from './marketplace'

export interface PlacedBoost {
  gigId: string
  placement: string
}

export function placementRank(placement: string | null | undefined): number {
  return placement === 'homepage_spotlight' ? 2 : placement === 'category_pin' ? 1 : 0
}

/** Keep the first boost for each gig unless a later one is a homepage spotlight. */
export function selectBoostsByGig<T extends PlacedBoost>(boosts: T[]): Map<string, T> {
  const byGig = new Map<string, T>()
  for (const boost of boosts) {
    const previous = byGig.get(boost.gigId)
    if (!previous || (boost.placement === 'homepage_spotlight' && previous.placement !== 'homepage_spotlight')) {
      byGig.set(boost.gigId, boost)
    }
  }
  return byGig
}

/**
 * Apply sponsored placement to an already sorted list, in place.
 * Explicit sorts override sponsored placement; on_time uses sponsored placement only as a tiebreaker.
 * Only the default sort applies spotlight, category pin, and featured placement.
 * Monetization work must not change this without a CTO review.
 */
export function applySponsoredPlacement<T>(
  list: T[],
  sort: string | undefined,
  placementOf: (item: T) => string | null | undefined,
  onTimeOf: (item: T) => number | null | undefined,
): T[] {
  if (!sort) {
    return list.sort((a, b) => placementRank(placementOf(b)) - placementRank(placementOf(a)))
  }
  if (sort === 'on_time') {
    return list.sort((a, b) =>
      compareOnTimeScores(onTimeOf(a), onTimeOf(b)) ||
      placementRank(placementOf(b)) - placementRank(placementOf(a)),
    )
  }
  return list
}
