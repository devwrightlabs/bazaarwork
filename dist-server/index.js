var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// shared/schema.ts
var schema_exports = {};
__export(schema_exports, {
  applicationSchema: () => applicationSchema,
  briefProposals: () => briefProposals,
  consumedPiPayments: () => consumedPiPayments,
  createOrderSchema: () => createOrderSchema,
  disputeEvents: () => disputeEvents,
  escrow: () => escrow,
  escrowStatusEnum: () => escrowStatusEnum,
  featureFlagAudit: () => featureFlagAudit,
  featureFlags: () => featureFlags,
  featureStageEnum: () => featureStageEnum,
  freelancerApplications: () => freelancerApplications,
  freelancerStatusEnum: () => freelancerStatusEnum,
  gigBoosts: () => gigBoosts,
  gigPackageSchema: () => gigPackageSchema,
  gigSortEnum: () => gigSortEnum,
  gigs: () => gigs,
  gigsQuerySchema: () => gigsQuerySchema,
  gigsRelations: () => gigsRelations,
  inquiries: () => inquiries,
  inquiryMessages: () => inquiryMessages,
  insertGigSchema: () => insertGigSchema,
  jobBriefs: () => jobBriefs,
  milestoneStatusEnum: () => milestoneStatusEnum,
  orderDeliverables: () => orderDeliverables,
  orderMessages: () => orderMessages,
  orderMilestoneInputSchema: () => orderMilestoneInputSchema,
  orderMilestones: () => orderMilestones,
  orderStatusEnum: () => orderStatusEnum,
  orders: () => orders,
  ordersRelations: () => ordersRelations,
  platformFeeLedger: () => platformFeeLedger,
  proSubscriptions: () => proSubscriptions,
  retainers: () => retainers,
  reviewRoleEnum: () => reviewRoleEnum,
  reviewSchema: () => reviewSchema,
  reviewerRoleEnum: () => reviewerRoleEnum,
  reviews: () => reviews,
  savedGigs: () => savedGigs,
  savedGigsRelations: () => savedGigsRelations,
  supportItems: () => supportItems,
  supportKindEnum: () => supportKindEnum,
  supportStatusEnum: () => supportStatusEnum,
  supportUpvotes: () => supportUpvotes,
  supportVisibilityEnum: () => supportVisibilityEnum,
  users: () => users,
  usersRelations: () => usersRelations
});
import { pgTable, text, integer, serial, bigint, boolean, timestamp, real, jsonb, doublePrecision, uniqueIndex, index } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { nanoid } from "nanoid";
var id, freelancerStatusEnum, orderStatusEnum, escrowStatusEnum, milestoneStatusEnum, reviewerRoleEnum, reviewRoleEnum, gigSortEnum, users, gigs, savedGigs, orders, escrow, reviews, orderMilestones, inquiries, inquiryMessages, freelancerApplications, platformFeeLedger, orderDeliverables, gigBoosts, proSubscriptions, jobBriefs, briefProposals, retainers, disputeEvents, orderMessages, usersRelations, gigsRelations, savedGigsRelations, ordersRelations, gigPackageSchema, insertGigSchema, applicationSchema, orderMilestoneInputSchema, createOrderSchema, reviewSchema, gigsQuerySchema, supportKindEnum, supportVisibilityEnum, supportStatusEnum, supportItems, supportUpvotes, consumedPiPayments, featureStageEnum, featureFlags, featureFlagAudit;
var init_schema = __esm({
  "shared/schema.ts"() {
    id = () => text("id").primaryKey().$defaultFn(() => nanoid());
    freelancerStatusEnum = ["none", "pending", "approved", "rejected"];
    orderStatusEnum = [
      "created",
      "funded",
      "in_progress",
      "delivered",
      "revision_requested",
      "completed",
      "disputed",
      "refunded",
      "cancelled"
    ];
    escrowStatusEnum = ["awaiting_funding", "held", "released", "refunded"];
    milestoneStatusEnum = ["pending", "funded", "submitted", "approved", "released"];
    reviewerRoleEnum = ["buyer", "seller"];
    reviewRoleEnum = ["client", "freelancer"];
    gigSortEnum = ["newest", "budget_asc", "budget_desc", "rating", "on_time"];
    users = pgTable("users", {
      id: id(),
      piUid: text("pi_uid").notNull().unique(),
      username: text("username").notNull(),
      displayName: text("display_name").notNull(),
      avatar: text("avatar").notNull(),
      bio: text("bio").notNull().default(""),
      country: text("country").notNull().default(""),
      isClient: boolean("is_client").notNull().default(true),
      isFreelancer: boolean("is_freelancer").notNull().default(false),
      freelancerStatus: text("freelancer_status", { enum: freelancerStatusEnum }).notNull().default("none"),
      shopName: text("shop_name"),
      foundingFreelancer: boolean("founding_freelancer").notNull().default(false),
      skills: jsonb("skills").$type().notNull().default([]),
      verifiedSkills: jsonb("verified_skills").$type().notNull().default([]),
      portfolio: jsonb("portfolio").$type().notNull().default([]),
      responseTime: text("response_time").notNull().default("1 hour"),
      level: text("level").notNull().default("New"),
      sellerRating: doublePrecision("seller_rating").notNull().default(0),
      sellerReviewCount: integer("seller_review_count").notNull().default(0),
      clientRating: doublePrecision("client_rating").notNull().default(0),
      clientReviewCount: integer("client_review_count").notNull().default(0),
      completedOrders: integer("completed_orders").notNull().default(0),
      createdAt: timestamp("created_at").notNull().defaultNow()
    });
    gigs = pgTable("gigs", {
      id: id(),
      sellerId: text("seller_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      title: text("title").notNull(),
      description: text("description").notNull(),
      category: text("category").notNull(),
      image: text("image").notNull(),
      tags: jsonb("tags").$type().notNull().default([]),
      pricingMode: text("pricing_mode").notNull().default("pi_fixed"),
      packages: jsonb("packages").$type().notNull(),
      deliveryDays: integer("delivery_days").notNull().default(3),
      active: boolean("active").notNull().default(true),
      featured: boolean("featured").notNull().default(false),
      rating: doublePrecision("rating").notNull().default(0),
      reviewCount: integer("review_count").notNull().default(0),
      createdAt: timestamp("created_at").notNull().defaultNow()
    });
    savedGigs = pgTable("saved_gigs", {
      id: id(),
      userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      gigId: text("gig_id").notNull().references(() => gigs.id, { onDelete: "cascade" }),
      savedAt: timestamp("saved_at").notNull().defaultNow()
    }, (t) => ({
      uniqueUserGig: uniqueIndex("saved_gigs_user_gig_unique").on(t.userId, t.gigId)
    }));
    orders = pgTable("orders", {
      id: id(),
      gigId: text("gig_id").notNull().references(() => gigs.id, { onDelete: "restrict" }),
      buyerId: text("buyer_id").notNull().references(() => users.id, { onDelete: "restrict" }),
      sellerId: text("seller_id").notNull().references(() => users.id, { onDelete: "restrict" }),
      packageTier: text("package_tier").notNull(),
      title: text("title").notNull(),
      amountPi: doublePrecision("amount_pi").notNull(),
      subtotalPi: doublePrecision("subtotal_pi"),
      feeBps: integer("fee_bps").notNull().default(500),
      platformFeePi: doublePrecision("platform_fee_pi").notNull().default(0),
      totalPi: doublePrecision("total_pi"),
      subtotalUsd: doublePrecision("subtotal_usd"),
      lockedPiUsdRate: doublePrecision("locked_pi_usd_rate"),
      rateLockedAt: timestamp("rate_locked_at"),
      rateLockExpiresAt: timestamp("rate_lock_expires_at"),
      deliveryDays: integer("delivery_days").notNull(),
      requirements: text("requirements").notNull().default(""),
      status: text("status", { enum: orderStatusEnum }).notNull().default("created"),
      deliveryNote: text("delivery_note"),
      disputeReason: text("dispute_reason"),
      revisionCount: integer("revision_count").notNull().default(0),
      maxRevisions: integer("max_revisions").notNull().default(2),
      revisionNote: text("revision_note"),
      revisionRequestedAt: timestamp("revision_requested_at"),
      createdAt: timestamp("created_at").notNull().defaultNow(),
      fundedAt: timestamp("funded_at"),
      deliveredAt: timestamp("delivered_at"),
      disputedAt: timestamp("disputed_at"),
      completedAt: timestamp("completed_at")
    });
    escrow = pgTable("escrow", {
      id: id(),
      orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }).unique(),
      provider: text("provider").notNull(),
      providerPaymentId: text("provider_payment_id"),
      amountPi: doublePrecision("amount_pi").notNull(),
      status: text("status", { enum: escrowStatusEnum }).notNull().default("awaiting_funding"),
      fundedAt: timestamp("funded_at"),
      releasedAt: timestamp("released_at"),
      refundedAt: timestamp("refunded_at")
    });
    reviews = pgTable("reviews", {
      id: id(),
      orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
      gigId: text("gig_id").references(() => gigs.id, { onDelete: "set null" }),
      authorId: text("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      targetId: text("target_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      role: text("role", { enum: reviewRoleEnum }).notNull(),
      reviewerRole: text("reviewer_role", { enum: reviewerRoleEnum }).notNull().default("buyer"),
      rating: integer("rating").notNull(),
      comment: text("comment").notNull().default(""),
      createdAt: timestamp("created_at").notNull().defaultNow()
    }, (t) => ({
      uniqueAuthorOrder: uniqueIndex("reviews_order_author_unique").on(t.orderId, t.authorId)
    }));
    orderMilestones = pgTable("order_milestones", {
      id: id(),
      orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
      position: integer("position").notNull(),
      title: text("title").notNull(),
      description: text("description").notNull().default(""),
      amountPi: doublePrecision("amount_pi").notNull(),
      dueDays: integer("due_days").notNull().default(2),
      status: text("status", { enum: milestoneStatusEnum }).notNull().default("pending"),
      deliverableNote: text("deliverable_note"),
      submittedAt: timestamp("submitted_at"),
      approvedAt: timestamp("approved_at"),
      releasedAt: timestamp("released_at"),
      createdAt: timestamp("created_at").notNull().defaultNow()
    });
    inquiries = pgTable("inquiries", {
      id: id(),
      gigId: text("gig_id").references(() => gigs.id, { onDelete: "set null" }),
      buyerId: text("buyer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      sellerId: text("seller_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      createdAt: timestamp("created_at").notNull().defaultNow(),
      updatedAt: timestamp("updated_at").notNull().defaultNow()
    });
    inquiryMessages = pgTable("inquiry_messages", {
      id: id(),
      inquiryId: text("inquiry_id").notNull().references(() => inquiries.id, { onDelete: "cascade" }),
      senderId: text("sender_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      body: text("body").notNull(),
      attachments: jsonb("attachments").$type().notNull().default([]),
      createdAt: timestamp("created_at").notNull().defaultNow()
    });
    freelancerApplications = pgTable("freelancer_applications", {
      id: id(),
      userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      shopName: text("shop_name").notNull(),
      bio: text("bio").notNull(),
      skills: jsonb("skills").$type().notNull().default([]),
      portfolio: jsonb("portfolio").$type().notNull().default([]),
      status: text("status", { enum: freelancerStatusEnum }).notNull().default("pending"),
      submittedAt: timestamp("submitted_at").notNull().defaultNow(),
      reviewedAt: timestamp("reviewed_at")
    });
    platformFeeLedger = pgTable("platform_fee_ledger", {
      id: id(),
      orderId: text("order_id").references(() => orders.id, { onDelete: "set null" }),
      buyerId: text("buyer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      freelancerId: text("freelancer_id").references(() => users.id, { onDelete: "set null" }),
      revenueSource: text("revenue_source").notNull(),
      subtotalMicroPi: bigint("subtotal_micro_pi", { mode: "number" }).notNull().default(0),
      feeBps: integer("fee_bps").notNull().default(500),
      feeMicroPi: bigint("fee_micro_pi", { mode: "number" }).notNull().default(0),
      totalMicroPi: bigint("total_micro_pi", { mode: "number" }).notNull().default(0),
      subtotalPi: doublePrecision("subtotal_pi").notNull().default(0),
      feePi: doublePrecision("fee_pi").notNull().default(0),
      totalPi: doublePrecision("total_pi").notNull().default(0),
      status: text("status").notNull().default("pending"),
      metadata: jsonb("metadata").$type().notNull().default({}),
      createdAt: timestamp("created_at").notNull().defaultNow()
    });
    orderDeliverables = pgTable("order_deliverables", {
      id: id(),
      orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
      sellerId: text("seller_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      filename: text("filename").notNull(),
      mimeType: text("mime_type").notNull(),
      sizeBytes: integer("size_bytes").notNull().default(0),
      previewWatermarkedUrl: text("preview_watermarked_url").notNull(),
      originalFileData: text("original_file_data").notNull(),
      watermarkText: text("watermark_text").notNull(),
      unlockedAt: timestamp("unlocked_at"),
      createdAt: timestamp("created_at").notNull().defaultNow()
    });
    gigBoosts = pgTable("gig_boosts", {
      id: id(),
      gigId: text("gig_id").notNull().references(() => gigs.id, { onDelete: "cascade" }),
      sellerId: text("seller_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      placement: text("placement").notNull(),
      pricePi: doublePrecision("price_pi").notNull(),
      impressions: integer("impressions").notNull().default(0),
      clicks: integer("clicks").notNull().default(0),
      startsAt: timestamp("starts_at").notNull().defaultNow(),
      expiresAt: timestamp("expires_at").notNull(),
      status: text("status").notNull().default("active"),
      createdAt: timestamp("created_at").notNull().defaultNow()
    });
    proSubscriptions = pgTable("pro_subscriptions", {
      id: id(),
      userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      plan: text("plan").notNull().default("verified_pioneer_pro"),
      pricePi: doublePrecision("price_pi").notNull().default(190),
      boostCreditsRemaining: integer("boost_credits_remaining").notNull().default(2),
      startsAt: timestamp("starts_at").notNull().defaultNow(),
      expiresAt: timestamp("expires_at").notNull(),
      status: text("status").notNull().default("active"),
      createdAt: timestamp("created_at").notNull().defaultNow()
    });
    jobBriefs = pgTable("job_briefs", {
      id: id(),
      buyerId: text("buyer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      title: text("title").notNull(),
      description: text("description").notNull(),
      category: text("category").notNull(),
      budgetPi: doublePrecision("budget_pi").notNull(),
      budgetUsd: doublePrecision("budget_usd"),
      status: text("status").notNull().default("open"),
      createdAt: timestamp("created_at").notNull().defaultNow()
    });
    briefProposals = pgTable("brief_proposals", {
      id: id(),
      briefId: text("brief_id").notNull().references(() => jobBriefs.id, { onDelete: "cascade" }),
      freelancerId: text("freelancer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      coverLetter: text("cover_letter").notNull(),
      bidPi: doublePrecision("bid_pi").notNull(),
      deliveryDays: integer("delivery_days").notNull().default(5),
      featured: boolean("featured").notNull().default(false),
      boostedAt: timestamp("boosted_at"),
      createdAt: timestamp("created_at").notNull().defaultNow()
    });
    retainers = pgTable("retainers", {
      id: id(),
      gigId: text("gig_id").notNull().references(() => gigs.id, { onDelete: "cascade" }),
      buyerId: text("buyer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      sellerId: text("seller_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      title: text("title").notNull(),
      monthlySubtotalPi: doublePrecision("monthly_subtotal_pi").notNull(),
      feeBps: integer("fee_bps").notNull().default(500),
      platformFeePi: doublePrecision("platform_fee_pi").notNull().default(0),
      totalMonthlyPi: doublePrecision("total_monthly_pi").notNull(),
      billingCycleDays: integer("billing_cycle_days").notNull().default(30),
      cyclesCompleted: integer("cycles_completed").notNull().default(1),
      status: text("status").notNull().default("active"),
      nextBillingAt: timestamp("next_billing_at").notNull(),
      createdAt: timestamp("created_at").notNull().defaultNow(),
      updatedAt: timestamp("updated_at").notNull().defaultNow()
    });
    disputeEvents = pgTable("dispute_events", {
      id: id(),
      orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
      actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
      actorRole: text("actor_role").notNull(),
      eventType: text("event_type").notNull(),
      summary: text("summary").notNull(),
      evidenceUrl: text("evidence_url"),
      evidenceHash: text("evidence_hash"),
      createdAt: timestamp("created_at").notNull().defaultNow()
    });
    orderMessages = pgTable("order_messages", {
      id: id(),
      orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
      senderId: text("sender_id").notNull().references(() => users.id, { onDelete: "cascade" }),
      body: text("body").notNull(),
      contactRedacted: boolean("contact_redacted").notNull().default(false),
      createdAt: timestamp("created_at").notNull().defaultNow()
    });
    usersRelations = relations(users, ({ many }) => ({
      gigs: many(gigs)
    }));
    gigsRelations = relations(gigs, ({ one }) => ({
      seller: one(users, { fields: [gigs.sellerId], references: [users.id] })
    }));
    savedGigsRelations = relations(savedGigs, ({ one }) => ({
      user: one(users, { fields: [savedGigs.userId], references: [users.id] }),
      gig: one(gigs, { fields: [savedGigs.gigId], references: [gigs.id] })
    }));
    ordersRelations = relations(orders, ({ one }) => ({
      gig: one(gigs, { fields: [orders.gigId], references: [gigs.id] }),
      buyer: one(users, { fields: [orders.buyerId], references: [users.id] }),
      seller: one(users, { fields: [orders.sellerId], references: [users.id] }),
      escrow: one(escrow, { fields: [orders.id], references: [escrow.orderId] })
    }));
    gigPackageSchema = z.object({
      name: z.string().min(1),
      description: z.string().default(""),
      price: z.number().positive(),
      priceUsd: z.number().positive().optional(),
      deliveryDays: z.number().int().positive(),
      revisions: z.number().int().min(0),
      features: z.array(z.string()).default([])
    });
    insertGigSchema = createInsertSchema(gigs, {
      packages: z.object({
        basic: gigPackageSchema,
        standard: gigPackageSchema,
        pro: gigPackageSchema.optional(),
        premium: gigPackageSchema.optional()
      }).refine((p) => Boolean(p.pro || p.premium), { message: "Pro package tier is required." }),
      tags: z.array(z.string()).default([])
    }).omit({ id: true, sellerId: true, rating: true, reviewCount: true, createdAt: true, active: true, featured: true });
    applicationSchema = z.object({
      shopName: z.string().min(2).max(60),
      bio: z.string().min(20).max(1e3),
      skills: z.array(z.string().min(1)).min(1).max(15),
      portfolio: z.array(z.object({ title: z.string().min(1), url: z.string().url() })).max(8).default([])
    });
    orderMilestoneInputSchema = z.object({
      title: z.string().min(2).max(120),
      description: z.string().max(600).default(""),
      amountPi: z.number().positive(),
      dueDays: z.number().int().positive().default(2)
    });
    createOrderSchema = z.object({
      gigId: z.string().min(1),
      packageTier: z.enum(["basic", "standard", "pro", "premium"]),
      requirements: z.string().max(2e3).default(""),
      milestones: z.array(orderMilestoneInputSchema).max(6).optional(),
      lockedPiUsdRate: z.number().positive().optional()
    });
    reviewSchema = z.object({
      orderId: z.string().min(1),
      rating: z.number().int().min(1).max(5),
      comment: z.string().max(1e3).default("")
    });
    gigsQuerySchema = z.object({
      category: z.string().max(80).optional(),
      q: z.string().max(200).optional(),
      minBudget: z.coerce.number().positive().optional(),
      maxBudget: z.coerce.number().positive().optional(),
      sort: z.enum(gigSortEnum).optional()
    });
    supportKindEnum = ["bug", "feature", "ticket"];
    supportVisibilityEnum = ["public", "private"];
    supportStatusEnum = ["open", "triaged", "in_progress", "resolved", "closed"];
    supportItems = pgTable("support_items", {
      id: id(),
      kind: text("kind", { enum: supportKindEnum }).notNull(),
      visibility: text("visibility", { enum: supportVisibilityEnum }).notNull().default("public"),
      title: text("title").notNull(),
      description: text("description").notNull(),
      category: text("category").notNull().default("general"),
      status: text("status", { enum: supportStatusEnum }).notNull().default("open"),
      authorId: text("author_id").references(() => users.id, { onDelete: "set null" }),
      authorUsername: text("author_username").notNull().default("Anonymous Pioneer"),
      contactEmail: text("contact_email"),
      upvoteCount: integer("upvote_count").notNull().default(0),
      adminNote: text("admin_note"),
      createdAt: timestamp("created_at").notNull().defaultNow(),
      updatedAt: timestamp("updated_at").notNull().defaultNow()
    });
    supportUpvotes = pgTable("support_upvotes", {
      id: id(),
      itemId: text("item_id").notNull().references(() => supportItems.id, { onDelete: "cascade" }),
      voterKey: text("voter_key").notNull(),
      createdAt: timestamp("created_at").notNull().defaultNow()
    }, (t) => ({
      itemVoterUnique: uniqueIndex("support_upvotes_item_voter_idx").on(t.itemId, t.voterKey)
    }));
    consumedPiPayments = pgTable("consumed_pi_payments", {
      piPaymentId: text("pi_payment_id").primaryKey(),
      userId: text("user_id").notNull(),
      purpose: text("purpose").notNull(),
      amountPi: real("amount_pi").notNull(),
      createdAt: timestamp("created_at").notNull().defaultNow()
    });
    featureStageEnum = ["draft", "wave1", "wave2", "ga"];
    featureFlags = pgTable("feature_flags", {
      key: text("key").primaryKey(),
      enabled: boolean("enabled").notNull().default(false),
      stage: text("stage", { enum: featureStageEnum }).notNull().default("wave1"),
      complianceTier: integer("compliance_tier").notNull().default(0),
      requiresLegalSignoff: boolean("requires_legal_signoff").notNull().default(false),
      legalSignoffRef: text("legal_signoff_ref"),
      description: text("description").notNull().default(""),
      updatedBy: text("updated_by").notNull().default("system"),
      updatedAt: timestamp("updated_at").notNull().defaultNow()
    });
    featureFlagAudit = pgTable("feature_flag_audit", {
      id: serial("id").primaryKey(),
      flagKey: text("flag_key").notNull().references(() => featureFlags.key, { onDelete: "cascade" }),
      previousEnabled: boolean("previous_enabled").notNull(),
      newEnabled: boolean("new_enabled").notNull(),
      actor: text("actor").notNull(),
      reason: text("reason").notNull().default(""),
      createdAt: timestamp("created_at").notNull().defaultNow()
    }, (t) => ({
      keyCreatedIdx: index("idx_feature_flag_audit_key_created").on(t.flagKey, t.createdAt)
    }));
  }
});

// server/db.ts
import { getTableColumns, isTable, sql } from "drizzle-orm";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
function useUtcTimestampDefaults() {
  for (const table of Object.values(schema_exports)) {
    if (!isTable(table)) continue;
    for (const column of Object.values(getTableColumns(table))) {
      const timestamp2 = column;
      if (column.columnType === "PgTimestamp" && !timestamp2.withTimezone && column.hasDefault && column.defaultFn === void 0) {
        const defaultFn = () => sql.raw("(now() AT TIME ZONE 'UTC')");
        column.defaultFn = defaultFn;
      }
    }
  }
}
async function initDb() {
  useUtcTimestampDefaults();
  if (dbKind === "pg") {
    const { default: pg } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const p = new pg.Pool({
      connectionString: _url,
      // Session-level UTC also covers raw SQL that uses database defaults.
      onConnect: async (client) => {
        await client.query("SET TIME ZONE 'UTC'");
      }
    });
    pool = p;
    db = drizzle(p, { schema: schema_exports });
    await ensureSchema();
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    let dataDir;
    if (_url.startsWith("pglite://")) {
      dataDir = _url.slice("pglite://".length) || "memory://";
    } else if (_url.startsWith("file:")) {
      dataDir = _url.slice("file:".length) || ".data/pglite";
    } else if (process.env.NODE_ENV === "test") {
      dataDir = "memory://";
    } else {
      dataDir = ".data/pglite";
    }
    if (!dataDir.startsWith("memory://")) {
      await mkdir(dataDir, { recursive: true });
    }
    const client = new PGlite(dataDir);
    pool = null;
    await client.exec("SET TIME ZONE 'UTC'");
    db = drizzle(client, { schema: schema_exports });
    await ensureSchema();
  }
}
async function ensureSchema() {
  const __dir = dirname(fileURLToPath(import.meta.url));
  const migrationsDir = join(__dir, "..", "drizzle");
  let files;
  try {
    const all = await readdir(migrationsDir);
    files = all.filter((f) => f.endsWith(".sql")).sort();
  } catch {
    console.warn("[db] No ./drizzle directory found; skipping schema bootstrap.");
    return;
  }
  for (const file of files) {
    const raw = await readFile(join(migrationsDir, file), "utf8");
    const statements = raw.split("--> statement-breakpoint");
    for (const stmt of statements) {
      const trimmed = stmt.trim();
      if (!trimmed) continue;
      try {
        await db.execute(sql.raw(trimmed));
      } catch (err) {
        const msg = String(err);
        const causeMsg = err instanceof Error && err.cause ? String(err.cause) : "";
        if (/already exists|duplicate/i.test(msg) || /already exists|duplicate/i.test(causeMsg)) continue;
        throw err;
      }
    }
  }
  console.log(`[db] Schema ensured via ${dbKind} migration.`);
}
var _url, dbKind, db, pool;
var init_db = __esm({
  "server/db.ts"() {
    init_schema();
    _url = process.env.DATABASE_URL ?? "";
    dbKind = /^postgres(ql)?:\/\//i.test(_url) ? "pg" : "pglite";
    db = null;
    pool = null;
  }
});

// server/seed.ts
var seed_exports = {};
__export(seed_exports, {
  runSeed: () => runSeed
});
import { sql as sql3 } from "drizzle-orm";
import { pathToFileURL } from "node:url";
function mkPackages(base, days) {
  return {
    basic: {
      name: "Basic",
      description: "A focused starter package to get you going.",
      price: base,
      deliveryDays: days,
      revisions: 1,
      features: ["1 concept", "Core deliverable", `${days}-day delivery`]
    },
    standard: {
      name: "Standard",
      description: "The most popular option with more depth and revisions.",
      price: Math.round(base * 1.8),
      deliveryDays: days + 2,
      revisions: 3,
      features: ["Everything in Basic", "Source files", "Priority support", "3 revisions"]
    },
    pro: {
      name: "Pro",
      description: "The complete end-to-end solution with priority turnaround.",
      price: Math.round(base * 3),
      deliveryDays: days + 4,
      revisions: 10,
      features: ["Everything in Standard", "Full source & IP ownership", "Priority turnaround", "10 revisions + post-delivery support"]
    }
  };
}
async function runSeed() {
  console.log("Clearing existing gigs and seeded sellers...");
  await db.execute(sql3`TRUNCATE TABLE ${gigs} CASCADE`);
  await db.execute(sql3`DELETE FROM ${users} WHERE pi_uid LIKE 'mock_%' OR pi_uid LIKE 'seed_%'`);
  const sellerIds = [];
  for (const s of sellers) {
    const piUid = `mock_${s.username}`;
    const [row] = await db.insert(users).values({
      piUid,
      username: s.username,
      displayName: s.displayName,
      avatar: s.avatar,
      bio: s.bio,
      country: s.country,
      isClient: true,
      isFreelancer: true,
      freelancerStatus: "approved",
      shopName: s.shopName,
      foundingFreelancer: s.foundingFreelancer,
      skills: s.skills,
      verifiedSkills: s.verifiedSkills,
      portfolio: s.portfolio,
      responseTime: s.responseTime,
      level: s.level,
      sellerRating: s.rating,
      sellerReviewCount: 0,
      completedOrders: s.completedOrders
    }).onConflictDoUpdate({
      target: users.piUid,
      set: { shopName: s.shopName, isFreelancer: true, freelancerStatus: "approved" }
    }).returning();
    sellerIds.push(row.id);
  }
  for (const g of gigSeeds) {
    await db.insert(gigs).values({
      sellerId: sellerIds[g.sellerIdx],
      title: g.title,
      description: g.description,
      category: g.category,
      image: g.image,
      tags: g.tags,
      packages: mkPackages(g.price, g.deliveryDays),
      deliveryDays: g.deliveryDays,
      featured: g.featured,
      rating: g.rating,
      reviewCount: g.reviewCount
    });
  }
  console.log(`Seeded ${sellers.length} sellers and ${gigSeeds.length} gigs.`);
}
var sellers, gigSeeds, entryFile;
var init_seed = __esm({
  "server/seed.ts"() {
    init_db();
    init_schema();
    sellers = [
      {
        username: "alexrivera",
        displayName: "Alex Rivera",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Alex",
        level: "New",
        country: "Philippines",
        bio: "Full-stack developer with 5+ years building Web3 and blockchain apps. Pi Network enthusiast since Day 1.",
        completedOrders: 0,
        responseTime: "1 hour",
        skills: ["React", "Node.js", "Solidity", "TypeScript"],
        foundingFreelancer: true,
        verifiedSkills: ["Pi SDK Auth & Payments", "React & TypeScript", "Node.js & PostgreSQL"],
        portfolio: [
          { id: "pf_alex_1", title: "PiSwap Decentralized Exchange", description: "Non-custodial Pi token swap with instant Pi Browser authentication and live pool analytics.", category: "Development", imageUrl: "https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=800&q=80", linkUrl: "https://bazaarwork-app.pages.dev" },
          { id: "pf_alex_2", title: "Pioneer Escrow Checkout SDK", description: "Drop-in milestone escrow widget used by 14 Pi ecosystem storefronts.", category: "Development", imageUrl: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&q=80", linkUrl: "https://bazaarwork-app.pages.dev" }
        ],
        rating: 0,
        shopName: "Rivera Web3 Studio"
      },
      {
        username: "priyasharma",
        displayName: "Priya Sharma",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Priya",
        level: "New",
        country: "India",
        bio: "UI/UX designer crafting clean, modern interfaces for crypto and fintech products.",
        completedOrders: 0,
        responseTime: "2 hours",
        skills: ["Figma", "Webflow", "Branding", "UI/UX"],
        foundingFreelancer: true,
        verifiedSkills: ["Figma Design Systems", "Crypto Wallet UX", "Brand Identity"],
        portfolio: [
          { id: "pf_priya_1", title: "Lumina Pi Mobile Wallet Redesign", description: "End-to-end mobile UX refresh increasing checkout conversion by 34%.", category: "Design", imageUrl: "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=800&q=80", linkUrl: "https://bazaarwork-app.pages.dev" },
          { id: "pf_priya_2", title: "Pi Bazaar Brand System", description: "Logo, color tokens, typography scale, and component library for Web3 commerce.", category: "Design", imageUrl: "https://images.unsplash.com/photo-1561070791-2526d30994b5?w=800&q=80", linkUrl: "https://bazaarwork-app.pages.dev" }
        ],
        rating: 0,
        shopName: "Pixel & Pi Design"
      },
      {
        username: "marcochen",
        displayName: "Marco Chen",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Marco",
        level: "New",
        country: "Taiwan",
        bio: "Smart contract auditor and DeFi developer. Building secure blockchain apps.",
        completedOrders: 0,
        responseTime: "3 hours",
        skills: ["Solidity", "Rust", "Audit", "DeFi"],
        foundingFreelancer: false,
        verifiedSkills: ["Smart Contract Security Audit", "DeFi Tokenomics", "Rust & Solidity"],
        portfolio: [
          { id: "pf_marco_1", title: "VaultPi Escrow Audit Report", description: "Comprehensive formal review uncovering 3 critical reentrancy edge cases before mainnet launch.", category: "Security", imageUrl: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=800&q=80", linkUrl: "https://bazaarwork-app.pages.dev" }
        ],
        rating: 0,
        shopName: "ChainGuard Audits"
      },
      {
        username: "fatimaalrashid",
        displayName: "Fatima Al-Rashid",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Fatima",
        level: "New",
        country: "UAE",
        bio: "Content strategist and crypto copywriter. I make complex ideas simple and compelling.",
        completedOrders: 0,
        responseTime: "30 min",
        skills: ["Copywriting", "SEO", "Content Strategy", "Web3"],
        foundingFreelancer: true,
        verifiedSkills: ["Web3 Whitepapers", "Pi Ecosystem Growth", "Technical Copywriting"],
        portfolio: [
          { id: "pf_fatima_1", title: "Pi Merchant Onboarding Playbook", description: "Conversion-focused landing copy and 12-part Fireside launch series.", category: "Writing", imageUrl: "https://images.unsplash.com/photo-1471107340929-a87cd0f5b5f3?w=800&q=80", linkUrl: "https://bazaarwork-app.pages.dev" },
          { id: "pf_fatima_2", title: "DeFi Protocol Launch Campaign", description: "Grew Pioneer community from 400 to 12,000 active members in 6 weeks.", category: "Marketing", imageUrl: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800&q=80", linkUrl: "https://bazaarwork-app.pages.dev" }
        ],
        rating: 0,
        shopName: "Clarity Crypto Content"
      },
      {
        username: "jamesokonkwo",
        displayName: "James Okonkwo",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=James",
        level: "New",
        country: "Nigeria",
        bio: "Mobile developer specializing in Pi apps and cross-platform solutions with Flutter.",
        completedOrders: 0,
        responseTime: "2 hours",
        skills: ["Flutter", "Dart", "React Native", "iOS", "Android"],
        foundingFreelancer: false,
        verifiedSkills: ["Flutter Cross-Platform", "Pi Browser WebView", "Mobile Performance"],
        portfolio: [
          { id: "pf_james_1", title: "PiPay Local Merchant App", description: "Cross-platform Flutter point-of-sale app supporting instant QR Pi payments.", category: "Mobile", imageUrl: "https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=800&q=80", linkUrl: "https://bazaarwork-app.pages.dev" }
        ],
        rating: 0,
        shopName: "Okonkwo Mobile Labs"
      }
    ];
    gigSeeds = [
      { sellerIdx: 0, title: "Build a Full-Stack Pi Network dApp with React & Node.js", description: "I will develop a complete decentralized application on Pi Network, including wallet integration, Pi SDK authentication, and custom smart contract interactions.", category: "development", price: 50, rating: 0, reviewCount: 0, deliveryDays: 7, tags: ["Pi Network", "React", "Node.js", "Web3"], image: "https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=600&q=80", featured: true },
      { sellerIdx: 1, title: "Design a Modern Crypto Wallet UI/UX in Figma", description: "Professional UI/UX design for your Pi wallet or crypto app. Includes wireframes, full hi-fi mockups, and developer handoff.", category: "design", price: 30, rating: 0, reviewCount: 0, deliveryDays: 4, tags: ["UI Design", "Figma", "Crypto", "Wallet"], image: "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=600&q=80", featured: true },
      { sellerIdx: 2, title: "Smart Contract Audit & Security Review", description: "Thorough security audit of your Solidity or Rust smart contracts. I will identify vulnerabilities, gas optimizations, and provide a detailed report.", category: "development", price: 80, rating: 0, reviewCount: 0, deliveryDays: 5, tags: ["Smart Contract", "Security", "Solidity", "Audit"], image: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=600&q=80", featured: false },
      { sellerIdx: 3, title: "Write Compelling Web3 & Crypto Content", description: "SEO-optimized blog posts, whitepapers, and landing page copy for your blockchain project. 100% original, no AI fluff.", category: "writing", price: 15, rating: 0, reviewCount: 0, deliveryDays: 2, tags: ["Content Writing", "Web3", "SEO", "Crypto"], image: "https://images.unsplash.com/photo-1471107340929-a87cd0f5b5f3?w=600&q=80", featured: true },
      { sellerIdx: 4, title: "Build a Cross-Platform Pi App with Flutter", description: "Native-feel mobile app for Pi Network using Flutter. iOS, Android, and web from a single codebase with Pi SDK integration.", category: "development", price: 60, rating: 0, reviewCount: 0, deliveryDays: 10, tags: ["Flutter", "Mobile", "Pi Network", "Cross-Platform"], image: "https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=600&q=80", featured: false },
      { sellerIdx: 1, title: "Brand Identity Design for Your Pi Project", description: "Complete branding package: logo, color palette, typography, and brand guidelines. Built for the Web3 era.", category: "design", price: 45, rating: 0, reviewCount: 0, deliveryDays: 5, tags: ["Branding", "Logo", "Identity", "Design"], image: "https://images.unsplash.com/photo-1561070791-2526d30994b5?w=600&q=80", featured: false },
      { sellerIdx: 3, title: "Pi Network Marketing Strategy & Community Growth", description: "Full marketing playbook for your Pi project: social media strategy, community management, and growth hacking tactics.", category: "marketing", price: 25, rating: 0, reviewCount: 0, deliveryDays: 3, tags: ["Marketing", "Social Media", "Community", "Growth"], image: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=600&q=80", featured: false },
      { sellerIdx: 2, title: "DeFi Protocol Architecture & Technical Consulting", description: "Expert consulting for your DeFi project on Pi Network. Architecture review, tokenomics, and implementation roadmap.", category: "development", price: 120, rating: 0, reviewCount: 0, deliveryDays: 3, tags: ["DeFi", "Consulting", "Architecture", "Tokenomics"], image: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=600&q=80", featured: false }
    ];
    entryFile = process.argv[1] ? pathToFileURL(process.argv[1]).pathname : "";
    if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && entryFile.split(/[\\/]/).pop()?.startsWith("seed.")) {
      initDb().then(runSeed).then(async () => {
        if (pool) await pool.end();
        process.exit(0);
      }).catch(async (err) => {
        console.error("Seed failed:", err);
        if (pool) await pool.end();
        process.exit(1);
      });
    }
  }
});

// server/index.ts
import fs2 from "node:fs";
import path2 from "node:path";
import express2 from "express";

// server/apiErrorHandler.ts
import { ZodError } from "zod";

// shared/apiErrors.ts
var SERVICE_UNAVAILABLE = "Service temporarily unavailable";
var UNEXPECTED_SERVER_ERROR = "Unexpected server error.";
var PUBLIC_CLIENT_MESSAGES = /* @__PURE__ */ new Set([
  "Pi authentication requires a valid accessToken.",
  "Invalid pagination parameters.",
  "Pi authentication service is unreachable.",
  "Pi authentication failed.",
  "Pi authentication returned an invalid user identity.",
  "Pi sign-in requires a Pi accessToken from the Pi SDK."
]);
var FRAMEWORK_CLIENT_MESSAGES = /* @__PURE__ */ new Map([
  ["entity.parse.failed", "Invalid JSON request body."],
  ["entity.too.large", "Request body is too large."],
  ["entity.verify.failed", "Invalid request body."],
  ["charset.unsupported", "Unsupported request charset."],
  ["encoding.unsupported", "Unsupported request encoding."],
  ["parameters.too.many", "Too many request parameters."],
  ["querystring.parse.rangeError", "Invalid request body."],
  ["request.aborted", "Request was interrupted."],
  ["request.size.invalid", "Invalid request body size."]
]);
var STATUS_CLIENT_MESSAGES = /* @__PURE__ */ new Map([
  [401, "Authentication required."],
  [403, "Forbidden."],
  [404, "Not found."],
  [405, "Method not allowed."],
  [406, "Not acceptable."],
  [409, "Request conflicts with the current state."],
  [413, "Request body is too large."],
  [415, "Unsupported media type."],
  [429, "Too many requests. Please try again later."]
]);
function isSellerApiRequest(method, pathname) {
  return (method === "GET" || method === "HEAD") && /^\/api\/(?:users|sellers)\/[^/]+\/?$/i.test(pathname);
}
function publicClientMessage(err, fallback = "Invalid request.") {
  if (!(err instanceof Error)) return fallback;
  if (PUBLIC_CLIENT_MESSAGES.has(err.message)) return err.message;
  const e = err;
  console.warn("[client error]", {
    status: e.status ?? e.statusCode,
    name: e.name,
    type: typeof e.type === "string" ? e.type : void 0,
    code: typeof e.code === "string" || typeof e.code === "number" ? e.code : void 0,
    message: e.message
  });
  return fallback;
}
function clientError(err) {
  if (!(err instanceof Error)) return null;
  const e = err;
  const status = e.status ?? e.statusCode;
  if (typeof status !== "number" || !Number.isInteger(status) || status < 400 || status > 499) return null;
  const framework = typeof e.type === "string" ? FRAMEWORK_CLIENT_MESSAGES.get(e.type) : void 0;
  const fallback = STATUS_CLIENT_MESSAGES.get(status) ?? "Invalid request.";
  if (e.expose === false || e.name === "URIError" || framework) {
    console.warn("[client error]", {
      status,
      name: e.name,
      type: typeof e.type === "string" ? e.type : void 0,
      code: typeof e.code === "string" || typeof e.code === "number" ? e.code : void 0
    });
    if (e.expose === false) return { status, message: "Invalid request." };
    if (framework) return { status, message: framework };
    return { status, message: "Invalid URL encoding." };
  }
  return { status, message: publicClientMessage(err, fallback) };
}

// server/apiErrorHandler.ts
var apiErrorHandler = (err, req, res, next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: "Validation failed.", details: err.flatten() });
  }
  const client = clientError(err);
  if (client) return res.status(client.status).json({ error: client.message });
  console.error("[api error]", err);
  if (res.headersSent) return next(err);
  const pathname = req.originalUrl.split("?")[0];
  res.setHeader("Cache-Control", "no-store");
  if (isSellerApiRequest(req.method, pathname)) {
    return res.status(503).setHeader("Retry-After", "30").json({ error: SERVICE_UNAVAILABLE });
  }
  res.status(500).json({ error: UNEXPECTED_SERVER_ERROR });
};

// server/index.ts
init_db();

// server/auth.ts
init_db();
import session from "express-session";
import connectPgSimple from "connect-pg-simple";

// server/storage.ts
init_db();
init_schema();
import { and, asc, desc, eq, gt, ilike, or, sql as sql2 } from "drizzle-orm";

// shared/paymentRail.ts
var PAYMENT_RAIL_UNCONFIGURED_ERROR = "Live Pi payment rail is not configured. Paid upgrades are unavailable until live billing is enabled.";
function isPaidRailConfigured(env) {
  return Boolean(env.PI_API_KEY?.trim()) || env.ALLOW_SIMULATED_PAYMENTS === "true";
}
async function assertPaidRailReady(env, opts) {
  if (opts.usingCredit) {
    return { ok: true, mode: "credit" };
  }
  if (env.ALLOW_SIMULATED_PAYMENTS === "true" && !opts.piPaymentId?.trim()) {
    return { ok: true, mode: "simulated" };
  }
  const apiKey = env.PI_API_KEY?.trim();
  if (apiKey) {
    const pid = opts.piPaymentId?.trim();
    if (!pid) {
      return {
        ok: false,
        status: 400,
        error: "A verified Pi payment ID (piPaymentId) is required for live paid upgrades.",
        code: "PI_PAYMENT_REQUIRED"
      };
    }
    try {
      const doFetch = opts.fetchImpl ?? fetch;
      const res = await doFetch(`https://api.minepi.com/v2/payments/${encodeURIComponent(pid)}`, {
        headers: { Authorization: `Key ${apiKey}` }
      });
      if (!res.ok) {
        return {
          ok: false,
          status: 402,
          error: "Could not verify Pi payment with Pi Network.",
          code: "PI_PAYMENT_VERIFICATION_FAILED"
        };
      }
      const data = await res.json();
      if (data.status?.cancelled || data.status?.user_cancelled) {
        return { ok: false, status: 402, error: "Pi payment was cancelled.", code: "PI_PAYMENT_CANCELLED" };
      }
      if (!Boolean(data.status?.transaction_verified || data.status?.developer_completed)) {
        return {
          ok: false,
          status: 402,
          error: "Pi payment has not been completed and verified on-chain.",
          code: "PI_PAYMENT_NOT_COMPLETED"
        };
      }
      if (typeof data.amount !== "number" || !Number.isFinite(data.amount) || data.amount + 1e-6 < opts.expectedAmountPi) {
        return {
          ok: false,
          status: 402,
          error: `Pi payment amount is missing, non-numeric, or less than the required upgrade price (${opts.expectedAmountPi} Pi).`,
          code: "PI_PAYMENT_UNDERPAID"
        };
      }
      if (opts.expectedPiUid && typeof data.user_uid === "string" && data.user_uid.length > 0 && data.user_uid !== opts.expectedPiUid) {
        return {
          ok: false,
          status: 403,
          error: "Pi payment belongs to a different Pioneer account.",
          code: "PI_PAYMENT_USER_MISMATCH"
        };
      }
      if (opts.consumePayment) {
        const consumed = await opts.consumePayment(pid);
        if (!consumed) {
          return {
            ok: false,
            status: 409,
            error: "This Pi payment ID has already been used for an upgrade.",
            code: "PI_PAYMENT_ALREADY_USED"
          };
        }
      }
      return { ok: true, mode: "live" };
    } catch {
      return {
        ok: false,
        status: 502,
        error: "Pi payment verification service unreachable.",
        code: "PI_PAYMENT_UPSTREAM_ERROR"
      };
    }
  }
  if (env.ALLOW_SIMULATED_PAYMENTS === "true") {
    return { ok: true, mode: "simulated" };
  }
  return {
    ok: false,
    status: 503,
    error: PAYMENT_RAIL_UNCONFIGURED_ERROR,
    code: "PAYMENT_RAIL_UNCONFIGURED"
  };
}
function constantTimeEqual(a, b) {
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  const len = Math.max(ba.length, bb.length);
  let diff = ba.length ^ bb.length;
  for (let i = 0; i < len; i++) {
    diff |= (ba[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}
function checkSupportAdminToken(envToken, headerToken, authHeader) {
  const expected = envToken?.trim();
  if (!expected) return "unconfigured";
  let provided = headerToken?.trim() ?? "";
  if (!provided && authHeader?.toLowerCase().startsWith("bearer ")) {
    provided = authHeader.slice(7).trim();
  }
  if (!provided) return "invalid";
  return constantTimeEqual(provided, expected) ? "valid" : "invalid";
}

// shared/featureFlags.ts
var FLAG_KEY_REGEX = /^[a-z0-9_]{2,64}$/;
var MIN_ADMIN_TOKEN_LENGTH = 16;
var WAVE1_BAZAARWORK_FLAGS = [
  {
    key: "saved_gigs",
    enabled: false,
    stage: "wave1",
    complianceTier: 0,
    requiresLegalSignoff: false,
    description: "Bookmark gigs for later mobile review."
  },
  {
    key: "proposal_templates",
    enabled: false,
    stage: "wave1",
    complianceTier: 0,
    requiresLegalSignoff: false,
    description: "Reusable freelancer pitch snippets when replying to client briefs."
  },
  {
    key: "gig_boosts",
    enabled: false,
    stage: "wave1",
    complianceTier: 1,
    requiresLegalSignoff: false,
    description: "Paid 7-day gig boost placements (Monetization \u2014 Paused)."
  }
];
var STARTER_PROPOSAL_TEMPLATES = [
  {
    id: "tpl_milestone_build",
    title: "Pi App Milestone Pitch",
    category: "development",
    body: "Hi! I can deliver this in 2 clear escrow milestones: (1) working prototype & architecture review, (2) final build with Pi SDK v2 verification and handoff docs."
  },
  {
    id: "tpl_design_sprint",
    title: "Design System & Figma Sprint",
    category: "design",
    body: "Hi! I will start with mobile-first 390px wireframes for approval before finalizing high-contrast Figma screens and export-ready assets."
  },
  {
    id: "tpl_content_audit",
    title: "Web3 Copy & Launch Brief",
    category: "writing",
    body: "Hi! I will deliver an outline within 24 hours, followed by a clean draft and one full revision round before final approval."
  }
];
function isValidFlagKey(key) {
  return typeof key === "string" && FLAG_KEY_REGEX.test(key);
}
function checkFeatureAdminToken(env, headerToken, authHeader) {
  const expected = (env.FEATURE_ADMIN_TOKEN || env.SUPPORT_ADMIN_TOKEN || "").trim();
  if (!expected || expected.length < MIN_ADMIN_TOKEN_LENGTH) {
    return "unconfigured";
  }
  let provided = headerToken?.trim() ?? "";
  if (!provided && authHeader?.toLowerCase().startsWith("bearer ")) {
    provided = authHeader.slice(7).trim();
  }
  if (!provided) return "unauthorized";
  return constantTimeEqual(provided, expected) ? "valid" : "unauthorized";
}
function isFlagRowRuntimeEnabled(row, env) {
  if (!row || !row.enabled) return false;
  if ((row.complianceTier === 2 || row.requiresLegalSignoff) && env.ALLOW_TIER2_FLAGS !== "true") {
    return false;
  }
  return true;
}
function checkTier2PatchLock(row, nextEnabled, env) {
  if (nextEnabled && (row.complianceTier === 2 || row.requiresLegalSignoff)) {
    const hasLegalRef = Boolean(row.legalSignoffRef && row.legalSignoffRef.trim().length > 0);
    const serverUnlocked = env.ALLOW_TIER2_FLAGS === "true";
    if (!hasLegalRef || !serverUnlocked) {
      return {
        locked: true,
        status: 403,
        body: {
          error: "COMPLIANCE_LOCKED",
          flag: row.key,
          message: "Tier 2 flag requires legal_signoff_ref and server unlock."
        }
      };
    }
  }
  return { locked: false };
}
async function isFeatureEnabled(readFlagRow, env, key) {
  if (!key || typeof key !== "string") return false;
  try {
    const row = await readFlagRow(key);
    return isFlagRowRuntimeEnabled(row, env);
  } catch {
    return false;
  }
}
async function requireFeature(readFlagRow, env, key) {
  const enabled = await isFeatureEnabled(readFlagRow, env, key);
  if (!enabled) {
    return { status: 503, body: { error: "FEATURE_DISABLED", flag: key } };
  }
  return null;
}

// server/storage.ts
var AVATAR_BASE = "https://api.dicebear.com/7.x/bottts-neutral/svg?seed=";
var basicPriceExpr = sql2`(${gigs.packages} -> 'basic' ->> 'price')::double precision`;
var storage = {
  // ---------- Users ----------
  async getUser(id2) {
    return db.query.users.findFirst({ where: eq(users.id, id2) });
  },
  async getUserByPiUid(piUid) {
    return db.query.users.findFirst({ where: eq(users.piUid, piUid) });
  },
  async createUserFromPi(piUid, username) {
    const [row] = await db.insert(users).values({
      piUid,
      username,
      displayName: username,
      avatar: `${AVATAR_BASE}${encodeURIComponent(username)}`
    }).returning();
    return row;
  },
  async updateUser(id2, patch) {
    const [row] = await db.update(users).set(patch).where(eq(users.id, id2)).returning();
    return row;
  },
  // ---------- Gigs ----------
  async listGigs(opts = {}) {
    const conditions = [];
    if (opts.activeOnly !== false) conditions.push(eq(gigs.active, true));
    if (opts.category) conditions.push(eq(gigs.category, opts.category));
    if (opts.sellerId) conditions.push(eq(gigs.sellerId, opts.sellerId));
    if (opts.q) {
      const term = `%${opts.q}%`;
      conditions.push(or(ilike(gigs.title, term), ilike(gigs.description, term)));
    }
    if (opts.minBudget != null) {
      conditions.push(sql2`${basicPriceExpr} >= ${opts.minBudget}`);
    }
    if (opts.maxBudget != null) {
      conditions.push(sql2`${basicPriceExpr} <= ${opts.maxBudget}`);
    }
    const getOrderBy = () => {
      switch (opts.sort) {
        case "budget_asc":
          return [asc(basicPriceExpr), desc(gigs.createdAt), asc(gigs.id)];
        case "budget_desc":
          return [desc(basicPriceExpr), desc(gigs.createdAt), asc(gigs.id)];
        case "rating":
          return [desc(gigs.rating), desc(gigs.createdAt), asc(gigs.id)];
        case "newest":
          return [desc(gigs.createdAt), asc(gigs.id)];
        default:
          return [desc(gigs.featured), desc(gigs.createdAt), asc(gigs.id)];
      }
    };
    return db.query.gigs.findMany({
      where: conditions.length ? and(...conditions) : void 0,
      with: { seller: true },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      orderBy: getOrderBy()
    });
  },
  async getGig(id2) {
    return db.query.gigs.findFirst({ where: eq(gigs.id, id2), with: { seller: true } });
  },
  async createGig(sellerId, data) {
    const [row] = await db.insert(gigs).values({ ...data, sellerId }).returning();
    return row;
  },
  // ---------- Saved gigs (bookmarks) ----------
  /** Toggle-save: insert on first call; idempotent on repeat (ON CONFLICT DO NOTHING). */
  async saveGig(userId, gigId) {
    await db.insert(savedGigs).values({ userId, gigId }).onConflictDoNothing();
  },
  /** Remove a saved bookmark. No-op if not saved. */
  async unsaveGig(userId, gigId) {
    await db.delete(savedGigs).where(and(eq(savedGigs.userId, userId), eq(savedGigs.gigId, gigId)));
  },
  /** List all gigs bookmarked by this user (active gigs only, newest bookmark first). */
  async listSavedGigs(userId) {
    const rows = await db.select().from(savedGigs).innerJoin(gigs, eq(savedGigs.gigId, gigs.id)).innerJoin(users, eq(gigs.sellerId, users.id)).where(and(eq(savedGigs.userId, userId), eq(gigs.active, true))).orderBy(desc(savedGigs.savedAt));
    return rows.map((r) => ({ ...r.gigs, seller: r.users }));
  },
  /** Return the set of gig IDs saved by this user (for bulk bookmark state on listing pages). */
  async listSavedGigIds(userId) {
    const rows = await db.select({ gigId: savedGigs.gigId }).from(savedGigs).where(eq(savedGigs.userId, userId));
    return rows.map((r) => r.gigId);
  },
  /** Check whether a specific gig is saved by this user. */
  async isSavedGig(userId, gigId) {
    const row = await db.query.savedGigs.findFirst({
      where: and(eq(savedGigs.userId, userId), eq(savedGigs.gigId, gigId))
    });
    return !!row;
  },
  // ---------- Orders ----------
  async createOrder(data) {
    const [row] = await db.insert(orders).values(data).returning();
    return row;
  },
  async getOrder(id2) {
    return db.query.orders.findFirst({
      where: eq(orders.id, id2),
      with: { gig: true, buyer: true, seller: true, escrow: true }
    });
  },
  async listOrdersForBuyer(buyerId) {
    return db.query.orders.findMany({
      where: eq(orders.buyerId, buyerId),
      with: { gig: true, seller: true, escrow: true },
      orderBy: [desc(orders.createdAt)]
    });
  },
  async listOrdersForSeller(sellerId) {
    return db.query.orders.findMany({
      where: eq(orders.sellerId, sellerId),
      with: { gig: true, buyer: true, escrow: true },
      orderBy: [desc(orders.createdAt)]
    });
  },
  async updateOrder(id2, patch) {
    const [row] = await db.update(orders).set(patch).where(eq(orders.id, id2)).returning();
    return row;
  },
  // ---------- Escrow ----------
  async createEscrow(data) {
    const [row] = await db.insert(escrow).values(data).returning();
    return row;
  },
  async getEscrowByOrder(orderId) {
    return db.query.escrow.findFirst({ where: eq(escrow.orderId, orderId) });
  },
  async updateEscrow(orderId, patch) {
    const [row] = await db.update(escrow).set(patch).where(eq(escrow.orderId, orderId)).returning();
    return row;
  },
  // ---------- Reviews ----------
  async createReview(data) {
    const [row] = await db.insert(reviews).values(data).returning();
    return row;
  },
  async getReviewForOrderByAuthor(orderId, authorId) {
    return db.query.reviews.findFirst({
      where: and(eq(reviews.orderId, orderId), eq(reviews.authorId, authorId))
    });
  },
  /** Raw rows used to compute honest on-platform reputation stats. */
  async reputationRows() {
    const [reviewRows, completed] = await Promise.all([
      db.select({ gigId: reviews.gigId, targetId: reviews.targetId, role: reviews.role, rating: reviews.rating }).from(reviews),
      db.select({ sellerId: orders.sellerId }).from(orders).where(eq(orders.status, "completed"))
    ]);
    return { reviewRows, completed };
  },
  async listReviewsForUser(targetId) {
    return db.select({
      id: reviews.id,
      rating: reviews.rating,
      comment: reviews.comment,
      role: reviews.role,
      createdAt: reviews.createdAt,
      authorName: users.displayName,
      authorAvatar: users.avatar
    }).from(reviews).innerJoin(users, eq(reviews.authorId, users.id)).where(eq(reviews.targetId, targetId)).orderBy(desc(reviews.createdAt));
  },
  async listReviewsForGig(gigId) {
    return db.select({
      id: reviews.id,
      rating: reviews.rating,
      comment: reviews.comment,
      createdAt: reviews.createdAt,
      authorName: users.displayName,
      authorAvatar: users.avatar
    }).from(reviews).innerJoin(users, eq(reviews.authorId, users.id)).where(and(eq(reviews.gigId, gigId), eq(reviews.role, "freelancer"))).orderBy(desc(reviews.createdAt));
  },
  /** Recompute a user's aggregate rating for a given side (as seller or as client). */
  async recomputeUserRating(targetId, role) {
    const [agg] = await db.select({ avg: sql2`coalesce(avg(${reviews.rating}), 0)`, count: sql2`count(*)` }).from(reviews).where(and(eq(reviews.targetId, targetId), eq(reviews.role, role)));
    const avg = Number(agg?.avg ?? 0);
    const count = Number(agg?.count ?? 0);
    if (role === "freelancer") {
      await db.update(users).set({ sellerRating: avg, sellerReviewCount: count }).where(eq(users.id, targetId));
    } else {
      await db.update(users).set({ clientRating: avg, clientReviewCount: count }).where(eq(users.id, targetId));
    }
  },
  async recomputeGigRating(gigId) {
    const [agg] = await db.select({ avg: sql2`coalesce(avg(${reviews.rating}), 0)`, count: sql2`count(*)` }).from(reviews).where(and(eq(reviews.gigId, gigId), eq(reviews.role, "freelancer")));
    await db.update(gigs).set({ rating: Number(agg?.avg ?? 0), reviewCount: Number(agg?.count ?? 0) }).where(eq(gigs.id, gigId));
  },
  // ---------- Order Milestones ----------
  async createMilestones(rows) {
    if (!rows.length) return [];
    return db.insert(orderMilestones).values(rows).returning();
  },
  async listMilestones(orderId) {
    return db.select().from(orderMilestones).where(eq(orderMilestones.orderId, orderId)).orderBy(asc(orderMilestones.position));
  },
  async getMilestone(id2) {
    return db.query.orderMilestones.findFirst({ where: eq(orderMilestones.id, id2) });
  },
  async updateMilestone(id2, patch) {
    const [row] = await db.update(orderMilestones).set(patch).where(eq(orderMilestones.id, id2)).returning();
    return row;
  },
  async fundAllPendingMilestones(orderId) {
    return db.update(orderMilestones).set({ status: "funded" }).where(and(eq(orderMilestones.orderId, orderId), eq(orderMilestones.status, "pending"))).returning();
  },
  // ---------- Pre-booking Inquiries ----------
  async findOrCreateInquiry(args) {
    const conds = [eq(inquiries.buyerId, args.buyerId), eq(inquiries.sellerId, args.sellerId)];
    if (args.gigId) conds.push(eq(inquiries.gigId, args.gigId));
    const existing = await db.select().from(inquiries).where(and(...conds)).orderBy(desc(inquiries.updatedAt)).limit(1);
    if (existing[0]) return existing[0];
    const [created] = await db.insert(inquiries).values({ gigId: args.gigId, buyerId: args.buyerId, sellerId: args.sellerId }).returning();
    return created;
  },
  async getInquiry(id2) {
    const rows = await db.select().from(inquiries).where(eq(inquiries.id, id2)).limit(1);
    return rows[0];
  },
  async listInquiriesForUser(userId) {
    return db.select().from(inquiries).where(or(eq(inquiries.buyerId, userId), eq(inquiries.sellerId, userId))).orderBy(desc(inquiries.updatedAt));
  },
  async addInquiryMessage(data) {
    const [msg] = await db.insert(inquiryMessages).values(data).returning();
    await db.update(inquiries).set({ updatedAt: /* @__PURE__ */ new Date() }).where(eq(inquiries.id, data.inquiryId));
    return msg;
  },
  async listInquiryMessages(inquiryId) {
    return db.select().from(inquiryMessages).where(eq(inquiryMessages.inquiryId, inquiryId)).orderBy(asc(inquiryMessages.createdAt));
  },
  async listSellerDeliveredOrders(sellerId) {
    return db.select({
      fundedAt: orders.fundedAt,
      deliveredAt: orders.deliveredAt,
      deliveryDays: orders.deliveryDays
    }).from(orders).where(eq(orders.sellerId, sellerId));
  },
  // ---------- Platform Fee Ledger ----------
  async createLedgerEntry(data) {
    const [row] = await db.insert(platformFeeLedger).values(data).returning();
    return row;
  },
  async updateLedgerStatusByOrder(orderId, status) {
    return db.update(platformFeeLedger).set({ status }).where(and(eq(platformFeeLedger.orderId, orderId), eq(platformFeeLedger.revenueSource, "buyer_service_fee"))).returning();
  },
  async listLedgerEntries(limit = 100) {
    return db.select().from(platformFeeLedger).orderBy(desc(platformFeeLedger.createdAt)).limit(limit);
  },
  // ---------- Order Deliverables (Watermarked Locker) ----------
  async createDeliverable(data) {
    const [row] = await db.insert(orderDeliverables).values(data).returning();
    return row;
  },
  async listDeliverables(orderId) {
    return db.select().from(orderDeliverables).where(eq(orderDeliverables.orderId, orderId)).orderBy(desc(orderDeliverables.createdAt));
  },
  async getDeliverable(id2) {
    const rows = await db.select().from(orderDeliverables).where(eq(orderDeliverables.id, id2)).limit(1);
    return rows[0];
  },
  async unlockOrderDeliverables(orderId) {
    return db.update(orderDeliverables).set({ unlockedAt: /* @__PURE__ */ new Date() }).where(eq(orderDeliverables.orderId, orderId)).returning();
  },
  // ---------- Gig Boosts & Pro Subscriptions ----------
  async createGigBoost(data) {
    const [row] = await db.insert(gigBoosts).values(data).returning();
    return row;
  },
  async listActiveGigBoosts() {
    const all = await db.select().from(gigBoosts).where(eq(gigBoosts.status, "active")).orderBy(desc(gigBoosts.createdAt));
    const now = Date.now();
    return all.filter((b) => new Date(b.expiresAt).getTime() > now);
  },
  async listSellerGigBoosts(sellerId) {
    return db.select().from(gigBoosts).where(eq(gigBoosts.sellerId, sellerId)).orderBy(desc(gigBoosts.createdAt));
  },
  async getActiveGigBoostOwner(boostId) {
    const [row] = await db.select({ sellerId: gigBoosts.sellerId }).from(gigBoosts).where(and(eq(gigBoosts.id, boostId), eq(gigBoosts.status, "active"), gt(gigBoosts.expiresAt, /* @__PURE__ */ new Date())));
    return row;
  },
  async incrementBoostMetric(boostId, field) {
    const col = field === "impressions" ? gigBoosts.impressions : gigBoosts.clicks;
    const [row] = await db.update(gigBoosts).set(field === "impressions" ? { impressions: sql2`${col} + 1` } : { clicks: sql2`${col} + 1` }).where(and(eq(gigBoosts.id, boostId), eq(gigBoosts.status, "active"), gt(gigBoosts.expiresAt, /* @__PURE__ */ new Date()))).returning({ id: gigBoosts.id });
    return row;
  },
  async createProSubscription(data) {
    const [row] = await db.insert(proSubscriptions).values(data).returning();
    return row;
  },
  async getActiveProSubscription(userId) {
    const rows = await db.select().from(proSubscriptions).where(and(eq(proSubscriptions.userId, userId), eq(proSubscriptions.status, "active"))).orderBy(desc(proSubscriptions.expiresAt)).limit(1);
    const sub = rows[0];
    if (!sub) return null;
    return new Date(sub.expiresAt).getTime() > Date.now() ? sub : null;
  },
  async decrementProBoostCredit(subId) {
    const [row] = await db.update(proSubscriptions).set({ boostCreditsRemaining: sql2`GREATEST(${proSubscriptions.boostCreditsRemaining} - 1, 0)` }).where(eq(proSubscriptions.id, subId)).returning();
    return row;
  },
  // ---------- Job Briefs & Featured Proposals ----------
  async createJobBrief(data) {
    const [row] = await db.insert(jobBriefs).values(data).returning();
    return row;
  },
  async listJobBriefs() {
    return db.select().from(jobBriefs).orderBy(desc(jobBriefs.createdAt));
  },
  async getJobBrief(id2) {
    const rows = await db.select().from(jobBriefs).where(eq(jobBriefs.id, id2)).limit(1);
    return rows[0];
  },
  async createBriefProposal(data) {
    const [row] = await db.insert(briefProposals).values(data).returning();
    return row;
  },
  async getBriefProposal(id2) {
    const rows = await db.select().from(briefProposals).where(eq(briefProposals.id, id2)).limit(1);
    return rows[0];
  },
  async listBriefProposals(briefId) {
    return db.select().from(briefProposals).where(eq(briefProposals.briefId, briefId)).orderBy(desc(briefProposals.featured), desc(briefProposals.boostedAt), desc(briefProposals.createdAt));
  },
  async markProposalFeatured(proposalId) {
    const [row] = await db.update(briefProposals).set({ featured: true, boostedAt: /* @__PURE__ */ new Date() }).where(eq(briefProposals.id, proposalId)).returning();
    return row;
  },
  // ---------- Monthly Recurring Retainers ----------
  async createRetainer(data) {
    const [row] = await db.insert(retainers).values(data).returning();
    return row;
  },
  async getRetainer(id2) {
    const rows = await db.select().from(retainers).where(eq(retainers.id, id2)).limit(1);
    return rows[0];
  },
  async listRetainersForUser(userId) {
    return db.select().from(retainers).where(or(eq(retainers.buyerId, userId), eq(retainers.sellerId, userId))).orderBy(desc(retainers.createdAt));
  },
  async updateRetainer(id2, patch) {
    const [row] = await db.update(retainers).set({ ...patch, updatedAt: /* @__PURE__ */ new Date() }).where(eq(retainers.id, id2)).returning();
    return row;
  },
  // ---------- Dispute Evidence Timeline ----------
  async createDisputeEvent(data) {
    const [row] = await db.insert(disputeEvents).values(data).returning();
    return row;
  },
  async listDisputeEvents(orderId) {
    return db.select().from(disputeEvents).where(eq(disputeEvents.orderId, orderId)).orderBy(asc(disputeEvents.createdAt));
  },
  // ---------- In-App Order Chat Messages ----------
  async createOrderMessage(data) {
    const [row] = await db.insert(orderMessages).values(data).returning();
    return row;
  },
  async listOrderMessages(orderId) {
    return db.select().from(orderMessages).where(eq(orderMessages.orderId, orderId)).orderBy(asc(orderMessages.createdAt));
  },
  // ---------- Freelancer applications ----------
  async createApplication(data) {
    const [row] = await db.insert(freelancerApplications).values(data).returning();
    return row;
  },
  async getLatestApplication(userId) {
    return db.query.freelancerApplications.findFirst({
      where: eq(freelancerApplications.userId, userId),
      orderBy: [desc(freelancerApplications.submittedAt)]
    });
  },
  // ---------- Portable Support & Feedback Hub ----------
  async listSupportItems(opts = {}) {
    if (opts.includeAllPrivate) {
      return db.select().from(supportItems).orderBy(desc(supportItems.createdAt));
    }
    const cond = opts.viewerId ? or(eq(supportItems.visibility, "public"), eq(supportItems.authorId, opts.viewerId)) : eq(supportItems.visibility, "public");
    return db.select().from(supportItems).where(cond).orderBy(desc(supportItems.upvoteCount), desc(supportItems.createdAt));
  },
  async getSupportItem(id2) {
    return db.query.supportItems.findFirst({ where: eq(supportItems.id, id2) });
  },
  async createSupportItem(data) {
    const [row] = await db.insert(supportItems).values(data).returning();
    return row;
  },
  async upvoteSupportItem(itemId, voterKey) {
    const existing = await db.query.supportUpvotes.findFirst({
      where: and(eq(supportUpvotes.itemId, itemId), eq(supportUpvotes.voterKey, voterKey))
    });
    if (existing) {
      const item = await db.query.supportItems.findFirst({ where: eq(supportItems.id, itemId) });
      return { item: item ?? null, alreadyVoted: true };
    }
    await db.insert(supportUpvotes).values({ itemId, voterKey });
    const [updated] = await db.update(supportItems).set({ upvoteCount: sql2`${supportItems.upvoteCount} + 1`, updatedAt: /* @__PURE__ */ new Date() }).where(eq(supportItems.id, itemId)).returning();
    return { item: updated ?? null, alreadyVoted: false };
  },
  async updateSupportItemAdmin(id2, patch) {
    const [row] = await db.update(supportItems).set({ ...patch, updatedAt: /* @__PURE__ */ new Date() }).where(eq(supportItems.id, id2)).returning();
    return row ?? null;
  },
  /**
   * Atomic replay guard for live Pi payments. Returns true only on the first
   * successful insert of pi_payment_id; false if it was already consumed.
   */
  async consumePiPayment(entry) {
    try {
      const inserted = await db.insert(consumedPiPayments).values({
        piPaymentId: entry.piPaymentId,
        userId: entry.userId,
        purpose: entry.purpose,
        amountPi: entry.amountPi
      }).onConflictDoNothing({ target: consumedPiPayments.piPaymentId }).returning({ piPaymentId: consumedPiPayments.piPaymentId });
      return inserted.length === 1;
    } catch (err) {
      const msg = String(err) + (err instanceof Error && err.cause ? " " + String(err.cause) : "");
      if (/duplicate key|unique/i.test(msg)) return false;
      throw err;
    }
  },
  /** Idempotently ensure the 3 Wave 1 BazaarWork flags exist (all enabled = false, 0 Tier 2 flags). */
  async ensureWave1FeatureFlags() {
    for (const def of WAVE1_BAZAARWORK_FLAGS) {
      await db.insert(featureFlags).values({
        key: def.key,
        enabled: false,
        stage: def.stage,
        complianceTier: def.complianceTier,
        requiresLegalSignoff: false,
        legalSignoffRef: null,
        description: def.description,
        updatedBy: "system"
      }).onConflictDoNothing({ target: featureFlags.key });
    }
  },
  async listFeatureFlags() {
    const rows = await db.select().from(featureFlags).orderBy(asc(featureFlags.complianceTier), asc(featureFlags.key));
    return rows.map((r) => ({
      key: r.key,
      enabled: Boolean(r.enabled),
      stage: r.stage,
      complianceTier: r.complianceTier,
      requiresLegalSignoff: Boolean(r.requiresLegalSignoff),
      legalSignoffRef: r.legalSignoffRef ?? null,
      description: r.description,
      updatedBy: r.updatedBy,
      updatedAt: r.updatedAt instanceof Date ? r.updatedAt.toISOString() : String(r.updatedAt)
    }));
  },
  async getFeatureFlag(key) {
    const r = await db.query.featureFlags.findFirst({ where: eq(featureFlags.key, key) });
    if (!r) return null;
    return {
      key: r.key,
      enabled: Boolean(r.enabled),
      stage: r.stage,
      complianceTier: r.complianceTier,
      requiresLegalSignoff: Boolean(r.requiresLegalSignoff),
      legalSignoffRef: r.legalSignoffRef ?? null,
      description: r.description,
      updatedBy: r.updatedBy,
      updatedAt: r.updatedAt instanceof Date ? r.updatedAt.toISOString() : String(r.updatedAt)
    };
  },
  async listFeatureFlagAudit(limit = 25) {
    const rows = await db.select().from(featureFlagAudit).orderBy(desc(featureFlagAudit.id)).limit(limit);
    return rows.map((r) => ({
      id: Number(r.id),
      flagKey: r.flagKey,
      previousEnabled: Boolean(r.previousEnabled),
      newEnabled: Boolean(r.newEnabled),
      actor: r.actor,
      reason: r.reason,
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt)
    }));
  },
  async toggleFeatureFlag(input) {
    const existing = await this.getFeatureFlag(input.key);
    if (!existing) return null;
    const now = /* @__PURE__ */ new Date();
    const [updated] = await db.update(featureFlags).set({
      enabled: input.enabled,
      updatedBy: input.actor,
      updatedAt: now
    }).where(eq(featureFlags.key, input.key)).returning();
    const [auditRow] = await db.insert(featureFlagAudit).values({
      flagKey: input.key,
      previousEnabled: existing.enabled,
      newEnabled: input.enabled,
      actor: input.actor,
      reason: input.reason,
      createdAt: now
    }).returning();
    return {
      flag: {
        key: updated.key,
        enabled: Boolean(updated.enabled),
        stage: updated.stage,
        complianceTier: updated.complianceTier,
        requiresLegalSignoff: Boolean(updated.requiresLegalSignoff),
        legalSignoffRef: updated.legalSignoffRef ?? null,
        description: updated.description,
        updatedBy: updated.updatedBy,
        updatedAt: updated.updatedAt instanceof Date ? updated.updatedAt.toISOString() : String(updated.updatedAt)
      },
      audit: {
        id: Number(auditRow.id),
        flagKey: auditRow.flagKey,
        previousEnabled: Boolean(auditRow.previousEnabled),
        newEnabled: Boolean(auditRow.newEnabled),
        actor: auditRow.actor,
        reason: auditRow.reason,
        createdAt: auditRow.createdAt instanceof Date ? auditRow.createdAt.toISOString() : String(auditRow.createdAt)
      }
    };
  }
};

// shared/sessionToken.ts
var SESSION_TOKEN_VERSION = "v1";
var SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
var SESSION_CLOCK_SKEW_SECONDS = 60;
var CURRENT_SESSION_KID = "1";
var LEGACY_SESSION_CUTOFF_MS = Date.parse("2027-01-12T00:00:00.000Z");
var LEGACY_REISSUE_IAT = Math.floor(Date.parse("2027-01-01T00:00:00.000Z") / 1e3);
var encoder = new TextEncoder();
var KID_RE = /^[A-Za-z0-9_-]{1,32}$/;
var B64_RE = /^[A-Za-z0-9_-]+$/;
var LEGACY_SIGNATURE_RE = /^[a-f0-9]{64}$/;
function base64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function decodeBase64url(value) {
  if (!B64_RE.test(value) || value.length % 4 === 1) return null;
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return base64url(bytes) === value ? bytes : null;
  } catch {
    return null;
  }
}
async function hmacKey(secret, usage) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, usage);
}
async function sign(secret, value) {
  const key = await hmacKey(secret, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}
async function verifyMac(secret, value, signature) {
  const key = await hmacKey(secret, ["verify"]);
  return crypto.subtle.verify("HMAC", key, signature, encoder.encode(value));
}
async function hashPrefix(token) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(token)));
  return Array.from(digest.slice(0, 4), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function logRejected(token, kid, reason) {
  console.warn("[session token rejected]", { kid, hash: await hashPrefix(token), reason });
}
function validKeys(keys) {
  return keys.filter((key) => key.secret && KID_RE.test(key.kid));
}
function sessionKeysFromEnv(env) {
  const keys = [];
  const current = typeof env.SESSION_SECRET === "string" ? env.SESSION_SECRET.trim() : "";
  if (current) keys.push({ kid: env.SESSION_KEY_ID?.trim() || CURRENT_SESSION_KID, secret: current });
  const previous = typeof env.SESSION_SECRET_PREVIOUS === "string" ? env.SESSION_SECRET_PREVIOUS.trim() : "";
  if (previous) keys.push({ kid: env.SESSION_KEY_ID_PREVIOUS?.trim() || "0", secret: previous });
  return keys;
}
async function sessionVersion(secret, identifier) {
  const digest = await sign(secret, "bazaarwork-session-version:" + identifier);
  return base64url(digest.slice(0, 16));
}
async function issueSessionToken(userId, keys, nowMs = Date.now()) {
  const current = validKeys(keys)[0];
  if (!current) throw new Error("Session signing is unavailable");
  if (!userId) throw new Error("Session user is required");
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const now = Math.floor(nowMs / 1e3);
  const payload = {
    sub: userId,
    jti: base64url(bytes),
    iat: now,
    exp: now + SESSION_TTL_SECONDS
  };
  const encoded = base64url(encoder.encode(JSON.stringify(payload)));
  const signed = SESSION_TOKEN_VERSION + "." + current.kid + "." + encoded;
  return signed + "." + base64url(await sign(current.secret, signed));
}
async function reissueLegacy(token, userId, key) {
  const digest = await sign(key.secret, "bazaarwork-legacy-session:" + token);
  const payload = {
    sub: userId,
    jti: base64url(digest.slice(0, 16)),
    iat: LEGACY_REISSUE_IAT,
    exp: LEGACY_REISSUE_IAT + SESSION_TTL_SECONDS
  };
  const encoded = base64url(encoder.encode(JSON.stringify(payload)));
  const signed = SESSION_TOKEN_VERSION + "." + key.kid + "." + encoded;
  return signed + "." + base64url(await sign(key.secret, signed));
}
async function verifySessionToken(token, keys, nowMs = Date.now()) {
  if (!token || token.length > 4096) return null;
  const available = validKeys(keys);
  if (!available.length) return null;
  const parts = token.split(".");
  if (parts[0] === SESSION_TOKEN_VERSION) {
    if (parts.length !== 4 || !KID_RE.test(parts[1])) {
      await logRejected(token, null, "malformed");
      return null;
    }
    const kid = parts[1];
    const key = available.find((candidate) => candidate.kid === kid);
    if (!key) {
      await logRejected(token, kid, "unknown kid");
      return null;
    }
    const signature2 = decodeBase64url(parts[3]);
    const payloadBytes = decodeBase64url(parts[2]);
    if (!signature2 || signature2.length !== 32 || !payloadBytes) {
      await logRejected(token, kid, "malformed");
      return null;
    }
    const signed = parts.slice(0, 3).join(".");
    if (!await verifyMac(key.secret, signed, signature2)) {
      await logRejected(token, kid, "invalid signature");
      return null;
    }
    let payload;
    try {
      payload = JSON.parse(new TextDecoder().decode(payloadBytes));
    } catch {
      await logRejected(token, kid, "invalid payload");
      return null;
    }
    if (typeof payload.sub !== "string" || !payload.sub || typeof payload.jti !== "string" || !payload.jti || typeof payload.iat !== "number" || !Number.isSafeInteger(payload.iat) || typeof payload.exp !== "number" || !Number.isSafeInteger(payload.exp)) {
      await logRejected(token, kid, "invalid payload");
      return null;
    }
    const now = Math.floor(nowMs / 1e3);
    if (payload.iat > now + SESSION_CLOCK_SKEW_SECONDS) {
      await logRejected(token, kid, "future iat");
      return null;
    }
    if (payload.exp <= now || payload.exp <= payload.iat || payload.exp - payload.iat > SESSION_TTL_SECONDS) {
      await logRejected(token, kid, "expired or invalid lifetime");
      return null;
    }
    return {
      userId: payload.sub,
      kid,
      jti: payload.jti,
      legacy: false,
      sessionVersion: await sessionVersion(key.secret, payload.jti)
    };
  }
  if (parts[0]?.startsWith("v") || parts.length < 2) {
    await logRejected(token, null, "unknown version");
    return null;
  }
  if (nowMs >= LEGACY_SESSION_CUTOFF_MS) {
    await logRejected(token, null, "legacy cutoff");
    return null;
  }
  const dot = token.lastIndexOf(".");
  const userId = token.slice(0, dot);
  const signatureHex = token.slice(dot + 1);
  if (!userId || !LEGACY_SIGNATURE_RE.test(signatureHex)) {
    await logRejected(token, null, "malformed legacy token");
    return null;
  }
  const signature = Uint8Array.from(signatureHex.match(/../g), (pair) => parseInt(pair, 16));
  for (const key of available) {
    if (await verifyMac(key.secret, userId, signature)) {
      const reissueToken = await reissueLegacy(token, userId, available[0]);
      const reissued = await verifySessionToken(reissueToken, available, nowMs);
      if (!reissued) return null;
      return {
        userId,
        kid: key.kid,
        jti: reissued.jti,
        legacy: true,
        reissueToken,
        sessionVersion: reissued.sessionVersion
      };
    }
  }
  await logRejected(token, null, "invalid legacy signature");
  return null;
}
async function cookieSessionVersion(secret, sessionId) {
  return sessionVersion(secret, "cookie:" + sessionId);
}

// server/auth.ts
var PgStore = connectPgSimple(session);
function getSessionSecret() {
  const isProd2 = process.env.NODE_ENV === "production";
  if (isProd2 && !process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET must be set in production for secure session signing.");
  }
  return process.env.SESSION_SECRET || "bazaarwork-dev-secret-change-me";
}
function sessionKeys() {
  const isProd2 = process.env.NODE_ENV === "production";
  if (isProd2 && !process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET must be set in production for secure session signing.");
  }
  return sessionKeysFromEnv({
    ...process.env,
    SESSION_SECRET: process.env.SESSION_SECRET || "bazaarwork-dev-secret-change-me"
  });
}
async function signSessionToken(userId) {
  return issueSessionToken(userId, sessionKeys());
}
async function verifySessionToken2(token) {
  return verifySessionToken(token, sessionKeys());
}
function sessionMiddleware() {
  const secret = getSessionSecret();
  const store = dbKind === "pg" && pool != null ? new PgStore({ pool, tableName: "user_sessions", createTableIfMissing: true }) : void 0;
  return session({
    store,
    secret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "none",
      secure: true,
      partitioned: true,
      maxAge: 1e3 * 60 * 60 * 24 * 30
    }
  });
}
var attachUser = async (req, res, next) => {
  let userId;
  const authHeader = req.headers.authorization;
  const hasBearer = typeof authHeader === "string" && authHeader.startsWith("Bearer ");
  if (hasBearer) {
    const token = authHeader.slice(7).trim();
    const verified = await verifySessionToken2(token);
    if (verified) {
      userId = verified.userId;
      req.sessionAuth = verified;
      req.sessionAuthSource = "bearer";
      if (verified.reissueToken) {
        req.reissuedSessionToken = verified.reissueToken;
        res.setHeader("X-Session-Token", verified.reissueToken);
        if (req.session.userId) req.session.touch();
      }
    }
  } else if (req.session.userId) {
    userId = req.session.userId;
    req.sessionAuthSource = "cookie";
    if (!req.session.sessionVersion) {
      const secret = sessionKeys()[0]?.secret;
      if (secret) req.session.sessionVersion = await cookieSessionVersion(secret, req.session.id);
    }
  }
  if (userId) {
    const user = await storage.getUser(userId);
    if (user) req.currentUser = user;
    else if (req.session.userId) req.session.userId = void 0;
  }
  next();
};
var requireAuth = (req, res, next) => {
  if (!req.currentUser) return res.status(401).json({ error: "Sign in with Pi to continue." });
  next();
};
var requireApprovedFreelancer = (req, res, next) => {
  if (!req.currentUser) return res.status(401).json({ error: "Sign in with Pi to continue." });
  if (!req.currentUser.isFreelancer || req.currentUser.freelancerStatus !== "approved") {
    return res.status(403).json({ error: "Complete freelancer onboarding and vetting before selling services." });
  }
  next();
};

// server/routes.ts
import { Router } from "express";
import { z as z2 } from "zod";

// server/pi/mock.ts
import { nanoid as nanoid2 } from "nanoid";
var mockPayments = {
  mode: "mock",
  async approve() {
  },
  async complete() {
  },
  async payout(_args) {
    return { paymentId: `mock_payout_${nanoid2(10)}`, txid: `mock_tx_${nanoid2(12)}` };
  },
  async refund(_args) {
    return { paymentId: `mock_refund_${nanoid2(10)}`, txid: `mock_tx_${nanoid2(12)}` };
  }
};

// server/pi/live.ts
var DEFAULT_PI_PLATFORM_ME_URL = "https://api.minepi.com/v2/me";
var PI_API_BASE = process.env.PI_API_BASE || "https://api.minepi.com";
function getPiPlatformMeUrl() {
  return process.env.PI_PLATFORM_ME_URL || DEFAULT_PI_PLATFORM_ME_URL;
}
var PiAuthError = class extends Error {
  status;
  constructor(message, status = 401) {
    super(message);
    this.status = status;
  }
};
async function exchangePiAccessToken(accessToken, meUrl = getPiPlatformMeUrl()) {
  const token = typeof accessToken === "string" ? accessToken.trim() : "";
  if (!token) {
    throw new PiAuthError("Pi authentication requires a valid accessToken.", 401);
  }
  let res;
  try {
    res = await fetch(meUrl, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }
    });
  } catch {
    throw new PiAuthError("Pi authentication service is unreachable.", 401);
  }
  if (res.status !== 200) {
    console.warn("[pi auth] upstream authentication failed", { status: res.status });
    throw new PiAuthError("Pi authentication failed.", 401);
  }
  const data = await res.json().catch(() => null);
  const uid = typeof data?.uid === "string" ? data.uid.trim() : "";
  const username = typeof data?.username === "string" ? data.username.trim() : "";
  if (!uid || !username) {
    throw new PiAuthError("Pi authentication returned an invalid user identity.", 401);
  }
  return { piUid: uid, username };
}
function requireApiKey() {
  const key = process.env.PI_API_KEY;
  if (!key) {
    throw new Error(
      "Live Pi payments require PI_API_KEY (from the Pi Developer Portal). Set it as a secret or keep payments in mock mode."
    );
  }
  return key;
}
async function piFetch(path3, init) {
  const res = await fetch(`${PI_API_BASE}${path3}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Key ${requireApiKey()}`, ...init.headers || {} }
  });
  if (!res.ok) throw new Error(`Pi Platform request failed ${path3} (${res.status})`);
  return res.json();
}
var livePayments = {
  mode: "live",
  async approve(paymentId) {
    await piFetch(`/v2/payments/${paymentId}/approve`, { method: "POST" });
  },
  async complete(paymentId, txid) {
    await piFetch(`/v2/payments/${paymentId}/complete`, { method: "POST", body: JSON.stringify({ txid }) });
  },
  async payout(args) {
    const created = await piFetch("/v2/payments", {
      method: "POST",
      body: JSON.stringify({
        payment: { amount: args.amountPi, memo: args.memo, metadata: args.metadata, uid: args.uid }
      })
    });
    return { paymentId: created.identifier };
  },
  async refund(args) {
    const created = await piFetch("/v2/payments", {
      method: "POST",
      body: JSON.stringify({
        payment: { amount: args.amountPi, memo: args.memo, metadata: { ...args.metadata, refund: true }, uid: args.uid }
      })
    });
    return { paymentId: created.identifier };
  }
};

// server/pi/index.ts
var PI_MODE = process.env.PI_MODE === "live" ? "live" : "mock";
var piPayments = PI_MODE === "live" ? livePayments : mockPayments;

// shared/pegpay.ts
var DEFAULT_PEGPAY_PUBLIC_API_URL = "https://pi-gateway-app.pages.dev";
var PEGPAY_SERVICE_ORIGIN = "https://pi-gateway.internal";
var PEGPAY_CACHE_TTL_MS = 9e5;
var PEGPAY_FALLBACK_RATE = 0.0526;
var PEGPAY_ATTRIBUTION = "Powered by PegPay";
var cache = /* @__PURE__ */ new Map();
function parsePegPayRate(json) {
  if (!json || typeof json !== "object") return null;
  const data = json;
  const raw = data.piUsdRate ?? data.priceUsd ?? data.piUsd ?? data.price ?? data.rate;
  const rate = typeof raw === "string" || typeof raw === "number" ? Number(raw) : NaN;
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}
function apiKeyOf(env) {
  return String(env.PEGPAY_API_KEY || env.PEGPAYAPIKEY || env.PIPEG_API_KEY || "").trim();
}
function configOf(env) {
  const useBinding = Boolean(env.PEGPAY && typeof env.PEGPAY.fetch === "function");
  const rawUrl = String(env.PEGPAY_API_URL || env.PIPEG_API_URL || "").trim();
  const fallbackUrl = (rawUrl || DEFAULT_PEGPAY_PUBLIC_API_URL).replace(/\/+$/, "");
  return {
    useBinding,
    baseUrl: useBinding ? PEGPAY_SERVICE_ORIGIN : fallbackUrl,
    cacheKey: useBinding ? "service:PEGPAY" : fallbackUrl,
    apiKey: apiKeyOf(env),
    liveSource: useBinding ? "service-binding" : "upstream"
  };
}
async function pegpayFetch(env, url, init) {
  const cfg = configOf(env);
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 6e3) : null;
  try {
    const reqInit = { ...init, signal: ctrl ? ctrl.signal : void 0 };
    if (cfg.useBinding && env.PEGPAY) return await env.PEGPAY.fetch(url, reqInit);
    return await fetch(url, reqInit);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
async function fetchLiveRate(env) {
  const cfg = configOf(env);
  const headers = { Accept: "application/json" };
  if (cfg.apiKey) headers.Authorization = "Bearer " + cfg.apiKey;
  try {
    const res = await pegpayFetch(env, cfg.baseUrl + "/v1/dashboard/price", { method: "GET", headers });
    if (!res || !res.ok) return null;
    const json = await res.json().catch(() => null);
    const rate = parsePegPayRate(json);
    if (!rate) return null;
    return { rate, source: cfg.liveSource };
  } catch {
    return null;
  }
}
function result(rate, fetchedAtMs, source, degraded) {
  return {
    piUsdRate: rate,
    rateUsdPerPi: rate,
    fetchedAt: new Date(fetchedAtMs).toISOString(),
    cacheTtlMs: PEGPAY_CACHE_TTL_MS,
    source,
    degraded,
    attribution: PEGPAY_ATTRIBUTION
  };
}
async function getPegPayPrice(env, refresh = false) {
  const cfg = configOf(env);
  const now = Date.now();
  const cached = cache.get(cfg.cacheKey);
  if (!refresh && cached && now - cached.fetchedAtMs <= PEGPAY_CACHE_TTL_MS && cached.rate > 0) {
    return result(cached.rate, cached.fetchedAtMs, "cache", false);
  }
  const live = await fetchLiveRate(env);
  if (live) {
    cache.set(cfg.cacheKey, { rate: live.rate, fetchedAtMs: now, source: live.source });
    return result(live.rate, now, live.source, false);
  }
  if (cached && cached.rate > 0) {
    return result(cached.rate, cached.fetchedAtMs, "cache", true);
  }
  return result(PEGPAY_FALLBACK_RATE, now, "fallback", true);
}
function roundPi(usdAmount, rate) {
  const pi = usdAmount / rate;
  return Math.round(pi * 1e4) / 1e4;
}
async function quotePegPayUsd(env, input, refresh = false) {
  let usdAmount = null;
  if (input.usdAmount !== void 0 && input.usdAmount !== null && input.usdAmount !== "") {
    usdAmount = Number(input.usdAmount);
  } else if (input.usdCents !== void 0 && input.usdCents !== null && input.usdCents !== "") {
    usdAmount = Number(input.usdCents) / 100;
  }
  if (usdAmount === null || !Number.isFinite(usdAmount) || usdAmount <= 0 || usdAmount > 1e5) {
    return { error: "Provide a positive usdAmount or usdCents." };
  }
  usdAmount = Math.round(usdAmount * 100) / 100;
  const cfg = configOf(env);
  if (cfg.apiKey) {
    try {
      const res = await pegpayFetch(env, cfg.baseUrl + "/v1/quotes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: "Bearer " + cfg.apiKey
        },
        body: JSON.stringify({ usdAmount })
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        const rate = parsePegPayRate(json);
        const piRaw = json && (json.piAmount ?? json.amountPi);
        const piAmount = typeof piRaw === "number" || typeof piRaw === "string" ? Number(piRaw) : NaN;
        if (rate && Number.isFinite(piAmount) && piAmount > 0) {
          const now = Date.now();
          cache.set(cfg.cacheKey, { rate, fetchedAtMs: now, source: cfg.liveSource });
          return {
            ...result(rate, now, cfg.liveSource, false),
            usdAmount,
            piAmount: Math.round(piAmount * 1e4) / 1e4
          };
        }
      }
    } catch {
    }
  }
  const price = await getPegPayPrice(env, refresh);
  return {
    ...price,
    usdAmount,
    piAmount: roundPi(usdAmount, price.piUsdRate)
  };
}

// shared/buyerProtection.ts
var DISPUTE_REVIEW_WINDOW_HOURS = 48;
var MS_PER_HOUR = 60 * 60 * 1e3;
var MS_PER_DAY = 24 * MS_PER_HOUR;
function toValidDate(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}
function getBuyerProtectionStatus(order, now = /* @__PURE__ */ new Date()) {
  const fundedDate = toValidDate(order.fundedAt);
  const deliveredDate = toValidDate(order.deliveredAt);
  const disputedDate = toValidDate(order.disputedAt);
  const deadlineDate = fundedDate ? new Date(fundedDate.getTime() + Math.max(1, order.deliveryDays) * MS_PER_DAY) : null;
  const deadlineAt = deadlineDate ? deadlineDate.toISOString() : null;
  const isActiveUndelivered = (order.status === "funded" || order.status === "in_progress" || order.status === "revision_requested") && deliveredDate === null;
  const isOverdue = isActiveUndelivered && deadlineDate !== null && now.getTime() >= deadlineDate.getTime();
  if (order.status === "created") {
    return {
      eligibleForBuyerRefund: false,
      canCancelUnfunded: true,
      canOpenDispute: false,
      isOverdue: false,
      inReviewWindow: false,
      deadlineAt: null,
      reviewWindowEndsAt: null,
      reason: null,
      summary: "Escrow has not been funded yet. You may cancel this order at no cost."
    };
  }
  if (isOverdue) {
    return {
      eligibleForBuyerRefund: true,
      canCancelUnfunded: false,
      canOpenDispute: true,
      isOverdue: true,
      inReviewWindow: false,
      deadlineAt,
      reviewWindowEndsAt: null,
      reason: "overdue_non_delivery",
      summary: "Delivery deadline has passed without delivery. You are eligible for an immediate 100% Buyer-Protection escrow refund."
    };
  }
  if (order.status === "disputed") {
    if (deliveredDate !== null) {
      const reviewStart = disputedDate ?? now;
      const reviewEnd = new Date(reviewStart.getTime() + DISPUTE_REVIEW_WINDOW_HOURS * MS_PER_HOUR);
      const reviewWindowEndsAt = reviewEnd.toISOString();
      if (now.getTime() < reviewEnd.getTime()) {
        return {
          eligibleForBuyerRefund: false,
          canCancelUnfunded: false,
          canOpenDispute: false,
          isOverdue: false,
          inReviewWindow: true,
          deadlineAt,
          reviewWindowEndsAt,
          reason: "dispute_review_window",
          summary: `Delivered orders under dispute require a ${DISPUTE_REVIEW_WINDOW_HOURS}-hour seller-response and review window before buyer self-refund unlocks (unlocks ${reviewWindowEndsAt}).`
        };
      }
      return {
        eligibleForBuyerRefund: true,
        canCancelUnfunded: false,
        canOpenDispute: false,
        isOverdue: false,
        inReviewWindow: false,
        deadlineAt,
        reviewWindowEndsAt,
        reason: "disputed_order",
        summary: "The 48-hour dispute review window has elapsed without resolution. You may now claim a full Buyer-Protection escrow refund."
      };
    }
    return {
      eligibleForBuyerRefund: true,
      canCancelUnfunded: false,
      canOpenDispute: false,
      isOverdue: false,
      inReviewWindow: false,
      deadlineAt,
      reviewWindowEndsAt: null,
      reason: "disputed_order",
      summary: "This undelivered order is under dispute. Under BazaarWork Buyer Protection, you may claim a full escrow refund."
    };
  }
  if (isActiveUndelivered) {
    return {
      eligibleForBuyerRefund: false,
      canCancelUnfunded: false,
      canOpenDispute: true,
      isOverdue: false,
      inReviewWindow: false,
      deadlineAt,
      reviewWindowEndsAt: null,
      reason: null,
      summary: "Your Pi is held in escrow. If the seller misses the delivery deadline or fails to meet requirements, you can open a dispute or claim an automatic overdue refund."
    };
  }
  if (order.status === "delivered") {
    return {
      eligibleForBuyerRefund: false,
      canCancelUnfunded: false,
      canOpenDispute: true,
      isOverdue: false,
      inReviewWindow: false,
      deadlineAt,
      reviewWindowEndsAt: null,
      reason: null,
      summary: `Review the delivery before releasing escrow. If the delivery does not match your order, open a dispute (subject to a ${DISPUTE_REVIEW_WINDOW_HOURS}-hour seller-response review window).`
    };
  }
  return {
    eligibleForBuyerRefund: false,
    canCancelUnfunded: false,
    canOpenDispute: false,
    isOverdue: false,
    inReviewWindow: false,
    deadlineAt,
    reviewWindowEndsAt: null,
    reason: null,
    summary: order.status === "refunded" ? "Escrow has been refunded to the buyer." : order.status === "cancelled" ? "This order was cancelled before funding." : "This order is completed and escrow has been released."
  };
}

// shared/fees.ts
var MICRO_PI_SCALE = 1e6;
var DEFAULT_PLATFORM_FEE_BPS = 500;
var DEFAULT_PLATFORM_FEE_MIN_PI = 0.5;
var GIG_BOOST_PRICES_PI = {
  category_pin: 38,
  homepage_spotlight: 95
};
var GIG_BOOST_DURATION_DAYS = 7;
var PRO_SUBSCRIPTION_PRICE_PI = 190;
var PRO_SUBSCRIPTION_DURATION_DAYS = 30;
var PRO_SUBSCRIPTION_INCLUDED_BOOST_CREDITS = 2;
var BID_BOOST_PRICE_PI = 15;
function getConfiguredFeeBps(raw) {
  if (raw === void 0 || raw === null || raw === "") return DEFAULT_PLATFORM_FEE_BPS;
  const n = typeof raw === "number" ? raw : Number.parseInt(String(raw).trim(), 10);
  if (!Number.isFinite(n) || n < 0 || n > 5e3) return DEFAULT_PLATFORM_FEE_BPS;
  return Math.trunc(n);
}
function getConfiguredFeeMinPi(raw) {
  if (raw === void 0 || raw === null || raw === "") return DEFAULT_PLATFORM_FEE_MIN_PI;
  const n = typeof raw === "number" ? raw : Number.parseFloat(String(raw).trim());
  if (!Number.isFinite(n) || n < 0 || n > 100) return DEFAULT_PLATFORM_FEE_MIN_PI;
  return n;
}
function toMicroPi(piAmount) {
  if (!Number.isFinite(piAmount) || piAmount < 0) {
    throw new Error(`Invalid Pi amount: ${piAmount}`);
  }
  const fixed = piAmount.toFixed(8);
  const [wholeStr, fracStr = ""] = fixed.split(".");
  const microStr = fracStr.slice(0, 6).padEnd(6, "0");
  const roundDigit = Number(fracStr[6] ?? "0");
  let micro = BigInt(wholeStr) * BigInt(MICRO_PI_SCALE) + BigInt(microStr);
  if (roundDigit >= 5) micro += 1n;
  return Number(micro);
}
function fromMicroPi(microPi) {
  const safe = Math.round(microPi);
  return Number((safe / MICRO_PI_SCALE).toFixed(6));
}
function calculateBuyerFee(subtotalPi, feeBps = DEFAULT_PLATFORM_FEE_BPS, minFeePi = DEFAULT_PLATFORM_FEE_MIN_PI) {
  const bps = getConfiguredFeeBps(feeBps);
  const safeMinFeePi = getConfiguredFeeMinPi(minFeePi);
  const subtotalMicro = BigInt(toMicroPi(subtotalPi));
  const rawFeeMicro = (subtotalMicro * BigInt(bps) + 5000n) / 10000n;
  const minFeeMicro = BigInt(toMicroPi(safeMinFeePi));
  const feeFloorApplied = subtotalMicro > 0n && minFeeMicro > rawFeeMicro;
  const feeMicro = subtotalMicro > 0n ? feeFloorApplied ? minFeeMicro : rawFeeMicro : 0n;
  const totalMicro = subtotalMicro + feeMicro;
  const subtotalMicroPi = Number(subtotalMicro);
  const feeMicroPi = Number(feeMicro);
  const totalMicroPi = Number(totalMicro);
  const exactSubtotalPi = fromMicroPi(subtotalMicroPi);
  return {
    subtotalMicroPi,
    feeBps: bps,
    minFeePi: fromMicroPi(Number(minFeeMicro)),
    feeFloorApplied,
    feeMicroPi,
    totalMicroPi,
    subtotalPi: exactSubtotalPi,
    feePi: fromMicroPi(feeMicroPi),
    totalPi: fromMicroPi(totalMicroPi),
    freelancerPayoutPi: exactSubtotalPi,
    freelancerCommissionBps: 0
  };
}
function sumMicroPiToPi(microAmounts) {
  let total = 0n;
  for (const m of microAmounts) {
    total += BigInt(Math.round(m));
  }
  return fromMicroPi(Number(total));
}

// shared/piPrice.ts
var DEFAULT_PI_USD_RATE = 0.0526;
var RATE_LOCK_WINDOW_MS = 15 * 60 * 1e3;
var cachedQuote = null;
var testRateOverride = null;
function buildRateQuote(piUsdRate, source) {
  const safeRate = Number.isFinite(piUsdRate) && piUsdRate > 0 ? Number(piUsdRate.toFixed(6)) : DEFAULT_PI_USD_RATE;
  return {
    piUsdRate: safeRate,
    usdPerPi: safeRate,
    piPerUsd: Number((1 / safeRate).toFixed(4)),
    source,
    fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
    lockWindowMinutes: Math.round(RATE_LOCK_WINDOW_MS / 6e4)
  };
}
function usdToLockedPi(usdAmount, piUsdRate) {
  if (!Number.isFinite(usdAmount) || usdAmount <= 0) {
    throw new Error(`Invalid USD amount: ${usdAmount}`);
  }
  if (!Number.isFinite(piUsdRate) || piUsdRate <= 0) {
    throw new Error(`Invalid Pi/USD rate: ${piUsdRate}`);
  }
  const usdMicro = BigInt(Math.round(usdAmount * 1e6));
  const rateMicro = BigInt(Math.round(piUsdRate * 1e6));
  const centiPi = (usdMicro * 100n + rateMicro / 2n) / rateMicro;
  const microPi = Number(centiPi * 10000n);
  return fromMicroPi(microPi);
}
async function getPiUsdRate(options) {
  if (testRateOverride !== null) {
    return buildRateQuote(testRateOverride, "test_override");
  }
  const now = Date.now();
  if (cachedQuote && cachedQuote.expiresAtMs > now) {
    return cachedQuote.quote;
  }
  const envFallback = options?.fallbackRate !== void 0 && options?.fallbackRate !== null && options?.fallbackRate !== "" ? Number(options.fallbackRate) : DEFAULT_PI_USD_RATE;
  const safeFallback = Number.isFinite(envFallback) && envFallback > 0 ? envFallback : DEFAULT_PI_USD_RATE;
  if (!options?.disableLiveFetch) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3e3);
      try {
        const res = await fetch(
          "https://api.coingecko.com/api/v3/simple/price?ids=pi-network&vs_currencies=usd",
          { signal: controller.signal, headers: { Accept: "application/json" } }
        );
        if (res.ok) {
          const data = await res.json();
          const usd = data?.["pi-network"]?.usd;
          if (typeof usd === "number" && Number.isFinite(usd) && usd > 0) {
            const quote = buildRateQuote(usd, "live_coingecko");
            cachedQuote = { quote, expiresAtMs: now + 6e4 };
            return quote;
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
    }
  }
  const fallbackQuote = buildRateQuote(safeFallback, "configured_fallback");
  cachedQuote = { quote: fallbackQuote, expiresAtMs: now + 3e4 };
  return fallbackQuote;
}

// shared/watermark.ts
function escapeXml(text2) {
  return text2.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}
function generateWatermarkedPreview(args) {
  const shortOrder = args.orderId.slice(0, 12).toUpperCase();
  const watermarkText = `BAZAARWORK ESCROW PREVIEW \u2022 ORDER ${shortOrder} \u2022 UNLOCKS ON COMPLETION`;
  if (args.mimeType.startsWith("image/")) {
    const safeFile = escapeXml(args.filename.slice(0, 48));
    const safeWm = escapeXml(watermarkText);
    const svg = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">',
      '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1a1230"/><stop offset="100%" stop-color="#0f0b1c"/></linearGradient></defs>',
      '<rect width="640" height="360" fill="url(#bg)"/>',
      '<rect x="16" y="16" width="608" height="328" rx="14" fill="none" stroke="#7c3aed" stroke-opacity="0.45" stroke-width="2" stroke-dasharray="8 6"/>',
      `<g opacity="0.22" transform="rotate(-24 320 180)" fill="#f5a623" font-family="sans-serif" font-size="16" font-weight="700">`,
      `<text x="40" y="90">${safeWm}</text>`,
      `<text x="10" y="185">${safeWm}</text>`,
      `<text x="40" y="280">${safeWm}</text>`,
      "</g>",
      '<text x="320" y="155" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="20" font-weight="700">Watermarked Image Preview</text>',
      `<text x="320" y="186" text-anchor="middle" fill="#c4b5fd" font-family="sans-serif" font-size="14">${safeFile}</text>`,
      '<text x="320" y="220" text-anchor="middle" fill="#f5a623" font-family="sans-serif" font-size="12">Original full-resolution asset unlocks immediately after Escrow Approval</text>',
      "</svg>"
    ].join("");
    return {
      previewUrl: `data:image/svg+xml;base64,${toBase64Utf8(svg)}`,
      watermarkText
    };
  }
  let rawExcerpt = args.originalData;
  if (rawExcerpt.startsWith("data:")) {
    const comma = rawExcerpt.indexOf(",");
    if (comma > 0) {
      const meta = rawExcerpt.slice(0, comma);
      const payload = rawExcerpt.slice(comma + 1);
      if (meta.includes(";base64")) {
        try {
          rawExcerpt = atob(payload).slice(0, 280);
        } catch {
          rawExcerpt = "[Binary document attached \u2014 watermarked preview only]";
        }
      } else {
        rawExcerpt = decodeURIComponent(payload).slice(0, 280);
      }
    }
  } else {
    rawExcerpt = rawExcerpt.slice(0, 280);
  }
  const previewText = [
    `=== ${watermarkText} ===`,
    `File: ${args.filename} (${args.mimeType})`,
    "------------------------------------------------------------",
    rawExcerpt,
    rawExcerpt.length >= 280 ? "... [TRUNCATED \u2014 FULL ORIGINAL UNLOCKS ON ESCROW RELEASE]" : "",
    "=== END WATERMARKED PREVIEW ==="
  ].filter(Boolean).join("\n");
  return {
    previewUrl: `data:text/plain;charset=utf-8,${encodeURIComponent(previewText)}`,
    watermarkText
  };
}

// shared/redaction.ts
var REDACTION_PLACEHOLDER = "[redacted \u2014 keep chat in BazaarWork until order completion]";
var ALLOWED_HOST_PATTERNS = [
  /bazaarwork-app\.pages\.dev/i,
  /bazaarwork\.devwrightlabs\.workers\.dev/i
];
function redactContactInfo(input) {
  if (!input || typeof input !== "string") {
    return { text: "", redacted: false, redactionCount: 0, matchedTypes: [] };
  }
  let text2 = input;
  let count = 0;
  const matched = /* @__PURE__ */ new Set();
  const replaceWith = (regex, kind, filter) => {
    text2 = text2.replace(regex, (match) => {
      if (filter && !filter(match)) return match;
      count++;
      matched.add(kind);
      return REDACTION_PLACEHOLDER;
    });
  };
  replaceWith(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "email");
  replaceWith(/(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me|wa\.me|api\.whatsapp\.com|discord\.gg|discord\.com\/invite|signal\.me|join\.skype\.com)\/[^\s<>"']+/gi, "messenger_link");
  replaceWith(/\b(?:telegram|tg|whatsapp|wa|discord|signal|skype|instagram|ig|dm\s+me\s+(?:at|on))\s*[:\-@]?\s*@?[A-Za-z0-9_.]{3,32}\b/gi, "messenger_handle");
  replaceWith(/\bhttps?:\/\/[^\s<>"']+/gi, "external_url", (m) => !ALLOWED_HOST_PATTERNS.some((p) => p.test(m)));
  replaceWith(/\bwww\.[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\/[^\s<>"']*)?/gi, "external_url", (m) => !ALLOWED_HOST_PATTERNS.some((p) => p.test(m)));
  replaceWith(/(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{3,4}[\s.-]\d{3,4}(?:[\s.-]\d{2,4})?\b/g, "phone", (m) => {
    const digits = m.replace(/\D/g, "");
    return digits.length >= 7 && digits.length <= 15;
  });
  return {
    text: text2,
    redacted: count > 0,
    redactionCount: count,
    matchedTypes: Array.from(matched)
  };
}

// shared/piPeg.ts
function isPiPegLive(cfg) {
  return Boolean(cfg?.apiUrl && cfg?.apiKey);
}
function fnv1aHex(input) {
  let h2 = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h2 ^= input.charCodeAt(i);
    h2 = Math.imul(h2, 16777619);
  }
  return (h2 >>> 0).toString(16).padStart(8, "0");
}
async function createPiPegQuote(req, cfg) {
  const expiresAt = new Date(Date.now() + 15 * 6e4).toISOString();
  if (isPiPegLive(cfg)) {
    try {
      const baseUrl = String(cfg.apiUrl).replace(/\/$/, "");
      const res = await fetch(baseUrl + "/v1/quotes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + cfg.apiKey
        },
        body: JSON.stringify(req)
      });
      if (res.ok) {
        const data = await res.json();
        if (data.quoteId) {
          return {
            quoteId: data.quoteId,
            provider: "pipeg",
            mode: "live",
            orderId: req.orderId ?? null,
            subtotalUsd: req.subtotalUsd,
            lockedPiUsdRate: req.lockedPiUsdRate,
            subtotalPi: req.subtotalPi,
            feePi: req.feePi,
            totalPi: req.totalPi,
            expiresAt: data.expiresAt ?? expiresAt,
            signature: data.signature ?? "live_" + fnv1aHex(data.quoteId)
          };
        }
      }
    } catch {
    }
  }
  const seed = [req.orderId ?? "checkout", req.subtotalUsd, req.lockedPiUsdRate, req.totalPi].join("|");
  const digest = fnv1aHex(seed);
  const quoteId = "pipeg_" + digest + "_" + Date.now().toString(36);
  return {
    quoteId,
    provider: "pipeg",
    mode: "simulated",
    orderId: req.orderId ?? null,
    subtotalUsd: req.subtotalUsd,
    lockedPiUsdRate: req.lockedPiUsdRate,
    subtotalPi: req.subtotalPi,
    feePi: req.feePi,
    totalPi: req.totalPi,
    expiresAt,
    signature: "sim_sig_" + fnv1aHex(quoteId + ":" + req.totalPi)
  };
}
async function verifyPiPegSettlement(input, cfg) {
  const verifiedAt = (/* @__PURE__ */ new Date()).toISOString();
  if (isPiPegLive(cfg)) {
    try {
      const baseUrl = String(cfg.apiUrl).replace(/\/$/, "");
      const res = await fetch(baseUrl + "/v1/quotes/" + encodeURIComponent(input.quoteId) + "/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + cfg.apiKey
        },
        body: JSON.stringify({ txid: input.txid, totalPi: input.totalPi })
      });
      if (res.ok) {
        const data = await res.json();
        return {
          quoteId: input.quoteId,
          provider: "pipeg",
          mode: "live",
          verified: Boolean(data.verified),
          settledPi: input.totalPi,
          verifiedAt
        };
      }
    } catch {
    }
  }
  if (cfg?.allowSimulated === false) {
    return {
      quoteId: input.quoteId,
      provider: "pipeg",
      mode: "simulated",
      verified: false,
      unconfigured: true,
      settledPi: 0,
      verifiedAt
    };
  }
  const validFormat = input.quoteId.startsWith("pipeg_") && input.totalPi > 0;
  return {
    quoteId: input.quoteId,
    provider: "pipeg",
    mode: "simulated",
    verified: validFormat,
    settledPi: input.totalPi,
    verifiedAt
  };
}

// shared/marketplace.ts
function normalizeTierKey(tier) {
  if (tier === "basic") return "basic";
  if (tier === "standard") return "standard";
  return "pro";
}
function normalizeGigPackages(raw) {
  const fallback = {
    name: "Basic",
    description: "",
    price: 10,
    deliveryDays: 3,
    revisions: 2,
    features: []
  };
  const basic = { ...fallback, ...raw?.basic ?? {}, name: raw?.basic?.name || "Basic" };
  const standard = {
    ...fallback,
    ...raw?.standard ?? basic,
    name: raw?.standard?.name || "Standard"
  };
  const proSource = raw?.pro ?? raw?.premium ?? standard;
  const pro = {
    ...fallback,
    ...proSource,
    name: proSource?.name && proSource.name !== "Premium" ? proSource.name : "Pro"
  };
  return { basic, standard, pro, premium: pro };
}
function getPackageForTier(raw, tier) {
  const pkgs = normalizeGigPackages(raw);
  const key = normalizeTierKey(tier);
  return pkgs[key];
}
var MS_PER_DAY2 = 24 * 60 * 60 * 1e3;
function computeOnTimeScore(sellerOrders, historicalCompletedOrders = 0) {
  let onTime = 0;
  let delivered = 0;
  let measured = 0;
  for (const o of sellerOrders) {
    if (!o.deliveredAt || !o.fundedAt) continue;
    delivered++;
    const fundedMs = new Date(o.fundedAt).getTime();
    const deliveredMs = new Date(o.deliveredAt).getTime();
    const deadlineMs = fundedMs + Math.max(1, o.deliveryDays) * MS_PER_DAY2;
    if (Number.isNaN(fundedMs) || Number.isNaN(deliveredMs) || Number.isNaN(deadlineMs)) continue;
    measured++;
    if (deliveredMs <= deadlineMs) {
      onTime++;
    }
  }
  if (delivered === 0) {
    void historicalCompletedOrders;
    return {
      onTimeDeliveryScore: null,
      onTimeOrders: 0,
      totalDeliveredOrders: 0
    };
  }
  const score = measured > 0 ? Math.round(onTime / measured * 100) : null;
  return {
    onTimeDeliveryScore: score === null ? null : Math.max(0, Math.min(100, score)),
    onTimeOrders: onTime,
    totalDeliveredOrders: delivered
  };
}
function compareOnTimeScores(a, b) {
  const aKnown = typeof a === "number" && Number.isFinite(a);
  const bKnown = typeof b === "number" && Number.isFinite(b);
  if (aKnown && bKnown) return b - a;
  if (aKnown) return -1;
  if (bKnown) return 1;
  return 0;
}
function escapeHtmlAttr(val) {
  return val.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function injectGigMetaTags(html, gig, origin) {
  const safeTitle = escapeHtmlAttr(`${gig.title} \u2014 ${gig.pricePi} Pi on BazaarWork`);
  const safeDesc = escapeHtmlAttr(
    `Hire ${gig.sellerName} on BazaarWork (Pi Network): ${gig.description.slice(0, 150)}`
  );
  const safeImage = escapeHtmlAttr(gig.image);
  const safeUrl = escapeHtmlAttr(`${origin}/gig/${gig.id}`);
  const metaTags = [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="BazaarWork" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:image" content="${safeImage}" />`,
    `<meta property="og:url" content="${safeUrl}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<meta name="twitter:image" content="${safeImage}" />`
  ].join("\n    ");
  return html.replace("</head>", `    ${metaTags}
  </head>`);
}

// shared/pagination.ts
var MAX_PAGE_LIMIT = 100;
function invalid() {
  throw Object.assign(new Error("Invalid pagination parameters."), { status: 400 });
}
function parsePagination(query) {
  const read = (name, minimum) => {
    let raw;
    if (typeof query.getAll === "function") {
      const values = query.getAll(name);
      if (values.length === 0) return void 0;
      if (values.length !== 1) return invalid();
      raw = values[0];
    } else {
      const record = query;
      if (!Object.prototype.hasOwnProperty.call(record, name) || record[name] === void 0) return void 0;
      raw = record[name];
    }
    if (typeof raw !== "string" || !/^[0-9]+$/.test(raw)) return invalid();
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < minimum) return invalid();
    return value;
  };
  const requestedLimit = read("limit", 1);
  const offset = read("offset", 0);
  const page = read("page", 1);
  if (offset !== void 0 && page !== void 0) return invalid();
  if (requestedLimit === void 0 && offset === void 0 && page === void 0) return null;
  const limit = requestedLimit !== void 0 ? Math.min(requestedLimit, MAX_PAGE_LIMIT) : 20;
  return {
    offset: offset ?? (page !== void 0 ? (page - 1) * limit : 0),
    limit
  };
}

// shared/placement.ts
function placementRank(placement) {
  return placement === "homepage_spotlight" ? 2 : placement === "category_pin" ? 1 : 0;
}
function selectBoostsByGig(boosts) {
  const byGig = /* @__PURE__ */ new Map();
  for (const boost of boosts) {
    const previous = byGig.get(boost.gigId);
    if (!previous || boost.placement === "homepage_spotlight" && previous.placement !== "homepage_spotlight") {
      byGig.set(boost.gigId, boost);
    }
  }
  return byGig;
}
function applySponsoredPlacement(list, sort, placementOf, onTimeOf) {
  if (!sort) {
    return list.sort((a, b) => placementRank(placementOf(b)) - placementRank(placementOf(a)));
  }
  if (sort === "on_time") {
    return list.sort(
      (a, b) => compareOnTimeScores(onTimeOf(a), onTimeOf(b)) || placementRank(placementOf(b)) - placementRank(placementOf(a))
    );
  }
  return list;
}

// shared/boostTracking.ts
var BOOST_DEDUPE_MS = 30 * 60 * 1e3;
var warnedUnsaltedHash = false;
async function boostDedupeKey(ip, boostId, type, secret) {
  const salt = secret?.trim() ?? "";
  if (!salt && !warnedUnsaltedHash) {
    warnedUnsaltedHash = true;
    console.warn("[boost tracking] SESSION_SECRET is not set; IP addresses are hashed without a salt.");
  }
  const input = JSON.stringify(["bazaarwork-boost-tracking", salt, ip]);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  const hashedIp = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return hashedIp + "/" + encodeURIComponent(boostId) + "/" + type;
}
var MemoryBoostDedupe = class {
  constructor(maxEntries = 1e4) {
    this.maxEntries = maxEntries;
  }
  maxEntries;
  entries = /* @__PURE__ */ new Map();
  has(key) {
    const expires = this.entries.get(key);
    if (expires === void 0) return false;
    if (expires <= Date.now()) {
      this.entries.delete(key);
      return false;
    }
    return true;
  }
  set(key, expires = Date.now() + BOOST_DEDUPE_MS) {
    this.entries.delete(key);
    if (this.entries.size >= this.maxEntries) {
      const now = Date.now();
      for (const [k, value] of this.entries) {
        if (value <= now) this.entries.delete(k);
      }
      while (this.entries.size >= this.maxEntries) {
        const oldest = this.entries.keys().next().value;
        if (oldest === void 0) break;
        this.entries.delete(oldest);
      }
    }
    this.entries.set(key, expires);
    return expires;
  }
  delete(key) {
    this.entries.delete(key);
  }
};
async function countOnceInMemory(store, key, increment) {
  if (store.has(key)) return "duplicate";
  store.set(key);
  try {
    if (await increment()) return "counted";
  } catch (err) {
    store.delete(key);
    throw err;
  }
  store.delete(key);
  return "missing";
}
var workerMemory = new MemoryBoostDedupe();

// shared/headRoutes.ts
var PUBLIC_HEAD_ROUTES = /* @__PURE__ */ new Set([
  "/api/health",
  "/api/categories",
  "/api/gigs",
  "/api/features",
  "/api/rates/pi-usd",
  "/api/pegpay/price",
  "/validation-key.txt"
]);
var PUBLIC_HEAD_PATTERNS = [
  /^\/api\/gigs\/([^/]+)$/,
  /^\/api\/(?:users|sellers)\/([^/]+)$/
];
function isPublicHeadAllowed(path3) {
  return PUBLIC_HEAD_ROUTES.has(path3) || PUBLIC_HEAD_PATTERNS.some((pattern) => pattern.test(path3));
}

// server/headGuard.ts
var headGuard = (req, res, next) => {
  if (req.method === "HEAD") {
    const path3 = new URL(req.originalUrl, "http://localhost").pathname;
    const lower = path3.toLowerCase();
    if ((lower === "/api" || lower.startsWith("/api/")) && !isPublicHeadAllowed(path3)) {
      res.status(405).set("Allow", "GET").end();
      return;
    }
  }
  next();
};

// shared/inquiryAttachments.ts
var INQUIRY_ATTACHMENT_DATA_TYPES = /* @__PURE__ */ new Set([
  "text/plain",
  "text/markdown",
  "text/x-markdown",
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/json",
  "text/csv",
  "application/csv"
]);
var INQUIRY_ATTACHMENT_EXTENSIONS = /* @__PURE__ */ new Set(["txt", "md", "pdf", "png", "jpg", "jpeg", "webp", "json", "csv"]);
var INQUIRY_ATTACHMENT_REJECTED = "Attachments must be an https link or a supported file (image, PDF, text, CSV, or JSON).";
function inquiryAttachmentUrlAllowed(url, mimeType, name) {
  if (/^https:\/\//i.test(url)) {
    try {
      const parsed = new URL(url);
      return parsed.protocol === "https:" && !parsed.username && !parsed.password;
    } catch {
      return false;
    }
  }
  const match = /^data:([^;,]*)((?:;[^;,=]+(?:=[^;,]*)?)*)(;base64)?,/i.exec(url);
  if (!match) return false;
  const dataType = match[1].trim().toLowerCase();
  if (INQUIRY_ATTACHMENT_DATA_TYPES.has(dataType)) return true;
  if (dataType === "" || dataType === "application/octet-stream") {
    const ext = name.toLowerCase().split(".").pop() || "";
    const declared = mimeType.toLowerCase().split(";")[0].trim();
    return INQUIRY_ATTACHMENT_EXTENSIONS.has(ext) && (declared === "" || declared === "application/octet-stream" || INQUIRY_ATTACHMENT_DATA_TYPES.has(declared));
  }
  return false;
}
function checkInquiryAttachments(raw) {
  if (raw == null) return { ok: true, attachments: [] };
  if (!Array.isArray(raw)) return { ok: false, error: "Invalid attachment." };
  if (raw.length > 3) return { ok: false, error: "You can attach up to 3 files." };
  const out = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return { ok: false, error: "Invalid attachment." };
    const a = item;
    const name = typeof a.name === "string" ? a.name : "";
    const mimeType = typeof a.mimeType === "string" ? a.mimeType : "";
    const size = typeof a.size === "number" ? a.size : NaN;
    const url = typeof a.url === "string" ? a.url : "";
    if (!name || name.length > 160 || !mimeType || mimeType.length > 100) return { ok: false, error: "Invalid attachment." };
    if (!Number.isInteger(size) || size < 0 || size > 5 * 1024 * 1024) return { ok: false, error: "Attachment is too large." };
    if (!url || url.length > 2e5) return { ok: false, error: "Invalid attachment." };
    if (!inquiryAttachmentUrlAllowed(url, mimeType, name)) {
      return { ok: false, error: INQUIRY_ATTACHMENT_REJECTED };
    }
    out.push({ name, mimeType, size, url });
  }
  return { ok: true, attachments: out };
}
function safeStoredInquiryAttachments(raw) {
  let parsed = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const out = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const a = item;
    const name = typeof a.name === "string" ? a.name : "";
    const mimeType = typeof a.mimeType === "string" ? a.mimeType : "";
    const size = typeof a.size === "number" && Number.isFinite(a.size) ? a.size : 0;
    const url = typeof a.url === "string" ? a.url : "";
    if (!name || !url || url.length > 2e5) continue;
    if (!inquiryAttachmentUrlAllowed(url, mimeType, name)) continue;
    out.push({ name, mimeType, size, url });
  }
  return out;
}

// shared/csrf.ts
var CSRF_FORBIDDEN_MESSAGE = "Forbidden.";
var EXACT_ORIGINS = /* @__PURE__ */ new Set([
  "https://bazaarwork-app.pages.dev",
  "https://bazaarwork.devwrightlabs.workers.dev"
]);
function isAllowedCookieOrigin(origin, dev) {
  if (!origin) return false;
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.origin !== origin || url.username || url.password) return false;
  if (EXACT_ORIGINS.has(origin)) return true;
  if (url.protocol === "https:" && (url.hostname.endsWith(".pinet.com") || url.hostname.endsWith(".minepi.com"))) return true;
  return dev && url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]");
}
function isPiSignInPath(path3) {
  return path3 === "/api/auth/pi" || path3 === "/api/auth/login";
}
function cookieMutationAllowed(input) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(input.method.toUpperCase())) return true;
  if (isPiSignInPath(input.path)) return true;
  return isAllowedCookieOrigin(input.origin, input.dev) && Boolean(input.requestedWith?.trim());
}

