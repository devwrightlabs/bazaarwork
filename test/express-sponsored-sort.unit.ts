import assert from 'node:assert/strict'
import express from 'express'
import { eq } from 'drizzle-orm'
import request from 'supertest'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'pglite://memory://'

const dbModule = await import('../server/db')
await dbModule.initDb()
const { db, pool } = dbModule
const { users, gigs, orders, gigBoosts } = await import('../shared/schema')
const { createApiRouter } = await import('../server/routes')
const { apiErrorHandler } = await import('../server/apiErrorHandler')

let passed = 0
try {
  for (const id of ['spotlight', 'pinned', 'best', 'unknown']) {
    await db.insert(users).values({ id, piUid: 'pi-' + id, username: id, displayName: id, avatar: '' })
    const pack = { name: 'Basic', description: '', price: 20, deliveryDays: 2, revisions: 1, features: [] }
    await db.insert(gigs).values({
      id: 'gig-' + id, sellerId: id, title: id, description: '', category: 'design', image: '',
      packages: { basic: pack, standard: pack, pro: pack },
      featured: id === 'best',
      createdAt: new Date('2026-12-01T00:00:00Z'),
    })
  }
  for (const [seller, delivered] of [['spotlight', '2026-12-05'], ['pinned', '2026-12-02'], ['best', '2026-12-01']] as const) {
    await db.insert(orders).values({
      gigId: 'gig-' + seller, buyerId: 'unknown', sellerId: seller, packageTier: 'basic',
      title: seller, amountPi: 20, deliveryDays: 2, status: 'completed',
      fundedAt: new Date('2026-12-01T00:00:00Z'), deliveredAt: new Date(delivered + 'T00:00:00Z'),
    })
  }
  await db.insert(orders).values({
    gigId: 'gig-pinned', buyerId: 'unknown', sellerId: 'pinned', packageTier: 'basic',
    title: 'pinned', amountPi: 20, deliveryDays: 2, status: 'completed',
    fundedAt: new Date('2026-12-01T00:00:00Z'), deliveredAt: new Date('2026-12-05T00:00:00Z'),
  })
  for (const [seller, placement] of [['spotlight', 'homepage_spotlight'], ['pinned', 'category_pin']] as const) {
    await db.insert(gigBoosts).values({
      gigId: 'gig-' + seller, sellerId: seller, placement, pricePi: 5,
      expiresAt: new Date(Date.now() + 86400000), status: 'active',
    })
  }

  const { sessionMiddleware } = await import('../server/auth')
  const app = express()
  app.use(sessionMiddleware())
  app.use('/api', createApiRouter())
  app.use('/api', apiErrorHandler)

  type Row = { sellerId: string; isSponsored: boolean; seller: { onTimeDeliveryScore: number | null } }
  const list = async (query: string): Promise<Row[]> => {
    const res = await request(app).get('/api/gigs' + query)
    assert.equal(res.status, 200, res.text)
    return res.body as Row[]
  }

  for (const query of ['']) {
    const rows = await list(query)
    assert.deepEqual(rows.map(r => r.sellerId), ['spotlight', 'pinned', 'best', 'unknown'])
    assert.deepEqual(rows.map(r => r.isSponsored), [true, true, false, false])
    assert.deepEqual(rows.map(r => r.seller.onTimeDeliveryScore), [0, 50, 100, null])
  }
  passed++
  console.log('ok - Express default sort puts sponsored listings ahead of sellers with higher on-time scores')

  const order = ['best', 'unknown', 'pinned', 'spotlight']
  const original = await db.select().from(gigs)
  for (const [i, id] of order.entries()) {
    const pack = { name: 'Basic', description: '', price: 10 * (i + 1), deliveryDays: 2, revisions: 1, features: [] }
    await db.update(gigs).set({
      packages: { basic: pack, standard: pack, pro: pack },
      createdAt: new Date(Date.UTC(2026, 11, 10 - i)),
    }).where(eq(gigs.id, 'gig-' + id))
  }
  for (const sort of ['newest', 'budget_asc', 'budget_desc']) {
    const rows = await list('?sort=' + sort)
    assert.deepEqual(rows.map(r => r.sellerId), sort === 'budget_desc' ? [...order].reverse() : order, sort)
    assert.equal(rows.find(r => r.sellerId === 'spotlight')?.isSponsored, true)
  }
  const rated = await list('?sort=rating')
  assert.deepEqual(rated.map(r => r.sellerId), order)
  for (const g of original) {
    await db.update(gigs).set({ packages: g.packages, createdAt: g.createdAt }).where(eq(gigs.id, g.id))
  }
  passed++
  console.log('ok - Express explicit sorts override sponsored placement and keep sponsored labels')

  const ranked = await list('?sort=on_time')
  assert.deepEqual(ranked.map(r => r.sellerId), ['best', 'pinned', 'spotlight', 'unknown'])
  assert.equal(ranked.find(r => r.sellerId === 'spotlight')?.isSponsored, true)
  passed++
  console.log('ok - Express explicit sort=on_time puts on-time scores ahead of sponsored placement')

  const restored = await list('')
  assert.deepEqual(restored.map(r => r.sellerId), ['spotlight', 'pinned', 'best', 'unknown'])
  passed++
  console.log('ok - Express returns to sponsored-first ordering when no sort is requested')
} finally {
  if (pool) await pool.end()
}
console.log(passed + ' Express sponsored sorting tests passed')
process.exit(0)
