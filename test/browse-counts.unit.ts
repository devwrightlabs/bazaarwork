import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { browseCategoryCounts, filterBrowseGigs } from '../src/lib/browseCounts'
import type { Gig } from '../src/types'

const all = Array.from({ length: 125 }, (_, i) => ({
  id: String(i),
  category: ['design', 'development', 'writing'][i % 3],
  rating: i % 2 === 0 ? 5 : 3,
  deliveryDays: i % 4 === 0 ? 10 : 3,
}) as Gig)

for (const minRating of [0, 4]) {
  for (const days of [3, 30]) {
    const matching = all.filter(g => g.rating >= minRating && g.deliveryDays <= days)
    for (const category of [undefined, 'design', 'development', 'writing', 'empty']) {
      const selected = category ? all.filter(g => g.category === category) : all
      const counts = browseCategoryCounts(all, selected, category, minRating, days)
      assert.equal(counts.total, matching.length)
      for (const slug of ['design', 'development', 'writing', 'empty']) {
        const expected = all.filter(g => g.category === slug && g.rating >= minRating && g.deliveryDays <= days)
        assert.equal(counts.byCategory.get(slug) ?? 0, expected.length)
      }
      const header = filterBrowseGigs(selected, minRating, days).length
      assert.equal(category ? counts.byCategory.get(category) : counts.total, header)
    }
  }
}
console.log('ok - browse category counts match results under combined filters')

const browseSource = readFileSync(new URL('../src/pages/Browse.tsx', import.meta.url), 'utf8')
assert.ok(browseSource.includes("Results for “<span style={{ color: '#E0A458' }}>{query}</span>”"), 'Search heading uses matching opening and closing curly quotes')
console.log('ok - browse search heading uses matching curly quotes')
