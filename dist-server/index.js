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
  createOrderSchema: () => createOrderSchema,
  escrow: () => escrow,
  escrowStatusEnum: () => escrowStatusEnum,
  freelancerApplications: () => freelancerApplications,
  freelancerStatusEnum: () => freelancerStatusEnum,
  gigPackageSchema: () => gigPackageSchema,
  gigSortEnum: () => gigSortEnum,
  gigs: () => gigs,
  gigsQuerySchema: () => gigsQuerySchema,
  gigsRelations: () => gigsRelations,
  insertGigSchema: () => insertGigSchema,
  orderStatusEnum: () => orderStatusEnum,
  orders: () => orders,
  ordersRelations: () => ordersRelations,
  reviewRoleEnum: () => reviewRoleEnum,
  reviewSchema: () => reviewSchema,
  reviews: () => reviews,
  savedGigs: () => savedGigs,
  savedGigsRelations: () => savedGigsRelations,
  users: () => users,
  usersRelations: () => usersRelations
});
import { pgTable, text, integer, boolean, timestamp, jsonb, doublePrecision, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { nanoid } from "nanoid";
var id, freelancerStatusEnum, orderStatusEnum, escrowStatusEnum, reviewRoleEnum, gigSortEnum, users, gigs, savedGigs, orders, escrow, reviews, freelancerApplications, usersRelations, gigsRelations, savedGigsRelations, ordersRelations, gigPackageSchema, insertGigSchema, applicationSchema, createOrderSchema, reviewSchema, gigsQuerySchema;
var init_schema = __esm({
  "shared/schema.ts"() {
    id = () => text("id").primaryKey().$defaultFn(() => nanoid());
    freelancerStatusEnum = ["none", "pending", "approved", "rejected"];
    orderStatusEnum = [
      "created",
      "funded",
      "in_progress",
      "delivered",
      "completed",
      "disputed",
      "refunded",
      "cancelled"
    ];
    escrowStatusEnum = ["awaiting_funding", "held", "released", "refunded"];
    reviewRoleEnum = ["client", "freelancer"];
    gigSortEnum = ["newest", "budget_asc", "budget_desc", "rating"];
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
      skills: jsonb("skills").$type().notNull().default([]),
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
      deliveryDays: integer("delivery_days").notNull(),
      requirements: text("requirements").notNull().default(""),
      status: text("status", { enum: orderStatusEnum }).notNull().default("created"),
      deliveryNote: text("delivery_note"),
      disputeReason: text("dispute_reason"),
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
      rating: integer("rating").notNull(),
      comment: text("comment").notNull().default(""),
      createdAt: timestamp("created_at").notNull().defaultNow()
    }, (t) => ({
      uniqueAuthorOrder: uniqueIndex("reviews_order_author_unique").on(t.orderId, t.authorId)
    }));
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
      deliveryDays: z.number().int().positive(),
      revisions: z.number().int().min(0),
      features: z.array(z.string()).default([])
    });
    insertGigSchema = createInsertSchema(gigs, {
      packages: z.object({ basic: gigPackageSchema, standard: gigPackageSchema, premium: gigPackageSchema }),
      tags: z.array(z.string()).default([])
    }).omit({ id: true, sellerId: true, rating: true, reviewCount: true, createdAt: true, active: true, featured: true });
    applicationSchema = z.object({
      shopName: z.string().min(2).max(60),
      bio: z.string().min(20).max(1e3),
      skills: z.array(z.string().min(1)).min(1).max(15),
      portfolio: z.array(z.object({ title: z.string().min(1), url: z.string().url() })).max(8).default([])
    });
    createOrderSchema = z.object({
      gigId: z.string().min(1),
      packageTier: z.enum(["basic", "standard", "premium"]),
      requirements: z.string().max(2e3).default("")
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
  }
});