// server/routes.ts
init_schema();

// shared/reputation.ts
function addRating(map, key, rating) {
  const cur = map.get(key) ?? { rating: 0, count: 0 };
  map.set(key, { rating: cur.rating + rating, count: cur.count + 1 });
}
function finalize(map) {
  for (const [k, v] of map) {
    map.set(k, { rating: v.count ? Math.round(v.rating / v.count * 10) / 10 : 0, count: v.count });
  }
}
function buildReputationIndex(reviewRows, completedOrders) {
  const idx = {
    gigReviews: /* @__PURE__ */ new Map(),
    sellerReviews: /* @__PURE__ */ new Map(),
    clientReviews: /* @__PURE__ */ new Map(),
    sellerCompleted: /* @__PURE__ */ new Map()
  };
  for (const r of reviewRows) {
    if (r.role === "freelancer") {
      if (r.gigId) addRating(idx.gigReviews, r.gigId, r.rating);
      addRating(idx.sellerReviews, r.targetId, r.rating);
    } else if (r.role === "client") {
      addRating(idx.clientReviews, r.targetId, r.rating);
    }
  }
  finalize(idx.gigReviews);
  finalize(idx.sellerReviews);
  finalize(idx.clientReviews);
  for (const o of completedOrders) {
    idx.sellerCompleted.set(o.sellerId, (idx.sellerCompleted.get(o.sellerId) ?? 0) + 1);
  }
  return idx;
}
function honestGigStats(idx, gigId) {
  const agg = idx.gigReviews.get(gigId);
  return { rating: agg?.rating ?? 0, reviewCount: agg?.count ?? 0 };
}
function honestUserStats(idx, userId) {
  const s = idx.sellerReviews.get(userId);
  const c = idx.clientReviews.get(userId);
  return {
    sellerRating: s?.rating ?? 0,
    sellerReviewCount: s?.count ?? 0,
    clientRating: c?.rating ?? 0,
    clientReviewCount: c?.count ?? 0,
    completedOrders: idx.sellerCompleted.get(userId) ?? 0
  };
}
function honestSellerLevel(level, stats) {
  if (stats.sellerReviewCount === 0 && stats.completedOrders === 0) return "New";
  return level;
}

