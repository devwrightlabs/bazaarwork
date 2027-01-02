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
  clearLegacySavedSearches,
  savedSearchesKey,
  writeSavedSearches,
} from '../src/lib/savedSearches'
import { api } from '../src/lib/api'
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
  if (initial !== undefined) map.set(savedSearchesKey('user_a')!, initial)
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v) },
    removeItem: (k: string) => { map.delete(k) },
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
  const first = saveSearch('user_a', logo, { categoryName: 'Design', now: new Date('2026-12-20T10:00:00Z'), storage })
  assert.ok(first.ok)
  assert.equal(first.duplicate, false)
  assert.equal(first.search.name, '"logo" · Design · 20-200 Pi · Up to 7 days · 4.0+ stars · Highest rated')
  const again = saveSearch('user_a', { ...logo, query: 'LOGO' }, { storage })
  assert.ok(again.ok && again.duplicate)
  assert.equal(loadSavedSearches('user_a', storage).length, 1)
})

test('an empty search is not saved and the limit is enforced', () => {
  const storage = memoryStorage()
  const empty = saveSearch('user_a', { category: '', query: '', minBudget: 0, maxBudget: 500, sort: 'relevance', minRating: 0, deliveryDays: 30 }, { storage })
  assert.ok(!empty.ok && empty.reason === 'empty')
  for (let i = 0; i < MAX_SAVED_SEARCHES; i++) {
    assert.ok(saveSearch('user_a', { ...logo, query: 'q' + i }, { storage }).ok)
  }
  const over = saveSearch('user_a', { ...logo, query: 'one more' }, { storage })
  assert.ok(!over.ok && over.reason === 'limit')
})

test('storage failures are reported instead of pretending the search was saved', () => {
  const broken = { getItem: () => null, setItem: () => { throw new Error('quota') }, removeItem: () => {} }
  const result = saveSearch('user_a', logo, { storage: broken })
  assert.ok(!result.ok && result.reason === 'storage')
  assert.deepEqual(loadSavedSearches('user_a', { getItem: (k: string) => k === SAVED_SEARCHES_KEY ? null : '{bad json', setItem: () => {}, removeItem: () => {} }), [])
})

test('rename, remove, and mark checked update only that search', () => {
  const storage = memoryStorage()
  const a = saveSearch('user_a', logo, { now: new Date('2026-12-20T10:00:00Z'), storage })
  const b = saveSearch('user_a', { ...logo, query: 'banner' }, { now: new Date('2026-12-20T10:00:00Z'), storage })
  assert.ok(a.ok && b.ok)
  renameSavedSearch('user_a', a.search.id, '  Logo hunt ', storage)
  markSavedSearchChecked('user_a', a.search.id, new Date('2026-12-26T10:00:00Z'), storage)
  let list = loadSavedSearches('user_a', storage)
  const ra = list.find((s) => s.id === a.search.id)!
  const rb = list.find((s) => s.id === b.search.id)!
  assert.equal(ra.name, 'Logo hunt')
  assert.equal(ra.lastCheckedAt, '2026-12-26T10:00:00.000Z')
  assert.equal(rb.lastCheckedAt, '2026-12-20T10:00:00.000Z')
  list = removeSavedSearch('user_a', b.search.id, storage)
  assert.deepEqual(list.map((s) => s.id), [a.search.id])
})

test('corrupt stored entries are skipped', () => {
  const storage = memoryStorage(JSON.stringify([null, 4, { name: 'no id' }, { id: 'x', query: 'ok', minRating: 4.5 }]))
  const list = loadSavedSearches('user_a', storage)
  assert.equal(list.length, 1)
  assert.equal(list[0].minRating, 4.5)
})


function accountFixture() {
  const map = new Map<string, string>()
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v) },
    removeItem: (k: string) => { map.delete(k) },
  }
  return { map, storage }
}

