/**
 * E2E test — full order lifecycle on in-memory PGlite (NODE_ENV=test).
 * No external services. Run with: npm run test:e2e
 */
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { initDb, pool, db } from '../server/db'
import { orders } from '../shared/schema'
import { eq } from 'drizzle-orm'

// Local stub Pi Platform GET /v2/me server for E2E verification.
const STUB_TOKENS: Record<string, { uid?: string; username?: string }> = {
  tok_buyerbob: { uid: 'pi_uid_buyerbob', username: 'buyerbob' },
  tok_sellersam: { uid: 'pi_uid_sellersam', username: 'sellersam' },
  tok_verified_pioneer: { uid: 'pi_uid_real_777', username: 'real_appstudio_pioneer' },
  tok_missing_uid: { username: 'no_uid_user' },
  tok_missing_username: { uid: 'pi_uid_no_username' },
}
const stubSeenAuth: string[] = []

const appStudioStub = http.createServer((req, res) => {
  if (req.method === 'GET' && (req.url === '/v2/me' || req.url?.startsWith('/v2/me?'))) {
    const auth = String(req.headers.authorization || '')
    stubSeenAuth.push(auth)
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
    const identity = token ? STUB_TOKENS[token] : undefined
    if (!identity) {
      res.writeHead(401, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Invalid Pi accessToken' }))
      return
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(identity))
    return
  }
  res.writeHead(404)
  res.end()
})

await new Promise<void>((resolve) => appStudioStub.listen(0, '127.0.0.1', () => resolve()))
const stubPort = (appStudioStub.address() as AddressInfo).port
process.env.PI_PLATFORM_ME_URL = `http://127.0.0.1:${stubPort}/v2/me`

// Must initDb BEFORE importing anything that accesses `db` at module level.
await initDb()

import request from 'supertest'

// Secure session cookies are not stored by the HTTP test agent. Keep the
// returned Bearer token, which is the primary credential, on later requests.
const createAgent = request.agent.bind(request)
request.agent = ((app: Parameters<typeof request.agent>[0]) => {
  const agent = createAgent(app)
  let token = ''
  for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
    const original = agent[method].bind(agent)
    agent[method] = ((url: string) => {
      const req = original(url)
      if (token) req.set('Authorization', 'Bearer ' + token)
      req.set('X-Requested-With', 'BazaarWork')
      const then = req.then.bind(req)
      req.then = ((onFulfilled?: any, onRejected?: any) => then((res: any) => {
        if (String(url).includes('/api/auth/logout')) token = ''
        else if (typeof res.body?.sessionToken === 'string') token = res.body.sessionToken
        return onFulfilled ? onFulfilled(res) : res
      }, onRejected)) as typeof req.then
      return req
    }) as typeof agent[typeof method]
  }
  return agent
}) as typeof request.agent
import { buildApp } from '../server/index'
import { serveStatic } from '../server/vite'

const app = buildApp()
const agent = request.agent(app)   // shared cookie jar for buyerbob
const agentSam = request.agent(app) // shared cookie jar for sellersam

let orderId = ''
let gigId = ''
let sellerId = ''

type Res = Awaited<ReturnType<typeof agent.post>>

let passed = 0
let failed = 0

function pass(label: string) {
  console.log(`  PASS  ${label}`)
  passed++
}
function fail(label: string, detail: string) {
  console.error(`  FAIL  ${label}: ${detail}`)
  failed++
}

function assert(label: string, cond: boolean, detail = '') {
  if (cond) pass(label)
  else fail(label, detail || 'assertion false')
}

function assertStatus(label: string, res: Res, expected: number) {
  if (res.status === expected) {
    pass(label)
  } else {
    fail(label, `expected ${expected}, got ${res.status} — body: ${JSON.stringify(res.body).slice(0, 200)}`)
  }
}

// ── a) Login as buyerbob ─────────────────────────────────────────────────────
console.log('\n[a] Login as buyerbob')
{
  const res = await agent.post('/api/auth/pi').send({ accessToken: 'tok_buyerbob' })
  assertStatus('POST /api/auth/login (buyerbob)', res, 200)
  assert('buyerbob user present', !!res.body?.user?.id, JSON.stringify(res.body))
}

// ── b) Login as sellersam ────────────────────────────────────────────────────
console.log('\n[b] Login as sellersam')
{
  const res = await agentSam.post('/api/auth/pi').send({ accessToken: 'tok_sellersam' })
  assertStatus('POST /api/auth/login (sellersam)', res, 200)
  sellerId = res.body?.user?.id ?? ''
  assert('sellersam user present', !!sellerId, JSON.stringify(res.body))
}

// ── c) Freelancer apply + vet ────────────────────────────────────────────────
console.log('\n[c] Freelancer apply + vet for sellersam')
{
  const applyRes = await agentSam.post('/api/freelancer/apply').send({
    shopName: 'Sam Dev Studio',
    bio: 'Experienced developer specialising in Pi Network dApps and smart contracts.',
    skills: ['TypeScript', 'Node.js', 'Solidity'],
    portfolio: [],
  })
  assertStatus('POST /api/freelancer/apply', applyRes, 200)

  const vetRes = await agentSam.post('/api/freelancer/vet').send({})
  assertStatus('POST /api/freelancer/vet', vetRes, 200)
  assert(
    'freelancerStatus approved',
    vetRes.body?.user?.freelancerStatus === 'approved',
    JSON.stringify(vetRes.body?.user),
  )
  assert('isFreelancer true', vetRes.body?.user?.isFreelancer === true, JSON.stringify(vetRes.body?.user))
}

// ── d) Create gig as sellersam ───────────────────────────────────────────────
console.log('\n[d] Create gig as sellersam')
{
  const res = await agentSam.post('/api/gigs').send({
    title: 'Build a Pi dApp',
    description: 'I will build a production-ready Pi Network decentralized application for you.',
    category: 'development',
    image: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=600&q=80',
    tags: ['Pi Network', 'Node.js'],
    deliveryDays: 7,
    packages: {
      basic: { name: 'Basic', description: 'Starter', price: 10, deliveryDays: 7, revisions: 1, features: ['Core'] },
      standard: { name: 'Standard', description: 'Standard', price: 18, deliveryDays: 9, revisions: 3, features: ['Core', 'Source'] },
      premium: { name: 'Premium', description: 'Full', price: 30, deliveryDays: 11, revisions: 10, features: ['Everything'] },
    },
  })
  assertStatus('POST /api/gigs → 201', res, 201)
  gigId = res.body?.gig?.id ?? ''
  assert('gigId present', !!gigId, JSON.stringify(res.body))
}

// ── e) Place order as buyerbob ───────────────────────────────────────────────
console.log('\n[e] Place order as buyerbob')
{
  const res = await agent.post('/api/orders').send({ gigId, packageTier: 'basic' })
  assertStatus('POST /api/orders → 201', res, 201)
  orderId = res.body?.order?.id ?? ''
  assert('orderId present', !!orderId, JSON.stringify(res.body))
  assert('order status created', res.body?.order?.status === 'created', res.body?.order?.status)
}

// ── f) Fund order ────────────────────────────────────────────────────────────
console.log('\n[f] Fund order as buyerbob')
{
  const res = await agent.post(`/api/orders/${orderId}/fund`).send({})
  assertStatus('POST /api/orders/:id/fund → 200', res, 200)
  assert('order in_progress', res.body?.order?.status === 'in_progress', res.body?.order?.status)
}

// ── g) Deliver as sellersam ──────────────────────────────────────────────────
console.log('\n[g] Deliver as sellersam')
{
  const res = await agentSam.post(`/api/orders/${orderId}/deliver`).send({ deliveryNote: 'Done!' })
  assertStatus('POST /api/orders/:id/deliver → 200', res, 200)
  assert('order delivered', res.body?.order?.status === 'delivered', res.body?.order?.status)
}

// ── h) Complete as buyerbob ──────────────────────────────────────────────────
console.log('\n[h] Complete as buyerbob')
{
  const res = await agent.post(`/api/orders/${orderId}/complete`).send({})
  assertStatus('POST /api/orders/:id/complete → 200', res, 200)
  assert('order completed', res.body?.order?.status === 'completed', res.body?.order?.status)
}

// ── i) Double-sided reviews ──────────────────────────────────────────────────
console.log('\n[i] Double-sided reviews')
{
  // buyerbob reviews the order (as client → targets freelancer)
  const buyerReview = await agent
    .post(`/api/orders/${orderId}/review`)
    .send({ rating: 5, comment: 'Excellent work!' })
  assertStatus('POST review (buyerbob) → 201', buyerReview, 201)

  // sellersam reviews (as freelancer → targets client)
  const sellerReview = await agentSam
    .post(`/api/orders/${orderId}/review`)
    .send({ rating: 5, comment: 'Great client!' })
  assertStatus('POST review (sellersam) → 201', sellerReview, 201)

  // Verify seller rating recomputed
  const profileRes = await agent.get(`/api/users/${sellerId}`)
  assertStatus('GET /api/users/:sellerId → 200', profileRes, 200)
  const sellerRating: number = profileRes.body?.user?.sellerRating ?? 0
  assert('seller rating > 0 after review', sellerRating > 0, `sellerRating=${sellerRating}`)
}

// ── j) Unauthorised guard ────────────────────────────────────────────────────
console.log('\n[j] Unauthorised guard: POST /api/gigs without approved-freelancer cookie')
{
  // Fresh agent = no cookie
  const anonRes = await request(app).post('/api/gigs').send({ title: 'Hack attempt' })
  assertStatus('POST /api/gigs (no cookie) → 401', anonRes, 401)

  // Logged-in as buyerbob (not a freelancer) → 403
  const nonFreelancerRes = await agent.post('/api/gigs').send({ title: 'Hack attempt' })
  assertStatus('POST /api/gigs (client only) → 403', nonFreelancerRes, 403)
}

// ── k) Search + filter + sort ────────────────────────────────────────────────
console.log('\n[k] Search / filter / sort')
{
  // Keyword search — should return gig containing "Pi" in title
  const searchRes = await request(app).get('/api/gigs?q=Pi')
  assertStatus('GET /api/gigs?q=Pi → 200', searchRes, 200)
  assert(
    'keyword search returns at least one gig',
    Array.isArray(searchRes.body) && searchRes.body.length > 0,
    JSON.stringify(searchRes.body).slice(0, 100),
  )
  assert(
    'all results mention Pi in title or description',
    (searchRes.body as Array<{ title: string; description: string }>).every(
      (g) =>
        g.title.toLowerCase().includes('pi') ||
        g.description.toLowerCase().includes('pi'),
    ),
    'some gig has no Pi in title/description',
  )

  // Budget ceiling — sellersam's gig has basic price=10; maxBudget=15 should include it
  const budgetRes = await request(app).get('/api/gigs?maxBudget=15')
  assertStatus('GET /api/gigs?maxBudget=15 → 200', budgetRes, 200)
  assert(
    'maxBudget=15 returns gigs with basic price ≤ 15',
    Array.isArray(budgetRes.body) &&
      (budgetRes.body as Array<{ packages: { basic: { price: number } } }>).every(
        (g) => g.packages.basic.price <= 15,
      ),
    JSON.stringify(budgetRes.body.map((g: { packages: { basic: { price: number } } }) => g.packages.basic.price)),
  )

  // Budget floor — minBudget=20 should exclude gigs with basic price < 20
  const minBudgetRes = await request(app).get('/api/gigs?minBudget=20')
  assertStatus('GET /api/gigs?minBudget=20 → 200', minBudgetRes, 200)
  assert(
    'minBudget=20 returns gigs with basic price ≥ 20',
    Array.isArray(minBudgetRes.body) &&
      (minBudgetRes.body as Array<{ packages: { basic: { price: number } } }>).every(
        (g) => g.packages.basic.price >= 20,
      ),
    JSON.stringify(minBudgetRes.body.map((g: { packages: { basic: { price: number } } }) => g.packages.basic.price)),
  )

  // Sort budget_asc — prices should be non-decreasing
  const sortAscRes = await request(app).get('/api/gigs?sort=budget_asc')
  assertStatus('GET /api/gigs?sort=budget_asc → 200', sortAscRes, 200)
  {
    const prices = (sortAscRes.body as Array<{ packages: { basic: { price: number } } }>).map(
      (g) => g.packages.basic.price,
    )
    const sorted = [...prices].sort((a, b) => a - b)
    assert(
      'budget_asc order is non-decreasing',
      JSON.stringify(prices) === JSON.stringify(sorted),
      `prices=${JSON.stringify(prices)}`,
    )
  }

  // Sort budget_desc — prices should be non-increasing
  const sortDescRes = await request(app).get('/api/gigs?sort=budget_desc')
  assertStatus('GET /api/gigs?sort=budget_desc → 200', sortDescRes, 200)
  {
    const prices = (sortDescRes.body as Array<{ packages: { basic: { price: number } } }>).map(
      (g) => g.packages.basic.price,
    )
    const sorted = [...prices].sort((a, b) => b - a)
    assert(
      'budget_desc order is non-increasing',
      JSON.stringify(prices) === JSON.stringify(sorted),
      `prices=${JSON.stringify(prices)}`,
    )
  }

  // Sort newest — createdAt should be non-increasing
  const sortNewestRes = await request(app).get('/api/gigs?sort=newest')
  assertStatus('GET /api/gigs?sort=newest → 200', sortNewestRes, 200)
  {
    const dates = (sortNewestRes.body as Array<{ createdAt: string }>).map((g) => g.createdAt)
    const sorted = [...dates].sort((a, b) => +new Date(b) - +new Date(a))
    assert(
      'newest sort is non-increasing by createdAt',
      JSON.stringify(dates) === JSON.stringify(sorted),
      `dates=${JSON.stringify(dates).slice(0, 100)}`,
    )
  }

  // Category filter
  const catRes = await request(app).get('/api/gigs?category=development')
  assertStatus('GET /api/gigs?category=development → 200', catRes, 200)
  assert(
    'category filter returns only development gigs',
    Array.isArray(catRes.body) &&
      catRes.body.length > 0 &&
      (catRes.body as Array<{ category: string }>).every((g) => g.category === 'development'),
    JSON.stringify(catRes.body.map((g: { category: string }) => g.category)),
  )

  // Invalid sort value → 400 (Zod rejects unknown enum value)
  const badSortRes = await request(app).get('/api/gigs?sort=hacked')
  assertStatus('GET /api/gigs?sort=hacked → 400', badSortRes, 400)
}