// server/routes.ts
var CATEGORIES = [
  { id: "1", name: "Development", icon: "\u{1F4BB}", slug: "development" },
  { id: "2", name: "Design", icon: "\u{1F3A8}", slug: "design" },
  { id: "3", name: "Writing", icon: "\u270D\uFE0F", slug: "writing" },
  { id: "4", name: "Marketing", icon: "\u{1F4E3}", slug: "marketing" },
  { id: "5", name: "Video", icon: "\u{1F3AC}", slug: "video" },
  { id: "6", name: "Music", icon: "\u{1F3B5}", slug: "music" },
  { id: "7", name: "Translation", icon: "\u{1F310}", slug: "translation" },
  { id: "8", name: "Business", icon: "\u{1F4CA}", slug: "business" }
];
function h(fn) {
  return (req, res, next) => fn(req, res).catch(next);
}
function publicUser(u, onTime, rep) {
  const stats = onTime ?? computeOnTimeScore([], 0);
  const honest = rep ? honestUserStats(rep, u.id) : null;
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatar: u.avatar,
    bio: u.bio,
    country: u.country,
    isFreelancer: u.isFreelancer,
    freelancerStatus: u.freelancerStatus,
    shopName: u.shopName,
    foundingFreelancer: Boolean(u.foundingFreelancer),
    skills: u.skills,
    verifiedSkills: u.verifiedSkills ?? [],
    portfolio: u.portfolio ?? [],
    level: honest ? honestSellerLevel(u.level, honest) : u.level,
    responseTime: u.responseTime,
    sellerRating: honest ? honest.sellerRating : u.sellerRating,
    sellerReviewCount: honest ? honest.sellerReviewCount : u.sellerReviewCount,
    clientRating: honest ? honest.clientRating : u.clientRating,
    clientReviewCount: honest ? honest.clientReviewCount : u.clientReviewCount,
    completedOrders: honest ? honest.completedOrders : u.completedOrders,
    onTimeDeliveryScore: stats.onTimeDeliveryScore ?? null,
    onTimeOrders: stats.onTimeOrders,
    totalDeliveredOrders: stats.totalDeliveredOrders
  };
}
async function loadReputation() {
  const { reviewRows, completed } = await storage.reputationRows();
  return buildReputationIndex(reviewRows, completed);
}
function createApiRouter() {
  const router = Router();
  router.use(headGuard);
  router.use((req, res, next) => {
    if (req.method !== "PATCH") return next();
    const raw = String(req.originalUrl || req.url || "").split("?")[0];
    const match = raw.match(/\/admin\/features\/([^/]+)$/);
    if (!match) return next();
    try {
      decodeURIComponent(match[1]);
    } catch {
      return res.status(400).json({ error: "INVALID_FLAG_KEY", message: "Flag key is not valid URL encoding." });
    }
    next();
  });
  router.use(attachUser);
  router.use((req, res, next) => {
    if (req.sessionAuthSource !== "cookie" || !req.currentUser) return next();
    const allowed = cookieMutationAllowed({
      method: req.method,
      path: req.originalUrl.split("?")[0],
      origin: req.headers.origin,
      requestedWith: req.get("X-Requested-With"),
      dev: process.env.NODE_ENV !== "production"
    });
    if (!allowed) return res.status(403).json({ error: CSRF_FORBIDDEN_MESSAGE });
    next();
  });
  const handlePiAuth = h(async (req, res) => {
    const rawBody = req.body;
    const accessToken = typeof rawBody?.accessToken === "string" ? rawBody.accessToken : typeof rawBody?.payload?.accessToken === "string" ? rawBody.payload.accessToken : "";
    if (!accessToken.trim()) {
      return res.status(401).json({ error: "Pi sign-in requires a valid Pi accessToken." });
    }
    try {
      const identity = await exchangePiAccessToken(accessToken);
      let user = await storage.getUserByPiUid(identity.piUid);
      if (!user) {
        user = await storage.createUserFromPi(identity.piUid, identity.username);
      } else if (user.username !== identity.username) {
        user = await storage.updateUser(user.id, { username: identity.username });
      }
      await new Promise((resolve, reject) => {
        req.session.regenerate((err) => err ? reject(err) : resolve());
      });
      req.session.userId = user.id;
      const sessionToken = await signSessionToken(user.id);
      const secret = sessionKeys()[0]?.secret;
      if (secret) req.session.sessionVersion = await cookieSessionVersion(secret, req.session.id);
      const issued = await verifySessionToken2(sessionToken);
      return res.json({ user, sessionToken, piMode: "live", ...issued ? { sessionVersion: issued.sessionVersion } : {} });
    } catch (err) {
      if (err instanceof PiAuthError) {
        const message = publicClientMessage(err, "Pi authentication failed.");
        return res.status(err.status).json({ error: message });
      }
      console.error("[login error]", err);
      return res.status(500).json({ error: UNEXPECTED_SERVER_ERROR });
    }
  });
  router.get("/pegpay/price", async (req, res) => {
    try {
      const refresh = String(req.query.refresh || "") === "1";
      const price = await getPegPayPrice(process.env, refresh);
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).json(price);
    } catch {
      return res.status(200).json({
        piUsdRate: 0.0526,
        rateUsdPerPi: 0.0526,
        fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
        cacheTtlMs: 9e5,
        source: "fallback",
        degraded: true,
        attribution: "Powered by PegPay"
      });
    }
  });
  router.post("/pegpay/quote", async (req, res) => {
    try {
      const refresh = String(req.query.refresh || "") === "1";
      const quote = await quotePegPayUsd(process.env, req.body || {}, refresh);
      res.setHeader("Cache-Control", "no-store");
      if ("error" in quote) return res.status(400).json(quote);
      return res.status(200).json(quote);
    } catch {
      return res.status(200).json({
        piUsdRate: 0.0526,
        rateUsdPerPi: 0.0526,
        piAmount: null,
        fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
        cacheTtlMs: 9e5,
        source: "fallback",
        degraded: true,
        attribution: "Powered by PegPay"
      });
    }
  });
  router.post("/auth/pi", handlePiAuth);
  router.post("/auth/login", handlePiAuth);
  router.get(
    "/auth/me",
    h(async (req, res) => {
      if (!req.currentUser) return res.json({ user: null, piMode: "live" });
      res.setHeader("Cache-Control", "no-store");
      const sessionVersion2 = req.sessionAuth?.sessionVersion ?? req.session.sessionVersion;
      const rep = await loadReputation();
      const honest = honestUserStats(rep, req.currentUser.id);
      res.json({
        user: { ...req.currentUser, ...honest, level: honestSellerLevel(req.currentUser.level, honest) },
        piMode: "live",
        ...sessionVersion2 ? { sessionVersion: sessionVersion2 } : {},
        ...req.reissuedSessionToken ? { sessionToken: req.reissuedSessionToken } : {}
      });
    })
  );
  router.post(
    "/auth/logout",
    h(async (req, res) => {
      await new Promise((resolve) => req.session.destroy(() => resolve()));
      res.json({ ok: true });
    })
  );
  const portfolioItemSchema = z2.object({
    id: z2.string().optional(),
    title: z2.string().min(1).max(120),
    description: z2.string().max(600).optional(),
    category: z2.string().max(60).optional(),
    imageUrl: z2.string().max(1e3).optional(),
    linkUrl: z2.string().max(1e3).optional(),
    url: z2.string().max(1e3).optional()
  });
  const profilePatch = z2.object({
    displayName: z2.string().min(2).max(60).optional(),
    bio: z2.string().max(1e3).optional(),
    country: z2.string().max(60).optional(),
    avatar: z2.string().url().optional(),
    shopName: z2.string().min(2).max(60).optional(),
    skills: z2.array(z2.string().min(1).max(40)).max(20).optional(),
    verifiedSkills: z2.array(z2.string().min(1).max(40)).max(15).optional(),
    portfolio: z2.array(portfolioItemSchema).max(12).optional(),
    isClient: z2.boolean().optional()
  });
  const handleProfileUpdate = h(async (req, res) => {
    const patch = profilePatch.parse(req.body);
    const user = await storage.updateUser(req.currentUser.id, patch);
    res.json({ user });
  });
  router.patch("/me", requireAuth, handleProfileUpdate);
  router.put("/me/profile", requireAuth, handleProfileUpdate);
  router.post(
    "/freelancer/apply",
    requireAuth,
    h(async (req, res) => {
      const data = applicationSchema.parse(req.body);
      await storage.createApplication({ ...data, userId: req.currentUser.id, status: "pending" });
      const user = await storage.updateUser(req.currentUser.id, {
        shopName: data.shopName,
        bio: data.bio,
        skills: data.skills,
        portfolio: data.portfolio,
        freelancerStatus: "pending"
      });
      res.json({ user });
    })
  );
  router.post(
    "/freelancer/vet",
    requireAuth,
    h(async (req, res) => {
      const app = await storage.getLatestApplication(req.currentUser.id);
      if (!app) return res.status(400).json({ error: "Submit a freelancer application first." });
      const passes = app.bio.length >= 20 && app.skills.length >= 1 && app.shopName.length >= 2;
      const status = passes ? "approved" : "rejected";
      const user = await storage.updateUser(req.currentUser.id, {
        freelancerStatus: status,
        isFreelancer: passes,
        level: passes ? "Rising" : req.currentUser.level
      });
      res.json({ user, vetting: { status } });
    })
  );
  router.get(
    "/categories",
    h(async (_req, res) => {
      const all = await storage.listGigs({});
      const counts = /* @__PURE__ */ new Map();
      for (const g of all) counts.set(g.category, (counts.get(g.category) ?? 0) + 1);
      res.json(CATEGORIES.map((c) => ({ ...c, gigCount: counts.get(c.slug) ?? 0 })));
    })
  );
  router.get(
    "/gigs",
    h(async (req, res) => {
      const pagination = parsePagination(req.query);
      const params = gigsQuerySchema.parse({
        category: req.query.category,
        q: req.query.q,
        minBudget: req.query.minBudget,
        maxBudget: req.query.maxBudget,
        sort: req.query.sort
      });
      const [gigs2, activeBoosts] = await Promise.all([
        storage.listGigs(params),
        storage.listActiveGigBoosts()
      ]);
      const boostByGig = selectBoostsByGig(activeBoosts);
      const sellerOnTimeMap = /* @__PURE__ */ new Map();
      const rep = await loadReputation();
      const uniqueSellers = new Map(gigs2.map((g) => [g.seller.id, g.seller]));
      await Promise.all(
        Array.from(uniqueSellers.values()).map(async (s) => {
          const ord = await storage.listSellerDeliveredOrders(s.id);
          sellerOnTimeMap.set(s.id, computeOnTimeScore(ord, 0));
        })
      );
      const mapped = gigs2.map((g) => {
        const boost = boostByGig.get(g.id);
        return {
          ...g,
          ...honestGigStats(rep, g.id),
          packages: normalizeGigPackages(g.packages),
          seller: publicUser(g.seller, sellerOnTimeMap.get(g.seller.id), rep),
          isSponsored: Boolean(boost),
          sponsoredPlacement: boost?.placement ?? null
        };
      });
      applySponsoredPlacement(mapped, params.sort, (g) => g.sponsoredPlacement, (g) => g.seller.onTimeDeliveryScore);
      if (pagination) {
        res.json(mapped.slice(pagination.offset, pagination.offset + pagination.limit));
        return;
      }
      res.json(mapped);
    })
  );
  router.get(
    "/gigs/:id",
    h(async (req, res) => {
      const rep = await loadReputation();
      const gig = await storage.getGig(String(req.params.id));
      if (!gig) return res.status(404).json({ error: "Gig not found." });
      const reviews2 = await storage.listReviewsForGig(gig.id);
      const sellerOrders = await storage.listSellerDeliveredOrders(gig.seller.id);
      const onTime = computeOnTimeScore(sellerOrders, 0);
      res.json({
        ...gig,
        ...honestGigStats(rep, gig.id),
        packages: normalizeGigPackages(gig.packages),
        seller: publicUser(gig.seller, onTime, rep),
        reviews: reviews2
      });
    })
  );
  router.post(
    "/gigs",
    requireApprovedFreelancer,
    h(async (req, res) => {
      const data = insertGigSchema.parse(req.body);
      const normalizedPkgs = normalizeGigPackages(data.packages);
      const gig = await storage.createGig(req.currentUser.id, {
        title: data.title,
        description: data.description,
        category: data.category,
        image: data.image,
        tags: data.tags ?? [],
        pricingMode: data.pricingMode ?? "pi_fixed",
        packages: normalizedPkgs,
        deliveryDays: data.deliveryDays ?? normalizedPkgs.basic.deliveryDays
      });
      res.status(201).json({ gig: { ...gig, packages: normalizedPkgs } });
    })
  );
  router.get(
    "/me/gigs",
    requireAuth,
    h(async (req, res) => {
      const rep = await loadReputation();
      const gigs2 = await storage.listGigs({ sellerId: req.currentUser.id, activeOnly: false });
      res.json(gigs2.map((g) => ({ ...g, ...honestGigStats(rep, g.id), packages: normalizeGigPackages(g.packages), seller: publicUser(g.seller, void 0, rep) })));
    })
  );
  router.get(
    "/me/saved",
    requireAuth,
    h(async (req, res) => {
      const rep = await loadReputation();
      const gigs2 = await storage.listSavedGigs(req.currentUser.id);
      res.json(gigs2.map((g) => ({ ...g, ...honestGigStats(rep, g.id), seller: publicUser(g.seller, void 0, rep) })));
    })
  );
  router.get(
    "/me/saved/ids",
    requireAuth,
    h(async (req, res) => {
      const ids = await storage.listSavedGigIds(req.currentUser.id);
      res.json(ids);
    })
  );
  router.post(
    "/me/saved/:gigId",
    requireAuth,
    h(async (req, res) => {
      const gigId = String(req.params.gigId);
      const gig = await storage.getGig(gigId);
      if (!gig) return res.status(404).json({ error: "Gig not found." });
      await storage.saveGig(req.currentUser.id, gigId);
      res.status(201).json({ saved: true, gigId });
    })
  );
  router.delete(
    "/me/saved/:gigId",
    requireAuth,
    h(async (req, res) => {
      const gigId = String(req.params.gigId);
      await storage.unsaveGig(req.currentUser.id, gigId);
      res.json({ saved: false, gigId });
    })
  );
  const handlePublicProfile = h(async (req, res) => {
    try {
      const user = await storage.getUser(String(req.params.id));
      if (!user) return res.status(404).json({ error: "User not found." });
      const rep = await loadReputation();
      const [userGigs, reviews2, sellerOrders] = await Promise.all([
        storage.listGigs({ sellerId: user.id }),
        storage.listReviewsForUser(user.id),
        storage.listSellerDeliveredOrders(user.id)
      ]);
      const onTime = computeOnTimeScore(sellerOrders, 0);
      res.json({
        user: publicUser(user, onTime, rep),
        gigs: userGigs.map((g) => ({
          ...g,
          ...honestGigStats(rep, g.id),
          packages: normalizeGigPackages(g.packages),
          seller: publicUser(g.seller, onTime, rep)
        })),
        reviews: reviews2
      });
    } catch (err) {
      console.error("[seller profile error]", err);
      if (res.headersSent) throw err;
      return res.status(503).set({ "Retry-After": "30", "Cache-Control": "no-store" }).json({ error: SERVICE_UNAVAILABLE });
    }
  });
  router.get("/users/:id", handlePublicProfile);
  router.get("/sellers/:id", handlePublicProfile);
  router.get(
    "/orders",
    requireAuth,
    h(async (req, res) => {
      const [asBuyer, asSeller] = await Promise.all([
        storage.listOrdersForBuyer(req.currentUser.id),
        storage.listOrdersForSeller(req.currentUser.id)
      ]);
      res.json({ asBuyer, asSeller });
    })
  );
  router.get(
    "/orders/:id",
    requireAuth,
    h(async (req, res) => {
      const order = await storage.getOrder(String(req.params.id));
      if (!order) return res.status(404).json({ error: "Order not found." });
      if (order.buyerId !== req.currentUser.id && order.sellerId !== req.currentUser.id) {
        return res.status(403).json({ error: "You do not have access to this order." });
      }
      const milestones = await storage.listMilestones(order.id);
      res.json({ order: { ...order, milestones, buyerProtection: getBuyerProtectionStatus(order) } });
    })
  );
  router.post(
    "/orders",
    requireAuth,
    h(async (req, res) => {
      const data = createOrderSchema.parse(req.body);
      const gig = await storage.getGig(data.gigId);
      if (!gig) return res.status(404).json({ error: "Gig not found." });
      if (gig.sellerId === req.currentUser.id) {
        return res.status(400).json({ error: "You cannot order your own gig." });
      }
      const tierKey = normalizeTierKey(data.packageTier);
      const pkg = getPackageForTier(gig.packages, tierKey);
      let subtotalPi = pkg.price;
      let subtotalUsd = null;
      let lockedPiUsdRate = null;
      let rateLockedAt = null;
      let rateLockExpiresAt = null;
      if (gig.pricingMode === "usd_pegged" && typeof pkg.priceUsd === "number" && pkg.priceUsd > 0) {
        const quote = await getPiUsdRate({
          fallbackRate: process.env.PI_USD_RATE,
          disableLiveFetch: process.env.NODE_ENV === "test"
        });
        lockedPiUsdRate = quote.piUsdRate;
        subtotalUsd = pkg.priceUsd;
        subtotalPi = usdToLockedPi(pkg.priceUsd, lockedPiUsdRate);
        rateLockedAt = /* @__PURE__ */ new Date();
        rateLockExpiresAt = new Date(rateLockedAt.getTime() + RATE_LOCK_WINDOW_MS);
      }
      if (data.milestones && data.milestones.length > 0) {
        const sum = data.milestones.reduce((acc, m) => acc + m.amountPi, 0);
        if (Math.abs(sum - subtotalPi) > 0.01) {
          return res.status(400).json({ error: `Milestone amounts (${sum} Pi) must sum to the package price (${subtotalPi} Pi).` });
        }
      }
      const feeBps = getConfiguredFeeBps(process.env.PLATFORM_FEE_BPS);
      const feeMinPi = getConfiguredFeeMinPi(process.env.PLATFORM_FEE_MIN_PI);
      const fee = calculateBuyerFee(subtotalPi, feeBps, feeMinPi);
      const maxRevisions = pkg.revisions > 0 ? Math.min(pkg.revisions, 99) : 2;
      const order = await storage.createOrder({
        gigId: gig.id,
        buyerId: req.currentUser.id,
        sellerId: gig.sellerId,
        packageTier: tierKey,
        title: gig.title,
        amountPi: fee.subtotalPi,
        subtotalPi: fee.subtotalPi,
        feeBps: fee.feeBps,
        platformFeePi: fee.feePi,
        totalPi: fee.totalPi,
        subtotalUsd,
        lockedPiUsdRate,
        rateLockedAt,
        rateLockExpiresAt,
        deliveryDays: pkg.deliveryDays,
        requirements: data.requirements,
        maxRevisions,
        status: "created"
      });
      await storage.createEscrow({
        orderId: order.id,
        provider: PI_MODE,
        amountPi: fee.totalPi,
        status: "awaiting_funding"
      });
      await storage.createLedgerEntry({
        orderId: order.id,
        buyerId: req.currentUser.id,
        freelancerId: gig.sellerId,
        revenueSource: "buyer_service_fee",
        subtotalMicroPi: fee.subtotalMicroPi,
        feeBps: fee.feeBps,
        feeMicroPi: fee.feeMicroPi,
        totalMicroPi: fee.totalMicroPi,
        subtotalPi: fee.subtotalPi,
        feePi: fee.feePi,
        totalPi: fee.totalPi,
        status: "pending",
        metadata: { gigId: gig.id, packageTier: tierKey, pricingMode: gig.pricingMode, subtotalUsd, lockedPiUsdRate }
      });
      const createdMilestones = data.milestones && data.milestones.length > 0 ? await storage.createMilestones(
        data.milestones.map((m, idx) => ({
          orderId: order.id,
          position: idx + 1,
          title: m.title,
          description: m.description,
          amountPi: m.amountPi,
          dueDays: m.dueDays,
          status: "pending"
        }))
      ) : [];
      res.status(201).json({ order: { ...order, milestones: createdMilestones }, piMode: PI_MODE });
    })
  );
  async function loadOrderForParty(req, res, party) {
    const order = await storage.getOrder(String(req.params.id));
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return null;
    }
    const uid = req.currentUser.id;
    const isBuyer = order.buyerId === uid;
    const isSeller = order.sellerId === uid;
    if (party === "buyer" && !isBuyer) {
      res.status(403).json({ error: "Only the buyer can do that." });
      return null;
    }
    if (party === "seller" && !isSeller) {
      res.status(403).json({ error: "Only the seller can do that." });
      return null;
    }
    if (party === "any" && !isBuyer && !isSeller) {
      res.status(403).json({ error: "You do not have access to this order." });
      return null;
    }
    return order;
  }
  router.post(
    "/orders/:id/approve-payment",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "buyer");
      if (!order) return;
      const paymentId = String(req.body?.paymentId ?? "");
      await piPayments.approve(paymentId);
      await storage.updateEscrow(order.id, { providerPaymentId: paymentId });
      res.json({ ok: true });
    })
  );
  router.post(
    "/orders/:id/fund",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "buyer");
      if (!order) return;
      if (order.status !== "created") return res.status(400).json({ error: "Order is already funded." });
      if (PI_MODE === "live") {
        const paymentId = String(req.body?.paymentId ?? "");
        const txid = String(req.body?.txid ?? "");
        if (!paymentId || !txid) return res.status(400).json({ error: "Live funding requires paymentId and txid." });
        await piPayments.complete(paymentId, txid);
        await storage.updateEscrow(order.id, { providerPaymentId: paymentId });
      }
      await storage.updateEscrow(order.id, { status: "held", fundedAt: /* @__PURE__ */ new Date() });
      await storage.fundAllPendingMilestones(order.id);
      await storage.updateLedgerStatusByOrder(order.id, "collected");
      const updated = await storage.updateOrder(order.id, { status: "in_progress", fundedAt: /* @__PURE__ */ new Date() });
      const milestones = await storage.listMilestones(order.id);
      res.json({ order: { ...updated, milestones } });
    })
  );
  router.post(
    "/orders/:id/deliver",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "seller");
      if (!order) return;
      if (!["funded", "in_progress", "revision_requested"].includes(order.status)) {
        return res.status(400).json({ error: "Order must be funded and in progress to deliver." });
      }
      const note = z2.string().max(2e3).default("").parse(req.body?.deliveryNote ?? "");
      const updated = await storage.updateOrder(order.id, {
        status: "delivered",
        deliveryNote: note,
        deliveredAt: /* @__PURE__ */ new Date()
      });
      res.json({ order: updated });
    })
  );
  router.post(
    "/orders/:id/complete",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "buyer");
      if (!order) return;
      if (order.status !== "delivered") {
        return res.status(400).json({ error: "Order must be delivered before you can release payment." });
      }
      const seller = await storage.getUser(order.sellerId);
      await piPayments.payout({
        uid: seller.piUid,
        amountPi: order.amountPi,
        memo: `BazaarWork escrow release for ${order.title}`,
        metadata: { orderId: order.id }
      });
      await storage.updateEscrow(order.id, { status: "released", releasedAt: /* @__PURE__ */ new Date() });
      await storage.unlockOrderDeliverables(order.id);
      await storage.updateLedgerStatusByOrder(order.id, "collected");
      const updated = await storage.updateOrder(order.id, { status: "completed", completedAt: /* @__PURE__ */ new Date() });
      await storage.updateUser(order.sellerId, { completedOrders: (seller.completedOrders ?? 0) + 1 });
      res.json({ order: updated });
    })
  );
  router.post(
    "/orders/:id/cancel",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "buyer");
      if (!order) return;
      if (order.status !== "created") {
        return res.status(400).json({ error: "Only unfunded orders can be cancelled." });
      }
      const updated = await storage.updateOrder(order.id, { status: "cancelled" });
      res.json({ order: updated });
    })
  );
  router.post(
    "/orders/:id/dispute",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "any");
      if (!order) return;
      if (!["funded", "in_progress", "delivered", "revision_requested"].includes(order.status)) {
        return res.status(400).json({ error: "Only active orders can be disputed." });
      }
      const reason = z2.string().min(4).max(1e3).parse(req.body?.reason ?? "");
      const updated = await storage.updateOrder(order.id, { status: "disputed", disputeReason: reason, disputedAt: /* @__PURE__ */ new Date() });
      await storage.createDisputeEvent({
        orderId: order.id,
        actorId: req.currentUser.id,
        actorRole: order.buyerId === req.currentUser.id ? "buyer" : "seller",
        eventType: "dispute_opened",
        summary: reason
      });
      res.json({ order: updated });
    })
  );
  router.post(
    "/orders/:id/refund",
    requireAuth,
    // Refunds support both seller voluntary refunds AND Buyer-Protection refunds:
    // - Sellers may voluntarily refund funded/in_progress/delivered/disputed orders.
    // - Buyers may claim a direct 100% Buyer-Protection escrow refund when:
    //   (1) the order is funded/in_progress and past its delivery deadline (overdue non-delivery), or
    //   (2) the order is in 'disputed' status (so buyers are never trapped by an unresponsive seller).
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "any");
      if (!order) return;
      if (!["funded", "in_progress", "delivered", "revision_requested", "disputed"].includes(order.status)) {
        return res.status(400).json({ error: "This order cannot be refunded." });
      }
      const isSeller = order.sellerId === req.currentUser.id;
      const protection = getBuyerProtectionStatus(order);
      if (!isSeller && !protection.eligibleForBuyerRefund) {
        return res.status(400).json({
          error: protection.inReviewWindow ? protection.summary : order.status === "delivered" ? "Open a dispute first to initiate the 48-hour seller-response and review window." : "Buyer-Protection refund is available once the delivery deadline passes or after opening a dispute.",
          reviewWindowEndsAt: protection.reviewWindowEndsAt
        });
      }
      const refundInitiator = isSeller ? "seller" : "buyer_protection";
      const reasonText = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 1e3) : "";
      const buyer = await storage.getUser(order.buyerId);
      await piPayments.refund({
        uid: buyer.piUid,
        amountPi: order.amountPi,
        memo: `BazaarWork ${isSeller ? "escrow" : "buyer-protection"} refund for ${order.title}`,
        metadata: { orderId: order.id, initiator: refundInitiator }
      });
      await storage.updateEscrow(order.id, { status: "refunded", refundedAt: /* @__PURE__ */ new Date() });
      await storage.updateLedgerStatusByOrder(order.id, "refunded");
      const updated = await storage.updateOrder(order.id, {
        status: "refunded",
        ...reasonText && !order.disputeReason ? { disputeReason: reasonText } : {}
      });
      res.json({ order: updated, refundInitiator });
    })
  );
  router.post(
    "/orders/:id/review",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "any");
      if (!order) return;
      if (order.status !== "completed") {
        return res.status(400).json({ error: "You can only review completed orders." });
      }
      const data = reviewSchema.parse({ ...req.body, orderId: order.id });
      const existing = await storage.getReviewForOrderByAuthor(order.id, req.currentUser.id);
      if (existing) return res.status(409).json({ error: "You already reviewed this order." });
      const isBuyer = order.buyerId === req.currentUser.id;
      const role = isBuyer ? "freelancer" : "client";
      const targetId = isBuyer ? order.sellerId : order.buyerId;
      const review = await storage.createReview({
        orderId: order.id,
        gigId: isBuyer ? order.gigId : null,
        authorId: req.currentUser.id,
        targetId,
        role,
        reviewerRole: isBuyer ? "buyer" : "seller",
        rating: data.rating,
        comment: data.comment
      });
      await storage.recomputeUserRating(targetId, role);
      if (isBuyer) await storage.recomputeGigRating(order.gigId);
      res.status(201).json({ review });
    })
  );
  router.get(
    "/orders/:id/milestones",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "any");
      if (!order) return;
      const milestones = await storage.listMilestones(order.id);
      res.json({ milestones });
    })
  );
  router.post(
    "/orders/:id/milestones/:milestoneId/submit",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "seller");
      if (!order) return;
      if (!["funded", "in_progress", "revision_requested"].includes(order.status)) {
        return res.status(400).json({ error: "Order must be funded and in progress to submit a milestone." });
      }
      const ms = await storage.getMilestone(String(req.params.milestoneId));
      if (!ms || ms.orderId !== order.id) return res.status(404).json({ error: "Milestone not found." });
      if (!["funded", "submitted"].includes(ms.status)) {
        return res.status(400).json({ error: "Milestone must be funded before submission." });
      }
      const note = z2.string().min(2).max(2e3).parse(req.body?.deliverableNote ?? "");
      const updated = await storage.updateMilestone(ms.id, {
        status: "submitted",
        deliverableNote: note,
        submittedAt: /* @__PURE__ */ new Date()
      });
      res.json({ milestone: updated });
    })
  );
  router.post(
    "/orders/:id/milestones/:milestoneId/approve",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "buyer");
      if (!order) return;
      const ms = await storage.getMilestone(String(req.params.milestoneId));
      if (!ms || ms.orderId !== order.id) return res.status(404).json({ error: "Milestone not found." });
      if (ms.status !== "submitted") {
        return res.status(400).json({ error: "Milestone must be submitted by the seller before approval." });
      }
      const seller = await storage.getUser(order.sellerId);
      await piPayments.payout({
        uid: seller.piUid,
        amountPi: ms.amountPi,
        memo: `BazaarWork milestone release: ${ms.title}`,
        metadata: { orderId: order.id, milestoneId: ms.id }
      });
      const now = /* @__PURE__ */ new Date();
      const updatedMs = await storage.updateMilestone(ms.id, {
        status: "released",
        approvedAt: now,
        releasedAt: now
      });
      const allMs = await storage.listMilestones(order.id);
      const allReleased = allMs.length > 0 && allMs.every((m) => m.status === "released");
      let updatedOrder = order;
      if (allReleased) {
        await storage.updateEscrow(order.id, { status: "released", releasedAt: now });
        await storage.unlockOrderDeliverables(order.id);
        await storage.updateLedgerStatusByOrder(order.id, "collected");
        await storage.updateOrder(order.id, { status: "completed", deliveredAt: order.deliveredAt ?? now, completedAt: now });
        await storage.updateUser(order.sellerId, { completedOrders: (seller.completedOrders ?? 0) + 1 });
        updatedOrder = await storage.getOrder(order.id);
      }
      res.json({ milestone: updatedMs, orderCompleted: allReleased, order: updatedOrder });
    })
  );
  router.post(
    "/orders/:id/rebook",
    requireAuth,
    h(async (req, res) => {
      const prev = await loadOrderForParty(req, res, "buyer");
      if (!prev) return;
      if (prev.status !== "completed") {
        return res.status(400).json({ error: "Only completed orders can be rebooked in one tap." });
      }
      const gig = await storage.getGig(prev.gigId);
      if (!gig) return res.status(404).json({ error: "Original gig is no longer available." });
      const tierKey = normalizeTierKey(prev.packageTier);
      const pkg = getPackageForTier(gig.packages, tierKey);
      const prevMilestones = await storage.listMilestones(prev.id);
      const fee = calculateBuyerFee(pkg.price, getConfiguredFeeBps(process.env.PLATFORM_FEE_BPS), getConfiguredFeeMinPi(process.env.PLATFORM_FEE_MIN_PI));
      const newOrder = await storage.createOrder({
        gigId: gig.id,
        buyerId: req.currentUser.id,
        sellerId: gig.sellerId,
        packageTier: tierKey,
        title: gig.title,
        amountPi: fee.subtotalPi,
        subtotalPi: fee.subtotalPi,
        feeBps: fee.feeBps,
        platformFeePi: fee.feePi,
        totalPi: fee.totalPi,
        deliveryDays: pkg.deliveryDays,
        requirements: prev.requirements,
        maxRevisions: prev.maxRevisions,
        status: "created"
      });
      await storage.createEscrow({
        orderId: newOrder.id,
        provider: PI_MODE,
        amountPi: fee.totalPi,
        status: "awaiting_funding"
      });
      await storage.createLedgerEntry({
        orderId: newOrder.id,
        buyerId: req.currentUser.id,
        freelancerId: gig.sellerId,
        revenueSource: "buyer_service_fee",
        subtotalMicroPi: fee.subtotalMicroPi,
        feeBps: fee.feeBps,
        feeMicroPi: fee.feeMicroPi,
        totalMicroPi: fee.totalMicroPi,
        subtotalPi: fee.subtotalPi,
        feePi: fee.feePi,
        totalPi: fee.totalPi,
        status: "pending",
        metadata: { rebookedFrom: prev.id, gigId: gig.id, packageTier: tierKey }
      });
      const clonedMilestones = prevMilestones.length > 0 ? await storage.createMilestones(
        prevMilestones.map((m) => ({
          orderId: newOrder.id,
          position: m.position,
          title: m.title,
          description: m.description,
          amountPi: m.amountPi,
          dueDays: m.dueDays,
          status: "pending"
        }))
      ) : [];
      res.status(201).json({ order: { ...newOrder, milestones: clonedMilestones } });
    })
  );
  router.post(
    "/orders/:id/request-revision",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "buyer");
      if (!order) return;
      if (order.status !== "delivered") {
        return res.status(400).json({ error: "Revisions can only be requested on delivered orders." });
      }
      if (order.revisionCount >= order.maxRevisions) {
        return res.status(400).json({ error: `All ${order.maxRevisions} included revisions have been used. You may open a dispute if deliverables do not match the scope.` });
      }
      const note = z2.string().min(4).max(1500).parse(req.body?.note ?? "");
      const updated = await storage.updateOrder(order.id, {
        status: "revision_requested",
        revisionCount: order.revisionCount + 1,
        revisionNote: note,
        revisionRequestedAt: /* @__PURE__ */ new Date()
      });
      await storage.createDisputeEvent({
        orderId: order.id,
        actorId: req.currentUser.id,
        actorRole: "buyer",
        eventType: "revision_requested",
        summary: note
      });
      res.json({ order: updated });
    })
  );
  const attachmentSchema = z2.object({
    name: z2.string().min(1).max(160),
    mimeType: z2.string().min(1).max(100),
    size: z2.number().int().min(0).max(5 * 1024 * 1024),
    url: z2.string().min(1).max(2e5)
  });
  router.post(
    "/inquiries",
    requireAuth,
    h(async (req, res) => {
      const schema = z2.object({
        gigId: z2.string().optional(),
        sellerId: z2.string().min(1),
        message: z2.string().max(2e3).optional(),
        attachments: z2.array(attachmentSchema).max(3).default([])
      });
      const data = schema.parse(req.body);
      if (data.sellerId === req.currentUser.id) {
        return res.status(400).json({ error: "You cannot start an inquiry with yourself." });
      }
      const seller = await storage.getUser(data.sellerId);
      if (!seller) return res.status(404).json({ error: "Seller not found." });
      const inquiry = await storage.findOrCreateInquiry({
        gigId: data.gigId ?? null,
        buyerId: req.currentUser.id,
        sellerId: data.sellerId
      });
      let firstMessage = null;
      let contactRedacted = false;
      if (data.message && data.message.trim()) {
        const red = redactContactInfo(data.message.trim());
        contactRedacted = red.redacted;
        const att = checkInquiryAttachments(data.attachments);
        if (!att.ok) return res.status(400).json({ error: att.error });
        firstMessage = await storage.addInquiryMessage({
          inquiryId: inquiry.id,
          senderId: req.currentUser.id,
          body: red.text,
          attachments: att.attachments
        });
      }
      res.status(201).json({ inquiry, message: firstMessage, contactRedacted });
    })
  );
  router.get(
    "/inquiries",
    requireAuth,
    h(async (req, res) => {
      const list = await storage.listInquiriesForUser(req.currentUser.id);
      const rep = await loadReputation();
      const enriched = await Promise.all(
        list.map(async (inq) => {
          const [buyer, seller, gig, msgs] = await Promise.all([
            storage.getUser(inq.buyerId),
            storage.getUser(inq.sellerId),
            inq.gigId ? storage.getGig(inq.gigId) : Promise.resolve(void 0),
            storage.listInquiryMessages(inq.id)
          ]);
          return {
            ...inq,
            buyer: buyer ? publicUser(buyer, void 0, rep) : void 0,
            seller: seller ? publicUser(seller, void 0, rep) : void 0,
            gig: gig ? { id: gig.id, title: gig.title, image: gig.image } : void 0,
            lastMessage: msgs.length ? { ...msgs[msgs.length - 1], attachments: safeStoredInquiryAttachments(msgs[msgs.length - 1].attachments) } : null,
            messageCount: msgs.length
          };
        })
      );
      res.json({ inquiries: enriched });
    })
  );
  router.get(
    "/inquiries/:id/messages",
    requireAuth,
    h(async (req, res) => {
      const inq = await storage.getInquiry(String(req.params.id));
      if (!inq) return res.status(404).json({ error: "Inquiry not found." });
      if (inq.buyerId !== req.currentUser.id && inq.sellerId !== req.currentUser.id) {
        return res.status(403).json({ error: "You do not have access to this conversation." });
      }
      const messages = await storage.listInquiryMessages(inq.id);
      res.json({
        inquiry: inq,
        messages: messages.map((m) => ({ ...m, attachments: safeStoredInquiryAttachments(m.attachments) }))
      });
    })
  );
  router.post(
    "/inquiries/:id/messages",
    requireAuth,
    h(async (req, res) => {
      const inq = await storage.getInquiry(String(req.params.id));
      if (!inq) return res.status(404).json({ error: "Inquiry not found." });
      if (inq.buyerId !== req.currentUser.id && inq.sellerId !== req.currentUser.id) {
        return res.status(403).json({ error: "You do not have access to this conversation." });
      }
      const schema = z2.object({
        body: z2.string().min(1).max(2e3),
        attachments: z2.array(attachmentSchema).max(3).default([])
      });
      const data = schema.parse(req.body);
      const att = checkInquiryAttachments(data.attachments);
      if (!att.ok) return res.status(400).json({ error: att.error });
      const red = redactContactInfo(data.body.trim());
      const message = await storage.addInquiryMessage({
        inquiryId: inq.id,
        senderId: req.currentUser.id,
        body: red.text,
        attachments: att.attachments
      });
      res.status(201).json({ message, contactRedacted: red.redacted });
    })
  );
  router.get(
    "/rates/pi-usd",
    h(async (_req, res) => {
      const quote = await getPiUsdRate({
        fallbackRate: process.env.PI_USD_RATE,
        disableLiveFetch: process.env.NODE_ENV === "test"
      });
      res.json(quote);
    })
  );
  const handlePlatformRevenue = h(async (_req, res) => {
    const entries = await storage.listLedgerEntries(200);
    const collected = entries.filter((e) => e.status === "collected");
    const pending = entries.filter((e) => e.status === "pending");
    const sources = ["buyer_service_fee", "gig_boost", "pro_subscription", "bid_boost"];
    const bySource = Object.fromEntries(
      sources.map((src) => {
        const rows = collected.filter((e) => e.revenueSource === src);
        return [
          src,
          {
            revenuePi: sumMicroPiToPi(rows.map((r) => r.feeMicroPi)),
            gmvPi: sumMicroPiToPi(rows.map((r) => r.subtotalMicroPi)),
            count: rows.length
          }
        ];
      })
    );
    res.json({
      totalPlatformRevenuePi: sumMicroPiToPi(collected.map((e) => e.feeMicroPi)),
      pendingRevenuePi: sumMicroPiToPi(pending.map((e) => e.feeMicroPi)),
      totalGmvPi: sumMicroPiToPi(collected.map((e) => e.subtotalMicroPi)),
      transactionCount: collected.length,
      feeBps: getConfiguredFeeBps(process.env.PLATFORM_FEE_BPS),
      freelancerCommissionBps: 0,
      bySource,
      recentEntries: entries.slice(0, 50)
    });
  });
  router.get("/platform/revenue", requireAuth, handlePlatformRevenue);
  router.get("/admin/revenue", requireAuth, handlePlatformRevenue);
  router.post(
    "/orders/:id/deliverables",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "seller");
      if (!order) return;
      const schema = z2.object({
        filename: z2.string().min(1).max(180),
        mimeType: z2.string().min(1).max(120).default("application/octet-stream"),
        data: z2.string().min(1).max(5e5)
      });
      const input = schema.parse(req.body);
      const { previewUrl, watermarkText } = generateWatermarkedPreview({
        filename: input.filename,
        mimeType: input.mimeType,
        originalData: input.data,
        orderId: order.id
      });
      const row = await storage.createDeliverable({
        orderId: order.id,
        sellerId: req.currentUser.id,
        filename: input.filename,
        mimeType: input.mimeType,
        sizeBytes: Buffer.byteLength(input.data, "utf8"),
        previewWatermarkedUrl: previewUrl,
        originalFileData: input.data,
        watermarkText,
        unlockedAt: order.status === "completed" ? /* @__PURE__ */ new Date() : null
      });
      res.status(201).json({
        deliverable: {
          id: row.id,
          orderId: row.orderId,
          filename: row.filename,
          mimeType: row.mimeType,
          sizeBytes: row.sizeBytes,
          previewWatermarkedUrl: row.previewWatermarkedUrl,
          watermarkText: row.watermarkText,
          locked: order.status !== "completed",
          unlockedAt: row.unlockedAt,
          createdAt: row.createdAt
        }
      });
    })
  );
  router.get(
    "/orders/:id/deliverables",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "any");
      if (!order) return;
      const rows = await storage.listDeliverables(order.id);
      const isUnlocked = order.status === "completed";
      const isSeller = order.sellerId === req.currentUser.id;
      res.json({
        locked: !isUnlocked,
        deliverables: rows.map((d) => ({
          id: d.id,
          orderId: d.orderId,
          filename: d.filename,
          mimeType: d.mimeType,
          sizeBytes: d.sizeBytes,
          previewWatermarkedUrl: d.previewWatermarkedUrl,
          watermarkText: d.watermarkText,
          locked: !isUnlocked,
          canDownloadOriginal: isUnlocked || isSeller,
          downloadUrl: isUnlocked || isSeller ? `/api/orders/${order.id}/deliverables/${d.id}/download` : null,
          unlockedAt: d.unlockedAt,
          createdAt: d.createdAt
        }))
      });
    })
  );
  router.get(
    "/orders/:id/deliverables/:deliverableId/download",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "any");
      if (!order) return;
      const del = await storage.getDeliverable(String(req.params.deliverableId));
      if (!del || del.orderId !== order.id) return res.status(404).json({ error: "Deliverable not found." });
      const isSeller = order.sellerId === req.currentUser.id;
      if (!isSeller && order.status !== "completed") {
        return res.status(403).json({ error: "Deliverable is locked until order completion and escrow release." });
      }
      res.json({
        id: del.id,
        filename: del.filename,
        mimeType: del.mimeType,
        sizeBytes: del.sizeBytes,
        originalFileData: del.originalFileData,
        unlockedAt: del.unlockedAt
      });
    })
  );
  router.post(
    "/boosts/gigs",
    requireAuth,
    h(async (req, res) => {
      const schema = z2.object({
        gigId: z2.string().min(1),
        placement: z2.enum(["category_pin", "homepage_spotlight"]),
        useProCredit: z2.boolean().optional().default(false),
        durationDays: z2.number().int().min(1).max(30).optional(),
        piPaymentId: z2.string().optional()
      });
      const data = schema.parse(req.body);
      const gig = await storage.getGig(data.gigId);
      if (!gig) return res.status(404).json({ error: "Gig not found." });
      if (gig.sellerId !== req.currentUser.id) {
        return res.status(403).json({ error: "You can only boost your own gigs." });
      }
      const days = data.durationDays ?? GIG_BOOST_DURATION_DAYS;
      let pricePi = GIG_BOOST_PRICES_PI[data.placement];
      let usedCredit = false;
      if (data.useProCredit) {
        const sub = await storage.getActiveProSubscription(req.currentUser.id);
        if (!sub || sub.boostCreditsRemaining < 1) {
          return res.status(400).json({ error: "No active Verified Pioneer Pro boost credits available." });
        }
        await storage.decrementProBoostCredit(sub.id);
        pricePi = 0;
        usedCredit = true;
      }
      const startsAt = /* @__PURE__ */ new Date();
      const expiresAt = new Date(startsAt.getTime() + days * 24 * 60 * 60 * 1e3);
      const rail = await assertPaidRailReady(process.env, {
        piPaymentId: data.piPaymentId,
        expectedAmountPi: pricePi,
        usingCredit: usedCredit,
        expectedPiUid: req.currentUser.piUid,
        consumePayment: (pid) => storage.consumePiPayment({ piPaymentId: pid, userId: req.currentUser.id, purpose: "gig_boost", amountPi: pricePi })
      });
      if (!rail.ok) {
        return res.status(rail.status ?? 503).json({ error: rail.error, code: rail.code });
      }
      const boost = await storage.createGigBoost({
        gigId: gig.id,
        sellerId: req.currentUser.id,
        placement: data.placement,
        pricePi,
        startsAt,
        expiresAt,
        status: "active"
      });
      const micro = toMicroPi(pricePi);
      await storage.createLedgerEntry({
        orderId: null,
        buyerId: req.currentUser.id,
        freelancerId: req.currentUser.id,
        revenueSource: "gig_boost",
        subtotalMicroPi: micro,
        feeBps: 1e4,
        feeMicroPi: micro,
        totalMicroPi: micro,
        subtotalPi: pricePi,
        feePi: pricePi,
        totalPi: pricePi,
        status: "collected",
        metadata: { gigId: gig.id, boostId: boost.id, placement: data.placement, usedCredit }
      });
      res.status(201).json({ boost, usedCredit });
    })
  );
  router.get(
    "/boosts/gigs/me",
    requireAuth,
    h(async (req, res) => {
      const boosts = await storage.listSellerGigBoosts(req.currentUser.id);
      res.json({ boosts });
    })
  );
  const boostTracking = new MemoryBoostDedupe();
  for (const metric of ["impression", "click"]) {
    router.post(
      "/boosts/gigs/:boostId/" + metric,
      h(async (req, res) => {
        const boostId = String(req.params.boostId);
        const boost = await storage.getActiveGigBoostOwner(boostId);
        if (!boost) return res.status(404).json({ error: "Not found." });
        if (req.currentUser?.id !== boost.sellerId) {
          const key = await boostDedupeKey(req.ip || req.socket.remoteAddress || "unknown", boostId, metric, process.env.SESSION_SECRET);
          const result2 = await countOnceInMemory(
            boostTracking,
            key,
            async () => Boolean(await storage.incrementBoostMetric(boostId, metric === "impression" ? "impressions" : "clicks"))
          );
          if (result2 === "missing") return res.status(404).json({ error: "Not found." });
        }
        res.json({ ok: true });
      })
    );
  }
  router.get(
    "/subscriptions/pro/me",
    requireAuth,
    h(async (req, res) => {
      const subscription = await storage.getActiveProSubscription(req.currentUser.id);
      res.json({
        active: Boolean(subscription),
        subscription,
        planPricePi: PRO_SUBSCRIPTION_PRICE_PI,
        includedBoostCredits: PRO_SUBSCRIPTION_INCLUDED_BOOST_CREDITS
      });
    })
  );
  router.post(
    "/subscriptions/pro",
    requireAuth,
    h(async (req, res) => {
      const rail = await assertPaidRailReady(process.env, {
        piPaymentId: typeof req.body?.piPaymentId === "string" ? req.body.piPaymentId : void 0,
        expectedAmountPi: PRO_SUBSCRIPTION_PRICE_PI,
        expectedPiUid: req.currentUser.piUid,
        consumePayment: (pid) => storage.consumePiPayment({ piPaymentId: pid, userId: req.currentUser.id, purpose: "pro_subscription", amountPi: PRO_SUBSCRIPTION_PRICE_PI })
      });
      if (!rail.ok) {
        return res.status(rail.status ?? 503).json({ error: rail.error, code: rail.code });
      }
      const startsAt = /* @__PURE__ */ new Date();
      const expiresAt = new Date(startsAt.getTime() + PRO_SUBSCRIPTION_DURATION_DAYS * 24 * 60 * 60 * 1e3);
      const subscription = await storage.createProSubscription({
        userId: req.currentUser.id,
        plan: "verified_pioneer_pro",
        pricePi: PRO_SUBSCRIPTION_PRICE_PI,
        boostCreditsRemaining: PRO_SUBSCRIPTION_INCLUDED_BOOST_CREDITS,
        startsAt,
        expiresAt,
        status: "active"
      });
      const micro = toMicroPi(PRO_SUBSCRIPTION_PRICE_PI);
      await storage.createLedgerEntry({
        orderId: null,
        buyerId: req.currentUser.id,
        freelancerId: req.currentUser.id,
        revenueSource: "pro_subscription",
        subtotalMicroPi: micro,
        feeBps: 1e4,
        feeMicroPi: micro,
        totalMicroPi: micro,
        subtotalPi: PRO_SUBSCRIPTION_PRICE_PI,
        feePi: PRO_SUBSCRIPTION_PRICE_PI,
        totalPi: PRO_SUBSCRIPTION_PRICE_PI,
        status: "collected",
        metadata: { subscriptionId: subscription.id, plan: "verified_pioneer_pro" }
      });
      res.status(201).json({ subscription });
    })
  );
  router.get(
    "/briefs",
    h(async (_req, res) => {
      const briefs = await storage.listJobBriefs();
      const rep = await loadReputation();
      const enriched = await Promise.all(
        briefs.map(async (b) => {
          const [buyer, proposals] = await Promise.all([
            storage.getUser(b.buyerId),
            storage.listBriefProposals(b.id)
          ]);
          return {
            ...b,
            buyer: buyer ? publicUser(buyer, void 0, rep) : void 0,
            proposalCount: proposals.length
          };
        })
      );
      res.json({ briefs: enriched });
    })
  );
  router.post(
    "/briefs",
    requireAuth,
    h(async (req, res) => {
      const schema = z2.object({
        title: z2.string().min(5).max(160),
        description: z2.string().min(10).max(2e3),
        category: z2.string().min(2).max(40).default("development"),
        budgetPi: z2.number().positive(),
        budgetUsd: z2.number().positive().optional()
      });
      const data = schema.parse(req.body);
      const brief = await storage.createJobBrief({
        buyerId: req.currentUser.id,
        title: data.title.trim(),
        description: data.description.trim(),
        category: data.category,
        budgetPi: data.budgetPi,
        budgetUsd: data.budgetUsd ?? null
      });
      res.status(201).json({ brief });
    })
  );
  router.get(
    "/briefs/:id",
    h(async (req, res) => {
      const brief = await storage.getJobBrief(String(req.params.id));
      if (!brief) return res.status(404).json({ error: "Job brief not found." });
      const rep = await loadReputation();
      const [buyer, proposals] = await Promise.all([
        storage.getUser(brief.buyerId),
        storage.listBriefProposals(brief.id)
      ]);
      const enrichedProposals = await Promise.all(
        proposals.map(async (p) => {
          const rep2 = await loadReputation();
          const fl = await storage.getUser(p.freelancerId);
          return { ...p, freelancer: fl ? publicUser(fl, void 0, rep2) : void 0 };
        })
      );
      res.json({ brief: { ...brief, buyer: buyer ? publicUser(buyer, void 0, rep) : void 0 }, proposals: enrichedProposals });
    })
  );
  router.post(
    "/briefs/:id/proposals",
    requireAuth,
    h(async (req, res) => {
      const brief = await storage.getJobBrief(String(req.params.id));
      if (!brief) return res.status(404).json({ error: "Job brief not found." });
      if (brief.buyerId === req.currentUser.id) {
        return res.status(400).json({ error: "You cannot submit a proposal on your own job brief." });
      }
      const schema = z2.object({
        coverLetter: z2.string().min(10).max(2e3),
        bidPi: z2.number().positive(),
        deliveryDays: z2.number().int().positive().default(5)
      });
      const data = schema.parse(req.body);
      const proposal = await storage.createBriefProposal({
        briefId: brief.id,
        freelancerId: req.currentUser.id,
        coverLetter: data.coverLetter.trim(),
        bidPi: data.bidPi,
        deliveryDays: data.deliveryDays
      });
      res.status(201).json({ proposal });
    })
  );
  router.post(
    "/briefs/:id/proposals/:proposalId/boost",
    requireAuth,
    h(async (req, res) => {
      const proposal = await storage.getBriefProposal(String(req.params.proposalId));
      if (!proposal || proposal.briefId !== String(req.params.id)) {
        return res.status(404).json({ error: "Proposal not found." });
      }
      if (proposal.freelancerId !== req.currentUser.id) {
        return res.status(403).json({ error: "You can only boost your own proposal." });
      }
      const useProCredit = Boolean(req.body?.useProCredit);
      let pricePi = BID_BOOST_PRICE_PI;
      let usedCredit = false;
      if (useProCredit) {
        const sub = await storage.getActiveProSubscription(req.currentUser.id);
        if (!sub || sub.boostCreditsRemaining < 1) {
          return res.status(400).json({ error: "No active Pro boost credits available." });
        }
        await storage.decrementProBoostCredit(sub.id);
        pricePi = 0;
        usedCredit = true;
      } else {
        const rail = await assertPaidRailReady(process.env, {
          piPaymentId: typeof req.body?.piPaymentId === "string" ? req.body.piPaymentId : void 0,
          expectedAmountPi: pricePi,
          usingCredit: false,
          expectedPiUid: req.currentUser.piUid,
          consumePayment: (pid) => storage.consumePiPayment({ piPaymentId: pid, userId: req.currentUser.id, purpose: "bid_boost", amountPi: pricePi })
        });
        if (!rail.ok) {
          return res.status(rail.status || 503).json({ error: rail.error, code: rail.code });
        }
      }
      const updated = await storage.markProposalFeatured(proposal.id);
      const micro = toMicroPi(pricePi);
      await storage.createLedgerEntry({
        orderId: null,
        buyerId: req.currentUser.id,
        freelancerId: req.currentUser.id,
        revenueSource: "bid_boost",
        subtotalMicroPi: micro,
        feeBps: 1e4,
        feeMicroPi: micro,
        totalMicroPi: micro,
        subtotalPi: pricePi,
        feePi: pricePi,
        totalPi: pricePi,
        status: "collected",
        metadata: { briefId: proposal.briefId, proposalId: proposal.id, usedCredit }
      });
      res.json({ proposal: updated, pricePi, usedCredit });
    })
  );
  router.post(
    "/retainers",
    requireAuth,
    h(async (req, res) => {
      const schema = z2.object({
        gigId: z2.string().min(1),
        monthlySubtotalPi: z2.number().positive().optional(),
        billingCycleDays: z2.number().int().min(7).max(90).default(30),
        title: z2.string().min(3).max(160).optional()
      });
      const data = schema.parse(req.body);
      const gig = await storage.getGig(data.gigId);
      if (!gig) return res.status(404).json({ error: "Gig not found." });
      if (gig.sellerId === req.currentUser.id) {
        return res.status(400).json({ error: "You cannot start a retainer on your own gig." });
      }
      const basicPkg = getPackageForTier(gig.packages, "basic");
      const subtotalPi = data.monthlySubtotalPi ?? basicPkg.price;
      const fee = calculateBuyerFee(
        subtotalPi,
        getConfiguredFeeBps(process.env.PLATFORM_FEE_BPS),
        getConfiguredFeeMinPi(process.env.PLATFORM_FEE_MIN_PI)
      );
      const nextBillingAt = new Date(Date.now() + data.billingCycleDays * 864e5);
      const retainer = await storage.createRetainer({
        gigId: gig.id,
        buyerId: req.currentUser.id,
        sellerId: gig.sellerId,
        title: data.title?.trim() || `Monthly Retainer: ${gig.title}`,
        monthlySubtotalPi: fee.subtotalPi,
        feeBps: fee.feeBps,
        platformFeePi: fee.feePi,
        totalMonthlyPi: fee.totalPi,
        billingCycleDays: data.billingCycleDays,
        cyclesCompleted: 1,
        status: "active",
        nextBillingAt
      });
      await storage.createLedgerEntry({
        orderId: null,
        buyerId: req.currentUser.id,
        freelancerId: gig.sellerId,
        revenueSource: "buyer_service_fee",
        subtotalMicroPi: fee.subtotalMicroPi,
        feeBps: fee.feeBps,
        feeMicroPi: fee.feeMicroPi,
        totalMicroPi: fee.totalMicroPi,
        subtotalPi: fee.subtotalPi,
        feePi: fee.feePi,
        totalPi: fee.totalPi,
        status: "collected",
        metadata: { retainerId: retainer.id, cycle: 1, feeFloorApplied: fee.feeFloorApplied }
      });
      res.status(201).json({ retainer, feeBreakdown: fee });
    })
  );
  router.get(
    "/retainers/me",
    requireAuth,
    h(async (req, res) => {
      const list = await storage.listRetainersForUser(req.currentUser.id);
      res.json({ retainers: list });
    })
  );
  router.post(
    "/retainers/:id/renew",
    requireAuth,
    h(async (req, res) => {
      const ret = await storage.getRetainer(String(req.params.id));
      if (!ret) return res.status(404).json({ error: "Retainer not found." });
      if (ret.buyerId !== req.currentUser.id) return res.status(403).json({ error: "Only the buyer can renew a retainer cycle." });
      if (ret.status !== "active") return res.status(400).json({ error: "Retainer must be active to renew." });
      const fee = calculateBuyerFee(
        ret.monthlySubtotalPi,
        ret.feeBps,
        getConfiguredFeeMinPi(process.env.PLATFORM_FEE_MIN_PI)
      );
      const nextCycle = ret.cyclesCompleted + 1;
      const updated = await storage.updateRetainer(ret.id, {
        cyclesCompleted: nextCycle,
        nextBillingAt: new Date(Date.now() + ret.billingCycleDays * 864e5)
      });
      await storage.createLedgerEntry({
        orderId: null,
        buyerId: ret.buyerId,
        freelancerId: ret.sellerId,
        revenueSource: "buyer_service_fee",
        subtotalMicroPi: fee.subtotalMicroPi,
        feeBps: fee.feeBps,
        feeMicroPi: fee.feeMicroPi,
        totalMicroPi: fee.totalMicroPi,
        subtotalPi: fee.subtotalPi,
        feePi: fee.feePi,
        totalPi: fee.totalPi,
        status: "collected",
        metadata: { retainerId: ret.id, cycle: nextCycle, freelancerPayoutPi: fee.freelancerPayoutPi }
      });
      res.json({ retainer: updated, cycleCharged: nextCycle, feeBreakdown: fee });
    })
  );
  for (const action of ["pause", "resume", "cancel"]) {
    router.post(
      `/retainers/:id/${action}`,
      requireAuth,
      h(async (req, res) => {
        const ret = await storage.getRetainer(String(req.params.id));
        if (!ret) return res.status(404).json({ error: "Retainer not found." });
        if (ret.buyerId !== req.currentUser.id && ret.sellerId !== req.currentUser.id) {
          return res.status(403).json({ error: "Forbidden." });
        }
        const nextStatus = action === "pause" ? "paused" : action === "resume" ? "active" : "cancelled";
        const updated = await storage.updateRetainer(ret.id, { status: nextStatus });
        res.json({ retainer: updated });
      })
    );
  }
  router.get(
    "/orders/:id/dispute-timeline",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "any");
      if (!order) return;
      const events = await storage.listDisputeEvents(order.id);
      res.json({ orderId: order.id, status: order.status, events });
    })
  );
  router.post(
    "/orders/:id/dispute-evidence",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "any");
      if (!order) return;
      if (!["disputed", "revision_requested", "delivered"].includes(order.status)) {
        return res.status(400).json({ error: "Evidence can be submitted during delivery review, revision, or dispute." });
      }
      const schema = z2.object({
        summary: z2.string().min(4).max(1500),
        evidenceUrl: z2.string().max(1e3).optional(),
        evidenceHash: z2.string().max(128).optional()
      });
      const data = schema.parse(req.body);
      const isBuyer = order.buyerId === req.currentUser.id;
      const event = await storage.createDisputeEvent({
        orderId: order.id,
        actorId: req.currentUser.id,
        actorRole: isBuyer ? "buyer" : "seller",
        eventType: isBuyer ? "evidence_submitted" : "seller_response",
        summary: data.summary.trim(),
        evidenceUrl: data.evidenceUrl?.trim() || null,
        evidenceHash: data.evidenceHash?.trim() || null
      });
      res.status(201).json({ event });
    })
  );
  router.get(
    "/orders/:id/messages",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "any");
      if (!order) return;
      const messages = await storage.listOrderMessages(order.id);
      res.json({ orderId: order.id, redactionActive: order.status !== "completed", messages });
    })
  );
  router.post(
    "/orders/:id/messages",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "any");
      if (!order) return;
      const bodyText = z2.string().min(1).max(2e3).parse(req.body?.body ?? "").trim();
      const shouldRedact = order.status !== "completed";
      const red = shouldRedact ? redactContactInfo(bodyText) : { text: bodyText, redacted: false, redactionCount: 0, matchedTypes: [] };
      const message = await storage.createOrderMessage({
        orderId: order.id,
        senderId: req.currentUser.id,
        body: red.text,
        contactRedacted: red.redacted
      });
      res.status(201).json({ message, contactRedacted: red.redacted, matchedTypes: red.matchedTypes });
    })
  );
  router.post(
    "/payments/pipeg/quote",
    requireAuth,
    h(async (req, res) => {
      const schema = z2.object({
        orderId: z2.string().optional(),
        subtotalUsd: z2.number().positive()
      });
      const data = schema.parse(req.body);
      const rateQuote = await getPiUsdRate({
        fallbackRate: process.env.PI_USD_RATE,
        disableLiveFetch: process.env.NODE_ENV === "test"
      });
      const subtotalPi = usdToLockedPi(data.subtotalUsd, rateQuote.piUsdRate);
      const fee = calculateBuyerFee(
        subtotalPi,
        getConfiguredFeeBps(process.env.PLATFORM_FEE_BPS),
        getConfiguredFeeMinPi(process.env.PLATFORM_FEE_MIN_PI)
      );
      const quote = await createPiPegQuote(
        {
          orderId: data.orderId ?? null,
          subtotalUsd: data.subtotalUsd,
          lockedPiUsdRate: rateQuote.piUsdRate,
          subtotalPi: fee.subtotalPi,
          feePi: fee.feePi,
          totalPi: fee.totalPi
        },
        { apiUrl: process.env.PIPEG_API_URL, apiKey: process.env.PIPEG_API_KEY }
      );
      res.status(201).json({ quote, feeBreakdown: fee });
    })
  );
  router.post(
    "/payments/pipeg/verify",
    requireAuth,
    h(async (req, res) => {
      const schema = z2.object({
        quoteId: z2.string().min(4),
        totalPi: z2.number().positive(),
        txid: z2.string().optional()
      });
      const data = schema.parse(req.body);
      const verification = await verifyPiPegSettlement(data, {
        apiUrl: process.env.PIPEG_API_URL,
        apiKey: process.env.PIPEG_API_KEY,
        allowSimulated: process.env.ALLOW_SIMULATED_PAYMENTS === "true"
      });
      if (verification.unconfigured) {
        return res.status(503).json({
          error: "Live PiPeg settlement rail is not configured.",
          code: "PAYMENT_RAIL_UNCONFIGURED",
          verification
        });
      }
      res.json({ verification });
    })
  );
  router.get("/billing/status", (_req, res) => {
    res.json({
      paidUpgradesAvailable: isPaidRailConfigured(process.env),
      mode: process.env.PI_API_KEY?.trim() ? "live" : process.env.ALLOW_SIMULATED_PAYMENTS === "true" ? "simulated" : "unconfigured"
    });
  });
  router.get(
    "/support/items",
    h(async (req, res) => {
      const items = await storage.listSupportItems({ viewerId: req.currentUser?.id ?? null });
      res.json({ items });
    })
  );
  router.get(
    "/support/items/:id",
    h(async (req, res) => {
      const item = await storage.getSupportItem(String(req.params.id));
      if (!item) return res.status(404).json({ error: "Support item not found." });
      if (item.visibility === "private") {
        const adminCheck = checkSupportAdminToken(
          process.env.SUPPORT_ADMIN_TOKEN,
          req.header("x-support-admin-token"),
          req.header("authorization")
        );
        if (adminCheck !== "valid") {
          if (!req.currentUser) {
            return res.status(401).json({ error: "Sign in with Pi to view your private support ticket." });
          }
          if (item.authorId !== req.currentUser.id) {
            return res.status(403).json({ error: "You do not have permission to view this private ticket." });
          }
        }
      }
      res.json({ item });
    })
  );
  router.post(
    "/support/items",
    h(async (req, res) => {
      const schema = z2.object({
        kind: z2.enum(["bug", "feature", "ticket"]),
        visibility: z2.enum(["public", "private"]).optional(),
        title: z2.string().min(4).max(160),
        description: z2.string().min(8).max(3e3),
        category: z2.string().max(60).optional().default("general"),
        contactEmail: z2.string().email().max(160).optional().or(z2.literal(""))
      });
      const data = schema.parse(req.body);
      const visibility = data.kind === "ticket" ? "private" : data.visibility ?? "public";
      if (visibility === "private" && !req.currentUser) {
        return res.status(401).json({ error: "Sign in with Pi to submit a private support ticket." });
      }
      const item = await storage.createSupportItem({
        kind: data.kind,
        visibility,
        title: data.title.trim(),
        description: data.description.trim(),
        category: data.category.trim() || "general",
        status: "open",
        authorId: req.currentUser?.id ?? null,
        authorUsername: req.currentUser ? "@" + req.currentUser.username : "Anonymous Pioneer",
        contactEmail: data.contactEmail?.trim() || null,
        upvoteCount: 0
      });
      res.status(201).json({ item });
    })
  );
  router.post(
    "/support/items/:id/upvote",
    h(async (req, res) => {
      const item = await storage.getSupportItem(String(req.params.id));
      if (!item) return res.status(404).json({ error: "Support item not found." });
      if (item.visibility === "private" && (!req.currentUser || item.authorId !== req.currentUser.id)) {
        return res.status(403).json({ error: "Cannot upvote another user\u2019s private ticket." });
      }
      const voterKey = req.currentUser ? "u:" + req.currentUser.id : "anon:" + (req.header("x-voter-id") || req.ip || "guest");
      const result2 = await storage.upvoteSupportItem(item.id, voterKey);
      res.json(result2);
    })
  );
  router.get(
    "/support/admin/items",
    h(async (req, res) => {
      const adminCheck = checkSupportAdminToken(
        process.env.SUPPORT_ADMIN_TOKEN,
        req.header("x-support-admin-token"),
        req.header("authorization")
      );
      if (adminCheck === "unconfigured") {
        return res.status(503).json({ error: "Support admin triage is not configured." });
      }
      if (adminCheck === "invalid") {
        return res.status(403).json({ error: "Invalid support admin token." });
      }
      const items = await storage.listSupportItems({ includeAllPrivate: true });
      res.json({ items });
    })
  );
  router.patch(
    "/support/admin/items/:id",
    h(async (req, res) => {
      const adminCheck = checkSupportAdminToken(
        process.env.SUPPORT_ADMIN_TOKEN,
        req.header("x-support-admin-token"),
        req.header("authorization")
      );
      if (adminCheck === "unconfigured") {
        return res.status(503).json({ error: "Support admin triage is not configured." });
      }
      if (adminCheck === "invalid") {
        return res.status(403).json({ error: "Invalid support admin token." });
      }
      const schema = z2.object({
        status: z2.enum(["open", "triaged", "in_progress", "resolved", "closed"]).optional(),
        adminNote: z2.string().max(1500).nullable().optional()
      });
      const data = schema.parse(req.body);
      const updated = await storage.updateSupportItemAdmin(String(req.params.id), data);
      if (!updated) return res.status(404).json({ error: "Support item not found." });
      res.json({ item: updated });
    })
  );
  router.get(
    "/features",
    h(async (_req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      try {
        const rows = await storage.listFeatureFlags();
        const flags = {};
        for (const r of rows) {
          flags[r.key] = isFlagRowRuntimeEnabled(r, process.env);
        }
        return res.json({ flags, degraded: false, updatedAt });
      } catch {
        return res.json({ flags: {}, degraded: true, updatedAt });
      }
    })
  );
  router.get(
    "/admin/features",
    h(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const authStatus = checkFeatureAdminToken(
        process.env,
        typeof req.headers["x-admin-token"] === "string" ? req.headers["x-admin-token"] : void 0,
        typeof req.headers.authorization === "string" ? req.headers.authorization : void 0
      );
      if (authStatus === "unconfigured") {
        return res.status(503).json({ error: "ADMIN_UNAVAILABLE" });
      }
      if (authStatus === "unauthorized") {
        return res.status(401).json({ error: "UNAUTHORIZED" });
      }
      try {
        const [flags, audit] = await Promise.all([
          storage.listFeatureFlags(),
          storage.listFeatureFlagAudit(25)
        ]);
        return res.json({
          flags,
          audit,
          tier1_paused: process.env.ALLOW_TIER1_FLAGS !== "true",
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        });
      } catch {
        return res.status(503).json({ error: "FLAGS_UNAVAILABLE", message: "Feature flag tables are not available yet." });
      }
    })
  );
  router.patch(
    "/admin/features/:key",
    h(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const authStatus = checkFeatureAdminToken(
        process.env,
        typeof req.headers["x-admin-token"] === "string" ? req.headers["x-admin-token"] : void 0,
        typeof req.headers.authorization === "string" ? req.headers.authorization : void 0
      );
      if (authStatus === "unconfigured") {
        return res.status(503).json({ error: "ADMIN_UNAVAILABLE" });
      }
      if (authStatus === "unauthorized") {
        return res.status(401).json({ error: "UNAUTHORIZED" });
      }
      let key = String(req.params.key || "");
      try {
        key = decodeURIComponent(key);
      } catch {
        return res.status(400).json({ error: "INVALID_FLAG_KEY", message: "Flag key is not valid URL encoding." });
      }
      if (!isValidFlagKey(key) || typeof req.body?.enabled !== "boolean") {
        return res.status(400).json({ error: "INVALID_REQUEST", message: "Valid flag key and boolean enabled are required." });
      }
      const nextEnabled = req.body.enabled;
      const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 240) : "";
      let existing;
      try {
        existing = await storage.getFeatureFlag(key);
      } catch {
        return res.status(503).json({ error: "FLAGS_UNAVAILABLE", message: "Feature flag tables are not available yet." });
      }
      if (!existing) {
        return res.status(404).json({ error: "FLAG_NOT_FOUND", flag: key });
      }
      const lock = checkTier2PatchLock(existing, nextEnabled, process.env);
      if (lock.locked) {
        return res.status(lock.status).json(lock.body);
      }
      if (existing.complianceTier === 1 && nextEnabled && process.env.ALLOW_TIER1_FLAGS !== "true") {
        return res.status(403).json({
          error: "MONETIZATION_PAUSED",
          message: "Tier 1 monetization flags stay paused until ALLOW_TIER1_FLAGS is enabled.",
          flag: key
        });
      }
      const actor = req.currentUser?.username ? `@${req.currentUser.username}` : "admin_token";
      try {
        const result2 = await storage.toggleFeatureFlag({ key, enabled: nextEnabled, actor, reason });
        if (!result2) {
          return res.status(404).json({ error: "FLAG_NOT_FOUND", flag: key });
        }
        return res.json(result2);
      } catch {
        return res.status(503).json({ error: "FLAGS_UNAVAILABLE", message: "Feature flag tables are not available yet." });
      }
    })
  );
  router.get(
    "/proposal-templates",
    h(async (_req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const blocked = await requireFeature((k) => storage.getFeatureFlag(k), process.env, "proposal_templates");
      if (blocked) {
        return res.status(blocked.status).json(blocked.body);
      }
      return res.json({ templates: STARTER_PROPOSAL_TEMPLATES });
    })
  );
  router.use((req, res) => {
    res.status(404).json({ error: `Unknown API endpoint: ${req.method} ${req.path}` });
  });
  return router;
}

