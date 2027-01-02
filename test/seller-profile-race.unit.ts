import assert from 'node:assert/strict'
import {
  createSellerProfileLoader,
  initialSellerProfileState,
  type SellerProfile,
  type SellerProfileState,
} from '../src/lib/sellerProfile'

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
const originalFetch = globalThis.fetch

type Reply = { status: number; body: unknown } | { networkError: true }
const profile = (id: string): SellerProfile => ({
  user: { id, displayName: 'Seller ' + id },
  gigs: [{ id: 'gig-' + id }],
  reviews: [{ id: 'review-' + id }],
}) as unknown as SellerProfile
const success = (id: string): Reply => ({ status: 200, body: profile(id) })
const missing: Reply = { status: 404, body: { error: 'User not found.' } }
const serverError: Reply = { status: 500, body: { error: 'Server error' } }
const networkError: Reply = { networkError: true }

interface Pending {
  id: string
  signal?: AbortSignal | null
  resolve: (reply: Reply) => void
}
let pending: Pending[] = []

// Deliberately ignore the abort signal here, to prove that a response arriving anyway is ignored.
globalThis.fetch = ((input, init) => new Promise<Response>((resolve, reject) => {
  const id = String(input).replace('/api/sellers/', '')
  pending.push({
    id,
    signal: init?.signal,
    resolve(reply) {
      if ('networkError' in reply) reject(new TypeError('Failed to fetch'))
      else resolve(new Response(JSON.stringify(reply.body), { status: reply.status }))
    },
  })
})) as typeof fetch

function setup() {
  pending = []
  const updates: SellerProfileState[] = []
  let state = initialSellerProfileState
  const loader = createSellerProfileLoader((next) => {
    state = next
    updates.push(next)
  })
  return { loader, updates, state: () => state }
}

function expected(id: string, reply: Reply): SellerProfileState {
  if ('status' in reply && reply.status === 200) {
    const p = profile(id)
    return { id, user: p.user, gigs: p.gigs, reviews: p.reviews, loading: false, loadError: false }
  }
  return {
    id,
    user: null,
    gigs: [],
    reviews: [],
    loading: false,
    loadError: !('status' in reply && reply.status === 404),
  }
}

let passed = 0
async function test(name: string, fn: () => Promise<void>) {
  await fn()
  passed++
  console.log('ok  ' + name)
}

const lateA: [string, Reply][] = [
  ['success', success('A')],
  ['404', missing],
  ['500 error', serverError],
  ['network error', networkError],
]
const currentB: [string, Reply][] = [
  ['success', success('B')],
  ['404', missing],
  ['error', serverError],
]

try {
  for (const [aName, aReply] of lateA) {
    for (const [bName, bReply] of currentB) {
      await test('late ' + aName + ' from seller A does not overwrite seller B ' + bName, async () => {
        const h = setup()
        const a = h.loader.load('A')
        const b = h.loader.load('B')
        assert.deepEqual(pending.map((p) => p.id), ['A', 'B'])
        assert.equal(pending[0].signal?.aborted, true)
        assert.equal(pending[1].signal?.aborted, false)

        pending[1].resolve(bReply)
        await b
        assert.deepEqual(h.state(), expected('B', bReply))
        const count = h.updates.length

        pending[0].resolve(aReply)
        await a
        assert.deepEqual(h.state(), expected('B', bReply))
        assert.equal(h.updates.length, count)
      })

      if (bName === 'success') {
        await test('late ' + aName + ' from seller A leaves pending seller B loading', async () => {
          const h = setup()
          const a = h.loader.load('A')
          const b = h.loader.load('B')
          pending[0].resolve(aReply)
          await a
          assert.deepEqual(h.state(), { ...initialSellerProfileState, id: 'B' })
          pending[1].resolve(bReply)
          await b
          assert.deepEqual(h.state(), expected('B', bReply))
        })
      }
    }
  }

  await test('retry after an error loads the current seller', async () => {
    const h = setup()
    const first = h.loader.load('B')
    pending[0].resolve(serverError)
    await first
    assert.equal(h.state().loadError, true)

    const retry = h.loader.load('B')
    assert.equal(h.state().loading, true)
    assert.equal(h.state().loadError, false)
    pending[1].resolve(success('B'))
    await retry
    assert.deepEqual(h.state(), expected('B', success('B')))
  })

  await test('an older attempt cannot overwrite a newer retry of the same seller', async () => {
    const h = setup()
    const first = h.loader.load('A')
    const retry = h.loader.load('A')
    pending[1].resolve(success('A'))
    await retry
    pending[0].resolve(missing)
    await first
    assert.deepEqual(h.state(), expected('A', success('A')))
  })

  await test('A to B to A ignores the first A response, and cancellation on unmount drops updates', async () => {
    const h = setup()
    const a1 = h.loader.load('A')
    const b = h.loader.load('B')
    const a2 = h.loader.load('A')
    pending[2].resolve(success('A'))
    await a2
    pending[0].resolve(serverError)
    pending[1].resolve(success('B'))
    await Promise.all([a1, b])
    assert.deepEqual(h.state(), expected('A', success('A')))

    const last = h.loader.load('C')
    h.loader.cancel()
    const count = h.updates.length
    assert.equal(pending[3].signal?.aborted, true)
    pending[3].resolve(success('C'))
    await last
    assert.equal(h.updates.length, count)
  })
} finally {
  globalThis.fetch = originalFetch
}

console.log('\n' + passed + ' seller profile race tests passed')
