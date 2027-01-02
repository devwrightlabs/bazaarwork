import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import express from 'express'
import request from 'supertest'
import worker from '../cloudflare/worker'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'pglite://memory://'

const dbModule = await import('../server/db')
await dbModule.initDb()
const { db, pool } = dbModule
const { users, gigs, orders, gigBoosts, reviews } = await import('../shared/schema')
const { createApiRouter } = await import('../server/routes')
const { apiErrorHandler } = await import('../server/apiErrorHandler')
const { sessionMiddleware } = await import('../server/auth')

const proc = spawn('python3', [new URL('./sqlite-bridge.py', import.meta.url).pathname], { stdio: ['pipe', 'pipe', 'inherit'] })
const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]()
let queue: Promise<unknown> = Promise.resolve()
function sqlite(req: Record<string, unknown>): Promise<any> {
  const next = queue.then(async () => {
    proc.stdin.write(JSON.stringify(req) + '\n')
    const result = JSON.parse((await lines.next()).value as string)
    if (!result.ok) throw new Error(result.error)
    return result
  })
  queue = next.catch(() => undefined)
  return next
}
const run = (sql: string, params: unknown[] = []) => sqlite({ op: 'run', sql, params })
const D1 = {
  prepare(sql: string) {
    const wrap = (params: unknown[] = []): any => ({
      bind: (...args: unknown[]) => wrap(args),
      all: async () => ({ results: (await sqlite({ op: 'all', sql, params })).rows, success: true }),
      first: async () => (await sqlite({ op: 'get', sql, params })).row ?? null,
      run: async () => ({ success: true, meta: await run(sql, params) }),
    })
    return wrap()
  },
}
const env: any = { DB: D1, ASSETS: { fetch: async () => new Response('', { status: 404 }) }, SESSION_SECRET: 'local-parity-test', PI_MODE: 'live' }

type Row = {
  id: string
  isSponsored: boolean
  sponsoredPlacement: string | null
}

let passed = 0
async function test(name: string, fn: () => Promise<void>) {
  await fn()
  passed++
  console.log('ok - ' + name)
}

