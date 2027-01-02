import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import express from 'express'
import request from 'supertest'
import worker from '../cloudflare/worker'
import { issueSessionToken, sessionKeysFromEnv, verifySessionToken } from '../shared/sessionToken'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'pglite://memory://'
process.env.SESSION_SECRET = 'session-parity-secret'

const dbModule = await import('../server/db')
await dbModule.initDb()
const { storage } = await import('../server/storage')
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
const D1 = {
  prepare(sql: string) {
    const wrap = (params: unknown[] = []): any => ({
      bind: (...args: unknown[]) => wrap(args),
      all: async () => ({ results: (await sqlite({ op: 'all', sql, params })).rows, success: true }),
      first: async () => (await sqlite({ op: 'get', sql, params })).row ?? null,
      run: async () => ({ success: true, meta: await sqlite({ op: 'run', sql, params }) }),
    })
    return wrap()
  },
}
await sqlite({ op: 'exec', sql: readFileSync(new URL('../cloudflare/d1-schema.sql', import.meta.url), 'utf8') })
const env: any = { DB: D1, ASSETS: { fetch: async () => new Response('', { status: 404 }) }, SESSION_SECRET: 'session-parity-secret', PI_MODE: 'live', PI_PLATFORM_ME_URL: 'https://api.minepi.com/v2/me' }

const app = express()
app.set('trust proxy', 1)
app.use(express.json())
app.use(sessionMiddleware())
app.use('/api', createApiRouter())
app.use('/api', apiErrorHandler)

const originalFetch = globalThis.fetch
globalThis.fetch = (async (input: any, init?: any) => {
  const url = String(input)
  if (url.includes('/v2/me')) {
    const auth = new Headers(init?.headers).get('authorization') || ''
    if (auth === 'Bearer pi-access') return new Response(JSON.stringify({ uid: 'pi_csrf', username: 'csrf_user' }), { status: 200 })
    return new Response('no', { status: 401 })
  }
  return originalFetch(input, init)
}) as typeof fetch

let passed = 0
async function test(name: string, fn: () => Promise<void>) {
  await fn()
  passed++
  console.log('ok - ' + name)
}

function cookiePair(header: string | null): string {
  return (header || '').split(';')[0]
}

async function workerCall(path: string, init: RequestInit = {}) {
  return worker.fetch(new Request('https://bazaarwork.devwrightlabs.workers.dev' + path, init), env)
}

