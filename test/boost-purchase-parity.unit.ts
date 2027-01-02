import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { eq } from 'drizzle-orm'
import express from 'express'
import request from 'supertest'
import crypto from 'node:crypto'
import { mock } from 'node:test'
import worker from '../cloudflare/worker'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'pglite://memory://'

const dbModule = await import('../server/db')
await dbModule.initDb()
const { db, pool } = dbModule
const { users, gigs, gigBoosts, proSubscriptions } = await import('../shared/schema')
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

const originalFetch = globalThis.fetch
const originalApiKey = process.env.PI_API_KEY
const originalSimulated = process.env.ALLOW_SIMULATED_PAYMENTS
delete process.env.ALLOW_SIMULATED_PAYMENTS
delete process.env.PI_API_KEY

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

  const app = express()
  app.use(express.json())
  app.use(sessionMiddleware())
  app.use('/api', createApiRouter())
  app.use('/api', apiErrorHandler)

  async function get(backend: Backend, user?: string, path = '/api/boosts/gigs/me') {
    const headers: Record<string, string> = {}
    if (user === 'forged') headers.Authorization = 'Bearer owner.invalid'
    else if (user) headers.Authorization = 'Bearer ' + (backend === 'Express' ? signSessionToken(user) : workerToken(user))
    if (backend === 'Express') {
      const res = await request(app).get(path).set(headers)
      return { status: res.status, body: res.body as any }
    }
    const res = await worker.fetch(new Request('https://bazaarwork.test' + path, { headers }), env)
    return { status: res.status, body: await res.json() as any }
  }

  async function post(backend: Backend, payload: Record<string, unknown>, user = 'owner') {
    const headers: Record<string, string> = {
      Authorization: 'Bearer ' + (backend === 'Express' ? signSessionToken(user) : workerToken(user)),
      'Content-Type': 'application/json',
    }
    if (backend === 'Express') {
      const res = await request(app).post('/api/boosts/gigs').set(headers).send(payload)
      return { status: res.status, body: res.body as any }
    }
    const res = await worker.fetch(new Request('https://bazaarwork.test/api/boosts/gigs', {
      method: 'POST', headers, body: JSON.stringify(payload),
    }), env)
    return { status: res.status, body: await res.json() as any }
  }

  async function count() {
    return [
      (await db.select().from(gigBoosts)).length,
      (await sqlite({ op: 'get', sql: 'SELECT COUNT(*) AS n FROM gig_boosts' })).row.n,
    ]
  }

  const paid = { gigId: 'gig-owner', placement: 'homepage_spotlight' }
  for (const backend of ['Express', 'Worker'] as const) {
    const rejected = await post(backend, { ...paid, simulated: true, ALLOW_SIMULATED_PAYMENTS: 'true' })
    assert.equal(rejected.status, 503, backend + ' ' + JSON.stringify(rejected.body))
  }
  assert.deepEqual(await count(), [0, 0])
  console.log('ok - both backends reject paid boosts when payments are not configured')

  const fixed = Date.UTC(2027, 0, 1, 12, 0, 0, 123)
  mock.timers.enable({ apis: ['Date'], now: fixed })
  const future = new Date(fixed + 30 * 86400000)
  await db.insert(proSubscriptions).values({
    id: 'pro-owner', userId: 'owner', plan: 'verified_pioneer_pro', pricePi: 190,
    boostCreditsRemaining: 1, status: 'active', expiresAt: future,
  })
  await run("INSERT INTO pro_subscriptions (id, user_id, plan, price_pi, boost_credits_remaining, status, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ['pro-owner', 'owner', 'verified_pioneer_pro', 190, 1, 'active', future.toISOString()])

  process.env.PI_API_KEY = 'local-test-key'
  env.PI_API_KEY = 'local-test-key'
  globalThis.fetch = async (input) => {
    const url = String(input)
    if (!url.startsWith('https://api.minepi.com/v2/payments/')) throw new Error('Unexpected fetch: ' + url)
    return new Response(JSON.stringify({
      amount: 95,
      user_uid: 'pi-owner',
      status: { transaction_verified: !url.endsWith('unverified'), developer_completed: false },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  for (const backend of ['Express', 'Worker'] as const) {
    for (const payload of [paid, { ...paid, piPaymentId: 'unverified' }]) {
      const rejected = await post(backend, payload)
      assert.equal(rejected.status, 'piPaymentId' in payload ? 402 : 400, backend + ' ' + JSON.stringify(rejected.body))
    }
  }
  assert.deepEqual(await count(), [0, 0])
  console.log('ok - both backends reject missing and unverified payments')

  const expectedKeys = ['clicks', 'createdAt', 'expiresAt', 'gigId', 'id', 'impressions', 'placement', 'pricePi', 'sellerId', 'startsAt', 'status']
  const cases = [
    { name: 'verified paid purchase', payload: { ...paid, piPaymentId: 'verified-payment' }, price: 95, credit: false },
    { name: 'Pro credit purchase', payload: { gigId: 'gig-owner', placement: 'category_pin', useProCredit: true }, price: 0, credit: true },
  ]
  for (const item of cases) {
    const e = await post('Express', item.payload)
    const w = await post('Worker', item.payload)
    assert.equal(e.status, 201, JSON.stringify(e.body))
    assert.equal(w.status, 201, JSON.stringify(w.body))
    assert.deepEqual(Object.keys(w.body).sort(), Object.keys(e.body).sort())
    assert.deepEqual(Object.keys(w.body.boost).sort(), Object.keys(e.body.boost).sort(), 'Express and Worker purchase responses return different boost keys')
    assert.deepEqual(Object.keys(e.body.boost).sort(), expectedKeys)
    assert.equal(e.body.usedCredit, item.credit)
    assert.equal(w.body.usedCredit, item.credit)
    for (const [backend, res] of [['Express', e], ['Worker', w]] as const) {
      const b = res.body.boost
      assert.equal(typeof b.id, 'string')
      const { id, createdAt, ...fields } = b
      // Express uses the database default for createdAt; Worker stores the purchase start time.
      assert.match(createdAt, /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$/)
      if (backend === 'Worker') assert.equal(createdAt, new Date(fixed).toISOString())
      assert.deepEqual(fields, {
        gigId: 'gig-owner',
        sellerId: 'owner',
        placement: item.payload.placement,
        pricePi: item.price,
        impressions: 0,
        clicks: 0,
        startsAt: new Date(fixed).toISOString(),
        expiresAt: new Date(fixed + 7 * 86400000).toISOString(),
        status: 'active',
      }, backend)
      const listed = await get(backend, 'owner')
      assert.equal(listed.status, 200)
      assert.deepEqual(listed.body.boosts.find((row: any) => row.id === id), b)
    }
    console.log('ok - ' + item.name + ' returns matching boosts from Express, Worker, and the seller list')
  }

  for (const backend of ['Express', 'Worker'] as const) {
    const replay = await post(backend, cases[0].payload)
    assert.equal(replay.status, 409, backend + ' ' + JSON.stringify(replay.body))
  }
  assert.deepEqual(await count(), [2, 2])
  console.log('ok - both backends reject replayed payments')
} finally {
  mock.timers.reset()
  globalThis.fetch = originalFetch
  if (originalApiKey === undefined) delete process.env.PI_API_KEY
  else process.env.PI_API_KEY = originalApiKey
  if (originalSimulated === undefined) delete process.env.ALLOW_SIMULATED_PAYMENTS
  else process.env.ALLOW_SIMULATED_PAYMENTS = originalSimulated
  proc.stdin.end()
  proc.kill()
  if (pool) await pool.end()
}
process.exit(0)
