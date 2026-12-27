import assert from 'node:assert/strict'
import {
  MAX_SAVED_SEARCHES,
  applyClientFilters,
  defaultSearchName,
  describeFilters,
  filtersFromSearchParams,
  loadSavedSearches,
  markSavedSearchChecked,
  newMatchesSince,
  normalizeFilters,
  removeSavedSearch,
  renameSavedSearch,
  saveSearch,
  savedSearchPath,
  SAVED_SEARCHES_KEY,
} from '../src/lib/savedSearches'
import {
  checkInquiryAttachments,
  inquiryAttachmentUrlAllowed,
  safeStoredInquiryAttachments,
} from '../shared/inquiryAttachments'

let passed = 0
function test(name: string, fn: () => void) {
  fn()
  passed++
  console.log('ok - ' + name)
}

function memoryStorage(initial?: string) {
  const map = new Map<string, string>()
  if (initial !== undefined) map.set(SAVED_SEARCHES_KEY, initial)
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v) },
  }
}

const logo = { category: 'design', query: 'logo', minBudget: 20, maxBudget: 200, sort: 'rating' as const, minRating: 4, deliveryDays: 7 }

test('a saved search round-trips through its link with every filter', () => {
  const path = savedSearchPath(logo)
  const [base, qs] = path.split('?')
  assert.equal(base, '/browse/design')
  const parsed = filtersFromSearchParams(new URLSearchParams(qs), 'design')
  assert.deepEqual(parsed, logo)
  assert.equal(filtersFromSearchParams(new URLSearchParams('q=logo'), undefined), null)
})

test('invalid filter values fall back to defaults', () => {
  const f = normalizeFilters({ minBudget: 'abc', maxBudget: 9999, sort: 'weird', minRating: 2, deliveryDays: 5 })
  assert.deepEqual(f, { category: '', query: '', minBudget: 0, maxBudget: 500, sort: 'relevance', minRating: 0, deliveryDays: 30 })
})

test('saving stores the search, names it from its filters, and rejects duplicates', () => {
  const storage = memoryStorage()
  const first = saveSearch(logo, { categoryName: 'Design', now: new Date('2026-12-20T10:00:00Z'), storage })
  assert.ok(first.ok)
  assert.equal(first.duplicate, false)
  assert.equal(first.search.name, '"logo" · Design · 20-200 Pi · Up to 7 days · 4.0+ stars · Highest rated')
  const again = saveSearch({ ...logo, query: 'LOGO' }, { storage })
  assert.ok(again.ok && again.duplicate)
  assert.equal(loadSavedSearches(storage).length, 1)
})

test('an empty search is not saved and the limit is enforced', () => {
  const storage = memoryStorage()
  const empty = saveSearch({ category: '', query: '', minBudget: 0, maxBudget: 500, sort: 'relevance', minRating: 0, deliveryDays: 30 }, { storage })
  assert.ok(!empty.ok && empty.reason === 'empty')
  for (let i = 0; i < MAX_SAVED_SEARCHES; i++) {
    assert.ok(saveSearch({ ...logo, query: 'q' + i }, { storage }).ok)
  }
  const over = saveSearch({ ...logo, query: 'one more' }, { storage })
  assert.ok(!over.ok && over.reason === 'limit')
})

test('storage failures are reported instead of pretending the search was saved', () => {
  const broken = { getItem: () => null, setItem: () => { throw new Error('quota') } }
  const result = saveSearch(logo, { storage: broken })
  assert.ok(!result.ok && result.reason === 'storage')
  assert.deepEqual(loadSavedSearches({ getItem: () => '{bad json', setItem: () => {} }), [])
})

test('rename, remove, and mark checked update only that search', () => {
  const storage = memoryStorage()
  const a = saveSearch(logo, { now: new Date('2026-12-20T10:00:00Z'), storage })
  const b = saveSearch({ ...logo, query: 'banner' }, { now: new Date('2026-12-20T10:00:00Z'), storage })
  assert.ok(a.ok && b.ok)
  renameSavedSearch(a.search.id, '  Logo hunt ', storage)
  markSavedSearchChecked(a.search.id, new Date('2026-12-26T10:00:00Z'), storage)
  let list = loadSavedSearches(storage)
  const ra = list.find((s) => s.id === a.search.id)!
  const rb = list.find((s) => s.id === b.search.id)!
  assert.equal(ra.name, 'Logo hunt')
  assert.equal(ra.lastCheckedAt, '2026-12-26T10:00:00.000Z')
  assert.equal(rb.lastCheckedAt, '2026-12-20T10:00:00.000Z')
  list = removeSavedSearch(b.search.id, storage)
  assert.deepEqual(list.map((s) => s.id), [a.search.id])
})

test('corrupt stored entries are skipped', () => {
  const storage = memoryStorage(JSON.stringify([null, 4, { name: 'no id' }, { id: 'x', query: 'ok', minRating: 4.5 }]))
  const list = loadSavedSearches(storage)
  assert.equal(list.length, 1)
  assert.equal(list[0].minRating, 4.5)
})