{
  const { map, storage } = accountFixture()
  let current: string | null = 'pi_uid_a'
  let aId = ''

  test('a user saves a search under their signed-in Pi uid', () => {
    const a = saveSearch(current, logo, { name: 'A private search', storage })
    assert.ok(a.ok)
    aId = a.search.id
    assert.equal(JSON.parse(map.get('bazaarwork_saved_searches_v2:pi_uid_a')!)[0].name, 'A private search')
    assert.equal(map.has(SAVED_SEARCHES_KEY), false)
  })

  test('signing out hides saved searches and prevents writes', () => {
    current = null
    const before = [...map.entries()]
    assert.deepEqual(loadSavedSearches(current, storage), [])
    const result = saveSearch(current, logo, { storage })
    assert.ok(!result.ok && result.reason === 'signed_out')
    assert.deepEqual(removeSavedSearch(current, aId, storage), [])
    assert.deepEqual(renameSavedSearch(current, aId, 'changed', storage), [])
    assert.deepEqual(markSavedSearchChecked(current, aId, new Date(), storage), [])
    assert.equal(writeSavedSearches(current, [], storage), false)
    assert.deepEqual(loadSavedSearches('', storage), [])
    assert.deepEqual(loadSavedSearches(undefined, storage), [])
    assert.deepEqual([...map.entries()], before)
  })

  test('user B neither sees nor changes user A searches', () => {
    current = 'pi_uid_b'
    assert.deepEqual(loadSavedSearches(current, storage), [])
    renameSavedSearch(current, aId, 'B changed A', storage)
    removeSavedSearch(current, aId, storage)
    markSavedSearchChecked(current, aId, new Date(), storage)
    const b = saveSearch(current, logo, { name: 'B private search', storage })
    assert.ok(b.ok && !b.duplicate)
    assert.deepEqual(loadSavedSearches(current, storage).map((s) => s.name), ['B private search'])
  })

  test('user A signs back in and sees only their own searches', () => {
    current = null
    assert.deepEqual(loadSavedSearches(current, storage), [])
    current = 'pi_uid_a'
    assert.deepEqual(loadSavedSearches(current, storage).map((s) => [s.id, s.name]), [[aId, 'A private search']])
    renameSavedSearch(current, aId, 'A renamed', storage)
    assert.deepEqual(loadSavedSearches('pi_uid_b', storage).map((s) => s.name), ['B private search'])
  })
}

test('legacy unscoped searches are discarded without assigning them to a user', () => {
  for (const uid of [null, 'pi_uid_a']) {
    for (const legacy of [JSON.stringify([{ id: 'old', query: 'private legacy search' }]), '{bad json']) {
      const { map, storage } = accountFixture()
      assert.ok(saveSearch('pi_uid_b', logo, { name: 'B saved', storage }).ok)
      storage.setItem('bw_session_token', 'test-session')
      storage.setItem('unrelated', 'keep')
      storage.setItem(SAVED_SEARCHES_KEY, legacy)
      assert.deepEqual(loadSavedSearches(uid, storage), [])
      assert.equal(map.has(SAVED_SEARCHES_KEY), false)
      assert.equal(storage.getItem('bw_session_token'), 'test-session')
      assert.equal(storage.getItem('unrelated'), 'keep')
      assert.deepEqual(loadSavedSearches('pi_uid_b', storage).map((s) => s.name), ['B saved'])
    }
  }
  const { map, storage } = accountFixture()
  storage.setItem(SAVED_SEARCHES_KEY, '[]')
  clearLegacySavedSearches(storage)
  clearLegacySavedSearches(storage)
  assert.equal(map.size, 0)
  clearLegacySavedSearches(null)
});

test('legacy cleanup failures do not expose legacy searches or crash', () => {
  let removed = false
  const storage = {
    getItem: (k: string) => k === SAVED_SEARCHES_KEY ? JSON.stringify([{ id: 'old', name: 'Legacy private' }]) : null,
    setItem: () => {},
    removeItem: () => { removed = true; throw new Error('denied') },
  }
  assert.deepEqual(loadSavedSearches(null, storage), [])
  assert.deepEqual(loadSavedSearches('pi_uid_a', storage), [])
  assert.equal(removed, true)
})

