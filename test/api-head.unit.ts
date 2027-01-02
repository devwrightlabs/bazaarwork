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

const sellerId = 'head-seller'
const gigId = 'head-gig'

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

  const app = express()
  app.use(express.json())
  app.use(sessionMiddleware())
  app.use('/api', createApiRouter())
  app.use('/api', apiErrorHandler)

  const routes = [
    { path: '/api/gigs', status: 200 },
    { path: '/api/gigs/' + gigId, status: 200 },
    { path: '/api/gigs/missing', status: 404 },
    { path: '/api/me/gigs', status: 401 },
  ]

  for (const backend of ['Worker', 'Express'] as const) {
    await test(backend + ' HEAD returns the same status and headers as GET with no body', async () => {
      for (const route of routes) {
        const location = backend + ' ' + route.path
        const read = async (method: 'GET' | 'HEAD') => {
          if (backend === 'Worker') {
            const res = await worker.fetch(new Request('https://bazaarwork.test' + route.path, { method }), env)
            return { status: res.status, headers: Object.fromEntries(res.headers.entries()), body: await res.text() }
          }
          const res = await request(app)[method === 'GET' ? 'get' : 'head'](route.path)
          const headers: Record<string, string> = {}
          for (const [key, value] of Object.entries(res.headers)) {
            if (key !== 'date' && key !== 'connection' && key !== 'keep-alive') headers[key] = String(value)
          }
          return { status: res.status, headers, body: res.text ?? '' }
        }
        const get = await read('GET')
        const head = await read('HEAD')
        assert.equal(get.status, route.status, location + ' GET: ' + get.body)
        assert.equal(head.status, get.status, location)
        assert.ok(get.body.length > 0, location + ' GET should return a body')
        assert.equal(head.body, '', location + ' HEAD should return no body')
        assert.deepEqual(head.headers, get.headers, location)
      }
    })
  }

  await test('Worker unauthenticated POST remains unauthorized', async () => {
    const res = await worker.fetch(new Request('https://bazaarwork.test/api/gigs', { method: 'POST', body: '{}' }), env)
    assert.equal(res.status, 401)
    assert.deepEqual(await res.json(), { error: 'Sign in with Pi to continue.' })
  })
} finally {
  proc.stdin.end()
  proc.kill()
  if (pool) await pool.end()
}
console.log(passed + ' API HEAD tests passed')
process.exit(0)