await test('Worker and Express issue the same token structure', async () => {
  const expressLogin = await request(app).post('/api/auth/pi').set('X-Forwarded-Proto', 'https').send({ accessToken: 'pi-access' })
  assert.equal(expressLogin.status, 200)
  const workerLogin = await workerCall('/api/auth/pi', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://sandbox.minepi.com' }, body: JSON.stringify({ accessToken: 'pi-access' }) })
  assert.equal(workerLogin.status, 200)
  const workerBody: any = await workerLogin.json()
  for (const token of [expressLogin.body.sessionToken, workerBody.sessionToken]) {
    const parts = String(token).split('.')
    assert.equal(parts.length, 4)
    assert.equal(parts[0], 'v1')
    assert.equal(parts[1], '1')
    const payload = JSON.parse(Buffer.from(parts[2], 'base64url').toString('utf8'))
    assert.equal(typeof payload.sub, 'string')
    assert.equal(Buffer.from(payload.jti, 'base64url').length, 16)
    assert.equal(payload.exp - payload.iat, 30 * 24 * 60 * 60)
    assert.equal((await verifySessionToken(token, sessionKeysFromEnv({ SESSION_SECRET: 'session-parity-secret' })))?.userId, payload.sub)
  }
  assert.notEqual(expressLogin.body.sessionToken, workerBody.sessionToken)
  assert.ok(expressLogin.body.sessionVersion)
  assert.ok(workerBody.sessionVersion)
  const expressCookie = String(expressLogin.headers['set-cookie'])
  const workerCookie = workerLogin.headers.get('set-cookie') || ''
  for (const cookie of [expressCookie, workerCookie]) {
    assert.match(cookie, /HttpOnly/i)
    assert.match(cookie, /Secure/i)
    assert.match(cookie, /SameSite=None/i)
    assert.match(cookie, /Partitioned/i)
  }

  const expressMe = await request(app).get('/api/auth/me').set('X-Forwarded-Proto', 'https').set('Authorization', 'Bearer ' + expressLogin.body.sessionToken)
  const workerMe = await workerCall('/api/auth/me', { headers: { authorization: 'Bearer ' + workerBody.sessionToken } })
  const workerMeBody: any = await workerMe.json()
  assert.equal(expressMe.status, 200)
  assert.equal(workerMe.status, 200)
  assert.equal(expressMe.body.sessionVersion, expressLogin.body.sessionVersion)
  assert.equal(workerMeBody.sessionVersion, workerBody.sessionVersion)
  assert.equal(expressMe.body.sessionVersion.includes(expressMe.body.user.id), false)
})

await test('CSRF guard matches on Express and Worker', async () => {
  const expressLogin = await request(app).post('/api/auth/pi').set('X-Forwarded-Proto', 'https').set('Origin', 'https://sandbox.minepi.com').send({ accessToken: 'pi-access' })
  assert.equal(expressLogin.status, 200)
  const workerLoginRes = await workerCall('/api/auth/pi', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://sandbox.minepi.com' }, body: JSON.stringify({ accessToken: 'pi-access' }) })
  assert.equal(workerLoginRes.status, 200)
  const workerLogin: any = await workerLoginRes.json()

  const expressCookie = cookiePair(String(expressLogin.headers['set-cookie']))
  const workerCookie = cookiePair(workerLoginRes.headers.get('set-cookie'))

  const expressForeign = await request(app).post('/api/auth/logout').set('X-Forwarded-Proto', 'https').set('Cookie', expressCookie).set('Origin', 'https://evil.example')
  assert.equal(expressForeign.status, 403)
  assert.equal(expressForeign.body.error, 'Forbidden.')
  const workerForeign = await workerCall('/api/auth/logout', { method: 'POST', headers: { cookie: workerCookie, origin: 'https://evil.example' } })
  assert.equal(workerForeign.status, 403)
  assert.equal(((await workerForeign.json()) as any).error, 'Forbidden.')

  const expressBearer = await request(app).post('/api/auth/logout').set('X-Forwarded-Proto', 'https').set('Authorization', 'Bearer ' + expressLogin.body.sessionToken).set('Origin', 'https://bazaarwork-app.pages.dev')
  assert.equal(expressBearer.status, 200)
  const workerBearer = await workerCall('/api/auth/logout', { method: 'POST', headers: { authorization: 'Bearer ' + workerLogin.sessionToken, origin: 'https://bazaarwork-app.pages.dev' } })
  assert.equal(workerBearer.status, 200)

  const expressAgain = await request(app).post('/api/auth/pi').set('X-Forwarded-Proto', 'https').send({ accessToken: 'pi-access' })
  const workerAgainRes = await workerCall('/api/auth/pi', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accessToken: 'pi-access' }) })
  const expressCookie2 = cookiePair(String(expressAgain.headers['set-cookie']))
  const workerCookie2 = cookiePair(workerAgainRes.headers.get('set-cookie'))
  const expressHeader = await request(app).post('/api/auth/logout').set('X-Forwarded-Proto', 'https').set('Cookie', expressCookie2).set('Origin', 'https://bazaarwork-app.pages.dev').set('X-Requested-With', 'BazaarWork')
  assert.equal(expressHeader.status, 200)
  const workerHeader = await workerCall('/api/auth/logout', { method: 'POST', headers: { cookie: workerCookie2, origin: 'https://bazaarwork-app.pages.dev', 'x-requested-with': 'BazaarWork' } })
  assert.equal(workerHeader.status, 200)
})

await test('legacy cookie is reissued through /auth/me', async () => {
  const user = await storage.getUserByPiUid('pi_csrf')
  assert.ok(user)
  const legacy = user!.id + '.' + (await import('node:crypto')).createHmac('sha256', 'session-parity-secret').update(user!.id).digest('hex')
  const expressMe = await request(app).get('/api/auth/me').set('X-Forwarded-Proto', 'https').set('Authorization', 'Bearer ' + legacy)
  assert.equal(expressMe.status, 200)
  assert.ok(String(expressMe.body.sessionToken).startsWith('v1.'))
  assert.equal(expressMe.headers['x-session-token'], expressMe.body.sessionToken)

  const workerUser = await sqlite({ op: 'get', sql: 'SELECT id FROM users WHERE pi_uid = ?', params: ['pi_csrf'] })
  const workerLegacy = workerUser.row.id + '.' + (await import('node:crypto')).createHmac('sha256', 'session-parity-secret').update(workerUser.row.id).digest('hex')
  const workerMe = await workerCall('/api/auth/me', { headers: { cookie: 'bw_sid=' + workerLegacy } })
  const body: any = await workerMe.json()
  assert.equal(workerMe.status, 200)
  assert.ok(String(body.sessionToken).startsWith('v1.'))
  assert.equal(workerMe.headers.get('x-session-token'), body.sessionToken)
  assert.match(workerMe.headers.get('set-cookie') || '', /bw_sid=/)
  assert.match(workerMe.headers.get('set-cookie') || '', /Partitioned/)
})

proc.kill()
await dbModule.pool?.end?.()
console.log('\n' + passed + ' session parity and CSRF tests passed')