test('distinct Pi uids produce distinct storage keys', () => {
  const uids = ['a:b', 'a%3Ab', 'a b', '__proto__', 'constructor']
  assert.equal(new Set(uids.map(savedSearchesKey)).size, uids.length)
  assert.equal(savedSearchesKey('   '), null)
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


// The client encodes seller IDs as one path segment.
{
  const originalFetch = globalThis.fetch
  const calls: string[] = []
  try {
    globalThis.fetch = (async (input: string | URL | Request) => {
      calls.push(String(input))
      return new Response(JSON.stringify({ user: {}, gigs: [], reviews: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }) as typeof fetch
    await api.user('seller_alex')
    const special = 'seller/name ?x=1#fragment%20'
    await api.user(special)
    test('api.user encodes the seller ID as a single path segment', () => {
      assert.deepEqual(calls, [
        '/api/sellers/seller_alex',
        '/api/sellers/seller%2Fname%20%3Fx%3D1%23fragment%2520',
      ])
    })
  } finally {
    globalThis.fetch = originalFetch
  }
}


{
  const { AUTH_SYNC_KEY, AUTH_SYNC_CHANNEL, publishAuthChange, subscribeAuthChanges } = await import('../src/lib/authSync')
  const g = globalThis as Record<string, unknown>
  const previousWindow = g.window
  const hadWindow = 'window' in g
  const previousChannel = g.BroadcastChannel
  const map = new Map<string, string>()
  const listeners = new Set<(e: unknown) => void>()
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v) },
    removeItem: (k: string) => { map.delete(k) },
  }
  g.window = {
    localStorage: storage,
    addEventListener: (type: string, fn: (e: unknown) => void) => { if (type === 'storage') listeners.add(fn) },
    removeEventListener: (type: string, fn: (e: unknown) => void) => { if (type === 'storage') listeners.delete(fn) },
  }
  const OriginalChannel = previousChannel as typeof BroadcastChannel
  const channels: BroadcastChannel[] = []
  // Wrap channels so the test closes every channel and exits cleanly.
  class TrackedChannel extends OriginalChannel {
    constructor(name: string) { super(name); channels.push(this) }
  }
  g.BroadcastChannel = TrackedChannel
  const received: Array<{ type: string }> = []
  let unsubscribe = () => {}
  try {
    unsubscribe = subscribeAuthChanges((change) => { received.push(change) })
    const wait = () => new Promise((resolve) => setTimeout(resolve, 30))
    publishAuthChange({ type: 'signout' })
    await wait()
    const dedupValue = map.get(AUTH_SYNC_KEY)!
    for (const fn of listeners) fn({ key: AUTH_SYNC_KEY, newValue: dedupValue, storageArea: storage })
    test('cross-tab sign-out notification is delivered once across both transports', () => {
      assert.deepEqual(received.map((c) => c.type), ['signout'])
      assert.equal(dedupValue.includes('sessionToken'), false)
    });

    received.length = 0
    for (const fn of listeners) fn({ key: 'bw_session_token', newValue: null, storageArea: storage });
    for (const fn of listeners) fn({ key: 'bw_session_token', newValue: 'user_b.signature', storageArea: storage });
    for (const fn of listeners) fn({ key: 'unrelated', newValue: 'x', storageArea: storage });
    for (const fn of listeners) fn({ key: 'bw_session_token', newValue: null, storageArea: {} });
    test('session storage events report sign-out and account changes only for shared storage', () => {
      assert.deepEqual(received, [{ type: 'signout' }, { type: 'signin', userId: 'user_b' }])
    });

    unsubscribe();
    received.length = 0;
    g.BroadcastChannel = undefined;
    unsubscribe = subscribeAuthChanges((change) => { received.push(change) });
    publishAuthChange({ type: 'signin', userId: 'user_b', piUid: 'pi_b' });
    for (const fn of listeners) fn({ key: AUTH_SYNC_KEY, newValue: map.get(AUTH_SYNC_KEY), storageArea: storage });
    test('cross-tab account changes still work through storage without BroadcastChannel', () => {
      assert.equal(received.length, 1);
      assert.equal(received[0].type, 'signin');
      assert.ok(AUTH_SYNC_CHANNEL);
    });

    unsubscribe();
    test('cross-tab authentication listener is removed on cleanup', () => {
      assert.equal(listeners.size, 0);
    });
  } finally {
    unsubscribe();
    for (const channel of channels) channel.close();
    g.BroadcastChannel = previousChannel;
    if (hadWindow) g.window = previousWindow;
    else delete g.window;
  }
}

console.log('\n' + passed + ' saved search and attachment tests passed')
