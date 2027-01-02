import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { eq } from 'drizzle-orm'
import express from 'express'
import request from 'supertest'
import crypto from 'node:crypto'
import worker from '../cloudflare/worker'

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
type Backend = 'Express' | 'Worker'

function workerToken(user: string) {
  return user + '.' + crypto.createHmac('sha256', env.SESSION_SECRET).update(user).digest('hex')
}

try {
  await sqlite({ op: 'exec', sql: readFileSync(new URL('../cloudflare/d1-schema.sql', import.meta.url), 'utf8') })
  const pack = { name: 'Basic', description: '', price: 10, deliveryDays: 2, revisions: 1, features: [] }
  const packages = { basic: pack, standard: pack, pro: pack }
  for (const user of ['owner', 'other', 'empty']) {
    await db.insert(users).values({ id: user, piUid: 'pi-' + user, username: user, displayName: user, avatar: '' })
    await run('INSERT INTO users (id, pi_uid, username, display_name, avatar, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [user, 'pi-' + user, user, user, '', '2026-12-01T00:00:00.000Z'])
    await db.insert(gigs).values({ id: 'gig-' + user, sellerId: user, title: 'Gig', description: '', category: 'design', image: '', packages })
    await run('INSERT INTO gigs (id, seller_id, title, description, category, image, packages, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ['gig-' + user, user, 'Gig', '', 'design', '', JSON.stringify(packages), '2026-12-01T00:00:00.000Z'])
  }

  const records = [
    { id: 'older', sellerId: 'owner', placement: 'category_pin', pricePi: 38, impressions: 7, clicks: 3, startsAt: '2026-12-01T10:00:00.000Z', expiresAt: '2026-12-08T10:00:00.000Z', status: 'expired', createdAt: '2026-12-01T10:00:00.000Z' },
    { id: 'newer', sellerId: 'owner', placement: 'homepage_spotlight', pricePi: 95.5, impressions: 123456789, clicks: 0, startsAt: '2026-12-20T11:30:00.123Z', expiresAt: '2026-12-27T11:30:00.123Z', status: 'active', createdAt: '2026-12-20T11:30:00.123Z' },
    { id: 'defaults', sellerId: 'owner', placement: 'category_pin', pricePi: 0, impressions: 0, clicks: 0, startsAt: '2026-12-10T00:00:00.000Z', expiresAt: '2026-12-17T00:00:00.000Z', status: 'active', createdAt: '2026-12-10T00:00:00.000Z' },
    { id: 'other-boost', sellerId: 'other', placement: 'category_pin', pricePi: 38, impressions: 2, clicks: 1, startsAt: '2026-12-21T00:00:00.000Z', expiresAt: '2026-12-28T00:00:00.000Z', status: 'active', createdAt: '2026-12-21T00:00:00.000Z' },
  ]
  for (const b of records) {
    await db.insert(gigBoosts).values({ ...b, gigId: 'gig-' + b.sellerId, startsAt: new Date(b.startsAt), expiresAt: new Date(b.expiresAt), createdAt: new Date(b.createdAt) })
    if (b.id === 'defaults') {
      // Insert without timestamps to exercise the SQLite column defaults.
      await run('INSERT INTO gig_boosts (id, gig_id, seller_id, placement, price_pi, impressions, clicks, expires_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [b.id, 'gig-' + b.sellerId, b.sellerId, b.placement, b.pricePi, b.impressions, b.clicks, b.expiresAt, b.status])
      const stored = (await sqlite({ op: 'get', sql: 'SELECT starts_at, created_at FROM gig_boosts WHERE id = ?', params: [b.id] })).row
      assert.match(stored.starts_at, /^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}$/)
      assert.match(stored.created_at, /^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}$/)
      const sqlTime = (value: string) => value.slice(0, 19).replace('T', ' ')
      await run('UPDATE gig_boosts SET starts_at = ?, expires_at = ?, created_at = ? WHERE id = ?',
        [sqlTime(b.startsAt), sqlTime(b.expiresAt), sqlTime(b.createdAt), b.id])
    } else {
      await run('INSERT INTO gig_boosts (id, gig_id, seller_id, placement, price_pi, impressions, clicks, starts_at, expires_at, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [b.id, 'gig-' + b.sellerId, b.sellerId, b.placement, b.pricePi, b.impressions, b.clicks, b.startsAt, b.expiresAt, b.status, b.createdAt])
    }
  }

  const app = express()
  app.use(express.json())
  app.use(sessionMiddleware())
  app.use('/api', createApiRouter())
  app.use('/api', apiErrorHandler)

  async function get(backend: Backend, user?: string, path = '/api/boosts/gigs/me') {
    const headers: Record<string, string> = {}
    if (user === 'forged') headers.Authorization = 'Bearer owner.invalid'
    else if (user) headers.Authorization = 'Bearer ' + (backend === 'Express' ? await signSessionToken(user) : workerToken(user))
    if (backend === 'Express') {
      const res = await request(app).get(path).set(headers)
      return { status: res.status, body: res.body as any }
    }
    const res = await worker.fetch(new Request('https://bazaarwork.test' + path, { headers }), env)
    return { status: res.status, body: await res.json() as any }
  }

  for (const backend of ['Express', 'Worker'] as const) {
    for (const user of [undefined, 'forged']) {
      const res = await get(backend, user)
      assert.equal(res.status, 401, backend + ' ' + JSON.stringify(res.body))
      assert.equal(res.body.boosts, undefined)
    }
  }
  console.log('ok - both backends require authentication for seller boost analytics')

  const expressOwner = await get('Express', 'owner')
  const workerOwner = await get('Worker', 'owner')
  assert.equal(expressOwner.status, 200)
  assert.equal(workerOwner.status, 200)
  assert.deepEqual(Object.keys(workerOwner.body).sort(), Object.keys(expressOwner.body).sort())
  assert.deepEqual(Object.keys(expressOwner.body), ['boosts'])
  assert.equal(workerOwner.body.boosts.length, 3)
  assert.equal(expressOwner.body.boosts.length, 3)

  const expectedKeys = ['clicks', 'createdAt', 'expiresAt', 'gigId', 'id', 'impressions', 'placement', 'pricePi', 'sellerId', 'startsAt', 'status']
  for (let i = 0; i < expressOwner.body.boosts.length; i++) {
    const e = expressOwner.body.boosts[i]
    const w = workerOwner.body.boosts[i]
    assert.deepEqual(Object.keys(w).sort(), Object.keys(e).sort(), 'Express and Worker return different boost keys')
    assert.deepEqual(Object.keys(e).sort(), expectedKeys)
  }
  assert.deepEqual(workerOwner.body, expressOwner.body, 'Express and Worker return different boost values')
  const expected = ['newer', 'defaults', 'older'].map(id => {
    const b = records.find(r => r.id === id)!
    return { gigId: 'gig-owner', ...b }
  })
  const ordered = expected
  assert.deepEqual(expressOwner.body.boosts.map((b: any) => b.id), ordered.map(b => b.id))
  for (let i = 0; i < ordered.length; i++) assert.deepEqual(expressOwner.body.boosts[i], ordered[i])
  console.log('ok - Express and Worker return the same boost keys, values, and order')

  for (const backend of ['Express', 'Worker'] as const) {
    const other = await get(backend, 'other', '/api/boosts/gigs/me?sellerId=owner')
    assert.equal(other.status, 200)
    assert.deepEqual(other.body.boosts.map((b: any) => b.id), ['other-boost'])
    const empty = await get(backend, 'empty')
    assert.equal(empty.status, 200)
    assert.deepEqual(empty.body, { boosts: [] })
  }
  console.log('ok - both backends return only the signed-in seller boosts')

  // Mixed timestamp formats on the same day must still be ordered chronologically.
  await run("UPDATE gig_boosts SET created_at = '2026-12-20 12:00:00' WHERE id = 'defaults'")
  await db.update(gigBoosts).set({ createdAt: new Date('2026-12-20T12:00:00.000Z') }).where(eq(gigBoosts.id, 'defaults'))
  const orderedExpress = await get('Express', 'owner')
  const orderedWorker = await get('Worker', 'owner')
  assert.deepEqual(orderedWorker.body, orderedExpress.body)
  assert.deepEqual(orderedWorker.body.boosts.map((b: any) => b.id), ['defaults', 'newer', 'older'])
  await run("UPDATE gig_boosts SET created_at = '2026-12-10 00:00:00' WHERE id = 'defaults'")
  await db.update(gigBoosts).set({ createdAt: new Date('2026-12-10T00:00:00.000Z') }).where(eq(gigBoosts.id, 'defaults'))
  console.log('ok - mixed timestamp formats are ordered by actual time')

  // Extra Worker database columns must not leak into the response.
  await sqlite({ op: 'exec', sql: "ALTER TABLE gig_boosts ADD COLUMN internal_note TEXT DEFAULT 'private'" })
  const extra = await get('Worker', 'owner')
  assert.equal(extra.status, 200)
  assert.deepEqual(extra.body, expressOwner.body)
  console.log('ok - Worker returns only the explicit boost fields')
} finally {
  proc.stdin.end()
  proc.kill()
  if (pool) await pool.end()
}
process.exit(0)