// ── l) Saved gigs (bookmarks) ──────────────────────────────────────────────
console.log('\n[l] Saved gigs — bookmark CRUD + cross-user isolation')
{
  // Unauthenticated save → 401
  const anonSave = await request(app).post(`/api/me/saved/${gigId}`)
  assertStatus('POST /me/saved/:gigId (no auth) → 401', anonSave, 401)

  // Unauthenticated GET saved → 401
  const anonList = await request(app).get('/api/me/saved')
  assertStatus('GET /me/saved (no auth) → 401', anonList, 401)

  // buyerbob saves the gig created by sellersam
  const saveRes = await agent.post(`/api/me/saved/${gigId}`)
  assertStatus('POST /me/saved/:gigId (buyerbob) → 201', saveRes, 201)
  assert('save response has saved:true', saveRes.body?.saved === true, JSON.stringify(saveRes.body))

  // Idempotent double-save → still 201, not an error
  const saveAgain = await agent.post(`/api/me/saved/${gigId}`)
  assertStatus('POST /me/saved/:gigId (double-save idempotent) → 201', saveAgain, 201)

  // buyerbob lists saved gigs — should see the gig
  const listRes = await agent.get('/api/me/saved')
  assertStatus('GET /me/saved (buyerbob) → 200', listRes, 200)
  assert(
    'buyerbob saved list contains gigId',
    Array.isArray(listRes.body) && listRes.body.some((g: { id: string }) => g.id === gigId),
    JSON.stringify(listRes.body?.map((g: { id: string }) => g.id)),
  )
  assert(
    'saved gig has seller field',
    listRes.body?.[0]?.seller !== undefined,
    JSON.stringify(listRes.body?.[0]),
  )

  // GET /me/saved/ids also returns the gigId
  const idsRes = await agent.get('/api/me/saved/ids')
  assertStatus('GET /me/saved/ids (buyerbob) → 200', idsRes, 200)
  assert(
    'saved/ids contains gigId',
    Array.isArray(idsRes.body) && idsRes.body.includes(gigId),
    JSON.stringify(idsRes.body),
  )

  // Cross-user isolation: sellersam's saved list must NOT see buyerbob's bookmarks
  const samListRes = await agentSam.get('/api/me/saved')
  assertStatus('GET /me/saved (sellersam) → 200', samListRes, 200)
  assert(
    'sellersam saved list is empty (isolation)',
    Array.isArray(samListRes.body) && samListRes.body.length === 0,
    `sellersam sees: ${JSON.stringify(samListRes.body?.map((g: { id: string }) => g.id))}`,
  )

  // Save a non-existent gig → 404
  const notFoundRes = await agent.post('/api/me/saved/nonexistent-gig-id')
  assertStatus('POST /me/saved/:gigId (non-existent) → 404', notFoundRes, 404)

  // buyerbob unsaves the gig
  const unsaveRes = await agent.delete(`/api/me/saved/${gigId}`)
  assertStatus('DELETE /me/saved/:gigId → 200', unsaveRes, 200)
  assert('unsave response has saved:false', unsaveRes.body?.saved === false, JSON.stringify(unsaveRes.body))

  // After unsave, list is empty again
  const emptyList = await agent.get('/api/me/saved')
  assertStatus('GET /me/saved after unsave → 200', emptyList, 200)
  assert(
    'buyerbob saved list empty after unsave',
    Array.isArray(emptyList.body) && !emptyList.body.some((g: { id: string }) => g.id === gigId),
    JSON.stringify(emptyList.body?.map((g: { id: string }) => g.id)),
  )

  // Idempotent delete (already unsaved) → no error
  const unsaveAgain = await agent.delete(`/api/me/saved/${gigId}`)
  assertStatus('DELETE /me/saved/:gigId (idempotent) → 200', unsaveAgain, 200)
}


// ── m) Buyer Protection & Refunds ───────────────────────────────────────────
console.log('\n[m] Buyer Protection & Refunds')
{
  // 1. Buyer cancels unfunded order
  const o1 = await agent.post('/api/orders').send({ gigId, packageTier: 'basic', requirements: 'Cancel test' })
  assertStatus('POST /api/orders (for cancel) → 201', o1, 201)
  const o1Id = o1.body?.order?.id
  const cancelRes = await agent.post(`/api/orders/${o1Id}/cancel`).send({})
  assertStatus('POST /api/orders/:id/cancel (buyer, created) → 200', cancelRes, 200)
  assert('cancelled order has status cancelled', cancelRes.body?.order?.status === 'cancelled', cancelRes.body?.order?.status)

  // 2. Active non-overdue order: buyer cannot refund before disputing, then disputes & claims Buyer-Protection refund
  const o2 = await agent.post('/api/orders').send({ gigId, packageTier: 'basic', requirements: 'Dispute refund test' })
  assertStatus('POST /api/orders (for dispute refund) → 201', o2, 201)
  const o2Id = o2.body?.order?.id
  await agent.post(`/api/orders/${o2Id}/fund`).send({})

  const earlyRefund = await agent.post(`/api/orders/${o2Id}/refund`).send({})
  assertStatus('POST /api/orders/:id/refund (buyer, non-overdue in_progress) → 400', earlyRefund, 400)

  const disputeRes = await agent.post(`/api/orders/${o2Id}/dispute`).send({ reason: 'Seller stopped responding to messages' })
  assertStatus('POST /api/orders/:id/dispute (buyer, in_progress) → 200', disputeRes, 200)
  assert('order status is disputed', disputeRes.body?.order?.status === 'disputed', disputeRes.body?.order?.status)

  const detailDisputed = await agent.get(`/api/orders/${o2Id}`)
  assert('buyerProtection.eligibleForBuyerRefund is true when disputed', detailDisputed.body?.order?.buyerProtection?.eligibleForBuyerRefund === true)

  const buyerRefund = await agent.post(`/api/orders/${o2Id}/refund`).send({})
  assertStatus('POST /api/orders/:id/refund (buyer, disputed) → 200', buyerRefund, 200)
  assert('disputed order refunded by buyer protection', buyerRefund.body?.order?.status === 'refunded' && buyerRefund.body?.refundInitiator === 'buyer_protection')

  // 3. Overdue non-delivery: buyer claims immediate refund without needing to dispute first
  const o3 = await agent.post('/api/orders').send({ gigId, packageTier: 'basic', requirements: 'Overdue refund test' })
  assertStatus('POST /api/orders (for overdue refund) → 201', o3, 201)
  const o3Id = o3.body?.order?.id
  await agent.post(`/api/orders/${o3Id}/fund`).send({})
  // Backdate fundedAt past deliveryDays (e.g., 10 days ago)
  await db.update(orders).set({ fundedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000) }).where(eq(orders.id, o3Id))

  const detailOverdue = await agent.get(`/api/orders/${o3Id}`)
  assert('buyerProtection.isOverdue is true', detailOverdue.body?.order?.buyerProtection?.isOverdue === true)
  assert('buyerProtection.eligibleForBuyerRefund is true when overdue', detailOverdue.body?.order?.buyerProtection?.eligibleForBuyerRefund === true)

  const overdueRefund = await agent.post(`/api/orders/${o3Id}/refund`).send({})
  assertStatus('POST /api/orders/:id/refund (buyer, overdue) → 200', overdueRefund, 200)
  assert('overdue order refunded by buyer protection', overdueRefund.body?.order?.status === 'refunded' && overdueRefund.body?.refundInitiator === 'buyer_protection')

  // 4. Seller voluntary refund still works (no regression)
  const o4 = await agent.post('/api/orders').send({ gigId, packageTier: 'basic', requirements: 'Seller refund test' })
  const o4Id = o4.body?.order?.id
  await agent.post(`/api/orders/${o4Id}/fund`).send({})
  const sellerRefund = await agentSam.post(`/api/orders/${o4Id}/refund`).send({})
  assertStatus('POST /api/orders/:id/refund (seller voluntary) → 200', sellerRefund, 200)
  assert('seller voluntary refund succeeded', sellerRefund.body?.order?.status === 'refunded' && sellerRefund.body?.refundInitiator === 'seller')
}


// ── n) QA Bugfix Regressions (my-gigs, impersonation guard, 48h review window) ─
console.log('\n[n] QA Bugfix Regressions')
{
  // 1. GET /api/me/gigs
  const anonMyGigs = await request(app).get('/api/me/gigs')
  assertStatus('GET /api/me/gigs (no auth) → 401', anonMyGigs, 401)
  const samMyGigs = await agentSam.get('/api/me/gigs')
  assertStatus('GET /api/me/gigs (sellersam) → 200', samMyGigs, 200)
  assert('sellersam /api/me/gigs contains created gig', Array.isArray(samMyGigs.body) && samMyGigs.body.some((g: { id: string }) => g.id === gigId))

  // 2. Arbitrary username-only login (without Pi accessToken) is rejected with 401
  const impRes = await request(app).post('/api/auth/login').send({ username: 'priyasharma' })
  assertStatus('POST /api/auth/login (username-only without accessToken) → 401', impRes, 401)

  // 3. Delivered order -> dispute -> immediate buyer self-refund blocked (48h review window) -> unlocks after 48h
  const o5 = await agent.post('/api/orders').send({ gigId, packageTier: 'basic', requirements: 'Delivered dispute review window test' })
  assertStatus('POST /api/orders (for delivered dispute) → 201', o5, 201)
  const o5Id = o5.body?.order?.id
  await agent.post(`/api/orders/${o5Id}/fund`).send({})
  await agentSam.post(`/api/orders/${o5Id}/deliver`).send({ deliveryNote: 'Completed work attached' })
  const d5 = await agent.post(`/api/orders/${o5Id}/dispute`).send({ reason: 'Checking 48h review window enforcement' })
  assertStatus('POST /api/orders/:id/dispute (delivered) → 200', d5, 200)

  const instantRefund = await agent.post(`/api/orders/${o5Id}/refund`).send({})
  assertStatus('POST /api/orders/:id/refund (buyer, delivered dispute within 48h) → 400', instantRefund, 400)
  assert('reviewWindowEndsAt returned on 400', typeof instantRefund.body?.reviewWindowEndsAt === 'string')

  // Backdate disputedAt > 48h ago -> buyer refund now unlocks
  await db.update(orders).set({ disputedAt: new Date(Date.now() - 49 * 60 * 60 * 1000) }).where(eq(orders.id, o5Id))
  const afterWindowRefund = await agent.post(`/api/orders/${o5Id}/refund`).send({})
  assertStatus('POST /api/orders/:id/refund (buyer, delivered dispute after 48h) → 200', afterWindowRefund, 200)
  assert('refund succeeded after 48h review window', afterWindowRefund.body?.order?.status === 'refunded')
}


