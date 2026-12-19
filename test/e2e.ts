/**
 * E2E test — full order lifecycle on in-memory PGlite (NODE_ENV=test).
 * No external services. Run with: npm run test:e2e
 */
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { initDb, pool, db } from '../server/db'
import { orders } from '../shared/schema'
import { eq } from 'drizzle-orm'

// Local stub Pi App Studio /pi/auth/v1/login server for E2E verification.
const STUB_TOKENS: Record<string, { uid: string; username: string }> = {
  tok_buyerbob: { uid: 'pi_uid_buyerbob', username: 'buyerbob' },
  tok_sellersam: { uid: 'pi_uid_sellersam', username: 'sellersam' },
  tok_verified_pioneer: { uid: 'pi_uid_real_777', username: 'real_appstudio_pioneer' },
}

const appStudioStub = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/pi/auth/v1/login') {
    let raw = ''
    req.on('data', (chunk) => { raw += chunk })
    req.on('end', () => {
      try {
        const parsed = JSON.parse(raw || '{}') as { accessToken?: string }
        const identity = parsed.accessToken ? STUB_TOKENS[parsed.accessToken] : undefined
        if (!identity) {
          res.writeHead(401, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Invalid Pi accessToken' }))
          return
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({
          sessionToken: 'appstudio_stub_session_' + identity.uid,
          user: identity,
        }))
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Bad JSON' }))
      }
    })
    return
  }
  res.writeHead(404)
  res.end()
})

await new Promise<void>((resolve) => appStudioStub.listen(0, '127.0.0.1', () => resolve()))
const stubPort = (appStudioStub.address() as AddressInfo).port
process.env.PI_APP_STUDIO_AUTH_URL = `http://127.0.0.1:${stubPort}/pi/auth/v1/login`


// Must initDb BEFORE importing anything that accesses `db` at module level.
await initDb()

import request from 'supertest'
import { buildApp } from '../server/index'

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