// server/vite.ts
import express from "express";
import fs from "node:fs";
import path from "node:path";

// shared/routes.ts
var EXACT_APP_ROUTES = /* @__PURE__ */ new Set([
  "/",
  "/browse",
  "/login",
  "/auth",
  "/terms",
  "/privacy",
  "/refund",
  "/support",
  "/dashboard",
  "/onboarding",
  "/post-gig",
  "/saved",
  "/orders",
  "/briefs",
  "/admin/features",
  "/admin/flags"
]);
var PATTERN_APP_ROUTES = [
  /^\/browse\/[^/]+$/,
  /^\/gig\/[^/]+$/,
  /^\/seller\/[^/]+$/,
  /^\/order\/[^/]+$/,
  /^\/orders\/[^/]+$/
];
function isValidAppRoute(pathname) {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (EXACT_APP_ROUTES.has(clean)) return true;
  return PATTERN_APP_ROUTES.some((re) => re.test(clean));
}
function applyNotFoundSeo(html) {
  let out = html.replace(/<link\s+rel=["']canonical["'][^>]*>\s*/gi, "");
  if (!/name=["']robots["']/i.test(out)) {
    out = out.replace(/<\/head>/i, '    <meta name="robots" content="noindex, nofollow">\n  </head>');
  } else {
    out = out.replace(/<meta\s+name=["']robots["'][^>]*>/i, '<meta name="robots" content="noindex, nofollow">');
  }
  return out;
}

// server/vite.ts
var root = process.cwd();
async function sellerPageStatus(pathname) {
  const match = pathname.match(/^\/seller\/([^/]+)\/?$/);
  if (!match) return 200;
  let id2 = match[1];
  try {
    id2 = decodeURIComponent(id2);
  } catch {
  }
  try {
    return await storage.getUser(id2) ? 200 : 404;
  } catch {
    return 503;
  }
}
async function setupVite(app) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root,
    appType: "custom",
    server: { middlewareMode: true, hmr: true, host: "0.0.0.0", allowedHosts: true }
  });
  app.use(vite.middlewares);
  app.use(async (req, res, next) => {
    try {
      const templatePath = path.resolve(root, "index.html");
      let template = await fs.promises.readFile(templatePath, "utf-8");
      template = await vite.transformIndexHtml(req.originalUrl, template);
      const gigMatch = req.path.match(/^\/gig\/([^/]+)$/);
      let missingGig = false;
      if (gigMatch) {
        try {
          const gig = await storage.getGig(gigMatch[1]);
          missingGig = !gig;
        } catch {
          missingGig = false;
        }
      }
      const sellerStatus = await sellerPageStatus(req.path);
      const status = missingGig || sellerStatus === 404 || !isValidAppRoute(req.path) ? 404 : sellerStatus;
      if (status === 503) {
        template = applyNotFoundSeo(template);
        res.setHeader("Retry-After", "30");
        res.setHeader("X-Robots-Tag", "noindex, nofollow");
        res.setHeader("Cache-Control", "no-store");
      } else if (status === 404) {
        template = applyNotFoundSeo(template);
        res.setHeader("X-Robots-Tag", "noindex, nofollow");
      }
      res.status(status).set({ "Content-Type": "text/html; charset=utf-8" }).end(template);
    } catch (err) {
      vite.ssrFixStacktrace(err);
      next(err);
    }
  });
}
function serveStatic(app) {
  const dist = path.resolve(root, "dist");
  if (!fs.existsSync(dist)) {
    throw new Error("Client build not found. Run `npm run build` before starting in production.");
  }
  app.use(express.static(dist));
  app.use(async (req, res) => {
    const indexPath = path.resolve(dist, "index.html");
    const gigMatch = req.path.match(/^\/gig\/([^/]+)$/);
    if (gigMatch) {
      try {
        const gig = await storage.getGig(gigMatch[1]);
        if (gig) {
          const html = await fs.promises.readFile(indexPath, "utf-8");
          const basic = getPackageForTier(gig.packages, "basic");
          const origin = `${req.protocol}://${req.get("host") || "bazaarwork-app.pages.dev"}`;
          const injected = injectGigMetaTags(
            html,
            {
              id: gig.id,
              title: gig.title,
              description: gig.description,
              image: gig.image,
              pricePi: basic.price,
              sellerName: gig.seller.displayName
            },
            origin
          );
          return res.status(200).set({ "Content-Type": "text/html; charset=utf-8" }).end(injected);
        }
        const missing = applyNotFoundSeo(await fs.promises.readFile(indexPath, "utf-8"));
        return res.status(404).set({
          "Content-Type": "text/html; charset=utf-8",
          "X-Robots-Tag": "noindex, nofollow"
        }).end(missing);
      } catch {
      }
    }
    const sellerStatus = await sellerPageStatus(req.path);
    if (sellerStatus === 503) {
      let html;
      try {
        html = applyNotFoundSeo(await fs.promises.readFile(indexPath, "utf-8"));
      } catch {
        html = '<!doctype html><html><head><meta name="robots" content="noindex, nofollow"></head><body>Seller profile temporarily unavailable. Please try again later.</body></html>';
      }
      return res.status(503).type("text/html; charset=utf-8").set({
        "Retry-After": "30",
        "X-Robots-Tag": "noindex, nofollow",
        "Cache-Control": "no-store"
      }).send(html);
    }
    const status = isValidAppRoute(req.path) && !gigMatch && sellerStatus !== 404 ? 200 : 404;
    if (status === 404) {
      const html = applyNotFoundSeo(await fs.promises.readFile(indexPath, "utf-8"));
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
      return res.status(404).type("text/html; charset=utf-8").send(html);
    }
    res.status(status).type("text/html; charset=utf-8").sendFile(indexPath);
  });
}

// server/index.ts
init_schema();
import { sql as sql4 } from "drizzle-orm";
var isProd = process.env.NODE_ENV === "production";
var PORT = Number(process.env.PORT) || 5e3;
function buildApp() {
  const app = express2();
  app.set("trust proxy", 1);
  app.use(express2.json({ limit: "1mb" }));
  app.use((_req, res, next) => {
    res.removeHeader("X-Frame-Options");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
    res.setHeader(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
        "script-src 'self' https://sdk.minepi.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: https:",
        "connect-src 'self' https://socialchain.app",
        "frame-ancestors 'self' https://*.pinet.com https://*.minepi.com"
      ].join("; ")
    );
    next();
  });
  app.use("/api", (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Vary", "Origin");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
    res.setHeader("Access-Control-Expose-Headers", "X-Session-Token");
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });
  app.use(headGuard);
  app.use(sessionMiddleware());
  app.get("/og-image.png", (_req, res) => {
    const candidates = [
      path2.resolve(process.cwd(), "dist", "og-image.png"),
      path2.resolve(process.cwd(), "public", "og-image.png")
    ];
    for (const file of candidates) {
      if (fs2.existsSync(file)) {
        res.setHeader("Content-Type", "image/png");
        res.setHeader("Cache-Control", "public, max-age=86400");
        return res.status(200).sendFile(file);
      }
    }
    return res.status(404).end();
  });
  app.get("/favicon.ico", (_req, res) => {
    const candidates = [
      path2.resolve(process.cwd(), "dist", "favicon.ico"),
      path2.resolve(process.cwd(), "public", "favicon.ico")
    ];
    for (const file of candidates) {
      if (fs2.existsSync(file)) {
        res.setHeader("Content-Type", "image/x-icon");
        res.setHeader("Cache-Control", "public, max-age=86400");
        return res.status(200).sendFile(file);
      }
    }
    return res.status(404).end();
  });
  const sendPublicAsset = (res, filename, contentType) => {
    const candidates = [
      path2.resolve(process.cwd(), "dist", filename),
      path2.resolve(process.cwd(), "public", filename)
    ];
    for (const file of candidates) {
      if (fs2.existsSync(file)) {
        res.setHeader("Content-Type", contentType);
        res.setHeader("Cache-Control", "public, max-age=3600");
        res.setHeader("X-Content-Type-Options", "nosniff");
        return res.status(200).sendFile(file);
      }
    }
    return res.status(404).type("text/plain").send("Not found");
  };
  app.get("/sitemap.xml", (_req, res) => sendPublicAsset(res, "sitemap.xml", "application/xml; charset=utf-8"));
  app.get("/manifest.json", (_req, res) => sendPublicAsset(res, "manifest.json", "application/manifest+json; charset=utf-8"));
  app.get("/robots.txt", (_req, res) => sendPublicAsset(res, "robots.txt", "text/plain; charset=utf-8"));
  app.get("/validation-key.txt", (_req, res) => {
    const key = (process.env.VALIDATION_KEY_TXT || process.env.VALADATIONKEYTXT || "").trim();
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.status(key ? 200 : 404).send(key || "validation-key.txt not configured");
  });
  app.use("/api/health", (_req, res) => res.json({ ok: true, piMode: PI_MODE, paidUpgradesAvailable: isPaidRailConfigured(process.env) }));
  app.use("/api", createApiRouter());
  app.use("/api", apiErrorHandler);
  return app;
}
async function main() {
  await initDb();
  if (process.env.AUTO_SEED !== "false") {
    try {
      const [row] = await db.select({ count: sql4`count(*)::int` }).from(gigs);
      if (!row || !row.count) {
        const { runSeed: runSeed2 } = await Promise.resolve().then(() => (init_seed(), seed_exports));
        await runSeed2();
      }
    } catch (err) {
      console.warn("[autoseed] skipped:", err instanceof Error ? err.message : err);
    }
  }
  const app = buildApp();
  if (isProd) {
    serveStatic(app);
  } else {
    await setupVite(app);
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `BazaarWork server running on http://0.0.0.0:${PORT} (PI_MODE=${PI_MODE}, ${isProd ? "production" : "development"})`
    );
  });
}
main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
export {
  buildApp
};