try {
  await sqlite({ op: 'exec', sql: readFileSync(new URL('../cloudflare/d1-schema.sql', import.meta.url), 'utf8') })

  // id, price, rating, featured, on-time result, placement, boost state
  const fixture = [
    { id: 'a', price: 50, rating: 2, featured: false, onTime: false, placement: 'homepage_spotlight', state: 'active' },
    { id: 'b', price: 10, rating: 5, featured: false, onTime: true, placement: '', state: '' },
    { id: 'c', price: 40, rating: 3, featured: false, onTime: null, placement: 'category_pin', state: 'active' },
    { id: 'd', price: 30, rating: 4, featured: true, onTime: true, placement: '', state: '' },
    { id: 'e', price: 20, rating: 1, featured: false, onTime: false, placement: 'homepage_spotlight', state: 'expired' },
    { id: 'f', price: 60, rating: 3, featured: false, onTime: null, placement: 'homepage_spotlight', state: 'cancelled' },
  ]

  for (let i = 0; i < fixture.length; i++) {
    const f = fixture[i]
    const uid = 'u-' + f.id
    const created = new Date(Date.UTC(2026, 11, 10 + i)).toISOString()
    const pack = { name: 'Basic', description: '', price: f.price, deliveryDays: 2, revisions: 1, features: [] }
    const packages = { basic: pack, standard: pack, pro: pack }
    await db.insert(users).values({ id: uid, piUid: 'pi-' + uid, username: uid, displayName: uid, avatar: '' })
    await run('INSERT INTO users (id, pi_uid, username, display_name, avatar, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [uid, 'pi-' + uid, uid, uid, '', created])
    await db.insert(gigs).values({
      id: f.id, sellerId: uid, title: f.id, description: '', category: 'design', image: '',
      packages, featured: f.featured, rating: f.rating, reviewCount: 1, createdAt: new Date(created),
    })
    await run('INSERT INTO gigs (id, seller_id, title, description, category, image, packages, featured, rating, review_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)',
      [f.id, uid, f.id, '', 'design', '', JSON.stringify(packages), f.featured ? 1 : 0, f.rating, created])

    const funded = '2026-12-01T00:00:00.000Z'
    const delivered = f.onTime === false ? '2026-12-05T00:00:00.000Z' : '2026-12-02T00:00:00.000Z'
    const actualDelivered = f.onTime === null ? null : delivered
    const orderId = 'o-' + f.id
    await db.insert(orders).values({
      id: orderId, gigId: f.id, buyerId: uid, sellerId: uid, packageTier: 'basic', title: f.id,
      amountPi: f.price, deliveryDays: 2, status: 'completed', fundedAt: new Date(funded),
      deliveredAt: actualDelivered ? new Date(actualDelivered) : null,
    })
    await run("INSERT INTO orders (id, gig_id, buyer_id, seller_id, package_tier, title, amount_pi, delivery_days, status, created_at, funded_at, delivered_at) VALUES (?, ?, ?, ?, 'basic', ?, ?, 2, 'completed', ?, ?, ?)",
      [orderId, f.id, uid, uid, f.id, f.price, funded, funded, actualDelivered])

    await db.insert(reviews).values({ id: 'r-' + f.id, orderId, gigId: f.id, authorId: uid, targetId: uid, role: 'freelancer', rating: f.rating } as any)
    await run("INSERT INTO reviews (id, order_id, gig_id, author_id, target_id, role, rating, created_at) VALUES (?, ?, ?, ?, ?, 'freelancer', ?, ?)",
      ['r-' + f.id, orderId, f.id, uid, uid, f.rating, created])

    if (f.placement) {
      const expires = new Date(Date.now() + (f.state === 'expired' ? -86400000 : 86400000))
      const status = f.state === 'cancelled' ? 'cancelled' : 'active'
      await db.insert(gigBoosts).values({
        id: 'b-' + f.id, gigId: f.id, sellerId: uid, placement: f.placement, pricePi: 5,
        impressions: 2, clicks: 1, expiresAt: expires, status, createdAt: new Date(created),
      })
      await run('INSERT INTO gig_boosts (id, gig_id, seller_id, placement, price_pi, impressions, clicks, expires_at, status, created_at) VALUES (?, ?, ?, ?, 5, 2, 1, ?, ?, ?)',
        ['b-' + f.id, f.id, uid, f.placement, expires.toISOString(), status, created])
    }
  }

  // A second, lower-priority boost must not replace the homepage spotlight.
  const future = new Date(Date.now() + 86400000)
  await db.insert(gigBoosts).values({
    id: 'b-a-secondary', gigId: 'a', sellerId: 'u-a', placement: 'category_pin', pricePi: 5,
    expiresAt: future, status: 'active', createdAt: new Date('2026-12-20T00:00:00Z'),
  })
  await run("INSERT INTO gig_boosts (id, gig_id, seller_id, placement, price_pi, expires_at, status, created_at) VALUES ('b-a-secondary', 'a', 'u-a', 'category_pin', 5, ?, 'active', '2026-12-20T00:00:00Z')",
    [future.toISOString()])

  const app = express()
  app.use(sessionMiddleware())
  app.use('/api', createApiRouter())
  app.use('/api', apiErrorHandler)

  async function both(query = '') {
    const ex = await request(app).get('/api/gigs' + (query ? '?' + query : ''))
    const wr = await worker.fetch(new Request('https://bazaarwork.test/api/gigs' + (query ? '?' + query : '')), env)
    const expressData = ex.body as Row[]
    const workerData = await wr.json() as Row[]
    assert.equal(ex.status, wr.status, query + ': ' + JSON.stringify({ express: expressData, worker: workerData }))
    return { status: ex.status, express: expressData, worker: workerData, expressText: ex.text }
  }
  const ids = (rows: Row[]) => rows.map(r => r.id)
  const sponsorship = (rows: Row[]) => rows.map(r => ({
    id: r.id, isSponsored: r.isSponsored, sponsoredPlacement: r.sponsoredPlacement,
  }))

  const expected: Array<[string, string[]]> = [
    ['', ['a', 'c', 'd', 'f', 'e', 'b']],
    ['sort=newest', ['f', 'e', 'd', 'c', 'b', 'a']],
    ['sort=budget_asc', ['b', 'e', 'd', 'c', 'a', 'f']],
    ['sort=budget_desc', ['f', 'a', 'c', 'd', 'e', 'b']],
    ['sort=rating', ['b', 'd', 'f', 'c', 'a', 'e']],
    ['sort=on_time', ['d', 'b', 'a', 'e', 'c', 'f']],
  ]

  await test('Express and Worker public gig and seller responses never expose private boost fields', async () => {
    const privateKeys = new Set(['boostImpressions', 'boostClicks', 'boostId'])
    function walk(value: unknown, location: string): void {
      if (Array.isArray(value)) {
        value.forEach((item, i) => walk(item, location + '[' + i + ']'))
      } else if (value !== null && typeof value === 'object') {
        for (const [key, child] of Object.entries(value)) {
          assert.equal(privateKeys.has(key), false, 'Private boost field at ' + location + '.' + key)
          walk(child, location + '.' + key)
        }
      }
    }

    const paths = ['/api/gigs', '/api/gigs?limit=2', '/api/gigs?sort=newest', '/api/gigs?sort=on_time']
    for (const f of fixture) {
      paths.push('/api/gigs/' + f.id, '/api/sellers/u-' + f.id, '/api/users/u-' + f.id)
    }
    for (const path of paths) {
      const ex = await request(app).get(path)
      const wr = await worker.fetch(new Request('https://bazaarwork.test' + path), env)
      assert.equal(ex.status, 200, 'Express ' + path)
      assert.equal(wr.status, 200, 'Worker ' + path)
      const responses: Array<[string, any]> = [['Express', ex.body], ['Worker', await wr.json()]]
      for (const [backend, data] of responses) {
        const location = backend + ' ' + path
        if (path.startsWith('/api/gigs?') || path === '/api/gigs') {
          assert.ok(Array.isArray(data) && data.length > 0, location)
          for (const gig of data) {
            const f = fixture.find(item => item.id === gig.id)!
            const active = f.state === 'active'
            assert.equal(gig.isSponsored, active, location)
            assert.equal(gig.sponsoredPlacement, active ? f.placement : null, location)
          }
        } else if (path.startsWith('/api/gigs/')) {
          assert.equal(data.id, path.split('/').pop(), location)
        } else {
          assert.equal(data.user.id, path.split('/').pop(), location)
          assert.ok(data.gigs.length > 0, location)
        }
        walk(data, location)
      }
    }
  })

  for (const [query, order] of expected) {
    await test('Express and Worker return the same order for ' + (query || 'the default sort'), async () => {
      const res = await both(query)
      assert.equal(res.status, 200)
      assert.deepEqual(ids(res.express), order, 'Express ' + query)
      assert.deepEqual(ids(res.worker), order, 'Worker ' + query)
      assert.deepEqual(sponsorship(res.worker), sponsorship(res.express))
    })
  }

  await test('Express and Worker apply the same pagination after sorting', async () => {
    for (const sort of ['', 'sort=on_time&', 'sort=newest&']) {
      const full = await both(sort.replace(/&$/, ''))
      for (const [query, start, count] of [
        ['limit=2&offset=0', 0, 2],
        ['limit=2&offset=2', 2, 2],
        ['limit=2&page=3', 4, 2],
        ['limit=100', 0, 6],
        ['limit=1000', 0, 6],
        ['offset=1', 1, 5],
        ['page=1', 0, 6],
        ['offset=100', 6, 0],
      ] as const) {
        const res = await both(sort + query)
        assert.equal(res.status, 200, sort + query)
        assert.deepEqual(ids(res.express), ids(full.express).slice(start, start + count), 'Express ' + sort + query)
        assert.deepEqual(ids(res.worker), ids(full.worker).slice(start, start + count), 'Worker ' + sort + query)
      }
    }
  })

  await test('Express and Worker reject the same invalid pagination with the public message', async () => {
    for (const name of ['limit', 'offset', 'page']) {
      for (const value of ['-1', 'NaN', '', '1.5', '9007199254740992', 'abc']) {
        const query = new URLSearchParams({ [name]: value }).toString()
        const res = await both(query)
        assert.equal(res.status, 400, query)
        assert.deepEqual(res.express, { error: 'Invalid pagination parameters.' }, query)
        assert.deepEqual(res.worker, { error: 'Invalid pagination parameters.' }, query)
      }
      const duplicate = await both(name + '=1&' + name + '=2')
      assert.equal(duplicate.status, 400)
      assert.deepEqual(duplicate.express, { error: 'Invalid pagination parameters.' })
    }
    for (const query of ['limit=0', 'page=0', 'page=1&offset=0', 'page=2&offset=1&limit=2']) {
      const res = await both(query)
      assert.equal(res.status, 400, query)
      assert.deepEqual(res.express, { error: 'Invalid pagination parameters.' })
      assert.deepEqual(res.worker, { error: 'Invalid pagination parameters.' })
    }
  })

  await test('Express defaults offset-only requests to 20, caps limits at 100, and returns all without pagination', async () => {
    const initial = await both('')
    const pack = { name: 'Basic', description: '', price: 15, deliveryDays: 2, revisions: 1, features: [] }
    await db.insert(gigs).values(Array.from({ length: 105 }, (_, i) => ({
      id: 'bulk-' + i, sellerId: 'u-b', title: 'Bulk ' + i, description: '', category: 'bulk', image: '',
      packages: { basic: pack, standard: pack, pro: pack },
      createdAt: new Date(Date.UTC(2026, 10, 1, 0, i)),
    })))
    const bulk = await request(app).get('/api/gigs?category=bulk')
    assert.equal(bulk.status, 200)
    assert.equal(bulk.body.length, 105)
    for (const offset of [0, 2, 100]) {
      const res = await request(app).get('/api/gigs?category=bulk&offset=' + offset)
      assert.equal(res.status, 200)
      assert.deepEqual(res.body, bulk.body.slice(offset, offset + 20))
    }
    for (const limit of [100, 101, 1000]) {
      const res = await request(app).get('/api/gigs?category=bulk&limit=' + limit)
      assert.equal(res.status, 200)
      assert.deepEqual(res.body, bulk.body.slice(0, 100))
    }
    const second = await request(app).get('/api/gigs?category=bulk&limit=1000&page=2')
    assert.deepEqual(second.body, bulk.body.slice(100))
    const all = await both('')
    assert.equal(all.status, 200)
    assert.equal(all.express.length, initial.express.length + 105)
    assert.equal(all.expressText, JSON.stringify(all.express))
    const design = await request(app).get('/api/gigs?category=design')
    assert.equal(design.text, JSON.stringify(initial.express))
  })
} finally {
  proc.stdin.end()
  proc.kill()
  if (pool) await pool.end()
}
console.log(passed + ' Express and Worker parity tests passed')
process.exit(0)
