import type { Gig } from '../types'

export function filterBrowseGigs(gigs: Gig[], minRating: number, deliveryDays: number): Gig[] {
  return gigs.filter((g) => g.rating >= minRating && g.deliveryDays <= deliveryDays)
}

export function browseCategoryCounts(
  all: Gig[],
  selected: Gig[],
  category: string | undefined,
  minRating: number,
  deliveryDays: number,
): { total: number; byCategory: Map<string, number> } {
  const matching = filterBrowseGigs(all, minRating, deliveryDays)
  const byCategory = new Map<string, number>()
  for (const g of matching) byCategory.set(g.category, (byCategory.get(g.category) ?? 0) + 1)
  const selectedCount = filterBrowseGigs(selected, minRating, deliveryDays).length
  if (category) byCategory.set(category, selectedCount)
  return { total: category ? matching.length : selectedCount, byCategory }
}
