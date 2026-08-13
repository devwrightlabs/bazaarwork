/**
 * E2E test — full order lifecycle on in-memory PGlite (NODE_ENV=test).
 * No external services. Run with: npm run test:e2e
 */
import { initDb, pool } from '../server/db'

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
  const res = await agent.post('/api/auth/login').send({ username: 'buyerbob' })
  assertStatus('POST /api/auth/login (buyerbob)', res, 200)
  assert('buyerbob user present', !!res.body?.user?.id, JSON.stringify(res.body))
}

// ── b) Login as sellersam ────────────────────────────────────────────────────
console.log('\n[b] Login as sellersam')
{
  const res = await agentSam.post('/api/auth/login').send({ username: 'sellersam' })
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

// ── Summary ──────────────────────────────────────────────────────────────────
console.log(`\n${'─'.repeat(50)}`)
console.log(`Results: ${passed} passed, ${failed} failed`)

// Cleanup
if (pool) await pool.end()

if (failed > 0) {
  console.error('\n[FAIL] E2E test suite FAILED')
  process.exit(1)
} else {
  console.log('\n[PASS] E2E test suite PASSED')
  process.exit(0)
}
