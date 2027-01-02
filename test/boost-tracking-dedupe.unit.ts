import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import express from 'express'
import request from 'supertest'
import crypto from 'node:crypto'
import { mock } from 'node:test'
import worker from '../cloudflare/worker'
import { boostDedupeKey, MemoryBoostDedupe } from '../shared/boostTracking'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'pglite://memory://'

const dbModule = await import('../server/db')
await dbModule.initDb()
const { db, pool } = dbModule
const { users, gigs, gigBoosts } = await import('../shared/schema')
const { createApiRouter } = await import('../server/routes')
const { apiErrorHandler } = await import('../server/apiErrorHandler')
const { sessionMiddleware, signSessionToken } = await import('../server/auth')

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

const sellerId = 'dedupe-seller'
const otherId = 'dedupe-viewer'
const gigId = 'dedupe-gig'
const windowMs = 30 * 60 * 1000
const start = Date.now()

const cacheEntries = new Map<string, { body: string; cacheControl: string }>()
Object.defineProperty(globalThis, 'caches', {
  configurable: true,
  value: {
    default: {
      async match(req: Request) {
        assert.equal(req.method, 'GET')
        const hit = cacheEntries.get(req.url)
        return hit ? new Response(hit.body) : undefined
      },
      async put(req: Request, res: Response) {
        assert.equal(req.method, 'GET')
        cacheEntries.set(req.url, { body: await res.clone().text(), cacheControl: res.headers.get('Cache-Control') ?? '' })
      },
      async delete(req: Request) {
        return cacheEntries.delete(req.url)
      },
    },
  },
})

function workerToken(userId: string): string {
  return userId + '.' + crypto.createHmac('sha256', env.SESSION_SECRET).update(userId).digest('hex')
}

let passed = 0
async function test(name: string, fn: () => Promise<void>) {
  await fn()
  passed++
  console.log('ok - ' + name)
}