// server/db.ts
import { sql } from "drizzle-orm";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
async function initDb() {
  if (dbKind === "pg") {
    const { default: pg } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const p = new pg.Pool({ connectionString: _url });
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
    premium: {
      name: "Premium",
      description: "The complete end-to-end solution.",
      price: Math.round(base * 3),
      deliveryDays: days + 4,
      revisions: 10,
      features: ["Everything in Standard", "Full ownership", "Unlimited revisions", "Post-delivery support"]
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
      skills: s.skills,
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
var sellers, gigSeeds;
var init_seed = __esm({
  "server/seed.ts"() {
    init_db();
    init_schema();
    sellers = [
      {
        username: "alexrivera",
        displayName: "Alex Rivera",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Alex",
        level: "Top Rated",
        country: "Philippines",
        bio: "Full-stack developer with 5+ years building Web3 and blockchain apps. Pi Network enthusiast since Day 1.",
        completedOrders: 342,
        responseTime: "1 hour",
        skills: ["React", "Node.js", "Solidity", "TypeScript"],
        rating: 4.9,
        shopName: "Rivera Web3 Studio"
      },
      {
        username: "priyasharma",
        displayName: "Priya Sharma",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Priya",
        level: "Pro",
        country: "India",
        bio: "UI/UX designer crafting clean, modern interfaces for crypto and fintech products.",
        completedOrders: 218,
        responseTime: "2 hours",
        skills: ["Figma", "Webflow", "Branding", "UI/UX"],
        rating: 4.8,
        shopName: "Pixel & Pi Design"
      },
      {
        username: "marcochen",
        displayName: "Marco Chen",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Marco",
        level: "Rising",
        country: "Taiwan",
        bio: "Smart contract auditor and DeFi developer. Building secure blockchain apps.",
        completedOrders: 87,
        responseTime: "3 hours",
        skills: ["Solidity", "Rust", "Audit", "DeFi"],
        rating: 4.7,
        shopName: "ChainGuard Audits"
      },
      {
        username: "fatimaalrashid",
        displayName: "Fatima Al-Rashid",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Fatima",
        level: "Top Rated",
        country: "UAE",
        bio: "Content strategist and crypto copywriter. I make complex ideas simple and compelling.",
        completedOrders: 456,
        responseTime: "30 min",
        skills: ["Copywriting", "SEO", "Content Strategy", "Web3"],
        rating: 5,
        shopName: "Clarity Crypto Content"
      },
      {
        username: "jamesokonkwo",
        displayName: "James Okonkwo",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=James",
        level: "Rising",
        country: "Nigeria",
        bio: "Mobile developer specializing in Pi apps and cross-platform solutions with Flutter.",
        completedOrders: 134,
        responseTime: "2 hours",
        skills: ["Flutter", "Dart", "React Native", "iOS", "Android"],
        rating: 4.6,
        shopName: "Okonkwo Mobile Labs"
      }
    ];
    gigSeeds = [
      { sellerIdx: 0, title: "Build a Full-Stack Pi Network dApp with React & Node.js", description: "I will develop a complete decentralized application on Pi Network, including wallet integration, Pi SDK authentication, and custom smart contract interactions.", category: "development", price: 50, rating: 4.9, reviewCount: 128, deliveryDays: 7, tags: ["Pi Network", "React", "Node.js", "Web3"], image: "https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=600&q=80", featured: true },
      { sellerIdx: 1, title: "Design a Modern Crypto Wallet UI/UX in Figma", description: "Professional UI/UX design for your Pi wallet or crypto app. Includes wireframes, full hi-fi mockups, and developer handoff.", category: "design", price: 30, rating: 4.8, reviewCount: 94, deliveryDays: 4, tags: ["UI Design", "Figma", "Crypto", "Wallet"], image: "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=600&q=80", featured: true },
      { sellerIdx: 2, title: "Smart Contract Audit & Security Review", description: "Thorough security audit of your Solidity or Rust smart contracts. I will identify vulnerabilities, gas optimizations, and provide a detailed report.", category: "development", price: 80, rating: 4.7, reviewCount: 41, deliveryDays: 5, tags: ["Smart Contract", "Security", "Solidity", "Audit"], image: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=600&q=80", featured: false },
      { sellerIdx: 3, title: "Write Compelling Web3 & Crypto Content", description: "SEO-optimized blog posts, whitepapers, and landing page copy for your blockchain project. 100% original, no AI fluff.", category: "writing", price: 15, rating: 5, reviewCount: 203, deliveryDays: 2, tags: ["Content Writing", "Web3", "SEO", "Crypto"], image: "https://images.unsplash.com/photo-1471107340929-a87cd0f5b5f3?w=600&q=80", featured: true },
      { sellerIdx: 4, title: "Build a Cross-Platform Pi App with Flutter", description: "Native-feel mobile app for Pi Network using Flutter. iOS, Android, and web from a single codebase with Pi SDK integration.", category: "development", price: 60, rating: 4.6, reviewCount: 67, deliveryDays: 10, tags: ["Flutter", "Mobile", "Pi Network", "Cross-Platform"], image: "https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=600&q=80", featured: false },
      { sellerIdx: 1, title: "Brand Identity Design for Your Pi Project", description: "Complete branding package: logo, color palette, typography, and brand guidelines. Built for the Web3 era.", category: "design", price: 45, rating: 4.9, reviewCount: 112, deliveryDays: 5, tags: ["Branding", "Logo", "Identity", "Design"], image: "https://images.unsplash.com/photo-1561070791-2526d30994b5?w=600&q=80", featured: false },
      { sellerIdx: 3, title: "Pi Network Marketing Strategy & Community Growth", description: "Full marketing playbook for your Pi project: social media strategy, community management, and growth hacking tactics.", category: "marketing", price: 25, rating: 4.8, reviewCount: 88, deliveryDays: 3, tags: ["Marketing", "Social Media", "Community", "Growth"], image: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=600&q=80", featured: false },
      { sellerIdx: 2, title: "DeFi Protocol Architecture & Technical Consulting", description: "Expert consulting for your DeFi project on Pi Network. Architecture review, tokenomics, and implementation roadmap.", category: "development", price: 120, rating: 4.7, reviewCount: 29, deliveryDays: 3, tags: ["DeFi", "Consulting", "Architecture", "Tokenomics"], image: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=600&q=80", featured: false }
    ];
    if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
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
init_db();
import express2 from "express";
import { ZodError } from "zod";

// server/auth.ts
init_db();
import crypto from "node:crypto";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";

// server/storage.ts
init_db();
init_schema();
import { and, asc, desc, eq, ilike, or, sql as sql2 } from "drizzle-orm";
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
          return asc(basicPriceExpr);
        case "budget_desc":
          return desc(basicPriceExpr);
        case "rating":
          return desc(gigs.rating);
        case "newest":
          return desc(gigs.createdAt);
        default:
          return [desc(gigs.featured), desc(gigs.createdAt)];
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
  }
};

// server/auth.ts
var PgStore = connectPgSimple(session);
function getSessionSecret() {
  const isProd2 = process.env.NODE_ENV === "production";
  if (isProd2 && !process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET must be set in production for secure session signing.");
  }
  return process.env.SESSION_SECRET || "bazaarwork-dev-secret-change-me";
}
function signSessionToken(userId) {
  const sig = crypto.createHmac("sha256", getSessionSecret()).update(userId).digest("hex");
  return `${userId}.${sig}`;
}
function verifySessionToken(token) {
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const userId = token.slice(0, dot);
  const expected = signSessionToken(userId);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return null;
  return crypto.timingSafeEqual(a, b) ? userId : null;
}
function sessionMiddleware() {
  const isProd2 = process.env.NODE_ENV === "production";
  const secret = getSessionSecret();
  const store = dbKind === "pg" && pool != null ? new PgStore({ pool, tableName: "user_sessions", createTableIfMissing: true }) : void 0;
  return session({
    store,
    secret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: isProd2 ? "none" : "lax",
      secure: isProd2,
      maxAge: 1e3 * 60 * 60 * 24 * 30
    }
  });
}
var attachUser = async (req, _res, next) => {
  let userId;
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    const verified = verifySessionToken(token);
    if (verified) userId = verified;
  }
  if (!userId && req.session.userId) {
    userId = req.session.userId;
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
var DEFAULT_APP_STUDIO_AUTH_URL = "https://backend.appstudio-u7cm9zhmha0ruwv8.piappengine.com/pi/auth/v1/login";
var PI_API_BASE = process.env.PI_API_BASE || "https://api.minepi.com";
function getAppStudioAuthUrl() {
  return process.env.PI_APP_STUDIO_AUTH_URL || DEFAULT_APP_STUDIO_AUTH_URL;
}
var PiAuthError = class extends Error {
  status;
  constructor(message, status = 401) {
    super(message);
    this.status = status;
  }
};
async function exchangePiAccessToken(accessToken, authUrl = getAppStudioAuthUrl()) {
  const token = typeof accessToken === "string" ? accessToken.trim() : "";
  if (!token) {
    throw new PiAuthError("Pi authentication requires a valid accessToken.", 401);
  }
  let res;
  try {
    res = await fetch(authUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessToken: token })
    });
  } catch {
    throw new PiAuthError("Pi App Studio authentication service is unreachable.", 401);
  }
  if (res.status !== 200) {
    throw new PiAuthError(`Pi App Studio authentication failed (${res.status}).`, 401);
  }
  const data = await res.json().catch(() => null);
  const uid = typeof data?.user?.uid === "string" ? data.user.uid.trim() : "";
  const username = typeof data?.user?.username === "string" ? data.user.username.trim() : "";
  if (!uid || !username) {
    throw new PiAuthError("Pi App Studio returned an invalid user identity.", 401);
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
async function piFetch(path2, init) {
  const res = await fetch(`${PI_API_BASE}${path2}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Key ${requireApiKey()}`, ...init.headers || {} }
  });
  if (!res.ok) throw new Error(`Pi Platform request failed ${path2} (${res.status})`);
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
  const isActiveUndelivered = (order.status === "funded" || order.status === "in_progress") && deliveredDate === null;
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

// server/routes.ts
init_schema();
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
function publicUser(u) {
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
    skills: u.skills,
    level: u.level,
    responseTime: u.responseTime,
    sellerRating: u.sellerRating,
    sellerReviewCount: u.sellerReviewCount,
    clientRating: u.clientRating,
    clientReviewCount: u.clientReviewCount,
    completedOrders: u.completedOrders
  };
}
function createApiRouter() {
  const router = Router();
  router.use(attachUser);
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
      req.session.userId = user.id;
      const sessionToken = signSessionToken(user.id);
      return res.json({ user, sessionToken, piMode: "live" });
    } catch (err) {
      const status = err instanceof PiAuthError ? err.status : 401;
      const message = err instanceof Error ? err.message : "Pi authentication failed.";
      return res.status(status).json({ error: message });
    }
  });
  router.post("/auth/pi", handlePiAuth);
  router.post("/auth/login", handlePiAuth);
  router.get(
    "/auth/me",
    h(async (req, res) => {
      res.json({ user: req.currentUser ?? null, piMode: "live" });
    })
  );
  router.post(
    "/auth/logout",
    h(async (req, res) => {
      await new Promise((resolve) => req.session.destroy(() => resolve()));
      res.json({ ok: true });
    })
  );
  const profilePatch = z2.object({
    displayName: z2.string().min(2).max(60).optional(),
    bio: z2.string().max(1e3).optional(),
    country: z2.string().max(60).optional(),
    avatar: z2.string().url().optional(),
    isClient: z2.boolean().optional()
  });
  router.patch(
    "/me",
    requireAuth,
    h(async (req, res) => {
      const patch = profilePatch.parse(req.body);
      const user = await storage.updateUser(req.currentUser.id, patch);
      res.json({ user });
    })
  );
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
      const params = gigsQuerySchema.parse({
        category: req.query.category,
        q: req.query.q,
        minBudget: req.query.minBudget,
        maxBudget: req.query.maxBudget,
        sort: req.query.sort
      });
      const gigs2 = await storage.listGigs(params);
      res.json(gigs2.map((g) => ({ ...g, seller: publicUser(g.seller) })));
    })
  );
  router.get(
    "/gigs/:id",
    h(async (req, res) => {
      const gig = await storage.getGig(String(req.params.id));
      if (!gig) return res.status(404).json({ error: "Gig not found." });
      const reviews2 = await storage.listReviewsForGig(gig.id);
      res.json({ ...gig, seller: publicUser(gig.seller), reviews: reviews2 });
    })
  );
  router.post(
    "/gigs",
    requireApprovedFreelancer,
    h(async (req, res) => {
      const data = insertGigSchema.parse(req.body);
      const gig = await storage.createGig(req.currentUser.id, {
        title: data.title,
        description: data.description,
        category: data.category,
        image: data.image,
        tags: data.tags ?? [],
        packages: data.packages,
        deliveryDays: data.deliveryDays ?? 3
      });
      res.status(201).json({ gig });
    })
  );
  router.get(
    "/me/gigs",
    requireAuth,
    h(async (req, res) => {
      const gigs2 = await storage.listGigs({ sellerId: req.currentUser.id, activeOnly: false });
      res.json(gigs2.map((g) => ({ ...g, seller: publicUser(g.seller) })));
    })
  );
  router.get(
    "/me/saved",
    requireAuth,
    h(async (req, res) => {
      const gigs2 = await storage.listSavedGigs(req.currentUser.id);
      res.json(gigs2.map((g) => ({ ...g, seller: publicUser(g.seller) })));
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
  router.get(
    "/users/:id",
    h(async (req, res) => {
      const user = await storage.getUser(String(req.params.id));
      if (!user) return res.status(404).json({ error: "User not found." });
      const gigs2 = await storage.listGigs({ sellerId: user.id });
      const reviews2 = await storage.listReviewsForUser(user.id);
      res.json({
        user: publicUser(user),
        gigs: gigs2.map((g) => ({ ...g, seller: publicUser(g.seller) })),
        reviews: reviews2
      });
    })
  );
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
      res.json({ order: { ...order, buyerProtection: getBuyerProtectionStatus(order) } });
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
      const pkg = gig.packages[data.packageTier];
      const order = await storage.createOrder({
        gigId: gig.id,
        buyerId: req.currentUser.id,
        sellerId: gig.sellerId,
        packageTier: data.packageTier,
        title: gig.title,
        amountPi: pkg.price,
        deliveryDays: pkg.deliveryDays,
        requirements: data.requirements,
        status: "created"
      });
      await storage.createEscrow({
        orderId: order.id,
        provider: PI_MODE,
        amountPi: pkg.price,
        status: "awaiting_funding"
      });
      res.status(201).json({ order, piMode: PI_MODE });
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
      const updated = await storage.updateOrder(order.id, { status: "in_progress", fundedAt: /* @__PURE__ */ new Date() });
      res.json({ order: updated });
    })
  );
  router.post(
    "/orders/:id/deliver",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "seller");
      if (!order) return;
      if (!["funded", "in_progress"].includes(order.status)) {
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
      if (!["funded", "in_progress", "delivered"].includes(order.status)) {
        return res.status(400).json({ error: "Only active orders can be disputed." });
      }
      const reason = z2.string().min(4).max(1e3).parse(req.body?.reason ?? "");
      const updated = await storage.updateOrder(order.id, { status: "disputed", disputeReason: reason, disputedAt: /* @__PURE__ */ new Date() });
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
      if (!["funded", "in_progress", "delivered", "disputed"].includes(order.status)) {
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
        rating: data.rating,
        comment: data.comment
      });
      await storage.recomputeUserRating(targetId, role);
      if (isBuyer) await storage.recomputeGigRating(order.gigId);
      res.status(201).json({ review });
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
var root = process.cwd();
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
      res.status(200).set({ "Content-Type": "text/html" }).end(template);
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
  app.use((_req, res) => {
    res.sendFile(path.resolve(dist, "index.html"));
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
    res.setHeader(
      "Content-Security-Policy",
      [
        "default-src 'self'",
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
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });
  app.use(sessionMiddleware());
  app.use("/api/health", (_req, res) => res.json({ ok: true, piMode: PI_MODE }));
  app.use("/api", createApiRouter());
  app.use("/api", (err, _req, res, _next) => {
    if (err instanceof ZodError) {
      return res.status(400).json({ error: "Validation failed.", details: err.flatten() });
    }
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    console.error("[api error]", message);
    res.status(400).json({ error: message });
  });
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
