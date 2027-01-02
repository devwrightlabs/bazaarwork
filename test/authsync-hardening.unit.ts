import assert from 'node:assert/strict'
import { api, getStoredSessionToken, setStoredSessionToken, ApiError } from '../src/lib/api'
import { AUTH_SYNC_KEY, AUTH_SYNC_CHANNEL, publishAuthChange } from '../src/lib/authSync'

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value) },
    removeItem: (key: string) => { data.delete(key) },
  }
}

const g = globalThis as Record<string, unknown>
const names = ['window', 'localStorage', 'sessionStorage', 'fetch'] as const
const saved = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(g, name)]))
const local = memoryStorage()
const session = memoryStorage()
for (const [name, value] of Object.entries({ localStorage: local, sessionStorage: session, window: { localStorage: local, sessionStorage: session } })) {
  Object.defineProperty(g, name, { value, configurable: true, writable: true })
}

const channel = new BroadcastChannel(AUTH_SYNC_CHANNEL)
const messages: unknown[] = []
channel.onmessage = (event) => { messages.push(event.data) }
const wait = () => new Promise((resolve) => setTimeout(resolve, 40))
let passed = 0
async function test(name: string, fn: () => Promise<void> | void) {
  local.removeItem(AUTH_SYNC_KEY)
  messages.length = 0
  await fn()
  passed++
  console.log('ok - ' + name)
}

function response(status: number, body: unknown = { error: 'Unauthorized' }) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function authorization(init?: RequestInit): string | null {
  return new Headers(init?.headers).get('Authorization')
}

try {
  await test('sign-in broadcast and stored notification contain no user identifiers', async () => {
    setStoredSessionToken('private-user.secret-signature')
    // Extra fields must not leak even if supplied by an untyped caller.
    publishAuthChange({ type: 'signin', userId: 'private-user', piUid: 'private-pi-user' } as unknown as { type: 'signin' })
    await wait()
    const stored = JSON.parse(local.getItem(AUTH_SYNC_KEY)!)
    assert.equal(messages.length, 1)
    assert.deepEqual(messages[0], stored)
    assert.deepEqual(Object.keys(stored).sort(), ['id', 'type'])
    assert.equal(stored.type, 'signin')
    assert.equal(typeof stored.id, 'string')
    const text = JSON.stringify([stored, messages])
    for (const secret of ['private-user', 'private-pi-user', 'secret-signature']) assert.ok(!text.includes(secret))
  })

  await test('delayed 401 from an old token preserves the new session and sends no broadcast', async () => {
    setStoredSessionToken('old-user.old-token')
    let finish!: (res: Response) => void
    let sent: string | null = null
    globalThis.fetch = ((_input: unknown, init?: RequestInit) => {
      sent = authorization(init)
      return new Promise<Response>((resolve) => { finish = resolve })
    }) as typeof fetch
    const pending = api.categories()
    assert.equal(sent, 'Bearer old-user.old-token')
    setStoredSessionToken('new-user.new-token')
    finish(response(401))
    await assert.rejects(pending, (err: unknown) => err instanceof ApiError && err.status === 401 && err.message === 'Unauthorized')
    await wait()
    assert.equal(getStoredSessionToken(), 'new-user.new-token')
    assert.equal(local.getItem('bw_session_token'), 'new-user.new-token')
    assert.equal(session.getItem('bw_session_token'), 'new-user.new-token')
    assert.equal(local.getItem(AUTH_SYNC_KEY), null)
    assert.deepEqual(messages, [])
  })

  await test('delayed 401 from a request without a token preserves a later sign-in', async () => {
    setStoredSessionToken(null)
    let finish!: (res: Response) => void
    globalThis.fetch = (() => new Promise<Response>((resolve) => { finish = resolve })) as typeof fetch
    const pending = api.categories()
    setStoredSessionToken('new-user.new-token')
    finish(response(401))
    await assert.rejects(pending, (err: unknown) => err instanceof ApiError && err.status === 401)
    await wait()
    assert.equal(getStoredSessionToken(), 'new-user.new-token')
    assert.equal(local.getItem(AUTH_SYNC_KEY), null)
    assert.deepEqual(messages, [])
  })

  await test('401 for the current token clears the session and broadcasts sign-out', async () => {
    setStoredSessionToken('current-user.current-token')
    let sent: string | null = null
    globalThis.fetch = (async (_input: unknown, init?: RequestInit) => {
      sent = authorization(init)
      return response(401)
    }) as typeof fetch
    await assert.rejects(api.categories(), (err: unknown) => err instanceof ApiError && err.status === 401)
    await wait()
    assert.equal(sent, 'Bearer current-user.current-token')
    assert.equal(getStoredSessionToken(), null)
    assert.equal(local.getItem('bw_session_token'), null)
    assert.equal(session.getItem('bw_session_token'), null)
    assert.equal(JSON.parse(local.getItem(AUTH_SYNC_KEY)!).type, 'signout')
    assert.equal(messages.length, 1)
    assert.equal((messages[0] as { type: string }).type, 'signout')
  })

  await test('non-401 errors preserve the current session', async () => {
    setStoredSessionToken('current-user.current-token')
    globalThis.fetch = (async () => response(503, { error: 'Unavailable' })) as typeof fetch
    await assert.rejects(api.categories(), (err: unknown) => err instanceof ApiError && err.status === 503)
    await wait()
    assert.equal(getStoredSessionToken(), 'current-user.current-token')
    assert.equal(local.getItem(AUTH_SYNC_KEY), null)
    assert.deepEqual(messages, [])
  })
} finally {
  channel.close()
  for (const name of names) {
    const descriptor = saved.get(name)
    if (descriptor) Object.defineProperty(g, name, descriptor)
    else delete g[name]
  }
}

console.log('\n' + passed + ' auth sync hardening tests passed')