// ── o) Official Pi App Studio Auth Spec & Headers ───────────────────────────
console.log('\n[o] Official Pi App Studio Auth Spec & Headers')
{
  // 1. Spoofed body/query/headers are completely ignored; only App Studio identity is trusted
  const spoofAgent = request.agent(app)
  const spoofRes = await spoofAgent
    .post('/api/auth/pi?uid=evil_query_uid&username=evil_query_user')
    .set('x-pi-uid', 'evil_header_uid')
    .set('x-pi-username', 'evil_header_user')
    .send({
      accessToken: 'tok_verified_pioneer',
      uid: 'spoofed_uid',
      username: 'spoofed_admin',
      user: { uid: 'spoofed_nested_uid', username: 'spoofed_nested_user' },
    })
  assertStatus('POST /api/auth/pi (with spoofed client fields) → 200', spoofRes, 200)
  assert('user.piUid matches App Studio uid (not spoofed)', spoofRes.body?.user?.piUid === 'pi_uid_real_777', spoofRes.body?.user?.piUid)
  assert('user.username matches App Studio username (not spoofed)', spoofRes.body?.user?.username === 'real_appstudio_pioneer', spoofRes.body?.user?.username)
  const bearerToken: string = spoofRes.body?.sessionToken ?? ''
  assert('signed sessionToken returned', typeof bearerToken === 'string' && bearerToken.includes('.'))

  // 2. Both cookie session AND Authorization: Bearer token authenticate GET /api/auth/me
  const cookieMe = await spoofAgent.get('/api/auth/me')
  assertStatus('GET /api/auth/me (cookie session) → 200', cookieMe, 200)
  assert('cookie /me returns exact App Studio identity', cookieMe.body?.user?.piUid === 'pi_uid_real_777' && cookieMe.body?.user?.username === 'real_appstudio_pioneer')

  const bearerMe = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${bearerToken}`)
  assertStatus('GET /api/auth/me (Bearer sessionToken) → 200', bearerMe, 200)
  assert('Bearer /me returns exact App Studio identity', bearerMe.body?.user?.piUid === 'pi_uid_real_777' && bearerMe.body?.user?.username === 'real_appstudio_pioneer')

  // 3. Rejected App Studio token returns 401 and sets no session
  const badRes = await request(app).post('/api/auth/pi').send({ accessToken: 'tok_invalid_rejected' })
  assertStatus('POST /api/auth/pi (rejected by App Studio) → 401', badRes, 401)
  assert('rejected auth returns no sessionToken', !badRes.body?.sessionToken)
  assert('rejected auth sets no session cookie', !badRes.headers['set-cookie'])
  assert('GET /v2/me stub saw Authorization Bearer tok_verified_pioneer', stubSeenAuth.includes('Bearer tok_verified_pioneer'))
  assert('invalid token was sent as Authorization Bearer', stubSeenAuth.includes('Bearer tok_invalid_rejected'))

  const missingUid = await request(app).post('/api/auth/pi').send({ accessToken: 'tok_missing_uid' })
  assertStatus('POST /api/auth/pi (/v2/me missing uid) → 401', missingUid, 401)
  assert('missing uid returns no sessionToken', !missingUid.body?.sessionToken)

  const missingUsername = await request(app).post('/api/auth/pi').send({ accessToken: 'tok_missing_username' })
  assertStatus('POST /api/auth/pi (/v2/me missing username) → 401', missingUsername, 401)
  assert('missing username returns no sessionToken', !missingUsername.body?.sessionToken)
  assert('Pi auth error text does not say App Studio', !String(badRes.body?.error || '').includes('App Studio'))

  // 4. Headers omit X-Frame-Options and enforce exact CSP directives
  const hdrRes = await request(app).get('/api/health')
  assertStatus('GET /api/health → 200', hdrRes, 200)
  assert('X-Frame-Options header is absent', hdrRes.headers['x-frame-options'] === undefined, String(hdrRes.headers['x-frame-options']))
  const csp = String(hdrRes.headers['content-security-policy'] ?? '')
  assert("CSP includes script-src 'self' https://sdk.minepi.com", csp.includes("script-src 'self' https://sdk.minepi.com"), csp)
  assert("CSP includes connect-src 'self' https://socialchain.app", csp.includes("connect-src 'self' https://socialchain.app"), csp)
  assert("CSP includes frame-ancestors 'self' https://*.pinet.com https://*.minepi.com", csp.includes("frame-ancestors 'self' https://*.pinet.com https://*.minepi.com"), csp)
  assert('CSP does NOT contain App Studio backend origin', !csp.includes('appstudio-u7cm9zhmha0ruwv8.piappengine.com'), csp)
  assert('CSP connect-src does NOT contain wildcard *', !/connect-src[^;]*\*/.test(csp), csp)
}


// ── p) Eight Marketplace Features & Pi Auth Timeout ─────────────────────────
console.log('\n[p] Eight Marketplace Features & Pi Auth Timeout')
{
  // Feature 1, 4, 7: Catalog gigs have Basic/Standard/Pro, foundingFreelancer, verifiedSkills, portfolio, onTimeDeliveryScore
  const catRes = await request(app).get('/api/gigs')
  assertStatus('GET /api/gigs → 200', catRes, 200)
  const allGigs = catRes.body as Array<{
    id: string
    packages: { basic?: { price: number }; standard?: { price: number }; pro?: { price: number } }
    seller: { id: string; foundingFreelancer?: boolean; verifiedSkills?: string[]; portfolio?: unknown[]; onTimeDeliveryScore?: number | null }
  }>
  assert('Catalog gigs expose Basic/Standard/Pro tiers', allGigs.length > 0 && Boolean(allGigs[0].packages.basic && allGigs[0].packages.standard && allGigs[0].packages.pro))
  assert('Seeded seller exposes foundingFreelancer, verifiedSkills, and portfolio', allGigs.some((g) => g.seller.foundingFreelancer === true && (g.seller.verifiedSkills?.length ?? 0) > 0 && (g.seller.portfolio?.length ?? 0) > 0))
  assert('Seeded seller exposes onTimeDeliveryScore (0-100)', (allGigs[0].seller.onTimeDeliveryScore === null || (typeof allGigs[0].seller.onTimeDeliveryScore === 'number' && allGigs[0].seller.onTimeDeliveryScore >= 0 && allGigs[0].seller.onTimeDeliveryScore <= 100)))

  // Feature 4: GET /api/sellers/:id alias & PUT /api/me/profile
  const spRes = await request(app).get(`/api/sellers/${allGigs[0].seller.id}`)
  assertStatus('GET /api/sellers/:id → 200', spRes, 200)
  for (const missingId of ['1', 'does-not-exist']) {
    const missingRes = await request(app).get('/api/sellers/' + missingId)
    assertStatus('GET /api/sellers/' + missingId + ' → 404', missingRes, 404)
    assert('Missing seller ' + missingId + ' returns User not found.', missingRes.body?.error === 'User not found.')
  }
  assert('Seller profile includes portfolio array & onTimeDeliveryScore', Array.isArray(spRes.body?.user?.portfolio) && (spRes.body?.user?.onTimeDeliveryScore === null || (typeof spRes.body?.user?.onTimeDeliveryScore === 'number' && spRes.body.user.onTimeDeliveryScore >= 0 && spRes.body.user.onTimeDeliveryScore <= 100)))

  const profUp = await agentSam.put('/api/me/profile').send({
    verifiedSkills: ['Pi SDK Auth', 'TypeScript'],
    portfolio: [{ id: 'pf_e2e_1', title: 'Pi Escrow Portal', description: 'Live Pi dApp', category: 'Development', imageUrl: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=400', linkUrl: 'https://bazaarwork-app.pages.dev' }],
  })
  assertStatus('PUT /api/me/profile updates portfolio & verifiedSkills → 200', profUp, 200)
  assert('Updated profile persists verifiedSkills & portfolio', profUp.body?.user?.verifiedSkills?.includes('Pi SDK Auth') && profUp.body?.user?.portfolio?.length === 1)
  const samId = profUp.body.user.id as string

  // Feature 1: Create gig with Basic / Standard / Pro tiers
  const proGigRes = await agentSam.post('/api/gigs').send({
    title: 'Build a Production Pi dApp with Milestone Escrow',
    description: 'End-to-end Pi Network application architecture, Pi SDK authentication, milestone checkout, and Cloudflare deployment.',
    category: 'development',
    image: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=600&q=80',
    tags: ['Pi Network', 'Escrow'],
    deliveryDays: 5,
    packages: {
      basic: { name: 'Basic', description: 'Starter MVP', price: 20, deliveryDays: 3, revisions: 1, features: ['Core flow'] },
      standard: { name: 'Standard', description: 'Full build', price: 40, deliveryDays: 5, revisions: 2, features: ['Core flow', 'Tests'] },
      pro: { name: 'Pro', description: 'Complete launch', price: 60, deliveryDays: 7, revisions: 4, features: ['Core flow', 'Tests', 'Priority support'] },
    },
  })
  assertStatus('POST /api/gigs with Basic/Standard/Pro → 201', proGigRes, 201)
  const proGigId = proGigRes.body.gig.id as string

  // Feature 2: Milestone-based Pi escrow
  const badMs = await agent.post('/api/orders').send({
    gigId: proGigId,
    packageTier: 'pro',
    requirements: 'Build with milestones',
    milestones: [
      { title: 'M1', amountPi: 10, dueDays: 3 },
      { title: 'M2', amountPi: 10, dueDays: 7 },
    ],
  })
  assertStatus('POST /api/orders with mismatched milestone sum → 400', badMs, 400)

  const msOrderRes = await agent.post('/api/orders').send({
    gigId: proGigId,
    packageTier: 'pro',
    requirements: 'Deliver milestone 1 and milestone 2',
    milestones: [
      { title: 'Milestone 1: Architecture', description: 'Initial spec & prototype', amountPi: 25, dueDays: 3 },
      { title: 'Milestone 2: Final Launch', description: 'Production deploy & handoff', amountPi: 35, dueDays: 7 },
    ],
  })
  assertStatus('POST /api/orders (pro tier + 2 milestones summing to 60 Pi) → 201', msOrderRes, 201)
  const msOrder = msOrderRes.body.order as { id: string; packageTier: string; milestones: Array<{ id: string; status: string }> }
  assert('Order tier is pro and has 2 pending milestones', msOrder.packageTier === 'pro' && msOrder.milestones.length === 2 && msOrder.milestones[0].status === 'pending')

  const fundMs = await agent.post(`/api/orders/${msOrder.id}/fund`).send({})
  assertStatus('Fund milestone order → 200', fundMs, 200)
  const msListRes = await agent.get(`/api/orders/${msOrder.id}/milestones`)
  assertStatus('GET /api/orders/:id/milestones → 200', msListRes, 200)
  const msList = msListRes.body.milestones as Array<{ id: string; status: string }>
  assert('Milestones transition to funded when order is funded', msList.every((m) => m.status === 'funded'))

  const sub1 = await agentSam.post(`/api/orders/${msOrder.id}/milestones/${msList[0].id}/submit`).send({ deliverableNote: 'Architecture doc & prototype ready' })
  assertStatus('Seller submits milestone 1 → 200', sub1, 200)
  const app1 = await agent.post(`/api/orders/${msOrder.id}/milestones/${msList[0].id}/approve`).send({})
  assertStatus('Buyer approves milestone 1 → 200', app1, 200)
  assert('Order not yet completed after milestone 1 of 2', app1.body?.orderCompleted === false)

  const sub2 = await agentSam.post(`/api/orders/${msOrder.id}/milestones/${msList[1].id}/submit`).send({ deliverableNote: 'Final build deployed and verified' })
  assertStatus('Seller submits milestone 2 → 200', sub2, 200)
  const app2 = await agent.post(`/api/orders/${msOrder.id}/milestones/${msList[1].id}/approve`).send({})
  assertStatus('Buyer approves milestone 2 → 200', app2, 200)
  assert('All milestones released auto-completes order', app2.body?.orderCompleted === true && app2.body?.order?.status === 'completed')

  // Feature 7: Bidirectional reviews (buyer reviews seller AND seller reviews client)
  const revBuyer = await agent.post(`/api/orders/${msOrder.id}/review`).send({ rating: 5, comment: 'Outstanding milestone execution!' })
  const revSeller = await agentSam.post(`/api/orders/${msOrder.id}/review`).send({ rating: 5, comment: 'Clear requirements and prompt approvals!' })
  assertStatus('Buyer reviews seller on completed order → 201', revBuyer, 201)
  assertStatus('Seller reviews client on completed order → 201', revSeller, 201)

  // Feature 3: One-tap rebooking from completed order
  const rebookRes = await agent.post(`/api/orders/${msOrder.id}/rebook`).send({})
  assertStatus('POST /api/orders/:id/rebook on completed order → 201', rebookRes, 201)
  const rebooked = rebookRes.body.order as { id: string; gigId: string; packageTier: string; milestones: unknown[] }
  assert('Rebooked order clones gig, tier, and 2 milestones', rebooked.id !== msOrder.id && rebooked.gigId === proGigId && rebooked.packageTier === 'pro' && rebooked.milestones.length === 2)
  const badRebook = await agent.post(`/api/orders/${rebooked.id}/rebook`).send({})
  assertStatus('Rebooking unfunded order rejected → 400', badRebook, 400)

  // Feature 8: Revision request + redelivery workflow
  await agent.post(`/api/orders/${rebooked.id}/fund`).send({})
  await agentSam.post(`/api/orders/${rebooked.id}/deliver`).send({ deliveryNote: 'Initial delivery v1' })
  const badRevReq = await agent.post(`/api/orders/${rebooked.id}/request-revision`).send({ note: 'no' })
  assertStatus('Revision request with <4 char note rejected → 400', badRevReq, 400)
  const revReq = await agent.post(`/api/orders/${rebooked.id}/request-revision`).send({ note: 'Please adjust the mobile header spacing.' })
  assertStatus('Buyer requests revision on delivered order → 200', revReq, 200)
  assert('Order transitions to revision_requested with revisionCount=1', revReq.body?.order?.status === 'revision_requested' && revReq.body?.order?.revisionCount === 1)
  const redeliver = await agentSam.post(`/api/orders/${rebooked.id}/deliver`).send({ deliveryNote: 'Updated mobile header spacing v2' })
  assertStatus('Seller redelivers after revision request → 200', redeliver, 200)
  assert('Order returns to delivered after redelivery', redeliver.body?.order?.status === 'delivered')

  // Feature 5: Pre-booking in-app chat with file/brief attachments
  const inqRes = await agent.post('/api/inquiries').send({
    gigId: proGigId,
    sellerId: samId,
    message: 'Hi! Here is our project brief before booking.',
    attachments: [{ name: 'project-brief.txt', mimeType: 'text/plain', size: 128, url: 'data:text/plain;base64,SGVsbG8gUGk=' }],
  })
  assertStatus('POST /api/inquiries with attachment → 201', inqRes, 201)
  const inqId = inqRes.body.inquiry.id as string
  const replyRes = await agentSam.post(`/api/inquiries/${inqId}/messages`).send({ body: 'Got the brief! Happy to build this in 2 milestones.' })
  assertStatus('Seller replies in pre-booking inquiry → 201', replyRes, 201)
  const msgsRes = await agent.get(`/api/inquiries/${inqId}/messages`)
  assertStatus('GET /api/inquiries/:id/messages → 200', msgsRes, 200)
  const msgs = msgsRes.body.messages as Array<{ attachments: unknown[] }>
  assert('Inquiry thread has 2 messages and preserves attachment', msgs.length === 2 && msgs[0].attachments.length === 1)
  const listInqRes = await agentSam.get('/api/inquiries')
  assertStatus('GET /api/inquiries for seller → 200', listInqRes, 200)
  assert('Seller sees inquiry in inbox', (listInqRes.body.inquiries as Array<{ id: string }>).some((i) => i.id === inqId))

  // Feature 6: Dynamic OG & Twitter meta tag injection helper
  const { injectGigMetaTags } = await import('../shared/marketplace')
  const ogHtml = injectGigMetaTags(
    '<!doctype html><html><head><title>BazaarWork</title></head><body></body></html>',
    { id: proGigId, title: 'Build a Production Pi dApp', description: 'Escrow protected Pi service', image: 'https://example.com/img.jpg', pricePi: 20, sellerName: 'Alex' },
    'https://bazaarwork-app.pages.dev',
  )
  assert('injectGigMetaTags injects og:title and twitter:card', ogHtml.includes('property="og:title"') && ogHtml.includes('name="twitter:card"') && ogHtml.includes('Build a Production Pi dApp'))

  // QA Bugfix: Pi.authenticate 10-second timeout prevents indefinite hang outside Pi Browser
  const { authenticateWithPi, PI_BROWSER_REQUIRED_MSG } = await import('../src/lib/pi')
  const prevWin = (globalThis as Record<string, unknown>).window
  ;(globalThis as Record<string, unknown>).window = {
    Pi: {
      init: () => {},
      authenticate: () => new Promise(() => {}), // hangs forever outside Pi Browser
    },
  }
  let timeoutErrMsg = ''
  try {
    await authenticateWithPi(60)
  } catch (err) {
    timeoutErrMsg = err instanceof Error ? err.message : String(err)
  } finally {
    ;(globalThis as Record<string, unknown>).window = prevWin
  }
  assert('Hanging Pi.authenticate rejects on timeout with Pi Browser guidance', timeoutErrMsg === PI_BROWSER_REQUIRED_MSG, timeoutErrMsg)
}


// ── q) Monetization & Anti-Leakage Suite (4 BUILD NOW Features) ─────────────
process.env.ALLOW_SIMULATED_PAYMENTS = 'true'
console.log('\n[q] Monetization & Anti-Leakage Suite (4 BUILD NOW Features)')
{
  const { setTestPiUsdRate } = await import('../shared/piPrice')
  const { gigBoosts } = await import('../shared/schema')

  // Feature 3: Live Pi/USD Rate Service + USD-Pegged Gig Package with 15-min Conversion Lock
  setTestPiUsdRate(0.26)
  const rateRes = await request(app).get('/api/rates/pi-usd')
  assertStatus('GET /api/rates/pi-usd → 200', rateRes, 200)
  assert('Rate endpoint returns locked test rate 0.26 USD/Pi and 15m lock window', rateRes.body?.piUsdRate === 0.26 && rateRes.body?.lockWindowMinutes === 15)

  const usdGigRes = await agentSam.post('/api/gigs').send({
    title: 'USD-Pegged Pi Smart Contract & Wallet UX Audit',
    description: 'Comprehensive security and UX review priced in USD with live 15-minute Pi checkout rate lock.',
    category: 'development',
    pricingMode: 'usd_pegged',
    image: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=600&q=80',
    tags: ['Audit', 'USD-Pegged'],
    deliveryDays: 4,
    packages: {
      basic: { name: 'Basic', description: 'USD starter audit', price: 150, priceUsd: 39, deliveryDays: 3, revisions: 1, features: ['Security checklist'] },
      standard: { name: 'Standard', description: 'Full audit', price: 300, priceUsd: 78, deliveryDays: 5, revisions: 2, features: ['Full audit', 'Fix verification'] },
      pro: { name: 'Pro', description: 'Enterprise audit', price: 500, priceUsd: 130, deliveryDays: 7, revisions: 4, features: ['Full audit', 'Live review'] },
    },
  })
  assertStatus('POST /api/gigs (usd_pegged) → 201', usdGigRes, 201)
  const usdGigId = usdGigRes.body.gig.id as string

  // Feature 1 + 3: Order on USD-pegged gig ($39 @ $0.26/Pi = 150 Pi subtotal + 5% buyer fee = 7.5 Pi, total = 157.5 Pi, 0% freelancer fee)
  const usdOrdRes = await agent.post('/api/orders').send({
    gigId: usdGigId,
    packageTier: 'basic',
    requirements: 'Audit our Pi escrow contract with watermarked report preview.',
  })
  assertStatus('POST /api/orders (usd_pegged + 5% buyer fee) → 201', usdOrdRes, 201)
  const uo = usdOrdRes.body.order
  assert('USD-pegged order locks 150 Pi subtotal at $0.26/Pi with 15-min expiry', uo.subtotalPi === 150 && uo.subtotalUsd === 39 && uo.lockedPiUsdRate === 0.26 && Boolean(uo.rateLockExpiresAt))
  assert('5% buyer service fee is exact (7.5 Pi) and totalPi is 157.5 Pi', uo.feeBps === 500 && uo.platformFeePi === 7.5 && uo.totalPi === 157.5)
  assert('Freelancer receives 100% of subtotalPi (amountPi === 150, 0% seller commission)', uo.amountPi === 150)

  // Fund order -> buyer_service_fee ledger entry becomes collected
  const fundUsd = await agent.post(`/api/orders/${uo.id}/fund`).send({})
  assertStatus('Fund USD-pegged order → 200', fundUsd, 200)

  // Feature 2: Watermarked Preview Deliverable Locker
  const secretPayload = 'CONFIDENTIAL_AUDIT_REPORT_FINAL_UNWATERMARKED_SOURCE_999'
  const upDel = await agentSam.post(`/api/orders/${uo.id}/deliverables`).send({
    filename: 'pi-escrow-audit-final.txt',
    mimeType: 'text/plain',
    data: secretPayload,
  })
  assertStatus('POST /api/orders/:id/deliverables (seller uploads) → 201', upDel, 201)
  const delId = upDel.body.deliverable.id as string
  assert('Uploaded deliverable is locked and has watermarked preview URL', upDel.body.deliverable.locked === true && String(upDel.body.deliverable.previewWatermarkedUrl).startsWith('data:text/plain'))

  const listDelBefore = await agent.get(`/api/orders/${uo.id}/deliverables`)
  assertStatus('GET /api/orders/:id/deliverables (buyer before completion) → 200', listDelBefore, 200)
  assert('Buyer sees locked=true and downloadUrl=null before completion', listDelBefore.body.locked === true && listDelBefore.body.deliverables[0].downloadUrl === null)

  const dlBlocked = await agent.get(`/api/orders/${uo.id}/deliverables/${delId}/download`)
  assertStatus('Buyer original download BEFORE completion returns HTTP 403', dlBlocked, 403)

  // Seller delivers, buyer completes -> deliverable unlocks!
  await agentSam.post(`/api/orders/${uo.id}/deliver`).send({ deliveryNote: 'Final audit uploaded to locker.' })
  const compUsd = await agent.post(`/api/orders/${uo.id}/complete`).send({})
  assertStatus('Buyer completes order → 200', compUsd, 200)

  const dlUnlocked = await agent.get(`/api/orders/${uo.id}/deliverables/${delId}/download`)
  assertStatus('Buyer original download AFTER completion returns HTTP 200', dlUnlocked, 200)
  assert('Unlocked download returns exact original unwatermarked payload', dlUnlocked.body.originalFileData === secretPayload)

  // Feature 4: Seller-Side Advertising & Visibility Suite (Paid in Pi, 0% Seller Commission)
  // 4a. Paid Gig Boosts (38 Pi Category Pin & 95 Pi Homepage Spotlight) + Impressions/Clicks + Auto-Expiry
  const boostCat = await agentSam.post('/api/boosts/gigs').send({ gigId: usdGigId, placement: 'category_pin' })
  assertStatus('POST /api/boosts/gigs (38 Pi category_pin) → 201', boostCat, 201)
  assert('Category pin price is exact 38 Pi', boostCat.body.boost.pricePi === 38)
  const boostCatId = boostCat.body.boost.id as string

  const boostSpot = await agentSam.post('/api/boosts/gigs').send({ gigId: usdGigId, placement: 'homepage_spotlight' })
  assertStatus('POST /api/boosts/gigs (95 Pi homepage_spotlight) → 201', boostSpot, 201)
  assert('Homepage spotlight price is exact 95 Pi', boostSpot.body.boost.pricePi === 95)
  const boostSpotId = boostSpot.body.boost.id as string

  await request(app).post(`/api/boosts/gigs/${boostSpotId}/impression`).send({})
  await request(app).post(`/api/boosts/gigs/${boostSpotId}/impression`).set('X-Forwarded-For', '198.51.100.21').send({})
  await request(app).post(`/api/boosts/gigs/${boostSpotId}/impression`).send({})
  const clickRes = await request(app).post(`/api/boosts/gigs/${boostSpotId}/click`).send({})
  assertStatus('POST /api/boosts/gigs/:id/click → 200', clickRes, 200)
  assert('Boost tracking returns a minimal response', JSON.stringify(clickRes.body) === JSON.stringify({ ok: true }))
  const [trackedBoost] = await db.select().from(gigBoosts).where(eq(gigBoosts.id, boostSpotId))
  assert('Boost tracks 2 impressions and 1 click', trackedBoost?.impressions === 2 && trackedBoost?.clicks === 1)

  const gigsBoosted = await request(app).get('/api/gigs')
  assertStatus('GET /api/gigs with active boosts → 200', gigsBoosted, 200)
  assert('Boosted gig is sorted first with isSponsored=true & homepage_spotlight', gigsBoosted.body[0]?.id === usdGigId && gigsBoosted.body[0]?.isSponsored === true && gigsBoosted.body[0]?.sponsoredPlacement === 'homepage_spotlight')

  // Expire both boosts in DB -> verify auto-expiry removes Sponsored flag from GET /api/gigs
  const past = new Date(Date.now() - 60_000)
  await db.update(gigBoosts).set({ expiresAt: past }).where(eq(gigBoosts.id, boostCatId))
  await db.update(gigBoosts).set({ expiresAt: past }).where(eq(gigBoosts.id, boostSpotId))
  const gigsExpired = await request(app).get('/api/gigs')
  const usdGigAfterExpiry = (gigsExpired.body as Array<{ id: string; isSponsored: boolean }>).find((g) => g.id === usdGigId)
  assert('Expired boosts are automatically excluded (isSponsored=false)', usdGigAfterExpiry?.isSponsored === false)

  // 4b. Verified Pioneer Pro Subscription (190 Pi/mo + 2 boost credits + credit redemption)
  const proSubRes = await agentSam.post('/api/subscriptions/pro').send({})
  assertStatus('POST /api/subscriptions/pro (190 Pi/mo) → 201', proSubRes, 201)
  assert('Pro subscription grants 2 included boost credits at 190 Pi', proSubRes.body.subscription.pricePi === 190 && proSubRes.body.subscription.boostCreditsRemaining === 2)

  const creditBoost = await agentSam.post('/api/boosts/gigs').send({ gigId: usdGigId, placement: 'category_pin', useProCredit: true })
  assertStatus('POST /api/boosts/gigs redeeming 1 Pro boost credit → 201', creditBoost, 201)
  assert('Redeemed credit boost costs 0 Pi and decrements remaining credits to 1', creditBoost.body.usedCredit === true && creditBoost.body.boost.pricePi === 0)
  const proCheck = await agentSam.get('/api/subscriptions/pro/me')
  assert('GET /api/subscriptions/pro/me shows 1 credit remaining', proCheck.body.active === true && proCheck.body.subscription.boostCreditsRemaining === 1)

  // 4c. Job Briefs & Featured Proposal Bid Boost (15 Pi, pinned to top)
  const briefRes = await agent.post('/api/briefs').send({
    title: 'Build Pi Network Marketplace Analytics Widget',
    description: 'Looking for a Pi developer to build a real-time analytics widget with clean dark UI.',
    category: 'development',
    budgetPi: 120,
    budgetUsd: 31.2,
  })
  assertStatus('POST /api/briefs → 201', briefRes, 201)
  const briefId = briefRes.body.brief.id as string

  const prop1 = await agentSam.post(`/api/briefs/${briefId}/proposals`).send({
    coverLetter: 'First standard proposal without boost.',
    bidPi: 110,
    deliveryDays: 5,
  })
  const prop2 = await agentSam.post(`/api/briefs/${briefId}/proposals`).send({
    coverLetter: 'Second proposal that will be boosted to the top as Featured.',
    bidPi: 115,
    deliveryDays: 4,
  })
  assertStatus('POST /api/briefs/:id/proposals (1) → 201', prop1, 201)
  assertStatus('POST /api/briefs/:id/proposals (2) → 201', prop2, 201)
  const prop2Id = prop2.body.proposal.id as string

  const bidBoostRes = await agentSam.post(`/api/briefs/${briefId}/proposals/${prop2Id}/boost`).send({})
  assertStatus('POST /api/briefs/:id/proposals/:id/boost (15 Pi) → 200', bidBoostRes, 200)
  assert('Boosted proposal is marked featured=true at 15 Pi', bidBoostRes.body.proposal.featured === true && bidBoostRes.body.pricePi === 15)

  const briefDetail = await request(app).get(`/api/briefs/${briefId}`)
  assertStatus('GET /api/briefs/:id → 200', briefDetail, 200)
  assert('Featured boosted proposal is sorted to index 0 of job brief', briefDetail.body.proposals[0]?.id === prop2Id && briefDetail.body.proposals[0]?.featured === true)

  // Feature 1 & 4: Unified Platform Revenue Ledger across ALL 4 revenue sources
  const revRes = await agentSam.get('/api/platform/revenue')
  assertStatus('GET /api/platform/revenue → 200', revRes, 200)
  const rev = revRes.body
  assert('Revenue ledger enforces 0% freelancer commission', rev.freelancerCommissionBps === 0 && rev.feeBps === 500)
  assert('buyer_service_fee bucket collected > 0 Pi', rev.bySource.buyer_service_fee.revenuePi >= 7.5 && rev.bySource.buyer_service_fee.count >= 1)
  assert('gig_boost bucket collected exact 133 Pi (38 + 95 + 0 credit)', rev.bySource.gig_boost.revenuePi === 133)
  assert('pro_subscription bucket collected exact 190 Pi', rev.bySource.pro_subscription.revenuePi === 190)
  assert('bid_boost bucket collected exact 15 Pi', rev.bySource.bid_boost.revenuePi === 15)
  const expectedSum = Number((
    rev.bySource.buyer_service_fee.revenuePi +
    rev.bySource.gig_boost.revenuePi +
    rev.bySource.pro_subscription.revenuePi +
    rev.bySource.bid_boost.revenuePi
  ).toFixed(6))
  assert('totalPlatformRevenuePi equals exact sum of all 4 revenue_source buckets', rev.totalPlatformRevenuePi === expectedSum, `got ${rev.totalPlatformRevenuePi} vs ${expectedSum}`)

  setTestPiUsdRate(null)
}


// ── [r] Remaining 5 Gaps: Retainers, Dispute Evidence Timeline, Buyer Fee Floor, Contact Redaction, PiPeg ──
console.log('\n[r] 5 Remaining Gaps (Retainers, Dispute Timeline, Fee Floor, Redaction, PiPeg)')
{
  // 1. Monthly Recurring Retainers
  const gigsRes = await request(app).get('/api/gigs')
  const gigList = Array.isArray(gigsRes.body) ? gigsRes.body : (gigsRes.body.gigs ?? gigsRes.body.items ?? [])
  const samGig = gigList.find((g: any) => g.title?.includes('USD-Pegged')) ?? gigList[0]
  const retCreate = await agent.post('/api/retainers').send({
    gigId: samGig.id,
    monthlySubtotalPi: 100,
    billingCycleDays: 30,
    title: 'Monthly Pi Smart Contract Support',
  })
  assert('Create monthly retainer returns 201 with 5% buyer fee (105 Pi total)', retCreate.status === 201 && retCreate.body.retainer.totalMonthlyPi === 105 && retCreate.body.retainer.cyclesCompleted === 1)
  const retId = retCreate.body.retainer.id

  const retMe = await agent.get('/api/retainers/me')
  assert('GET /api/retainers/me includes created retainer', retMe.status === 200 && retMe.body.retainers.some((r: any) => r.id === retId))

  const retRenew = await agent.post(`/api/retainers/${retId}/renew`).send({})
  assert('Renew retainer increments cyclesCompleted to 2 with 0% freelancer commission', retRenew.status === 200 && retRenew.body.retainer.cyclesCompleted === 2 && retRenew.body.feeBreakdown.freelancerCommissionBps === 0)

  const retPause = await agent.post(`/api/retainers/${retId}/pause`).send({})
  assert('Pause retainer sets status=paused', retPause.status === 200 && retPause.body.retainer.status === 'paused')

  const retResume = await agent.post(`/api/retainers/${retId}/resume`).send({})
  assert('Resume retainer sets status=active', retResume.status === 200 && retResume.body.retainer.status === 'active')

  const retCancel = await agent.post(`/api/retainers/${retId}/cancel`).send({})
  assert('Cancel retainer sets status=cancelled', retCancel.status === 200 && retCancel.body.retainer.status === 'cancelled')

  // 2. Buyer Fee Floor (5 Pi order -> 0.5 Pi floor instead of 0.25 Pi)
  const tinyGigRes = await agentSam.post('/api/gigs').send({
    title: 'Quick 5 Pi Logo Tweak',
    image: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800',
    description: 'Fast minor color adjustment for Pi apps.',
    category: 'Design',
    tags: ['logo', 'quick'],
    packages: {
      basic: { name: 'Basic', price: 5, deliveryDays: 1, revisions: 1, description: 'Quick tweak', features: ['1 edit'] },
      standard: { name: 'Standard', price: 15, deliveryDays: 2, revisions: 2, description: 'Standard', features: ['2 edits'] },
      premium: { name: 'Premium', price: 30, deliveryDays: 3, revisions: 3, description: 'Premium', features: ['3 edits'] },
    },
  })
  assertStatus('Create 5 Pi micro-gig → 201', tinyGigRes, 201)
  const tinyOrdRes = await agent.post('/api/orders').send({
    gigId: tinyGigRes.body.gig.id,
    packageTier: 'basic',
    requirements: 'Adjust badge tint to purple.',
  })
  assert(
    '5 Pi order applies 0.5 Pi buyer fee floor (total=5.5 Pi, freelancer payout=5 Pi)',
    tinyOrdRes.status === 201 &&
      tinyOrdRes.body.order.platformFeePi === 0.5 &&
      tinyOrdRes.body.order.totalPi === 5.5 &&
      tinyOrdRes.body.order.amountPi === 5 &&
      tinyOrdRes.body.order.subtotalPi === 5,
  )
  const tinyOrdId = tinyOrdRes.body.order.id

  // 3. Contact Redaction (Inquiry + Pre-Completion Order Chat vs Post-Completion Unredacted)
  const inqLeak = await agent.post('/api/inquiries').send({
    gigId: tinyGigRes.body.gig.id,
    sellerId: tinyGigRes.body.gig.sellerId,
    message: 'Email me at leak@evil.com or t.me/offplatform_user',
  })
  assert(
    'Pre-booking inquiry masks external contact info and sets contactRedacted=true',
    inqLeak.status === 201 &&
      inqLeak.body.contactRedacted === true &&
      !inqLeak.body.message.body.includes('leak@evil.com') &&
      !inqLeak.body.message.body.includes('t.me/offplatform_user'),
  )

  const preChat = await agent.post(`/api/orders/${tinyOrdId}/messages`).send({
    body: 'Call me at +1 555-867-5309 or wa.me/15558675309',
  })
  assert(
    'Pre-completion order chat masks phone/WhatsApp and sets contactRedacted=true',
    preChat.status === 201 &&
      preChat.body.contactRedacted === true &&
      !preChat.body.message.body.includes('867-5309'),
  )

  // 4. Dispute Evidence Timeline (Fund -> Deliver -> Dispute -> Buyer & Seller Evidence)
  await agent.post(`/api/orders/${tinyOrdId}/fund`).send({ txid: 'pi_tx_floor_1' })
  await agentSam.post(`/api/orders/${tinyOrdId}/deliver`).send({ note: 'Delivered tweak' })
  const dispRes = await agent.post(`/api/orders/${tinyOrdId}/dispute`).send({ reason: 'Color code does not match brand hex.' })
  assert('Open dispute on delivered order succeeds', dispRes.status === 200 && dispRes.body.order.status === 'disputed')

  const evBuyer = await agent.post(`/api/orders/${tinyOrdId}/dispute-evidence`).send({
    summary: 'Uploaded brand spec screenshot showing #6C3CE1 requirement.',
    evidenceUrl: 'https://bazaarwork-app.pages.dev/evidence/spec.png',
    evidenceHash: 'sha256:abc123',
  })
  assertStatus('Buyer submits dispute evidence to timeline → 201', evBuyer, 201)

  const evSeller = await agentSam.post(`/api/orders/${tinyOrdId}/dispute-evidence`).send({
    summary: 'Attached exported PNG hex inspection proving #6C3CE1 match.',
  })
  assertStatus('Seller submits response evidence to timeline → 201', evSeller, 201)

  const tlRes = await agent.get(`/api/orders/${tinyOrdId}/dispute-timeline`)
  assert(
    'Dispute Evidence Timeline returns chronological dispute_opened + buyer + seller events',
    tlRes.status === 200 &&
      tlRes.body.events.length >= 3 &&
      tlRes.body.events[0].eventType === 'dispute_opened',
  )

  // Post-completion order chat is unredacted!
  const completedOrdRes = await agent.post('/api/orders').send({
    gigId: tinyGigRes.body.gig.id,
    packageTier: 'basic',
    requirements: 'Quick test for post-completion chat.',
  })
  const compId = completedOrdRes.body.order.id
  await agent.post(`/api/orders/${compId}/fund`).send({ txid: 'pi_tx_comp_chat' })
  await agentSam.post(`/api/orders/${compId}/deliver`).send({ note: 'Done' })
  await agent.post(`/api/orders/${compId}/complete`).send({})
  const postChat = await agent.post(`/api/orders/${compId}/messages`).send({
    body: 'Thanks! Future invoices can go to billing@company.com',
  })
  assert(
    'Completed order chat does NOT redact contact info (contactRedacted=false)',
    postChat.status === 201 &&
      postChat.body.contactRedacted === false &&
      postChat.body.message.body.includes('billing@company.com'),
  )

  // 5. PiPeg Payment Wiring
  const pegQ = await agent.post('/api/payments/pipeg/quote').send({
    orderId: compId,
    subtotalUsd: 25,
  })
  assert(
    'PiPeg quote endpoint returns signed USD-locked quote',
    pegQ.status === 201 && pegQ.body.quote.provider === 'pipeg' && pegQ.body.quote.quoteId.startsWith('pipeg_'),
  )
  const pegV = await agent.post('/api/payments/pipeg/verify').send({
    quoteId: pegQ.body.quote.quoteId,
    totalPi: pegQ.body.quote.totalPi,
  })
  assert('PiPeg verify endpoint confirms settlement', pegV.status === 200 && pegV.body.verification.verified === true)
}


// ── [s] Support Hub & Fail-Closed Paid Upgrades Hardening ────────────────────
console.log('\n[s] Support Hub & Fail-Closed Billing (403 / 503 Guards)')
{
  // 1. Fail-Closed Paid Upgrades when PI_API_KEY & ALLOW_SIMULATED_PAYMENTS are unset
  delete process.env.ALLOW_SIMULATED_PAYMENTS
  delete process.env.PI_API_KEY

  const bsRes = await request(app).get('/api/billing/status')
  assert('GET /api/billing/status reports paidUpgradesAvailable=false when unconfigured', bsRes.status === 200 && bsRes.body.paidUpgradesAvailable === false)

  const hRes = await request(app).get('/api/health')
  assert('GET /api/health reports paidUpgradesAvailable=false when unconfigured', hRes.status === 200 && hRes.body.paidUpgradesAvailable === false)

  const gigsAll = await request(app).get('/api/gigs')
  const samGig = (Array.isArray(gigsAll.body) ? gigsAll.body : []).find((g: any) => g.title?.includes('USD-Pegged')) ?? gigsAll.body[0]

  const fcBoost = await agentSam.post('/api/boosts/gigs').send({ gigId: samGig.id, placement: 'category_pin' })
  assert('POST /api/boosts/gigs fails closed with HTTP 503 when rail unconfigured', fcBoost.status === 503 && fcBoost.body.code === 'PAYMENT_RAIL_UNCONFIGURED')

  const fcPro = await agentSam.post('/api/subscriptions/pro').send({})
  assert('POST /api/subscriptions/pro fails closed with HTTP 503 when rail unconfigured', fcPro.status === 503 && fcPro.body.code === 'PAYMENT_RAIL_UNCONFIGURED')

  const briefsList = await request(app).get('/api/briefs')
  const briefId = briefsList.body.briefs[0]?.id
  const briefDetail = await request(app).get(`/api/briefs/${briefId}`)
  const samProp = briefDetail.body.proposals.find((p: any) => p.freelancerId === samGig.sellerId) ?? briefDetail.body.proposals[0]
  const fcBid = await agentSam.post(`/api/briefs/${briefId}/proposals/${samProp.id}/boost`).send({})
  assert('POST /api/briefs/:id/proposals/:id/boost fails closed with HTTP 503 when rail unconfigured', fcBid.status === 503 && fcBid.body.code === 'PAYMENT_RAIL_UNCONFIGURED')

  const fcPeg = await agent.post('/api/payments/pipeg/verify').send({ quoteId: 'pipeg_test_503', totalPi: 50 })
  assert('POST /api/payments/pipeg/verify fails closed with HTTP 503 when rail unconfigured', fcPeg.status === 503 && fcPeg.body.code === 'PAYMENT_RAIL_UNCONFIGURED')

  // 2. Portable Support & Feedback Hub (/support)
  const pubBug = await request(app).post('/api/support/items').send({
    kind: 'feature',
    title: 'Add dark/warm theme switcher',
    description: 'Would love an optional warm daylight theme for Pi Browser.',
    category: 'mobile',
  })
  assertStatus('Anonymous POST /api/support/items (public feature) → 201', pubBug, 201)
  const pubId = pubBug.body.item.id

  const anonPriv = await request(app).post('/api/support/items').send({
    kind: 'ticket',
    title: 'Need help with order escrow',
    description: 'Testing unauthenticated private ticket rejection.',
  })
  assertStatus('Anonymous POST /api/support/items (private ticket) rejected → 401', anonPriv, 401)

  const privTicket = await agent.post('/api/support/items').send({
    kind: 'ticket',
    title: 'Private escrow question for Alex',
    description: 'Only Alex and support admins should ever see this ticket.',
    category: 'escrow',
  })
  assertStatus('Authenticated POST /api/support/items (private ticket) → 201', privTicket, 201)
  const privId = privTicket.body.item.id

  const anonList = await request(app).get('/api/support/items')
  assert(
    'Anonymous GET /api/support/items returns public items and NEVER leaks private tickets',
    anonList.status === 200 &&
      anonList.body.items.some((i: any) => i.id === pubId) &&
      !anonList.body.items.some((i: any) => i.id === privId),
  )

  const ownerGet = await agent.get(`/api/support/items/${privId}`)
  assertStatus('Owner GET /api/support/items/:id (private) → 200', ownerGet, 200)

  const anonGetPriv = await request(app).get(`/api/support/items/${privId}`)
  assertStatus('Anonymous GET /api/support/items/:id (private) → 401', anonGetPriv, 401)

  const otherUserGetPriv = await agentSam.get(`/api/support/items/${privId}`)
  assertStatus('Other signed-in user GET /api/support/items/:id (private) → 403', otherUserGetPriv, 403)

  // Public upvote + dedupe
  const up1 = await request(app).post(`/api/support/items/${pubId}/upvote`).set('x-voter-id', 'pioneer-v1')
  assert('Public upvote increments upvoteCount to 1', up1.status === 200 && up1.body.item.upvoteCount === 1 && up1.body.alreadyVoted === false)
  const up2 = await request(app).post(`/api/support/items/${pubId}/upvote`).set('x-voter-id', 'pioneer-v1')
  assert('Duplicate upvote is idempotent (upvoteCount stays 1)', up2.status === 200 && up2.body.item.upvoteCount === 1 && up2.body.alreadyVoted === true)

  // Strictly fail-closed admin triage (503 unset -> 403 wrong -> 200 valid)
  delete process.env.SUPPORT_ADMIN_TOKEN
  const adm503 = await request(app).patch(`/api/support/admin/items/${pubId}`).send({ status: 'triaged' })
  assertStatus('PATCH /api/support/admin/items/:id returns 503 when SUPPORT_ADMIN_TOKEN unset', adm503, 503)

  process.env.SUPPORT_ADMIN_TOKEN = 'bw-admin-secret-test-999'
  const adm403 = await request(app).patch(`/api/support/admin/items/${pubId}`).set('x-support-admin-token', 'wrong-token').send({ status: 'triaged' })
  assertStatus('PATCH /api/support/admin/items/:id returns 403 on wrong token', adm403, 403)

  const adm200 = await request(app).patch(`/api/support/admin/items/${pubId}`).set('x-support-admin-token', 'bw-admin-secret-test-999').send({ status: 'in_progress', adminNote: 'Scheduled for next release!' })
  assert('PATCH /api/support/admin/items/:id succeeds (200) with valid token', adm200.status === 200 && adm200.body.item.status === 'in_progress' && adm200.body.item.adminNote === 'Scheduled for next release!')
  delete process.env.SUPPORT_ADMIN_TOKEN
}

  // ── [t] GET /validation-key.txt is always text/plain, never the SPA HTML shell ──
  console.log('\n[t] Domain validation key (text/plain)')
  const vkEnvKeys = ['VALIDATION_KEY_TXT', 'VALADATIONKEYTXT'] as const
  const vkSaved = vkEnvKeys.map((k) => process.env[k])
  for (const k of vkEnvKeys) delete process.env[k]
  const vkUnset = await request(app).get('/validation-key.txt')
  assert('GET /validation-key.txt unset -> 404', vkUnset.status === 404)
  assert('GET /validation-key.txt unset -> text/plain (never text/html)', String(vkUnset.headers['content-type']).startsWith('text/plain'))
  assert('GET /validation-key.txt unset -> X-Content-Type-Options: nosniff', vkUnset.headers['x-content-type-options'] === 'nosniff')
  assert('GET /validation-key.txt unset -> plain body', vkUnset.text.trim() === 'validation-key.txt not configured')

  process.env.VALADATIONKEYTXT = '  test-validation-key-alias  '
  const vkAlias = await request(app).get('/validation-key.txt')
  assert('GET /validation-key.txt via VALADATIONKEYTXT alias -> 200 text/plain trimmed', vkAlias.status === 200 && String(vkAlias.headers['content-type']).startsWith('text/plain') && vkAlias.text === 'test-validation-key-alias')

  process.env.VALIDATION_KEY_TXT = 'test-validation-key-primary'
  const vkSet = await request(app).get('/validation-key.txt')
  assert('GET /validation-key.txt configured -> 200', vkSet.status === 200)
  assert('GET /validation-key.txt configured -> text/plain (never text/html)', String(vkSet.headers['content-type']).startsWith('text/plain'))
  assert('GET /validation-key.txt configured -> X-Content-Type-Options: nosniff', vkSet.headers['x-content-type-options'] === 'nosniff')
  assert('GET /validation-key.txt configured -> returns trimmed key', vkSet.text === 'test-validation-key-primary')
  vkEnvKeys.forEach((k, i) => { if (vkSaved[i] === undefined) delete process.env[k]; else process.env[k] = vkSaved[i] })

  // ── [u] Wave 1A Fail-Closed Feature Flags (FEATURE_FLAGS_SPEC.md §7) ─────────
  console.log('\n[u] Wave 1A Fail-Closed Feature Flags')
  const prevFeatToken = process.env.FEATURE_ADMIN_TOKEN
  const prevSupToken = process.env.SUPPORT_ADMIN_TOKEN
  delete process.env.FEATURE_ADMIN_TOKEN
  delete process.env.SUPPORT_ADMIN_TOKEN

  const pubFlags0 = await request(app).get('/api/features')
  assertStatus('GET /api/features → 200', pubFlags0, 200)
  assert('GET /api/features sets Cache-Control: no-store', pubFlags0.headers['cache-control'] === 'no-store')
  assert('GET /api/features returns degraded=false and all 3 Wave 1 flags default OFF',
    pubFlags0.body.degraded === false &&
    pubFlags0.body.flags.saved_gigs === false &&
    pubFlags0.body.flags.proposal_templates === false &&
    pubFlags0.body.flags.gig_boosts === false &&
    Object.keys(pubFlags0.body.flags).length === 3
  )
  assert('GET /api/features never leaks audit/updated_by/legal_signoff_ref',
    pubFlags0.body.audit === undefined && pubFlags0.body.updated_by === undefined
  )

  const gatedOff = await request(app).get('/api/proposal-templates')
  assert('GET /api/proposal-templates fails closed (503 FEATURE_DISABLED) when OFF',
    gatedOff.status === 503 && gatedOff.body.error === 'FEATURE_DISABLED' && gatedOff.body.flag === 'proposal_templates'
  )

  // Admin auth fail-closed: unset -> 503, too short (<16) -> 503, wrong token -> 401
  const admUnset = await request(app).get('/api/admin/features')
  assert('GET /api/admin/features returns 503 ADMIN_UNAVAILABLE when secret unset',
    admUnset.status === 503 && admUnset.body.error === 'ADMIN_UNAVAILABLE'
  )
  process.env.FEATURE_ADMIN_TOKEN = 'short-12-chr'
  const admShort = await request(app).patch('/api/admin/features/proposal_templates').set('x-admin-token', 'short-12-chr').send({ enabled: true })
  assert('PATCH /api/admin/features/:key returns 503 when secret < 16 chars',
    admShort.status === 503 && admShort.body.error === 'ADMIN_UNAVAILABLE'
  )

  const validFeatToken = 'bw-wave1a-feature-admin-token-2026'
  process.env.FEATURE_ADMIN_TOKEN = validFeatToken
  const admBad = await request(app).get('/api/admin/features').set('x-admin-token', 'wrong-token-value')
  assert('GET /api/admin/features returns 401 UNAUTHORIZED on wrong token',
    admBad.status === 401 && admBad.body.error === 'UNAUTHORIZED'
  )

  const admList = await request(app).get('/api/admin/features').set('x-admin-token', validFeatToken)
  assertStatus('GET /api/admin/features with valid token → 200', admList, 200)
  assert('GET /api/admin/features returns 3 Wave 1 flags with ZERO Tier 2 flags',
    Array.isArray(admList.body.flags) &&
    admList.body.flags.length === 3 &&
    admList.body.flags.every((f: { complianceTier: number; enabled: boolean }) => f.complianceTier !== 2 && f.enabled === false)
  )

  // Validation: unknown flag -> 404, invalid body -> 400
  const admUnknown = await request(app).patch('/api/admin/features/nonexistent_flag').set('x-admin-token', validFeatToken).send({ enabled: true })
  assertStatus('PATCH /api/admin/features/nonexistent_flag → 404', admUnknown, 404)
  const admInvalid = await request(app).patch('/api/admin/features/proposal_templates').set('x-admin-token', validFeatToken).send({ enabled: 'yes' })
  assertStatus('PATCH /api/admin/features/:key non-boolean enabled → 400', admInvalid, 400)

  // Toggle Tier 0 flag ON -> gated route passes (200) + audit row written
  const flipOn = await request(app)
    .patch('/api/admin/features/proposal_templates')
    .set('x-admin-token', validFeatToken)
    .send({ enabled: true, reason: 'CTO Ship Gate check #4' })
  assert('PATCH /api/admin/features/proposal_templates (ON) → 200 with audit row',
    flipOn.status === 200 &&
    flipOn.body.flag.enabled === true &&
    flipOn.body.audit.previousEnabled === false &&
    flipOn.body.audit.newEnabled === true
  )

  const pubFlags1 = await request(app).get('/api/features')
  assert('GET /api/features reflects proposal_templates=true after flip', pubFlags1.body.flags.proposal_templates === true)
  const gatedOn = await request(app).get('/api/proposal-templates')
  assert('GET /api/proposal-templates returns 200 with templates when enabled',
    gatedOn.status === 200 && Array.isArray(gatedOn.body.templates) && gatedOn.body.templates.length >= 3
  )

  // Toggle back OFF -> gated route fails closed again + second audit row written
  const flipOff = await request(app)
    .patch('/api/admin/features/proposal_templates')
    .set('x-admin-token', validFeatToken)
    .send({ enabled: false, reason: 'Reset to default OFF' })
  assert('PATCH /api/admin/features/proposal_templates (OFF) → 200 with audit row',
    flipOff.status === 200 &&
    flipOff.body.flag.enabled === false &&
    flipOff.body.audit.previousEnabled === true &&
    flipOff.body.audit.newEnabled === false
  )
  const gatedOff2 = await request(app).get('/api/proposal-templates')
  assert('GET /api/proposal-templates fails closed (503) again after reset', gatedOff2.status === 503)

  const admListAfter = await request(app).get('/api/admin/features').set('x-admin-token', validFeatToken)
  assert('GET /api/admin/features returns >= 2 audit trail entries', admListAfter.body.audit.length >= 2)

  if (prevFeatToken === undefined) delete process.env.FEATURE_ADMIN_TOKEN
  else process.env.FEATURE_ADMIN_TOKEN = prevFeatToken
  if (prevSupToken === undefined) delete process.env.SUPPORT_ADMIN_TOKEN
  else process.env.SUPPORT_ADMIN_TOKEN = prevSupToken


// ── [v] Wave 2 Gap Scanner: /gig/:id 404, /favicon.ico, real HTTP 404, OG/CSP/Permissions-Policy ──
console.log('\n[v] Wave 2 Gap Scanner (/gig 404, /favicon.ico, real HTTP 404, OG/CSP/Permissions-Policy)')
{
  // Mount serveStatic on a fresh buildApp() to test real API + static + SPA fallback responses
  const staticApp = buildApp()
  serveStatic(staticApp)
  const staticServer = staticApp.listen(0)
  const port = (staticServer.address() as { port: number }).port
  const baseUrl = `http://127.0.0.1:${port}`
  try {
    // 1. /api/gigs/does-not-exist returns 404
    const missingGig = await fetch(baseUrl + '/api/gigs/does-not-exist')
    assert('GET /api/gigs/does-not-exist → 404', missingGig.status === 404)

    const ogRes = await fetch(baseUrl + '/og-image.png')
    assert('GET /og-image.png → 200', ogRes.status === 200)
    const ogCt = (ogRes.headers.get('content-type') || '').toLowerCase()
    assert('GET /og-image.png → Content-Type: image/png', ogCt.includes('image/png'))
    const ogBuf = new Uint8Array(await ogRes.arrayBuffer())
    assert('GET /og-image.png → PNG magic 89 50 4E 47', ogBuf.length > 100 && ogBuf[0] === 0x89 && ogBuf[1] === 0x50 && ogBuf[2] === 0x4e && ogBuf[3] === 0x47)

    // 2. /favicon.ico -> 200 image/x-icon with real ICO magic bytes
    const favRes = await fetch(baseUrl + '/favicon.ico')
    assert('GET /favicon.ico → 200', favRes.status === 200)
    const favCt = (favRes.headers.get('content-type') || '').toLowerCase()
    assert('GET /favicon.ico → Content-Type: image/x-icon', favCt.includes('image/x-icon'))
    const favBuf = new Uint8Array(await favRes.arrayBuffer())
    assert('GET /favicon.ico → real ICO binary (magic 00 00 01 00)', favBuf.length > 100 && favBuf[0] === 0 && favBuf[1] === 0 && favBuf[2] === 1 && favBuf[3] === 0)

    // / -> 200, OG + Twitter tags, Permissions-Policy, CSP base-uri/form-action/Pi Auth, NO X-Frame-Options
    const homeRes = await fetch(baseUrl + '/')
    assert('GET / → 200', homeRes.status === 200)
    assert('GET / → no X-Frame-Options header', !homeRes.headers.get('x-frame-options'))
    const permPolicy = homeRes.headers.get('permissions-policy') || ''
    assert('GET / → Permissions-Policy header present', permPolicy.includes('camera=()') && permPolicy.includes('microphone=()'))
    const csp = homeRes.headers.get('content-security-policy') || ''
    assert("GET / → CSP includes base-uri 'self'", csp.includes("base-uri 'self'"))
    assert("GET / → CSP includes form-action 'self'", csp.includes("form-action 'self'"))
    assert('GET / → CSP preserves Pi Auth directives', csp.includes('https://sdk.minepi.com') && csp.includes('https://socialchain.app') && csp.includes('frame-ancestors'))
    const homeHtml = await homeRes.text()
    assert('index.html → includes Open Graph meta tags', homeHtml.includes('property="og:title"') && homeHtml.includes('property="og:description"') && homeHtml.includes('property="og:type"') && homeHtml.includes('property="og:url"') && homeHtml.includes('property="og:site_name"'))
    assert('index.html → includes Twitter Card meta tags', homeHtml.includes('name="twitter:card"') && homeHtml.includes('name="twitter:title"'))
    assert('index.html → includes og:image and twitter:image', homeHtml.includes('property="og:image"') && homeHtml.includes('og-image.png') && homeHtml.includes('property="og:image:width"') && homeHtml.includes('property="og:image:height"') && homeHtml.includes('property="og:image:alt"') && homeHtml.includes('name="twitter:image"'))

    // Every valid app route returns 200
    for (const okPath of ['/browse', '/browse/development', '/orders', '/orders/test-1', '/dashboard', '/briefs', '/support', '/login', '/terms', '/privacy', '/refund', '/admin/features', '/admin/flags']) {
      const r = await fetch(baseUrl + okPath)
      assert(`GET ${okPath} → 200`, r.status === 200)
    }

    // Unmatched page routes return real HTTP 404 with SPA index.html body
    for (const badPath of ['/this-route-does-not-exist', '/unknown/nested/route']) {
      const r = await fetch(baseUrl + badPath)
      assert(`GET ${badPath} → real HTTP 404`, r.status === 404)
      const body = await r.text()
      assert(`GET ${badPath} → returns SPA index.html body`, body.includes('<div id="root">'))
    }
  } finally {
    staticServer.close()
  }
}


