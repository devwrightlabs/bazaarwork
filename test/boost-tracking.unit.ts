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
const { users, gigs, gigBoosts } = await import('../shared/schema')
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

const sellerId = 'private-seller-id'
const gigId = 'private-gig-id'
const forbidden = ['impressions', 'clicks', 'boostImpressions', 'boostClicks', 'sellerId', 'seller_id', 'gigId', 'gig_id', 'boost', sellerId, gigId]

let passed = 0
async function test(name: string, fn: () => Promise<void>) {
  await fn()
  passed++
  console.log('ok - ' + name)
}

try {
  await sqlite({ op: 'exec', sql: readFileSync(new URL('../cloudflare/d1-schema.sql', import.meta.url), 'utf8') })
  const created = new Date().toISOString()
  const pack = { name: 'Basic', description: '', price: 10, deliveryDays: 2, revisions: 1, features: [] }
  const packages = { basic: pack, standard: pack, pro: pack }
  await db.insert(users).values({ id: sellerId, piUid: 'pi-seller', username: 'seller', displayName: 'Seller', avatar: '' })
  await db.insert(gigs).values({ id: gigId, sellerId, title: 'Gig', description: '', category: 'design', image: '', packages })
  await run('INSERT INTO users (id, pi_uid, username, display_name, avatar, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [sellerId, 'pi-seller', 'seller', 'Seller', '', created])
  await run('INSERT INTO gigs (id, seller_id, title, description, category, image, packages, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [gigId, sellerId, 'Gig', '', 'design', '', JSON.stringify(packages), created])

  const future = new Date(Date.now() + 86400000)
  const past = new Date(Date.now() - 86400000)
  const boosts = [
    { id: 'active', status: 'active', expires: future, workerExpires: future.toISOString() },
    { id: 'cancelled', status: 'cancelled', expires: future, workerExpires: future.toISOString() },
    { id: 'expired', status: 'active', expires: past, workerExpires: past.toISOString() },
    { id: 'sqlite-expired', status: 'active', expires: past, workerExpires: past.toISOString().slice(0, 19).replace('T', ' ') },
    { id: 'sqlite-active', status: 'active', expires: future, workerExpires: future.toISOString().slice(0, 19).replace('T', ' ') },
  ]
  for (const b of boosts) {
    await db.insert(gigBoosts).values({ id: b.id, gigId, sellerId, placement: 'homepage_spotlight', pricePi: 95, impressions: 7, clicks: 3, expiresAt: b.expires, status: b.status })
    await run('INSERT INTO gig_boosts (id, gig_id, seller_id, placement, price_pi, impressions, clicks, expires_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [b.id, gigId, sellerId, 'homepage_spotlight', 95, 7, 3, b.workerExpires, b.status])
  }

  const app = express()
  app.use(express.json())
  app.use(sessionMiddleware())
  app.use('/api', createApiRouter())
  app.use('/api', apiErrorHandler)

  async function send(backend: 'Express' | 'Worker', id: string, metric: string) {
    const path = '/api/boosts/gigs/' + id + '/' + metric
    if (backend === 'Express') {
      const res = await request(app).post(path).send({})
      return { status: res.status, text: res.text as string }
    }
    const res = await worker.fetch(new Request('https://bazaarwork.test' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }), env)
    return { status: res.status, text: await res.text() }
  }

  async function counts(backend: 'Express' | 'Worker', id: string) {
    if (backend === 'Express') {
      const row = (await db.select().from(gigBoosts)).find(b => b.id === id)!
      return { impressions: row.impressions, clicks: row.clicks }
    }
    return (await sqlite({ op: 'get', sql: 'SELECT impressions, clicks FROM gig_boosts WHERE id = ?', params: [id] })).row as { impressions: number; clicks: number }
  }

  function assertPrivate(text: string, location: string) {
    const lower = text.toLowerCase()
    for (const key of forbidden) {
      assert.equal(lower.includes(key.toLowerCase()), false, location + ' exposed ' + key + ': ' + text)
    }
  }

  for (const backend of ['Express', 'Worker'] as const) {
    for (const metric of ['impression', 'click'] as const) {
      await test(backend + ' ' + metric + ' increments an active boost and returns only a minimal response', async () => {
        for (const id of ['active', 'sqlite-active']) {
          const before = await counts(backend, id)
          const res = await send(backend, id, metric)
          assertPrivate(res.text, backend + ' ' + metric)
          assert.ok(res.status === 200 || res.status === 204, backend + ' status ' + res.status + ': ' + res.text)
          if (res.status === 204) assert.equal(res.text, '')
          else assert.deepEqual(JSON.parse(res.text), { ok: true })
          assert.deepEqual(await counts(backend, id), {
            impressions: before.impressions + (metric === 'impression' ? 1 : 0),
            clicks: before.clicks + (metric === 'click' ? 1 : 0),
          })
        }
      })

      await test(backend + ' ' + metric + ' returns 404 for unknown and inactive boosts without changing counts', async () => {
        for (const id of ['missing', 'cancelled', 'expired', 'sqlite-expired']) {
          const before = id === 'missing' ? null : await counts(backend, id)
          const res = await send(backend, id, metric)
          assertPrivate(res.text, backend + ' ' + metric + ' ' + id)
          assert.equal(res.status, 404, backend + ' ' + metric + ' ' + id)
          assert.deepEqual(JSON.parse(res.text), { error: 'Not found.' })
          if (before) assert.deepEqual(await counts(backend, id), before)
        }
      })
    }
  }
} finally {
  proc.stdin.end()
  proc.kill()
  if (pool) await pool.end()
}
console.log(passed + ' boost tracking tests passed')
process.exit(0)
