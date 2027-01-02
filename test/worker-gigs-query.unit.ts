import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import worker from '../cloudflare/worker'
import { parsePagination } from '../shared/pagination'

const proc = spawn('python3', [new URL('./sqlite-bridge.py', import.meta.url).pathname], { stdio: ['pipe', 'pipe', 'inherit'] })
const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]()
let queue: Promise<unknown> = Promise.resolve()
function db(req: Record<string, unknown>): Promise<any> {
  const next = queue.then(async () => {
    proc.stdin.write(JSON.stringify(req) + '\n')
    const result = JSON.parse((await lines.next()).value as string)
    if (!result.ok) throw new Error(result.error)
    return result
  })
  queue = next.catch(() => undefined)
  return next
}
const run = (sql: string, params: unknown[] = []) => db({ op: 'run', sql, params })

type Query = { sql: string; params: unknown[]; rows: Record<string, unknown>[] }
let queries: Query[] = []
const D1 = {
  prepare(sql: string) {
    const wrap = (params: unknown[] = []): any => {
      const execute = async () => {
        if (params.length > 100) throw new Error('D1 bind limit exceeded')
        const rows = (await db({ op: 'all', sql, params })).rows as Record<string, unknown>[]
        queries.push({ sql, params, rows })
        return rows
      }
      return {
        bind: (...args: unknown[]) => wrap(args),
        all: async () => ({ results: await execute(), success: true }),
        first: async () => (await execute())[0] ?? null,
        run: async () => ({ success: true, meta: (await run(sql, params)) }),
      }
    }
    return wrap()
  },
}
const env: any = { DB: D1, ASSETS: { fetch: async () => new Response('', { status: 404 }) }, SESSION_SECRET: 'local-gigs-query-test', PI_MODE: 'live' }

type Listing = { id: string; sellerId: string; seller?: Record<string, unknown> & { onTimeDeliveryScore: number | null } }
async function get(path: string): Promise<{ status: number; data: Listing[] }> {
  queries = []
  const res = await worker.fetch(new Request('https://bazaarwork.test' + path, { headers: {} }), env)
  return { status: res.status, data: await res.json() as Listing[] }
}

let passed = 0
async function test(name: string, fn: () => Promise<void>) {
  await fn()
  passed++
  console.log('ok - ' + name)
}

const fixtureUrl = new URL('./fixtures/worker-gigs-before.json', import.meta.url)
const cases: Array<[string, string, number, number | undefined]> = [
  ['default', '', 0, undefined],
  ['on_time', 'sort=on_time', 0, undefined],
  ['newest', 'sort=newest', 0, undefined],
  ['budget_asc', 'sort=budget_asc', 0, undefined],
  ['budget_desc', 'sort=budget_desc', 0, undefined],
  ['rating', 'sort=rating', 0, undefined],
  ['search', 'q=logo', 0, undefined],
  ['category', 'category=writing', 0, undefined],
  ['budget filter', 'minBudget=20&maxBudget=40', 0, undefined],
  ['combined filters', 'q=logo&category=design&minBudget=10&maxBudget=30&sort=on_time', 0, undefined],
  ['empty', 'q=nothing-matches', 0, undefined],
]