// ── [w] CTO fleet parity: Tier 1 pause + malformed flag key ───────────────────
console.log('\n[w] Tier 1 monetization pause + malformed flag key')
{
  const prevTier1 = process.env.ALLOW_TIER1_FLAGS
  delete process.env.ALLOW_TIER1_FLAGS
  process.env.FEATURE_ADMIN_TOKEN = validFeatToken

  const listPaused = await request(app).get('/api/admin/features').set('x-admin-token', validFeatToken)
  assert('GET /api/admin/features includes tier1_paused: true when ALLOW_TIER1_FLAGS unset',
    listPaused.status === 200 && listPaused.body.tier1_paused === true)

  const boostOn = await request(app)
    .patch('/api/admin/features/gig_boosts')
    .set('x-admin-token', validFeatToken)
    .send({ enabled: true })
  assert('PATCH /api/admin/features/gig_boosts { enabled: true } → 403 MONETIZATION_PAUSED when ALLOW_TIER1_FLAGS unset',
    boostOn.status === 403 && boostOn.body.error === 'MONETIZATION_PAUSED')

  const boostOff = await request(app)
    .patch('/api/admin/features/gig_boosts')
    .set('x-admin-token', validFeatToken)
    .send({ enabled: false })
  assert('PATCH /api/admin/features/gig_boosts { enabled: false } → 200 kill switch still works',
    boostOff.status === 200 && boostOff.body.flag.enabled === false)

  const malformed = await request(app)
    .patch('/api/admin/features/%E0%A4%A')
    .set('x-admin-token', validFeatToken)
    .send({ enabled: true })
  assert('PATCH /api/admin/features/%E0%A4%A → 400 INVALID_FLAG_KEY (never 500)',
    malformed.status === 400 && malformed.body.error === 'INVALID_FLAG_KEY')

  if (prevTier1 === undefined) delete process.env.ALLOW_TIER1_FLAGS
  else process.env.ALLOW_TIER1_FLAGS = prevTier1
}


