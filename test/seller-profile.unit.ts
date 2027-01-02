import assert from 'node:assert/strict'
import { ApiError } from '../src/lib/api'
import { fetchSellerProfile, type SellerProfile } from '../src/lib/sellerProfile'

let passed = 0
const originalFetch = globalThis.fetch
const storageMock: Storage = {
  length: 0,
  clear: () => {},
  getItem: () => null,
  key: () => null,
  removeItem: () => {},
  setItem: () => {},
}
Object.defineProperty(globalThis, 'localStorage', { value: storageMock, configurable: true, writable: true })
Object.defineProperty(globalThis, 'sessionStorage', { value: storageMock, configurable: true, writable: true })

async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn()
    passed++
    console.log('ok  ' + name)
  } finally {
    globalThis.fetch = originalFetch
  }
}

function respond(body: string, status: number) {
  globalThis.fetch = (async (input) => {
    assert.match(String(input), /^\/api\/sellers\//)
    return new Response(body, { status, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch
}

const profile = { user: { id: 'seller_alex', displayName: 'Alex Rivera' }, gigs: [], reviews: [] } as unknown as SellerProfile

await test('existing seller profile is returned', async () => {
  respond(JSON.stringify(profile), 200)
  assert.deepEqual(await fetchSellerProfile('seller_alex'), profile)
})

for (const id of ['1', 'does-not-exist']) {
  await test('404 for seller ' + id + ' means profile not found', async () => {
    respond(JSON.stringify({ error: 'User not found.' }), 404)
    assert.equal(await fetchSellerProfile(id), null)
  })
}

await test('non-JSON 404 still means profile not found', async () => {
  respond('<html>Not found</html>', 404)
  assert.equal(await fetchSellerProfile('1'), null)
})

for (const status of [500, 502, 503]) {
  await test(status + ' remains a retryable error', async () => {
    respond(JSON.stringify({ error: 'Server error' }), status)
    await assert.rejects(fetchSellerProfile('seller_alex'), (err: unknown) => err instanceof ApiError && err.status === status)
  })
}

await test('non-JSON gateway error preserves its status', async () => {
  respond('<html>Bad gateway</html>', 502)
  await assert.rejects(fetchSellerProfile('seller_alex'), (err: unknown) => err instanceof ApiError && err.status === 502 && /502/.test(err.message))
})

await test('network failure remains a retryable error, and retry can succeed', async () => {
  const failure = new TypeError('Failed to fetch')
  globalThis.fetch = (async () => { throw failure }) as typeof fetch
  await assert.rejects(fetchSellerProfile('seller_alex'), (err: unknown) => err === failure)
  respond(JSON.stringify(profile), 200)
  assert.deepEqual(await fetchSellerProfile('seller_alex'), profile)
})

console.log('\n' + passed + ' seller profile tests passed')