try {
  await db({ op: 'exec', sql: readFileSync(new URL('../cloudflare/d1-schema.sql', import.meta.url), 'utf8') })
  for (let i = 0; i < 6; i++) {
    await run(
      'INSERT INTO users (id, pi_uid, username, display_name, avatar, bio, country, is_freelancer, skills, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
      ['s' + i, 'private-pi-' + i, 'seller' + i, 'Seller ' + i, '', 'Bio ' + i, 'Bahamas', '["design"]', '2026-11-01T00:00:00Z'],
    )
  }
  const gigs = [
    ['g0', 's0', 'Logo design', 'design', 10, 1],
    ['g1', 's1', 'Logo writing', 'writing', 20, 1],
    ['g2', 's2', 'Website', 'design', 30, 1],
    ['g3', 's0', 'Logo refresh', 'design', 40, 1],
    ['g4', 's3', 'Article', 'writing', 50, 1],
    ['g5', 's4', 'Inactive gig', 'design', 60, 0],
    ['g6', 's1', 'Brand', 'design', 25, 1],
  ] as const
  for (let i = 0; i < gigs.length; i++) {
    const [id, seller, title, category, price, active] = gigs[i]
    await run(
      'INSERT INTO gigs (id, seller_id, title, description, category, image, tags, packages, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, seller, title, 'Description ' + id, category, '', JSON.stringify(['tag' + i]), JSON.stringify({ basic: { price } }), active, '2026-12-0' + (i + 1) + 'T00:00:00Z'],
    )
  }
  const orders = [
    ['o0', 'g0', 's0', '2026-12-02T00:00:00Z'],
    ['o1', 'g1', 's1', '2026-12-05T00:00:00Z'],
    ['o2', 'g2', 's2', '2026-12-02T00:00:00Z'],
    ['o3', 'g2', 's2', '2026-12-05T00:00:00Z'],
    ['o4', 'g5', 's4', '2026-12-02T00:00:00Z'],
  ]
  for (const [id, gig, seller, delivered] of orders) {
    await run(
      "INSERT INTO orders (id, gig_id, buyer_id, seller_id, package_tier, title, amount_pi, delivery_days, status, created_at, funded_at, delivered_at) VALUES (?, ?, 's5', ?, 'basic', 'Order', 10, 2, 'completed', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z', ?)",
      [id, gig, seller, delivered],
    )
  }
  await run("INSERT INTO reviews (id, order_id, gig_id, author_id, target_id, role, rating, created_at) VALUES ('r0', 'o0', 'g0', 's5', 's0', 'buyer', 4, '2026-12-03T00:00:00Z')")

  const actual: Record<string, Listing[]> = {}
  if (process.env.CAPTURE_GIGS_BASELINE === '1') {
    for (const [name, query] of cases) {
      const res = await get('/api/gigs' + (query ? '?' + query : ''))
      assert.equal(res.status, 200)
      actual[name] = res.data
    }
    writeFileSync(fixtureUrl, JSON.stringify(actual, null, 2) + '\n')
  } else {
    const original = JSON.parse(readFileSync(fixtureUrl, 'utf8')) as Record<string, Listing[]>
    // The historical fixture has no boosts. Express and Worker now return the same sponsorship fields.
    const before: Record<string, Listing[]> = Object.fromEntries(Object.entries(original).map(([name, rows]) => [
      name,
      rows.map(row => ({ ...row, isSponsored: false, sponsoredPlacement: null, boostId: null, boostImpressions: 0, boostClicks: 0 })),
    ]))

    function assertScoped(data: Listing[], sort?: string) {
      const expected = [...new Set(data.map(g => g.sellerId))].sort()
      const userQueries = queries.filter(q => /\bFROM\s+users\b/i.test(q.sql))
      const deliveryQueries = queries.filter(q => /\bFROM\s+orders\b/i.test(q.sql) && /delivered_at/i.test(q.sql))
      assert.equal(userQueries.length > 0, expected.length > 0)
      for (const q of userQueries) {
        assert.match(q.sql, /WHERE id IN \(/i)
        assert.doesNotMatch(q.sql, /\*|pi_uid|is_client|created_at/i)
        assert.ok(q.params.length <= 100)
        for (const row of q.rows) {
          for (const field of ['pi_uid', 'is_client', 'created_at']) assert.equal(field in row, false)
        }
      }
      assert.deepEqual(userQueries.flatMap(q => q.params.map(String)).sort(), expected)
      for (const q of deliveryQueries) {
        assert.match(q.sql, /seller_id IN \(/i)
        assert.ok(q.params.length <= 100)
      }
      if (sort !== 'on_time') {
        assert.deepEqual([...new Set(deliveryQueries.flatMap(q => q.params.map(String)))].sort(), expected)
      } else {
        const filteredAllowed = new Set(['s0', 's1', 's2', 's3'])
        for (const q of deliveryQueries) for (const id of q.params) assert.ok(filteredAllowed.has(String(id)))
      }
      for (const gig of data) {
        if (!gig.seller) continue
        for (const field of ['piUid', 'pi_uid', 'isClient', 'createdAt']) assert.equal(field in gig.seller, false)
      }
    }

    for (const [name, query] of cases) {
      await test('Worker gigs match previous results: ' + name, async () => {
        const res = await get('/api/gigs' + (query ? '?' + query : ''))
        assert.equal(res.status, 200)
        assert.deepEqual(res.data, before[name])
        for (const gig of res.data) assert.deepEqual(Object.keys(gig), ['id', 'sellerId', 'title', 'description', 'category', 'image', 'tags', 'pricingMode', 'packages', 'deliveryDays', 'active', 'featured', 'rating', 'reviewCount', 'createdAt', 'seller', 'isSponsored', 'sponsoredPlacement', 'boostId', 'boostImpressions', 'boostClicks'])
        assertScoped(res.data, new URLSearchParams(query).get('sort') ?? undefined)
      })
    }

    for (const name of ['default', 'on_time', 'search']) {
      const query = cases.find(c => c[0] === name)![1]
      await test('Worker gigs paginate and load only returned sellers: ' + name, async () => {
        for (const [offset, limit] of [[0, 2], [1, 2], [2, 2], [20, 2]]) {
          const params = new URLSearchParams(query)
          params.set('limit', String(limit))
          params.set('offset', String(offset))
          const res = await get('/api/gigs?' + params.toString())
          assert.equal(res.status, 200)
          assert.deepEqual(res.data, before[name].slice(offset, offset + limit))
          assertScoped(res.data, params.get('sort') ?? undefined)
        }
        const page = new URLSearchParams(query)
        page.set('page', '2')
        page.set('limit', '2')
        const res = await get('/api/gigs?' + page.toString())
        assert.deepEqual(res.data, before[name].slice(2, 4))
        assertScoped(res.data, page.get('sort') ?? undefined)
      })
    }

    await test('Worker rejects invalid pagination parameters with a fixed 400 response', async () => {
      const bad = ['-1', '-10', 'NaN', '', '1.5', '1.0', '.5', 'Infinity', 'abc', ' 1', '+1', '1e2', '9007199254740992', '999999999999999999999']
      const checkInvalid = async (query: string) => {
        const res = await worker.fetch(new Request('https://bazaarwork.test/api/gigs?' + query), env)
        assert.equal(res.status, 400, query)
        assert.deepEqual(await res.json(), { error: 'Invalid pagination parameters.' }, query)
      }
      for (const name of ['limit', 'offset', 'page']) {
        for (const value of bad) {
          await checkInvalid(new URLSearchParams({ [name]: value }).toString())
          assert.throws(() => parsePagination({ [name]: value }), { status: 400, message: 'Invalid pagination parameters.' })
        }
        await checkInvalid(name)
        await checkInvalid(name + '=1&' + name + '=2')
      }
      await checkInvalid('limit=0')
      await checkInvalid('limit=00')
      await checkInvalid('page=0')
      await checkInvalid('page=00')
      await checkInvalid('page=1&offset=0')
      await checkInvalid('page=2&offset=3&limit=2')
      assert.throws(() => parsePagination({ page: '1', offset: '0' }), { status: 400, message: 'Invalid pagination parameters.' })
    })

    await test('Worker accepts minimum valid pagination values', async () => {
      const all = before.default
      const offset = await get('/api/gigs?offset=0')
      assert.equal(offset.status, 200)
      assert.deepEqual(offset.data, all)
      const limit = await get('/api/gigs?limit=1')
      assert.equal(limit.status, 200)
      assert.deepEqual(limit.data, all.slice(0, 1))
      const page = await get('/api/gigs?page=1')
      assert.equal(page.status, 200)
      assert.deepEqual(page.data, all.slice(0, 20))
      const safe = await get('/api/gigs?offset=' + Number.MAX_SAFE_INTEGER)
      assert.equal(safe.status, 200)
      assert.deepEqual(safe.data, [])
    })

    await test('Worker unpaginated responses are byte-identical to the before fixture', async () => {
      for (const [name, query] of cases) {
        const raw = await worker.fetch(new Request('https://bazaarwork.test/api/gigs' + (query ? '?' + query : '')), env)
        assert.equal(raw.status, 200)
        const actualBytes = new Uint8Array(await raw.arrayBuffer())
        const expectedBytes = new TextEncoder().encode(JSON.stringify(before[name]))
        assert.equal(actualBytes.length, expectedBytes.length, name)
        assert.ok(actualBytes.every((byte, i) => byte === expectedBytes[i]), name)
      }
    })

    await test('Worker gigs split seller queries to respect the D1 bind limit', async () => {
      const statements: string[] = []
      for (let i = 0; i < 185; i++) {
        statements.push("INSERT INTO users (id, pi_uid, username, display_name, avatar, created_at) VALUES ('bulk" + i + "', 'private-bulk" + i + "', 'bulk" + i + "', 'Bulk " + i + "', '', '2026-11-01T00:00:00Z');")
        statements.push("INSERT INTO gigs (id, seller_id, title, description, category, image, packages, created_at) VALUES ('bulk" + i + "', 'bulk" + i + "', 'Bulk listing', '', 'bulk', '', '{}', '2026-12-10T00:00:00Z');")
      }
      await db({ op: 'exec', sql: statements.join('\n') })
      const res = await get('/api/gigs?category=bulk')
      assert.equal(res.status, 200)
      assert.equal(res.data.length, 185)
      assertScoped(res.data)
      assert.equal(queries.filter(q => /\bFROM\s+users\b/i.test(q.sql)).length, 3)
      const paged = await get('/api/gigs?category=bulk&limit=100&offset=90')
      assert.equal(paged.status, 200)
      assert.deepEqual(paged.data, res.data.slice(90, 190))
      assertScoped(paged.data)
    })
    await test('Worker caps pagination limits at 100 and leaves unpaginated results complete', async () => {
      const full = await get('/api/gigs?category=bulk')
      assert.equal(full.status, 200)
      assert.equal(full.data.length, 185)
      for (const limit of ['101', '1000', String(Number.MAX_SAFE_INTEGER)]) {
        const res = await get('/api/gigs?category=bulk&limit=' + limit)
        assert.equal(res.status, 200)
        assert.equal(res.data.length, 100)
        assert.deepEqual(res.data, full.data.slice(0, 100))
        assertScoped(res.data)
      }
      const second = await get('/api/gigs?category=bulk&limit=1000&page=2')
      assert.equal(second.status, 200)
      assert.deepEqual(second.data, full.data.slice(100, 200))
      const offset = await get('/api/gigs?category=bulk&limit=101&offset=10')
      assert.deepEqual(offset.data, full.data.slice(10, 110))
      const exact = await get('/api/gigs?category=bulk&limit=100')
      assert.equal(exact.data.length, 100)

    })

    await test('Worker offset without limit defaults to 20 listings', async () => {
      const full = await get('/api/gigs?category=bulk')
      for (const offset of [0, 3, 180, 200]) {
        const res = await get('/api/gigs?category=bulk&offset=' + offset)
        assert.equal(res.status, 200)
        assert.deepEqual(res.data, full.data.slice(offset, offset + 20))
        assertScoped(res.data)
      }
      const byOffset = await get('/api/gigs?category=bulk&offset=20')
      const byPage = await get('/api/gigs?category=bulk&page=2')
      assert.deepEqual(byOffset.data, byPage.data)
      assert.deepEqual(parsePagination({ offset: '2' }), { offset: 2, limit: 20 })
      assert.equal(parsePagination({}), null)
      assert.equal(full.data.length, 185)
    })

    console.log(passed + ' Worker gigs query tests passed')
  }
} finally {
  proc.stdin.end()
  proc.kill()
}