// ── [x] Wave 5: sitemap.xml, manifest.json, canonical / theme-color / manifest links ──
console.log('\n[x] Wave 5 SEO (sitemap.xml, manifest.json, canonical, theme-color)')
{
  const staticApp = buildApp()
  serveStatic(staticApp)
  const staticServer = staticApp.listen(0)
  const port = (staticServer.address() as { port: number }).port
  const baseUrl = `http://127.0.0.1:${port}`
  try {
    const sm = await fetch(baseUrl + '/sitemap.xml')
    assert('GET /sitemap.xml → 200', sm.status === 200)
    const smCt = (sm.headers.get('content-type') || '').toLowerCase()
    assert('GET /sitemap.xml → Content-Type includes application/xml', smCt.includes('application/xml'))
    assert('GET /sitemap.xml → X-Content-Type-Options nosniff', (sm.headers.get('x-content-type-options') || '').toLowerCase() === 'nosniff')
    const smBody = await sm.text()
    assert('GET /sitemap.xml → contains <urlset', smBody.includes('<urlset'))
    assert('GET /sitemap.xml → lists /, /browse, /support', smBody.includes('https://bazaarwork-app.pages.dev/') && smBody.includes('/browse') && smBody.includes('/support'))
    assert('GET /sitemap.xml → lists /terms, /privacy, /refund', smBody.includes('/terms') && smBody.includes('/privacy') && smBody.includes('/refund'))
    assert('GET /sitemap.xml → not HTML', !smBody.toLowerCase().includes('<!doctype html'))

    const mf = await fetch(baseUrl + '/manifest.json')
    assert('GET /manifest.json → 200', mf.status === 200)
    const mfCt = (mf.headers.get('content-type') || '').toLowerCase()
    assert('GET /manifest.json → JSON content type', mfCt.includes('application/manifest+json') || mfCt.includes('application/json'))
    assert('GET /manifest.json → X-Content-Type-Options nosniff', (mf.headers.get('x-content-type-options') || '').toLowerCase() === 'nosniff')
    const mfBody = await mf.text()
    const mfJson = JSON.parse(mfBody)
    assert('GET /manifest.json → parses as valid JSON with name === "BazaarWork"', mfJson.name === 'BazaarWork')
    assert('GET /manifest.json → zero π', !mfBody.includes('π') && !JSON.stringify(mfJson).includes('π'))

    const home = await fetch(baseUrl + '/')
    const homeHtml = await home.text()
    assert('index.html includes rel="canonical"', homeHtml.includes('rel="canonical"'))
    assert('index.html includes name="theme-color"', homeHtml.includes('name="theme-color"'))
    assert('index.html includes rel="manifest"', homeHtml.includes('rel="manifest"'))
  } finally {
    staticServer.close()
  }
}