try {
  mock.timers.enable({ apis: ['Date'], now: start })
  await sqlite({ op: 'exec', sql: readFileSync(new URL('../cloudflare/d1-schema.sql', import.meta.url), 'utf8') })
  const created = new Date().toISOString()
  for (const id of [sellerId, otherId]) {
    await db.insert(users).values({ id, piUid: 'pi-' + id, username: id, displayName: id, avatar: '' })
    await run('INSERT INTO users (id, pi_uid, username, display_name, avatar, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [id, 'pi-' + id, id, id, '', created])
  }
  const pack = { name: 'Basic', description: '', price: 10, deliveryDays: 2, revisions: 1, features: [] }
  const packages = { basic: pack, standard: pack, pro: pack }
  await db.insert(gigs).values({ id: gigId, sellerId, title: 'Gig', description: '', category: 'design', image: '', packages })
  await run('INSERT INTO gigs (id, seller_id, title, description, category, image, packages, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [gigId, sellerId, 'Gig', '', 'design', '', JSON.stringify(packages), created])

  const future = new Date(start + 86400000)
  for (const id of ['one', 'two', 'inactive']) {
    const status = id === 'inactive' ? 'cancelled' : 'active'
    await db.insert(gigBoosts).values({ id, gigId, sellerId, placement: 'category_pin', pricePi: 38, expiresAt: future, status })
    await run('INSERT INTO gig_boosts (id, gig_id, seller_id, placement, price_pi, expires_at, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, gigId, sellerId, 'category_pin', 38, future.toISOString(), status])
  }

  const app = express()
  app.set('trust proxy', 1)
  app.use(express.json())
  app.use(sessionMiddleware())
  app.use('/api', createApiRouter())
  app.use('/api', apiErrorHandler)

  type Backend = 'Express' | 'Worker'
  type Auth = 'owner' | 'owner-cookie' | 'other' | 'forged'

  async function send(backend: Backend, id: string, metric: 'impression' | 'click', ip = '203.0.113.10', auth?: Auth, expected = 200) {
    const path = '/api/boosts/gigs/' + id + '/' + metric
    const user = auth === 'other' ? otherId : sellerId
    let status: number
    let body: unknown
    if (backend === 'Express') {
      const headers: Record<string, string> = { 'X-Forwarded-For': ip }
      if (auth === 'owner-cookie') throw new Error('Use the Worker for this cookie test')
      if (auth) headers.Authorization = 'Bearer ' + (auth === 'forged' ? user + '.invalid' : await signSessionToken(user))
      const res = await request(app).post(path).set(headers).send({})
      status = res.status
      body = res.body
    } else {
      const headers: Record<string, string> = { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }
      if (auth === 'owner-cookie') {
        headers.Cookie = 'bw_sid=' + workerToken(user)
        headers.Origin = 'https://bazaarwork-app.pages.dev'
        headers['X-Requested-With'] = 'BazaarWork'
      }
      else if (auth) headers.Authorization = 'Bearer ' + (auth === 'forged' ? user + '.invalid' : workerToken(user))
      const res = await worker.fetch(new Request('https://bazaarwork.test' + path, { method: 'POST', headers, body: '{}' }), env)
      status = res.status
      body = await res.json()
    }
    assert.equal(status, expected, backend + ' ' + path + ' ' + JSON.stringify(body))
    assert.deepEqual(body, expected === 200 ? { ok: true } : { error: 'Not found.' })
  }

  async function counts(backend: Backend, id = 'one') {
    if (backend === 'Express') {
      const row = (await db.select().from(gigBoosts)).find(b => b.id === id)!
      return [row.impressions, row.clicks]
    }
    const row = (await sqlite({ op: 'get', sql: 'SELECT impressions, clicks FROM gig_boosts WHERE id = ?', params: [id] })).row
    return [row.impressions, row.clicks]
  }

  for (const backend of ['Express', 'Worker'] as const) {
    mock.timers.setTime(start)

    await test(backend + ' does not count the owner and still rejects inactive or unknown boosts', async () => {
      for (const metric of ['impression', 'click'] as const) {
        await send(backend, 'one', metric, '203.0.113.10', 'owner')
        await send(backend, 'one', metric, '203.0.113.10', 'owner')
        if (backend === 'Worker') await send(backend, 'one', metric, '203.0.113.10', 'owner-cookie')
        assert.deepEqual(await counts(backend), [0, 0])
        await send(backend, 'inactive', metric, '203.0.113.10', undefined, 404)
        await send(backend, 'missing', metric, '203.0.113.10', undefined, 404)
        await send(backend, 'inactive', metric, '203.0.113.10', 'owner', 404)
        await send(backend, 'missing', metric, '203.0.113.10', 'owner', 404)
      }
    })

    await test(backend + ' counts repeated calls once per 30-minute window', async () => {
      await send(backend, 'one', 'impression')
      await send(backend, 'one', 'impression')
      assert.deepEqual(await counts(backend), [1, 0])
      mock.timers.setTime(start + windowMs - 1)
      await send(backend, 'one', 'impression')
      assert.deepEqual(await counts(backend), [1, 0])
      mock.timers.setTime(start + windowMs)
      await send(backend, 'one', 'impression')
      await send(backend, 'one', 'impression')
      assert.deepEqual(await counts(backend), [2, 0])
    })

    await test(backend + ' counts different types, boosts, and client IPs separately', async () => {
      await send(backend, 'one', 'click')
      await send(backend, 'one', 'click')
      assert.deepEqual(await counts(backend), [2, 1])
      await send(backend, 'two', 'impression')
      await send(backend, 'two', 'impression')
      assert.deepEqual(await counts(backend, 'two'), [1, 0])
      await send(backend, 'one', 'impression', '203.0.113.11', 'other')
      await send(backend, 'one', 'impression', '203.0.113.12', 'forged')
      assert.deepEqual(await counts(backend), [4, 1])
      await Promise.all([
        send(backend, 'two', 'click', '203.0.113.13'),
        send(backend, 'two', 'click', '203.0.113.13'),
        send(backend, 'two', 'click', '203.0.113.13'),
      ])
      assert.deepEqual(await counts(backend, 'two'), [1, 1])
    })
  }

  await test('Worker cache stores only hashed IP keys for 30 minutes', async () => {
    assert.ok(cacheEntries.size > 0)
    for (const [url, entry] of cacheEntries) {
      assert.equal(url.includes('203.0.113.'), false)
      assert.equal(entry.body.includes('203.0.113.'), false)
      assert.match(new URL(url).pathname, /^[/]__boost-tracking-dedupe[/][a-f0-9]{64}[/](one|two)[/](impression|click)$/)
      assert.equal(entry.cacheControl, 'public, max-age=1800')
    }

    // A cache entry must suppress counting even when this isolate has not seen the key.
    const ip = '203.0.113.99'
    const key = await boostDedupeKey(ip, 'one', 'click', env.SESSION_SECRET)
    cacheEntries.set('https://bazaarwork.test/__boost-tracking-dedupe/' + key, {
      body: String(Date.now() + windowMs),
      cacheControl: 'public, max-age=1800',
    })
    const before = await counts('Worker')
    await send('Worker', 'one', 'click', ip)
    assert.deepEqual(await counts('Worker'), before)
  })

  for (const backend of ['Express', 'Worker'] as const) {
    await test(backend + ' returns 404 for a previously counted boost after it expires', async () => {
      mock.timers.setTime(future.getTime())
      for (const metric of ['impression', 'click'] as const) await send(backend, 'one', metric, '203.0.113.10', undefined, 404)
    })
  }

  await test('In-memory deduplication is bounded and expires old entries', async () => {
    mock.timers.setTime(start)
    const store = new MemoryBoostDedupe(2)
    store.set('a')
    store.set('b')
    store.set('c')
    assert.equal(store.has('a'), false)
    assert.equal(store.has('b'), true)
    assert.equal(store.has('c'), true)
    mock.timers.setTime(start + windowMs)
    assert.equal(store.has('b'), false)
    assert.equal(store.has('c'), false)
  })
} finally {
  mock.timers.reset()
  proc.stdin.end()
  proc.kill()
  if (pool) await pool.end()
}
console.log(passed + ' boost tracking deduplication tests passed')
process.exit(0)
