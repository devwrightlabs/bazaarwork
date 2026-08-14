import { and, asc, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm'
import { db } from './db'
import {
  users,
  gigs,
  savedGigs,
  orders,
  escrow,
  reviews,
  freelancerApplications,
  type User,
  type Gig,
  type Order,
  type GigPackages,
  type gigSortEnum,
} from '../shared/schema'

const AVATAR_BASE = 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed='

// SQL expression to extract the basic package price from the packages JSONB column.
// Works in both PGlite and PostgreSQL.
const basicPriceExpr = sql<number>`(${gigs.packages} -> 'basic' ->> 'price')::double precision`

export const storage = {
  // ---------- Users ----------
  async getUser(id: string): Promise<User | undefined> {
    return db.query.users.findFirst({ where: eq(users.id, id) })
  },

  async getUserByPiUid(piUid: string): Promise<User | undefined> {
    return db.query.users.findFirst({ where: eq(users.piUid, piUid) })
  },

  async createUserFromPi(piUid: string, username: string): Promise<User> {
    const [row] = await db
      .insert(users)
      .values({
        piUid,
        username,
        displayName: username,
        avatar: `${AVATAR_BASE}${encodeURIComponent(username)}`,
      })
      .returning()
    return row
  },

  async updateUser(id: string, patch: Partial<typeof users.$inferInsert>): Promise<User> {
    const [row] = await db.update(users).set(patch).where(eq(users.id, id)).returning()
    return row
  },

  // ---------- Gigs ----------
  async listGigs(opts: {
    category?: string
    q?: string
    sellerId?: string
    activeOnly?: boolean
    minBudget?: number
    maxBudget?: number
    sort?: (typeof gigSortEnum)[number]
  } = {}) {
    const conditions: SQL[] = []
    if (opts.activeOnly !== false) conditions.push(eq(gigs.active, true))
    if (opts.category) conditions.push(eq(gigs.category, opts.category))
    if (opts.sellerId) conditions.push(eq(gigs.sellerId, opts.sellerId))
    if (opts.q) {
      const term = `%${opts.q}%`
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      conditions.push(or(ilike(gigs.title, term), ilike(gigs.description, term))!)
    }
    if (opts.minBudget != null) {
      conditions.push(sql`${basicPriceExpr} >= ${opts.minBudget}`)
    }
    if (opts.maxBudget != null) {
      conditions.push(sql`${basicPriceExpr} <= ${opts.maxBudget}`)
    }

    // Build ORDER BY directly to keep TypeScript happy with drizzle's ValueOrArray<AnyColumn | SQL>
    const getOrderBy = (): SQL | SQL[] => {
      switch (opts.sort) {
        case 'budget_asc': return asc(basicPriceExpr)
        case 'budget_desc': return desc(basicPriceExpr)
        case 'rating': return desc(gigs.rating)
        case 'newest': return desc(gigs.createdAt)
        default: return [desc(gigs.featured), desc(gigs.createdAt)]
      }
    }

    return db.query.gigs.findMany({
      where: conditions.length ? and(...conditions) : undefined,
      with: { seller: true },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      orderBy: getOrderBy() as any,
    })
  },

  async getGig(id: string) {
    return db.query.gigs.findFirst({ where: eq(gigs.id, id), with: { seller: true } })
  },

  async createGig(sellerId: string, data: {
    title: string
    description: string
    category: string
    image: string
    tags: string[]
    packages: GigPackages
    deliveryDays: number
  }): Promise<Gig> {
    const [row] = await db.insert(gigs).values({ ...data, sellerId }).returning()
    return row
  },

  // ---------- Saved gigs (bookmarks) ----------

  /** Toggle-save: insert on first call; idempotent on repeat (ON CONFLICT DO NOTHING). */
  async saveGig(userId: string, gigId: string): Promise<void> {
    await db.insert(savedGigs).values({ userId, gigId }).onConflictDoNothing()
  },

  /** Remove a saved bookmark. No-op if not saved. */
  async unsaveGig(userId: string, gigId: string): Promise<void> {
    await db.delete(savedGigs).where(and(eq(savedGigs.userId, userId), eq(savedGigs.gigId, gigId)))
  },

  /** List all gigs bookmarked by this user (active gigs only, newest bookmark first). */
  async listSavedGigs(userId: string) {
    const rows = await db
      .select()
      .from(savedGigs)
      .innerJoin(gigs, eq(savedGigs.gigId, gigs.id))
      .innerJoin(users, eq(gigs.sellerId, users.id))
      .where(and(eq(savedGigs.userId, userId), eq(gigs.active, true)))
      .orderBy(desc(savedGigs.savedAt))
    return rows.map((r) => ({ ...r.gigs, seller: r.users }))
  },

  /** Return the set of gig IDs saved by this user (for bulk bookmark state on listing pages). */
  async listSavedGigIds(userId: string): Promise<string[]> {
    const rows = await db.select({ gigId: savedGigs.gigId }).from(savedGigs).where(eq(savedGigs.userId, userId))
    return rows.map((r) => r.gigId)
  },

  /** Check whether a specific gig is saved by this user. */
  async isSavedGig(userId: string, gigId: string): Promise<boolean> {
    const row = await db.query.savedGigs.findFirst({
      where: and(eq(savedGigs.userId, userId), eq(savedGigs.gigId, gigId)),
    })
    return !!row
  },

  // ---------- Orders ----------
  async createOrder(data: typeof orders.$inferInsert): Promise<Order> {
    const [row] = await db.insert(orders).values(data).returning()
    return row
  },

  async getOrder(id: string) {
    return db.query.orders.findFirst({
      where: eq(orders.id, id),
      with: { gig: true, buyer: true, seller: true, escrow: true },
    })
  },

  async listOrdersForBuyer(buyerId: string) {
    return db.query.orders.findMany({
      where: eq(orders.buyerId, buyerId),
      with: { gig: true, seller: true, escrow: true },
      orderBy: [desc(orders.createdAt)],
    })
  },

  async listOrdersForSeller(sellerId: string) {
    return db.query.orders.findMany({
      where: eq(orders.sellerId, sellerId),
      with: { gig: true, buyer: true, escrow: true },
      orderBy: [desc(orders.createdAt)],
    })
  },

  async updateOrder(id: string, patch: Partial<typeof orders.$inferInsert>): Promise<Order> {
    const [row] = await db.update(orders).set(patch).where(eq(orders.id, id)).returning()
    return row
  },

  // ---------- Escrow ----------
  async createEscrow(data: typeof escrow.$inferInsert) {
    const [row] = await db.insert(escrow).values(data).returning()
    return row
  },

  async getEscrowByOrder(orderId: string) {
    return db.query.escrow.findFirst({ where: eq(escrow.orderId, orderId) })
  },

  async updateEscrow(orderId: string, patch: Partial<typeof escrow.$inferInsert>) {
    const [row] = await db.update(escrow).set(patch).where(eq(escrow.orderId, orderId)).returning()
    return row
  },

  // ---------- Reviews ----------
  async createReview(data: typeof reviews.$inferInsert) {
    const [row] = await db.insert(reviews).values(data).returning()
    return row
  },

  async getReviewForOrderByAuthor(orderId: string, authorId: string) {
    return db.query.reviews.findFirst({
      where: and(eq(reviews.orderId, orderId), eq(reviews.authorId, authorId)),
    })
  },

  async listReviewsForUser(targetId: string) {
    return db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        comment: reviews.comment,
        role: reviews.role,
        createdAt: reviews.createdAt,
        authorName: users.displayName,
        authorAvatar: users.avatar,
      })
      .from(reviews)
      .innerJoin(users, eq(reviews.authorId, users.id))
      .where(eq(reviews.targetId, targetId))
      .orderBy(desc(reviews.createdAt))
  },

  async listReviewsForGig(gigId: string) {
    return db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        comment: reviews.comment,
        createdAt: reviews.createdAt,
        authorName: users.displayName,
        authorAvatar: users.avatar,
      })
      .from(reviews)
      .innerJoin(users, eq(reviews.authorId, users.id))
      .where(and(eq(reviews.gigId, gigId), eq(reviews.role, 'freelancer')))
      .orderBy(desc(reviews.createdAt))
  },

  /** Recompute a user's aggregate rating for a given side (as seller or as client). */
  async recomputeUserRating(targetId: string, role: 'client' | 'freelancer') {
    const [agg] = await db
      .select({ avg: sql<number>`coalesce(avg(${reviews.rating}), 0)`, count: sql<number>`count(*)` })
      .from(reviews)
      .where(and(eq(reviews.targetId, targetId), eq(reviews.role, role)))
    const avg = Number(agg?.avg ?? 0)
    const count = Number(agg?.count ?? 0)
    if (role === 'freelancer') {
      await db.update(users).set({ sellerRating: avg, sellerReviewCount: count }).where(eq(users.id, targetId))
    } else {
      await db.update(users).set({ clientRating: avg, clientReviewCount: count }).where(eq(users.id, targetId))
    }
  },

  async recomputeGigRating(gigId: string) {
    const [agg] = await db
      .select({ avg: sql<number>`coalesce(avg(${reviews.rating}), 0)`, count: sql<number>`count(*)` })
      .from(reviews)
      .where(and(eq(reviews.gigId, gigId), eq(reviews.role, 'freelancer')))
    await db
      .update(gigs)
      .set({ rating: Number(agg?.avg ?? 0), reviewCount: Number(agg?.count ?? 0) })
      .where(eq(gigs.id, gigId))
  },

  // ---------- Freelancer applications ----------
  async createApplication(data: typeof freelancerApplications.$inferInsert) {
    const [row] = await db.insert(freelancerApplications).values(data).returning()
    return row
  },

  async getLatestApplication(userId: string) {
    return db.query.freelancerApplications.findFirst({
      where: eq(freelancerApplications.userId, userId),
      orderBy: [desc(freelancerApplications.submittedAt)],
    })
  },
}