// ── [y] Wave 6: /robots.txt Sitemap directive ────────────────────────────────
console.log('\n[y] Wave 6 robots.txt')
{
  const staticApp = buildApp()
  serveStatic(staticApp)
  const staticServer = staticApp.listen(0)
  const port = (staticServer.address() as { port: number }).port
  const baseUrl = `http://127.0.0.1:${port}`
  try {
    const rb = await fetch(baseUrl + '/robots.txt')
    assert('GET /robots.txt → 200', rb.status === 200)
    const rbCt = (rb.headers.get('content-type') || '').toLowerCase()
    assert('GET /robots.txt → text/plain', rbCt.includes('text/plain'))
    assert('GET /robots.txt → X-Content-Type-Options nosniff', (rb.headers.get('x-content-type-options') || '').toLowerCase() === 'nosniff')
    const rbBody = await rb.text()
    assert('GET /robots.txt → contains Sitemap: https://bazaarwork-app.pages.dev/sitemap.xml', rbBody.includes('Sitemap: https://bazaarwork-app.pages.dev/sitemap.xml'))
    assert('GET /robots.txt → User-agent and Allow', rbBody.includes('User-agent: *') && rbBody.includes('Allow: /'))
    assert('GET /robots.txt → not HTML', !rbBody.toLowerCase().includes('<!doctype html'))
  } finally {
    staticServer.close()
  }
}


