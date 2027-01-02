import assert from 'node:assert/strict'
import express from 'express'
import request from 'supertest'
import { z } from 'zod'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'pglite://memory://'

const dbModule = await import('../server/db')
await dbModule.initDb()
const { db, pool } = dbModule
const { users } = await import('../shared/schema')
const { storage } = await import('../server/storage')
const { createApiRouter } = await import('../server/routes')
const { apiErrorHandler } = await import('../server/apiErrorHandler')
const { sessionMiddleware, signSessionToken } = await import('../server/auth')
const { PiAuthError } = await import('../server/pi/live')

await db.insert(users).values({
  id: 'seller1', piUid: 'pi-seller1', username: 'seller1', displayName: 'Seller One', avatar: '',
})

const app = express()
app.use(express.json({ limit: '1kb' }))
app.use(sessionMiddleware())
const failure = (message: string, status?: number) => Object.assign(new Error(message), status === undefined ? {} : { status })
app.get('/api/test-error/:kind', (req, _res, next) => {
  if (req.params.kind === 'zod') {
    try { z.object({ name: z.string() }).parse({}) } catch (err) { next(err) }
  } else if (req.params.kind === 'client') next(failure('Please provide a valid value.', 422))
  else if (req.params.kind === 'hidden') next(Object.assign(failure('internal hidden detail', 400), { expose: false }))
  else if (req.params.kind === 'auth') next(new PiAuthError('Pi authentication requires a valid accessToken.', 401))
  else if (req.params.kind === 'server') next(failure('raw internal database detail', 500))
  else next(failure('raw internal database detail'))
})
app.use('/api', createApiRouter())
app.use('/api', apiErrorHandler)

const raw = 'raw internal database detail: relation private_users does not exist'
const failureError = new Error(raw)
const originalError = console.error
const originalWarn = console.warn
let logs: unknown[][] = []
let passed = 0

async function test(name: string, fn: () => Promise<void>) {
  logs = []
  console.error = (...args: unknown[]) => { logs.push(args) }
  console.warn = (...args: unknown[]) => { logs.push(args) }
  try {
    await fn()
  } finally {
    console.error = originalError
    console.warn = originalWarn
  }
  passed++
  console.log('ok - ' + name)
}

const originalGetUser = storage.getUser

try {
  await test('Express seller and user APIs return 200 for an existing seller', async () => {
    for (const kind of ['sellers', 'users']) {
      const res = await request(app).get('/api/' + kind + '/seller1')
      assert.equal(res.status, 200)
      assert.equal(res.body.user.id, 'seller1')
    }
  })

  await test('Express seller and user APIs return 404 for a missing seller', async () => {
    for (const kind of ['sellers', 'users']) {
      const res = await request(app).get('/api/' + kind + '/does-not-exist')
      assert.equal(res.status, 404)
      assert.deepEqual(res.body, { error: 'User not found.' })
    }
  })

  await test('Express seller lookup failure returns a generic 503 and logs the real error', async () => {
    storage.getUser = async () => { throw failureError }
    try {
      for (const kind of ['sellers', 'users']) {
        logs = []
        const res = await request(app).get('/api/' + kind + '/seller1')
        assert.equal(res.status, 503)
        assert.equal(res.headers['retry-after'], '30')
        assert.deepEqual(res.body, { error: 'Service temporarily unavailable' })
        assert.ok(!res.text.includes('raw internal'))
        assert.ok(logs.some((args) => args.includes(failureError)))
      }
    } finally {
      storage.getUser = originalGetUser
    }
  })

  await test('Express secondary seller query failure also returns a generic 503', async () => {
    const original = storage.listReviewsForUser
    storage.listReviewsForUser = async () => { throw failureError }
    try {
      const res = await request(app).get('/api/sellers/seller1')
      assert.equal(res.status, 503)
      assert.equal(res.headers['retry-after'], '30')
      assert.deepEqual(res.body, { error: 'Service temporarily unavailable' })
      assert.ok(logs.some((args) => args.includes(failureError)))
    } finally {
      storage.listReviewsForUser = original
    }
  })

  await test('Express seller request returns 503 when session lookup fails first', async () => {
    storage.getUser = async () => { throw failureError }
    try {
      const res = await request(app).get('/api/sellers/seller1').set('Authorization', 'Bearer ' + await signSessionToken('seller1'))
      assert.equal(res.status, 503)
      assert.equal(res.headers['retry-after'], '30')
      assert.deepEqual(res.body, { error: 'Service temporarily unavailable' })
      assert.ok(logs.some((args) => args.includes(failureError)))
    } finally {
      storage.getUser = originalGetUser
    }
  })

  await test('Express general handler hides unexpected errors on other routes', async () => {
    for (const kind of ['unknown', 'server']) {
      const res = await request(app).get('/api/test-error/' + kind)
      assert.equal(res.status, 500)
      assert.deepEqual(res.body, { error: 'Unexpected server error.' })
    }
    const hidden = await request(app).get('/api/test-error/hidden')
    assert.equal(hidden.status, 400)
    assert.ok(!hidden.text.includes('internal hidden detail'))

    const original = storage.reputationRows
    storage.reputationRows = async () => { throw failureError }
    try {
      const res = await request(app).get('/api/gigs')
      assert.equal(res.status, 500)
      assert.deepEqual(res.body, { error: 'Unexpected server error.' })
      assert.ok(logs.some((args) => args.includes(failureError)))
    } finally {
      storage.reputationRows = original
    }
  })

  await test('Express general handler preserves client validation errors', async () => {
    const client = await request(app).get('/api/test-error/client')
    assert.equal(client.status, 422)
    assert.equal(client.body.error, 'Invalid request.')
    assert.ok(logs.some((args) => args[0] === '[client error]'))
    const auth = await request(app).get('/api/test-error/auth')
    assert.equal(auth.status, 401)
    assert.equal(auth.body.error, 'Pi authentication requires a valid accessToken.')
    const zod = await request(app).get('/api/test-error/zod')
    assert.equal(zod.status, 400)
    assert.equal(zod.body.error, 'Validation failed.')
    assert.ok(zod.body.details)
    const malformed = await request(app).post('/api/sellers/seller1').set('Content-Type', 'application/json').send('{"secret":')
    assert.equal(malformed.status, 400)
    assert.equal(malformed.body.error, 'Invalid JSON request body.')
    const large = await request(app).post('/api/sellers/seller1').send({ value: 'x'.repeat(2000) })
    assert.equal(large.status, 413)
    const uri = await request(app).get('/api/sellers/%E0%A4%A')
    assert.equal(uri.status, 400)
    const sort = await request(app).get('/api/gigs?sort=invalid')
    assert.equal(sort.status, 400)
  })
} finally {
  storage.getUser = originalGetUser
  console.error = originalError
  if (pool) await pool.end()
}

console.log('\n' + passed + ' Express seller API error tests passed')
process.exit(0)