test('new matches count only gigs listed after the last check that pass the client filters', () => {
  const gigs = [
    { id: 'old', title: 'Old', category: 'design', rating: 5, deliveryDays: 3, createdAt: '2026-12-19T00:00:00Z' },
    { id: 'new', title: 'New', category: 'design', rating: 4.8, deliveryDays: 5, createdAt: '2026-12-22T00:00:00Z' },
    { id: 'lowrated', title: 'Low', category: 'design', rating: 3, deliveryDays: 5, createdAt: '2026-12-23T00:00:00Z' },
    { id: 'slow', title: 'Slow', category: 'design', rating: 5, deliveryDays: 14, createdAt: '2026-12-23T00:00:00Z' },
    { id: 'inactive', title: 'Gone', category: 'design', rating: 5, deliveryDays: 2, createdAt: '2026-12-23T00:00:00Z', active: false },
  ]
  assert.deepEqual(newMatchesSince(gigs, logo, '2026-12-20T10:00:00Z').map((g) => g.id), ['new'])
  assert.equal(applyClientFilters(gigs, logo).length, 2)
  assert.deepEqual(describeFilters({ ...logo, category: '' }), ['"logo"', '20-200 Pi', 'Up to 7 days', '4.0+ stars', 'Highest rated'])
  assert.equal(defaultSearchName({ ...logo, category: '', query: '', minBudget: 0, maxBudget: 300, sort: 'relevance', minRating: 0, deliveryDays: 30 }), 'Up to 300 Pi')
})

test('attachment link rules match the Worker rules', () => {
  assert.equal(inquiryAttachmentUrlAllowed('https://example.com/brief.txt', 'text/plain', 'brief.txt'), true)
  assert.equal(inquiryAttachmentUrlAllowed('https://user:pass@example.com/brief.txt', 'text/plain', 'brief.txt'), false)
  assert.equal(inquiryAttachmentUrlAllowed('http://example.com/x.png', 'image/png', 'x.png'), false)
  assert.equal(inquiryAttachmentUrlAllowed('javascript:alert(1)', 'image/png', 'x.png'), false)
  assert.equal(inquiryAttachmentUrlAllowed('data:application/pdf;base64,JVBERi0=', 'application/pdf', 'brief.pdf'), true)
  assert.equal(inquiryAttachmentUrlAllowed('data:text/html;base64,PHNjcmlwdD4=', 'text/html', 'page.html'), false)
  assert.equal(inquiryAttachmentUrlAllowed('data:image/svg+xml;base64,PHN2Zz4=', 'image/svg+xml', 'pic.svg'), false)
  assert.equal(inquiryAttachmentUrlAllowed('data:application/octet-stream;base64,AAAA', 'application/octet-stream', 'notes.md'), true)
  assert.equal(inquiryAttachmentUrlAllowed('data:;base64,AAAA', '', 'run.exe'), false)
})

test('stored attachments with unsafe URLs are dropped for display', () => {
  const stored = [
    { name: 'brief.pdf', mimeType: 'application/pdf', size: 10, url: 'data:application/pdf;base64,JVBERi0=' },
    { name: 'link.txt', mimeType: 'text/plain', size: 0, url: 'https://example.com/brief.txt' },
    { name: 'evil.png', mimeType: 'image/png', size: 10, url: 'javascript:alert(1)' },
    { name: 'page.html', mimeType: 'text/html', size: 10, url: 'data:text/html;base64,PHNjcmlwdD4=' },
    'not-an-object',
  ]
  assert.deepEqual(safeStoredInquiryAttachments(stored).map((a) => a.name), ['brief.pdf', 'link.txt'])
  assert.deepEqual(safeStoredInquiryAttachments(JSON.stringify(stored)).map((a) => a.name), ['brief.pdf', 'link.txt'])
  assert.deepEqual(safeStoredInquiryAttachments('{"url":"javascript:alert(1)"}'), [])
  assert.deepEqual(safeStoredInquiryAttachments('not json'), [])
  assert.deepEqual(safeStoredInquiryAttachments(null), [])
})

test('attachments being sent are rejected when a link is unsafe', () => {
  const ok = checkInquiryAttachments([{ name: 'brief.pdf', mimeType: 'application/pdf', size: 10, url: 'data:application/pdf;base64,JVBERi0=' }])
  assert.ok(ok.ok && ok.attachments.length === 1)
  const bad = checkInquiryAttachments([{ name: 'evil.png', mimeType: 'image/png', size: 10, url: 'javascript:alert(1)' }])
  assert.ok(!bad.ok)
  assert.ok(checkInquiryAttachments(undefined).ok)
  assert.ok(!checkInquiryAttachments([1, 2, 3, 4]).ok)
})

console.log('\n' + passed + ' saved search and attachment tests passed')