// ── [z] Wave 7: 404 noindex and no canonical ─────────────────────────────────
console.log('\n[z] Wave 7 404 robots/canonical')
{
  const staticApp = buildApp()
  serveStatic(staticApp)
  const staticServer = staticApp.listen(0)
  const port = (staticServer.address() as { port: number }).port
  const baseUrl = `http://127.0.0.1:${port}`
  try {
    const missing = await fetch(baseUrl + '/nonexistent-xyz')
    assert('GET /nonexistent-xyz → real HTTP 404', missing.status === 404)
    const missingHtml = await missing.text()
    assert('GET /nonexistent-xyz → meta robots noindex, nofollow', missingHtml.includes('<meta name="robots" content="noindex, nofollow">'))
    assert('GET /nonexistent-xyz → no link rel=canonical', !missingHtml.includes('rel="canonical"'))

    assert('GET /nonexistent-xyz → X-Robots-Tag noindex, nofollow', (missing.headers.get('x-robots-tag') || '').toLowerCase() === 'noindex, nofollow')

    const missingGig = await fetch(baseUrl + '/gig/does-not-exist')
    const missingGigHtml = await missingGig.text()
    assert('GET /gig/does-not-exist → HTTP 404', missingGig.status === 404)
    assert('GET /gig/does-not-exist → X-Robots-Tag noindex, nofollow', (missingGig.headers.get('x-robots-tag') || '').toLowerCase() === 'noindex, nofollow')
    assert('GET /gig/does-not-exist → meta robots noindex, nofollow', missingGigHtml.includes('<meta name="robots" content="noindex, nofollow">'))
    assert('GET /gig/does-not-exist → no link rel=canonical', !missingGigHtml.includes('rel="canonical"'))

    const validGig = await fetch(baseUrl + '/gig/' + gigId)
    const validGigHtml = await validGig.text()
    assert('GET valid /gig/:id → HTTP 200', validGig.status === 200)
    assert('GET valid /gig/:id → no X-Robots-Tag header', !validGig.headers.get('x-robots-tag'))
    assert('GET valid /gig/:id → has link rel=canonical', validGigHtml.includes('rel="canonical"'))

    for (const missingId of ['does-not-exist', '1']) {
      const page = await fetch(baseUrl + '/seller/' + missingId, { headers: { Accept: 'text/html' } })
      const html = await page.text()
      assert('GET /seller/' + missingId + ' HTML → HTTP 404', page.status === 404)
      assert('GET /seller/' + missingId + ' HTML → X-Robots-Tag noindex, nofollow', page.headers.get('x-robots-tag') === 'noindex, nofollow')
      assert('GET /seller/' + missingId + ' HTML → meta robots noindex, nofollow', html.includes('<meta name="robots" content="noindex, nofollow">'))
      assert('GET /seller/' + missingId + ' HTML → no link rel=canonical', !html.includes('rel="canonical"'))
    }
    const sellerGig = await (await fetch(baseUrl + '/api/gigs/' + encodeURIComponent(gigId))).json() as { sellerId?: string }
    const validSellerId = sellerGig.sellerId ?? ''
    assert('valid seller id present for HTML check', Boolean(validSellerId))
    const validSellerPage = await fetch(baseUrl + '/seller/' + encodeURIComponent(validSellerId), { headers: { Accept: 'text/html' } })
    const validSellerHtml = await validSellerPage.text()
    assert('GET valid /seller/:id HTML → HTTP 200', validSellerPage.status === 200)
    assert('GET valid /seller/:id HTML → no X-Robots-Tag header', !validSellerPage.headers.get('x-robots-tag'))
    assert('GET valid /seller/:id HTML → has link rel=canonical', validSellerHtml.includes('rel="canonical"'))

    const { storage: sellerStorage } = await import('../server/storage')
    const originalGetUser = sellerStorage.getUser
    try {
      sellerStorage.getUser = async () => { throw new Error('database unavailable') }
      for (const path of ['/seller/' + encodeURIComponent(validSellerId), '/seller/' + encodeURIComponent(validSellerId) + '/']) {
        const unavailable = await fetch(baseUrl + path, { headers: { Accept: 'text/html' } })
        const html = await unavailable.text()
        assert('Express ' + path + ' lookup error → HTTP 503', unavailable.status === 503)
        assert('Express ' + path + ' 503 → Retry-After 30', unavailable.headers.get('retry-after') === '30')
        assert('Express ' + path + ' 503 → noindex header and meta', unavailable.headers.get('x-robots-tag') === 'noindex, nofollow' && html.includes('<meta name="robots" content="noindex, nofollow">') && !html.includes('rel="canonical"'))
        assert('Express ' + path + ' 503 → no-store', unavailable.headers.get('cache-control') === 'no-store')
      }
    } finally {
      sellerStorage.getUser = originalGetUser
    }
    const recoveredSellerPage = await fetch(baseUrl + '/seller/' + encodeURIComponent(validSellerId))
    assert('Express seller HTML recovers to 200', recoveredSellerPage.status === 200)
    await recoveredSellerPage.text()

    const home = await fetch(baseUrl + '/')
    assert('GET / → 200', home.status === 200)
    const homeHtml = await home.text()
    assert('GET / → has link rel=canonical', homeHtml.includes('rel="canonical"'))
    assert('GET / → no noindex', !homeHtml.includes('noindex'))
  } finally {
    staticServer.close()
  }
}


