import { and, asc, desc, eq, gt, ilike, or, sql, type SQL } from 'drizzle-orm'
import { db } from './db'
import {
  users,
  gigs,
  savedGigs,
  orders,
  escrow,
  reviews,
  freelancerApplications,
  orderMilestones,
  inquiries,
  inquiryMessages,
  platformFeeLedger,
  orderDeliverables,
  gigBoosts,
  proSubscriptions,
  jobBriefs,
  briefProposals,
  retainers,
  disputeEvents,
  orderMessages,
  type User,
  type Gig,
  type Order,
  type GigPackages,
  type gigSortEnum,
  supportItems,
  supportUpvotes,
  consumedPiPayments,
  featureFlags,
  featureFlagAudit,
} from '../shared/schema'
import {
  WAVE1_BAZAARWORK_FLAGS,
  type ComplianceTier,
  type FeatureFlagAuditRow,
  type FeatureFlagRow,
  type FeatureStage,
} from '../shared/featureFlags'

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
        case 'budget_asc': return [asc(basicPriceExpr), desc(gigs.createdAt), asc(gigs.id)]
        case 'budget_desc': return [desc(basicPriceExpr), desc(gigs.createdAt), asc(gigs.id)]
        case 'rating': return [desc(gigs.rating), desc(gigs.createdAt), asc(gigs.id)]
        case 'newest': return [desc(gigs.createdAt), asc(gigs.id)]
        default: return [desc(gigs.featured), desc(gigs.createdAt), asc(gigs.id)]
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
    pricingMode?: string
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

  /** Raw rows used to compute honest on-platform reputation stats. */
  async reputationRows() {
    const [reviewRows, completed] = await Promise.all([
      db.select({ gigId: reviews.gigId, targetId: reviews.targetId, role: reviews.role, rating: reviews.rating }).from(reviews),
      db.select({ sellerId: orders.sellerId }).from(orders).where(eq(orders.status, 'completed')),
    ])
    return { reviewRows, completed }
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


  // ---------- Order Milestones ----------
  async createMilestones(rows: (typeof orderMilestones.$inferInsert)[]) {
    if (!rows.length) return []
    return db.insert(orderMilestones).values(rows).returning()
  },

  async listMilestones(orderId: string) {
    return db
      .select()
      .from(orderMilestones)
      .where(eq(orderMilestones.orderId, orderId))
      .orderBy(asc(orderMilestones.position))
  },

  async getMilestone(id: string) {
    return db.query.orderMilestones.findFirst({ where: eq(orderMilestones.id, id) })
  },

  async updateMilestone(id: string, patch: Partial<typeof orderMilestones.$inferInsert>) {
    const [row] = await db.update(orderMilestones).set(patch).where(eq(orderMilestones.id, id)).returning()
    return row
  },

  async fundAllPendingMilestones(orderId: string) {
    return db
      .update(orderMilestones)
      .set({ status: 'funded' })
      .where(and(eq(orderMilestones.orderId, orderId), eq(orderMilestones.status, 'pending')))
      .returning()
  },

  // ---------- Pre-booking Inquiries ----------
  async findOrCreateInquiry(args: { gigId: string | null; buyerId: string; sellerId: string }) {
    const conds = [eq(inquiries.buyerId, args.buyerId), eq(inquiries.sellerId, args.sellerId)]
    if (args.gigId) conds.push(eq(inquiries.gigId, args.gigId))
    const existing = await db
      .select()
      .from(inquiries)
      .where(and(...conds))
      .orderBy(desc(inquiries.updatedAt))
      .limit(1)
    if (existing[0]) return existing[0]
    const [created] = await db
      .insert(inquiries)
      .values({ gigId: args.gigId, buyerId: args.buyerId, sellerId: args.sellerId })
      .returning()
    return created
  },

  async getInquiry(id: string) {
    const rows = await db.select().from(inquiries).where(eq(inquiries.id, id)).limit(1)
    return rows[0]
  },

  async listInquiriesForUser(userId: string) {
    return db
      .select()
      .from(inquiries)
      .where(or(eq(inquiries.buyerId, userId), eq(inquiries.sellerId, userId)))
      .orderBy(desc(inquiries.updatedAt))
  },

  async addInquiryMessage(data: typeof inquiryMessages.$inferInsert) {
    const [msg] = await db.insert(inquiryMessages).values(data).returning()
    await db.update(inquiries).set({ updatedAt: new Date() }).where(eq(inquiries.id, data.inquiryId))
    return msg
  },

  async listInquiryMessages(inquiryId: string) {
    return db
      .select()
      .from(inquiryMessages)
      .where(eq(inquiryMessages.inquiryId, inquiryId))
      .orderBy(asc(inquiryMessages.createdAt))
  },

  async listSellerDeliveredOrders(sellerId: string) {
    return db
      .select({
        fundedAt: orders.fundedAt,
        deliveredAt: orders.deliveredAt,
        deliveryDays: orders.deliveryDays,
      })
      .from(orders)
      .where(eq(orders.sellerId, sellerId))
  },


  // ---------- Platform Fee Ledger ----------
  async createLedgerEntry(data: typeof platformFeeLedger.$inferInsert) {
    const [row] = await db.insert(platformFeeLedger).values(data).returning()
    return row
  },

  async updateLedgerStatusByOrder(orderId: string, status: 'pending' | 'collected' | 'refunded') {
    return db
      .update(platformFeeLedger)
      .set({ status })
      .where(and(eq(platformFeeLedger.orderId, orderId), eq(platformFeeLedger.revenueSource, 'buyer_service_fee')))
      .returning()
  },

  async listLedgerEntries(limit = 100) {
    return db
      .select()
      .from(platformFeeLedger)
      .orderBy(desc(platformFeeLedger.createdAt))
      .limit(limit)
  },

  // ---------- Order Deliverables (Watermarked Locker) ----------
  async createDeliverable(data: typeof orderDeliverables.$inferInsert) {
    const [row] = await db.insert(orderDeliverables).values(data).returning()
    return row
  },

  async listDeliverables(orderId: string) {
    return db
      .select()
      .from(orderDeliverables)
      .where(eq(orderDeliverables.orderId, orderId))
      .orderBy(desc(orderDeliverables.createdAt))
  },

  async getDeliverable(id: string) {
    const rows = await db.select().from(orderDeliverables).where(eq(orderDeliverables.id, id)).limit(1)
    return rows[0]
  },

  async unlockOrderDeliverables(orderId: string) {
    return db
      .update(orderDeliverables)
      .set({ unlockedAt: new Date() })
      .where(eq(orderDeliverables.orderId, orderId))
      .returning()
  },

  // ---------- Gig Boosts & Pro Subscriptions ----------
  async createGigBoost(data: typeof gigBoosts.$inferInsert) {
    const [row] = await db.insert(gigBoosts).values(data).returning()
    return row
  },

  async listActiveGigBoosts() {
    const all = await db.select().from(gigBoosts).where(eq(gigBoosts.status, 'active')).orderBy(desc(gigBoosts.createdAt))
    const now = Date.now()
    return all.filter((b) => new Date(b.expiresAt).getTime() > now)
  },

  async listSellerGigBoosts(sellerId: string) {
    return db.select().from(gigBoosts).where(eq(gigBoosts.sellerId, sellerId)).orderBy(desc(gigBoosts.createdAt))
  },

  async getActiveGigBoostOwner(boostId: string) {
    const [row] = await db
      .select({ sellerId: gigBoosts.sellerId })
      .from(gigBoosts)
      .where(and(eq(gigBoosts.id, boostId), eq(gigBoosts.status, 'active'), gt(gigBoosts.expiresAt, new Date())))
    return row
  },

  async incrementBoostMetric(boostId: string, field: 'impressions' | 'clicks') {
    const col = field === 'impressions' ? gigBoosts.impressions : gigBoosts.clicks
    const [row] = await db
      .update(gigBoosts)
      .set(field === 'impressions' ? { impressions: sql`${col} + 1` } : { clicks: sql`${col} + 1` })
      .where(and(eq(gigBoosts.id, boostId), eq(gigBoosts.status, 'active'), gt(gigBoosts.expiresAt, new Date())))
      .returning({ id: gigBoosts.id })
    return row
  },

  async createProSubscription(data: typeof proSubscriptions.$inferInsert) {
    const [row] = await db.insert(proSubscriptions).values(data).returning()
    return row
  },

  async getActiveProSubscription(userId: string) {
    const rows = await db
      .select()
      .from(proSubscriptions)
      .where(and(eq(proSubscriptions.userId, userId), eq(proSubscriptions.status, 'active')))
      .orderBy(desc(proSubscriptions.expiresAt))
      .limit(1)
    const sub = rows[0]
    if (!sub) return null
    return new Date(sub.expiresAt).getTime() > Date.now() ? sub : null
  },

  async decrementProBoostCredit(subId: string) {
    const [row] = await db
      .update(proSubscriptions)
      .set({ boostCreditsRemaining: sql`GREATEST(${proSubscriptions.boostCreditsRemaining} - 1, 0)` })
      .where(eq(proSubscriptions.id, subId))
      .returning()
    return row
  },

  // ---------- Job Briefs & Featured Proposals ----------
  async createJobBrief(data: typeof jobBriefs.$inferInsert) {
    const [row] = await db.insert(jobBriefs).values(data).returning()
    return row
  },

  async listJobBriefs() {
    return db.select().from(jobBriefs).orderBy(desc(jobBriefs.createdAt))
  },

  async getJobBrief(id: string) {
    const rows = await db.select().from(jobBriefs).where(eq(jobBriefs.id, id)).limit(1)
    return rows[0]
  },

  async createBriefProposal(data: typeof briefProposals.$inferInsert) {
    const [row] = await db.insert(briefProposals).values(data).returning()
    return row
  },

  async getBriefProposal(id: string) {
    const rows = await db.select().from(briefProposals).where(eq(briefProposals.id, id)).limit(1)
    return rows[0]
  },

  async listBriefProposals(briefId: string) {
    return db
      .select()
      .from(briefProposals)
      .where(eq(briefProposals.briefId, briefId))
      .orderBy(desc(briefProposals.featured), desc(briefProposals.boostedAt), desc(briefProposals.createdAt))
  },

  async markProposalFeatured(proposalId: string) {
    const [row] = await db
      .update(briefProposals)
      .set({ featured: true, boostedAt: new Date() })
      .where(eq(briefProposals.id, proposalId))
      .returning()
    return row
  },


  // ---------- Monthly Recurring Retainers ----------
  async createRetainer(data: typeof retainers.$inferInsert) {
    const [row] = await db.insert(retainers).values(data).returning()
    return row
  },

  async getRetainer(id: string) {
    const rows = await db.select().from(retainers).where(eq(retainers.id, id)).limit(1)
    return rows[0]
  },

  async listRetainersForUser(userId: string) {
    return db
      .select()
      .from(retainers)
      .where(or(eq(retainers.buyerId, userId), eq(retainers.sellerId, userId)))
      .orderBy(desc(retainers.createdAt))
  },

  async updateRetainer(id: string, patch: Partial<typeof retainers.$inferInsert>) {
    const [row] = await db
      .update(retainers)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(retainers.id, id))
      .returning()
    return row
  },

  // ---------- Dispute Evidence Timeline ----------
  async createDisputeEvent(data: typeof disputeEvents.$inferInsert) {
    const [row] = await db.insert(disputeEvents).values(data).returning()
    return row
  },

  async listDisputeEvents(orderId: string) {
    return db
      .select()
      .from(disputeEvents)
      .where(eq(disputeEvents.orderId, orderId))
      .orderBy(asc(disputeEvents.createdAt))
  },

  // ---------- In-App Order Chat Messages ----------
  async createOrderMessage(data: typeof orderMessages.$inferInsert) {
    const [row] = await db.insert(orderMessages).values(data).returning()
    return row
  },

  async listOrderMessages(orderId: string) {
    return db
      .select()
      .from(orderMessages)
      .where(eq(orderMessages.orderId, orderId))
      .orderBy(asc(orderMessages.createdAt))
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
  // ---------- Portable Support & Feedback Hub ----------
  async listSupportItems(opts: { viewerId?: string | null; includeAllPrivate?: boolean } = {}) {
    if (opts.includeAllPrivate) {
      return db.select().from(supportItems).orderBy(desc(supportItems.createdAt))
    }
    const cond = opts.viewerId
      ? or(eq(supportItems.visibility, 'public'), eq(supportItems.authorId, opts.viewerId))
      : eq(supportItems.visibility, 'public')
    return db
      .select()
      .from(supportItems)
      .where(cond)
      .orderBy(desc(supportItems.upvoteCount), desc(supportItems.createdAt))
  },

  async getSupportItem(id: string) {
    return db.query.supportItems.findFirst({ where: eq(supportItems.id, id) })
  },

  async createSupportItem(data: typeof supportItems.$inferInsert) {
    const [row] = await db.insert(supportItems).values(data).returning()
    return row
  },

  async upvoteSupportItem(itemId: string, voterKey: string): Promise<{ item: typeof supportItems.$inferSelect | null; alreadyVoted: boolean }> {
    const existing = await db.query.supportUpvotes.findFirst({
      where: and(eq(supportUpvotes.itemId, itemId), eq(supportUpvotes.voterKey, voterKey)),
    })
    if (existing) {
      const item = await db.query.supportItems.findFirst({ where: eq(supportItems.id, itemId) })
      return { item: item ?? null, alreadyVoted: true }
    }
    await db.insert(supportUpvotes).values({ itemId, voterKey })
    const [updated] = await db
      .update(supportItems)
      .set({ upvoteCount: sql`${supportItems.upvoteCount} + 1`, updatedAt: new Date() })
      .where(eq(supportItems.id, itemId))
      .returning()
    return { item: updated ?? null, alreadyVoted: false }
  },

  async updateSupportItemAdmin(id: string, patch: { status?: 'open' | 'triaged' | 'in_progress' | 'resolved' | 'closed'; adminNote?: string | null }) {
    const [row] = await db
      .update(supportItems)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(supportItems.id, id))
      .returning()
    return row ?? null
  },

  /**
   * Atomic replay guard for live Pi payments. Returns true only on the first
   * successful insert of pi_payment_id; false if it was already consumed.
   */
  async consumePiPayment(entry: { piPaymentId: string; userId: string; purpose: string; amountPi: number }): Promise<boolean> {
    try {
      const inserted = await db
        .insert(consumedPiPayments)
        .values({
          piPaymentId: entry.piPaymentId,
          userId: entry.userId,
          purpose: entry.purpose,
          amountPi: entry.amountPi,
        })
        .onConflictDoNothing({ target: consumedPiPayments.piPaymentId })
        .returning({ piPaymentId: consumedPiPayments.piPaymentId })
      return inserted.length === 1
    } catch (err) {
      const msg = String(err) + (err instanceof Error && err.cause ? ' ' + String(err.cause) : '')
      if (/duplicate key|unique/i.test(msg)) return false
      throw err
    }
  },


  /** Idempotently ensure the 3 Wave 1 BazaarWork flags exist (all enabled = false, 0 Tier 2 flags). */
  async ensureWave1FeatureFlags(): Promise<void> {
    for (const def of WAVE1_BAZAARWORK_FLAGS) {
      await db
        .insert(featureFlags)
        .values({
          key: def.key,
          enabled: false,
          stage: def.stage,
          complianceTier: def.complianceTier,
          requiresLegalSignoff: false,
          legalSignoffRef: null,
          description: def.description,
          updatedBy: 'system',
        })
        .onConflictDoNothing({ target: featureFlags.key })
    }
  },

  async listFeatureFlags(): Promise<FeatureFlagRow[]> {
    const rows = await db
      .select()
      .from(featureFlags)
      .orderBy(asc(featureFlags.complianceTier), asc(featureFlags.key))
    return rows.map((r) => ({
      key: r.key,
      enabled: Boolean(r.enabled),
      stage: r.stage as FeatureStage,
      complianceTier: r.complianceTier as ComplianceTier,
      requiresLegalSignoff: Boolean(r.requiresLegalSignoff),
      legalSignoffRef: r.legalSignoffRef ?? null,
      description: r.description,
      updatedBy: r.updatedBy,
      updatedAt: r.updatedAt instanceof Date ? r.updatedAt.toISOString() : String(r.updatedAt),
    }))
  },

  async getFeatureFlag(key: string): Promise<FeatureFlagRow | null> {
    const r = await db.query.featureFlags.findFirst({ where: eq(featureFlags.key, key) })
    if (!r) return null
    return {
      key: r.key,
      enabled: Boolean(r.enabled),
      stage: r.stage as FeatureStage,
      complianceTier: r.complianceTier as ComplianceTier,
      requiresLegalSignoff: Boolean(r.requiresLegalSignoff),
      legalSignoffRef: r.legalSignoffRef ?? null,
      description: r.description,
      updatedBy: r.updatedBy,
      updatedAt: r.updatedAt instanceof Date ? r.updatedAt.toISOString() : String(r.updatedAt),
    }
  },

  async listFeatureFlagAudit(limit = 25): Promise<FeatureFlagAuditRow[]> {
    const rows = await db
      .select()
      .from(featureFlagAudit)
      .orderBy(desc(featureFlagAudit.id))
      .limit(limit)
    return rows.map((r) => ({
      id: Number(r.id),
      flagKey: r.flagKey,
      previousEnabled: Boolean(r.previousEnabled),
      newEnabled: Boolean(r.newEnabled),
      actor: r.actor,
      reason: r.reason,
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    }))
  },

  async toggleFeatureFlag(input: {
    key: string
    enabled: boolean
    actor: string
    reason: string
  }): Promise<{ flag: FeatureFlagRow; audit: FeatureFlagAuditRow } | null> {
    const existing = await this.getFeatureFlag(input.key)
    if (!existing) return null
    const now = new Date()
    const [updated] = await db
      .update(featureFlags)
      .set({
        enabled: input.enabled,
        updatedBy: input.actor,
        updatedAt: now,
      })
      .where(eq(featureFlags.key, input.key))
      .returning()
    const [auditRow] = await db
      .insert(featureFlagAudit)
      .values({
        flagKey: input.key,
        previousEnabled: existing.enabled,
        newEnabled: input.enabled,
        actor: input.actor,
        reason: input.reason,
        createdAt: now,
      })
      .returning()
    return {
      flag: {
        key: updated.key,
        enabled: Boolean(updated.enabled),
        stage: updated.stage as FeatureStage,
        complianceTier: updated.complianceTier as ComplianceTier,
        requiresLegalSignoff: Boolean(updated.requiresLegalSignoff),
        legalSignoffRef: updated.legalSignoffRef ?? null,
        description: updated.description,
        updatedBy: updated.updatedBy,
        updatedAt: updated.updatedAt instanceof Date ? updated.updatedAt.toISOString() : String(updated.updatedAt),
      },
      audit: {
        id: Number(auditRow.id),
        flagKey: auditRow.flagKey,
        previousEnabled: Boolean(auditRow.previousEnabled),
        newEnabled: Boolean(auditRow.newEnabled),
        actor: auditRow.actor,
        reason: auditRow.reason,
        createdAt: auditRow.createdAt instanceof Date ? auditRow.createdAt.toISOString() : String(auditRow.createdAt),
      },
    }
  },

}