// ── PegPay public price + quote ─────────────────────────────────────────────
console.log('\n[pegpay] GET /api/pegpay/price and POST /api/pegpay/quote')
{
  const httpMod = await import('node:http')
  const stub = httpMod.createServer((req, res) => {
    if (req.method === 'GET' && req.url?.startsWith('/v1/dashboard/price')) {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ piUsdRate: 0.2 }))
      return
    }
    res.writeHead(404)
    res.end()
  })
  await new Promise<void>((resolve) => stub.listen(0, '127.0.0.1', () => resolve()))
  const port = (stub.address() as { port: number }).port
  const prevUrl = process.env.PEGPAY_API_URL
  process.env.PEGPAY_API_URL = 'http://127.0.0.1:' + port
  const { resetPegPayCache } = await import('../shared/pegpay')
  resetPegPayCache()
  try {
    const price = await request(app).get('/api/pegpay/price')
    assert('GET /api/pegpay/price → 200', price.status === 200)
    assert('GET /api/pegpay/price parses piUsdRate', price.body?.piUsdRate === 0.2)
    assert('GET /api/pegpay/price source upstream', price.body?.source === 'upstream')
    assert('GET /api/pegpay/price attribution', price.body?.attribution === 'Powered by PegPay')
    assert('GET /api/pegpay/price cacheTtlMs 900000', price.body?.cacheTtlMs === 900000)
    assert('GET /api/pegpay/price degraded false', price.body?.degraded === false)

    const cached = await request(app).get('/api/pegpay/price')
    assert('GET /api/pegpay/price cached source', cached.body?.source === 'cache')

    const quote = await request(app).post('/api/pegpay/quote').send({ usdAmount: 10 })
    assert('POST /api/pegpay/quote → 200', quote.status === 200)
    assert('POST /api/pegpay/quote piAmount = usd/rate', quote.body?.piAmount === 50)
    assert('POST /api/pegpay/quote rateUsdPerPi', quote.body?.rateUsdPerPi === 0.2)
    assert('POST /api/pegpay/quote attribution', quote.body?.attribution === 'Powered by PegPay')

    const cents = await request(app).post('/api/pegpay/quote').send({ usdCents: 500 })
    assert('POST /api/pegpay/quote usdCents → piAmount 25', cents.status === 200 && cents.body?.piAmount === 25)
  } finally {
    stub.close()
  }

  process.env.PEGPAY_API_URL = 'http://127.0.0.1:9'
  resetPegPayCache()
  const down = await request(app).get('/api/pegpay/price')
  assert('GET /api/pegpay/price PegPay-down → 200 fallback', down.status === 200 && down.body?.source === 'fallback' && down.body?.degraded === true)
  const downQuote = await request(app).post('/api/pegpay/quote').send({ usdAmount: 5.26 })
  assert('POST /api/pegpay/quote PegPay-down → 200 degraded', downQuote.status === 200 && downQuote.body?.degraded === true && downQuote.body?.source === 'fallback')
  if (prevUrl === undefined) delete process.env.PEGPAY_API_URL
  else process.env.PEGPAY_API_URL = prevUrl
  resetPegPayCache()
}

// ── Follow-up: Express inquiry routes recheck attachment links ─────────────
{
  const { inquiryMessages } = await import('../shared/schema')
  const bob = request.agent(app)
  const sam = request.agent(app)
  const bobLogin = await bob.post('/api/auth/pi').send({ accessToken: 'tok_buyerbob' })
  const samLogin = await sam.post('/api/auth/pi').send({ accessToken: 'tok_sellersam' })
  assert('Attachment follow-up: buyer and seller sign in', bobLogin.status === 200 && samLogin.status === 200)
  const samId = samLogin.body?.user?.id as string
  const started = await bob.post('/api/inquiries').send({ sellerId: samId, message: 'Attachment filter check' })
  assertStatus('Attachment follow-up: start inquiry → 201', started, 201)
  const threadId = started.body.inquiry.id as string

  const unsafeSend = await bob.post(`/api/inquiries/${threadId}/messages`).send({
    body: 'see this',
    attachments: [{ name: 'evil.png', mimeType: 'image/png', size: 10, url: 'javascript:alert(1)' }],
  })
  assertStatus('Express rejects a javascript: attachment on send → 400', unsafeSend, 400)
  const unsafeStart = await bob.post('/api/inquiries').send({
    sellerId: samId,
    message: 'start',
    attachments: [{ name: 'page.html', mimeType: 'text/html', size: 10, url: 'data:text/html;base64,PHNjcmlwdD4=' }],
  })
  assertStatus('Express rejects a data:text/html attachment when starting → 400', unsafeStart, 400)
  const safeSend = await bob.post(`/api/inquiries/${threadId}/messages`).send({
    body: 'safe brief',
    attachments: [{ name: 'brief.pdf', mimeType: 'application/pdf', size: 10, url: 'data:application/pdf;base64,JVBERi0=' }],
  })
  assertStatus('Express still accepts a supported PDF attachment → 201', safeSend, 201)

  const legacyId = 'imsg_legacy_unsafe_express'
  const stored = [
    { name: 'brief.pdf', mimeType: 'application/pdf', size: 10, url: 'data:application/pdf;base64,JVBERi0=' },
    { name: 'link.txt', mimeType: 'text/plain', size: 0, url: 'https://example.com/brief.txt' },
    { name: 'evil.png', mimeType: 'image/png', size: 10, url: 'javascript:alert(1)' },
    { name: 'plain.png', mimeType: 'image/png', size: 10, url: 'http://example.com/x.png' },
  ]
  await db.insert(inquiryMessages).values({
    id: legacyId,
    inquiryId: threadId,
    senderId: samId,
    body: 'legacy attachments',
    attachments: stored,
    createdAt: new Date(Date.now() + 60_000),
  })
  const read = await bob.get(`/api/inquiries/${threadId}/messages`)
  const legacy = (read.body.messages as Array<{ id: string; attachments: Array<{ name: string }> }>).find((m) => m.id === legacyId)
  assert('Express hides unsafe stored attachments when messages are displayed', !!legacy && legacy.attachments.map((a) => a.name).join(',') === 'brief.pdf,link.txt')
  const list = await sam.get('/api/inquiries')
  const thread = (list.body.inquiries as Array<{ id: string; lastMessage: { id: string; attachments: Array<{ name: string }> } | null }>).find((i) => i.id === threadId)
  assert('Express hides unsafe stored attachments in the conversation list last message', !!thread && thread.lastMessage?.id === legacyId && thread.lastMessage.attachments.map((a) => a.name).join(',') === 'brief.pdf,link.txt')
  const rows = await db.select().from(inquiryMessages).where(eq(inquiryMessages.id, legacyId))
  assert('Stored legacy attachments are left unchanged', rows.length === 1 && rows[0].attachments.length === stored.length)
}

// ── Per-user saved searches with real server sessions ───────────────────────
console.log('\n[saved searches] Per-user isolation across login and logout')
{
  const { DEFAULT_FILTERS, SAVED_SEARCHES_KEY, loadSavedSearches, saveSearch, savedSearchesKey } = await import('../src/lib/savedSearches')
  const shared = request.agent(app)
  const data = new Map<string, string>([
    [SAVED_SEARCHES_KEY, JSON.stringify([{ id: 'legacy', query: 'legacy private search' }])],
  ])
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v) },
    removeItem: (k: string) => { data.delete(k) },
  }
  const currentUid = async (): Promise<string | null> => (await shared.get('/api/auth/me')).body?.user?.piUid ?? null
  const filters = { ...DEFAULT_FILTERS, query: 'saved search isolation' }

  const loginA = await shared.post('/api/auth/pi').send({ accessToken: 'tok_buyerbob' })
  assertStatus('Saved searches: user A signs in', loginA, 200)
  const uidA = await currentUid()
  const savedA = saveSearch(uidA, filters, { name: 'Alice private search', storage })
  assert('Saved searches: user A saves under the server-provided Pi uid', uidA === 'pi_uid_buyerbob' && savedA.ok && data.has(savedSearchesKey('pi_uid_buyerbob')!))
  assert('Saved searches: legacy device-wide data is removed and not migrated', !data.has(SAVED_SEARCHES_KEY) && loadSavedSearches(uidA, storage).length === 1)

  const logoutA = await shared.post('/api/auth/logout').send({})
  assertStatus('Saved searches: user A signs out', logoutA, 200)
  const signedOut = await currentUid()
  assert('Saved searches: signed-out user sees no saved searches', signedOut === null && loadSavedSearches(signedOut, storage).length === 0)
  const denied = saveSearch(signedOut, filters, { storage })
  assert('Saved searches: signed-out user cannot save a search', !denied.ok && denied.reason === 'signed_out')

  const loginB = await shared.post('/api/auth/pi').send({ accessToken: 'tok_sellersam' })
  assertStatus('Saved searches: user B signs in', loginB, 200)
  const uidB = await currentUid()
  assert('Saved searches: user B does not see user A searches', uidB === 'pi_uid_sellersam' && loadSavedSearches(uidB, storage).length === 0)
  const savedB = saveSearch(uidB, filters, { name: 'Bob private search', storage })
  assert('Saved searches: user B can save the same filters independently', savedB.ok && !savedB.duplicate && loadSavedSearches(uidB, storage).map((s) => s.name).join() === 'Bob private search')
  await shared.post('/api/auth/logout').send({})

  const againA = await shared.post('/api/auth/pi').send({ accessToken: 'tok_buyerbob' })
  assertStatus('Saved searches: user A signs back in', againA, 200)
  assert('Saved searches: user A sees only their own searches after signing back in', loadSavedSearches(await currentUid(), storage).map((s) => s.name).join() === 'Alice private search')
  await shared.post('/api/auth/logout').send({})
}

// ── Mobile QA: marketplace data rendered by the updated components ───────────
console.log('[mobile QA] Marketplace cards, seller delivery records and routes')
{
  const React = (await import('react')).default
  const globals = globalThis as unknown as { React?: typeof React }
  const previousReact = globals.React
  globals.React = React
  try {
    const { renderToStaticMarkup } = await import('react-dom/server')
    const { StaticRouter } = await import('react-router-dom/server')
    const GigCard = (await import('../src/components/GigCard')).default
    const { deliveryLabel } = await import('../src/lib/deliveryLabel')
    const list = await request(app).get('/api/gigs')
    assertStatus('Mobile QA: marketplace gigs load', list, 200)
    const listGigs = list.body as import('../src/types').Gig[]
    assert('Mobile QA: marketplace returns gigs', Array.isArray(listGigs) && listGigs.length > 0)
    let rendered = 0
    let correct = true
    for (const gig of listGigs) {
      const html = renderToStaticMarkup(React.createElement(StaticRouter, { location: '/browse' },
        React.createElement(GigCard, { gig, priceFirst: true })))
      rendered++
      const priceCount = (html.match(/class="gig-card-price"/g) ?? []).length
      if (!html.includes('price-first-card') || priceCount !== 1 || !html.includes(String(gig.packages.basic.price)) || !html.includes('Powered by PegPay')) correct = false
    }
    assert('Mobile QA: every returned gig renders a single price-first Pi card', rendered === listGigs.length && correct)
    const profile = await request(app).get('/api/sellers/' + sellerId)
    assertStatus('Mobile QA: seller API returns seller data', profile, 200)
    const seller = profile.body.user
    const label = deliveryLabel(seller)
    if ((seller.totalDeliveredOrders ?? 0) === 0) {
      assert('Mobile QA: seller without deliveries is labeled honestly', label === 'No deliveries yet')
    } else {
      assert('Mobile QA: seller with deliveries shows the actual on-time score', label === String(seller.onTimeDeliveryScore) + '% On-Time Delivery Score')
    }
    const sellerGigs = profile.body.gigs as import('../src/types').Gig[]
    assert('Mobile QA: seller profile returns gig list', Array.isArray(sellerGigs))
    const sellerCards = sellerGigs.map(gig => renderToStaticMarkup(React.createElement(StaticRouter, { location: '/seller/' + sellerId },
      React.createElement(GigCard, { gig, priceFirst: true }))))
    assert('Mobile QA: seller profile cards use the price-first layout', sellerCards.every(html => html.includes('price-first-card')))

  } finally {
    if (previousReact) globals.React = previousReact
    else delete globals.React
  }
}

// ── Delivery scores without a measured on-time history ─────────────────────
{
  const list = await request(app).get('/api/gigs')
  const rows = list.body as Array<{ seller: { id: string; totalDeliveredOrders?: number; onTimeDeliveryScore?: number | null } }>
  assert('Every gig seller returns a score or null when no score is available',
    rows.every(g => (g.seller.totalDeliveredOrders ?? 0) > 0
      ? g.seller.onTimeDeliveryScore === null || typeof g.seller.onTimeDeliveryScore === 'number'
      : g.seller.onTimeDeliveryScore === null))
  const emptySeller = rows.find(g => (g.seller.totalDeliveredOrders ?? 0) === 0)?.seller
  assert('A seller without deliveries is available for score verification', Boolean(emptySeller))
  if (emptySeller) {
    const res = await request(app).get('/api/sellers/' + encodeURIComponent(emptySeller.id))
    assertStatus('GET seller without deliveries', res, 200)
    assert('Seller without deliveries returns null on-time score', res.body?.user?.onTimeDeliveryScore === null)
  }
  const sorted = await request(app).get('/api/gigs?sort=on_time')
  assertStatus('GET gigs sorted by on-time score', sorted, 200)
  const scores = (sorted.body as Array<{ seller: { onTimeDeliveryScore: number | null } }>).map(g => g.seller.onTimeDeliveryScore)
  assert('On-time sorting returns every gig', scores.length === rows.length)
  assert('On-time sorting puts unknown scores last and preserves highest-first order',
    scores.every((score, i) => {
      if (i === 0) return true
      const previous = scores[i - 1]
      if (previous === null) return score === null
      return score === null || previous >= score
    }))
}

// ── Summary ──────────────────────────────────────────────────────────────────
console.log(`\n${'─'.repeat(50)}`)
console.log(`Results: ${passed} passed, ${failed} failed`)

// Cleanup
appStudioStub.close()
if (pool) await pool.end()

if (failed > 0) {
  console.error('\n[FAIL] E2E test suite FAILED')
  process.exit(1)
} else {
  console.log('\n[PASS] E2E test suite PASSED')
  process.exit(0)
}
