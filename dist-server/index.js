var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server/index.ts
import express2 from "express";
import { ZodError } from "zod";

// server/db.ts
import { sql } from "drizzle-orm";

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
  gigs: () => gigs,
  gigsRelations: () => gigsRelations,
  insertGigSchema: () => insertGigSchema,
  orderStatusEnum: () => orderStatusEnum,
  orders: () => orders,
  ordersRelations: () => ordersRelations,
  reviewRoleEnum: () => reviewRoleEnum,
  reviewSchema: () => reviewSchema,
  reviews: () => reviews,
  users: () => users,
  usersRelations: () => usersRelations
});
import { pgTable, text, integer, boolean, timestamp, jsonb, doublePrecision, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { nanoid } from "nanoid";
var id = () => text("id").primaryKey().$defaultFn(() => nanoid());
var freelancerStatusEnum = ["none", "pending", "approved", "rejected"];
var orderStatusEnum = [
  "created",
  "funded",
  "in_progress",
  "delivered",
  "completed",
  "disputed",
  "refunded",
  "cancelled"
];
var escrowStatusEnum = ["awaiting_funding", "held", "released", "refunded"];
var reviewRoleEnum = ["client", "freelancer"];
var users = pgTable("users", {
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
var gigs = pgTable("gigs", {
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
var orders = pgTable("orders", {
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
  completedAt: timestamp("completed_at")
});
var escrow = pgTable("escrow", {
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
var reviews = pgTable("reviews", {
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
var freelancerApplications = pgTable("freelancer_applications", {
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
var usersRelations = relations(users, ({ many }) => ({
  gigs: many(gigs)
}));
var gigsRelations = relations(gigs, ({ one }) => ({
  seller: one(users, { fields: [gigs.sellerId], references: [users.id] })
}));
var ordersRelations = relations(orders, ({ one }) => ({
  gig: one(gigs, { fields: [orders.gigId], references: [gigs.id] }),
  buyer: one(users, { fields: [orders.buyerId], references: [users.id] }),
  seller: one(users, { fields: [orders.sellerId], references: [users.id] }),
  escrow: one(escrow, { fields: [orders.id], references: [escrow.orderId] })
}));
var gigPackageSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(""),
  price: z.number().positive(),
  deliveryDays: z.number().int().positive(),
  revisions: z.number().int().min(0),
  features: z.array(z.string()).default([])
});
var insertGigSchema = createInsertSchema(gigs, {
  packages: z.object({ basic: gigPackageSchema, standard: gigPackageSchema, premium: gigPackageSchema }),
  tags: z.array(z.string()).default([])
}).omit({ id: true, sellerId: true, rating: true, reviewCount: true, createdAt: true, active: true, featured: true });
var applicationSchema = z.object({
  shopName: z.string().min(2).max(60),
  bio: z.string().min(20).max(1e3),
  skills: z.array(z.string().min(1)).min(1).max(15),
  portfolio: z.array(z.object({ title: z.string().min(1), url: z.string().url() })).max(8).default([])
});
var createOrderSchema = z.object({
  gigId: z.string().min(1),
  packageTier: z.enum(["basic", "standard", "premium"]),
  requirements: z.string().max(2e3).default("")
});
var reviewSchema = z.object({
  orderId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(1e3).default("")
});

// server/db.ts
import { mkdir, readdir, readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
var _url = process.env.DATABASE_URL ?? "";
var dbKind = /^postgres(ql)?:\/\//i.test(_url) ? "pg" : "pglite";
var db = null;
var pool = null;
async function initDb() {
  if (dbKind === "pg") {
    const { default: pg } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const p = new pg.Pool({ connectionString: _url });
    pool = p;
    db = drizzle(p, { schema: schema_exports });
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
  if (dbKind !== "pglite") return;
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
  console.log("[db] Schema ensured via pglite migration.");
}

// server/auth.ts
import session from "express-session";
import connectPgSimple from "connect-pg-simple";

// server/storage.ts
import { and, desc, eq, ilike, or, sql as sql2 } from "drizzle-orm";
var AVATAR_BASE = "https://api.dicebear.com/7.x/bottts-neutral/svg?seed=";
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
    return db.query.gigs.findMany({
      where: conditions.length ? and(...conditions) : void 0,
      with: { seller: true },
      orderBy: [desc(gigs.featured), desc(gigs.createdAt)]
    });
  },
  async getGig(id2) {
    return db.query.gigs.findFirst({ where: eq(gigs.id, id2), with: { seller: true } });
  },
  async createGig(sellerId, data) {
    const [row] = await db.insert(gigs).values({ ...data, sellerId }).returning();
    return row;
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
function sessionMiddleware() {
  const isProd2 = process.env.NODE_ENV === "production";
  if (isProd2 && !process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET must be set in production for secure session signing.");
  }
  const secret = process.env.SESSION_SECRET || "bazaarwork-dev-secret-change-me";
  const store = dbKind === "pg" && pool != null ? new PgStore({ pool, tableName: "user_sessions", createTableIfMissing: true }) : void 0;
  return session({
    store,
    secret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 1e3 * 60 * 60 * 24 * 30
    }
  });
}
var attachUser = async (req, _res, next) => {
  if (req.session.userId) {
    const user = await storage.getUser(req.session.userId);
    if (user) req.currentUser = user;
    else req.session.userId = void 0;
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
var mockAuth = {
  mode: "mock",
  async verify(payload) {
    const p = payload ?? {};
    const username = (p.username || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (!username || username.length < 3) {
      throw new Error("A username of at least 3 characters is required for mock sign-in.");
    }
    return { piUid: `mock_${username}`, username };
  }
};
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
var PI_API_BASE = process.env.PI_API_BASE || "https://api.minepi.com";
function requireApiKey() {
  const key = process.env.PI_API_KEY;
  if (!key) {
    throw new Error(
      "Live Pi mode requires PI_API_KEY (from the Pi Developer Portal). Set it as a secret or switch PI_MODE=mock."
    );
  }
  return key;
}
var liveAuth = {
  mode: "live",
  async verify(payload) {
    const p = payload ?? {};
    if (!p.accessToken) throw new Error("Live sign-in requires a Pi accessToken from the Pi SDK.");
    const res = await fetch(`${PI_API_BASE}/v2/me`, {
      headers: { Authorization: `Bearer ${p.accessToken}` }
    });
    if (!res.ok) throw new Error(`Pi /me verification failed (${res.status}).`);
    const me = await res.json();
    return { piUid: me.uid, username: me.username };
  }
};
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
var piAuth = PI_MODE === "live" ? liveAuth : mockAuth;
var piPayments = PI_MODE === "live" ? livePayments : mockPayments;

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
  router.post(
    "/auth/login",
    h(async (req, res) => {
      const identity = await piAuth.verify(req.body?.payload ?? req.body);
      let user = await storage.getUserByPiUid(identity.piUid);
      if (!user) user = await storage.createUserFromPi(identity.piUid, identity.username);
      req.session.userId = user.id;
      res.json({ user, piMode: PI_MODE });
    })
  );
  router.get(
    "/auth/me",
    h(async (req, res) => {
      res.json({ user: req.currentUser ?? null, piMode: PI_MODE });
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
      const category = typeof req.query.category === "string" ? req.query.category : void 0;
      const q = typeof req.query.q === "string" ? req.query.q : void 0;
      const gigs2 = await storage.listGigs({ category, q });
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
      res.json({ order });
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
    "/orders/:id/dispute",
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "any");
      if (!order) return;
      if (!["in_progress", "delivered"].includes(order.status)) {
        return res.status(400).json({ error: "Only active orders can be disputed." });
      }
      const reason = z2.string().min(4).max(1e3).parse(req.body?.reason ?? "");
      const updated = await storage.updateOrder(order.id, { status: "disputed", disputeReason: reason });
      res.json({ order: updated });
    })
  );
  router.post(
    "/orders/:id/refund",
    requireAuth,
    // Refunds are seller-initiated only: the seller may voluntarily return escrow to
    // the buyer (e.g. they cannot deliver, or to resolve a dispute). Buyers must not be
    // able to unilaterally reclaim funded escrow while work is in progress or delivered.
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, "seller");
      if (!order) return;
      if (!["in_progress", "delivered", "disputed"].includes(order.status)) {
        return res.status(400).json({ error: "This order cannot be refunded." });
      }
      const buyer = await storage.getUser(order.buyerId);
      await piPayments.refund({
        uid: buyer.piUid,
        amountPi: order.amountPi,
        memo: `BazaarWork escrow refund for ${order.title}`,
        metadata: { orderId: order.id }
      });
      await storage.updateEscrow(order.id, { status: "refunded", refundedAt: /* @__PURE__ */ new Date() });
      const updated = await storage.updateOrder(order.id, { status: "refunded" });
      res.json({ order: updated });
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
var isProd = process.env.NODE_ENV === "production";
var PORT = Number(process.env.PORT) || 5e3;
function buildApp() {
  const app = express2();
  app.set("trust proxy", 1);
  app.use(express2.json({ limit: "1mb" }));
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    const isDev = process.env.NODE_ENV !== "production";
    const connectSrc = ["'self'", "https://api.minepi.com", "https://sdk.minepi.com"];
    if (isDev) connectSrc.push("ws:", "wss:");
    const scriptSrc = isDev ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://sdk.minepi.com" : "script-src 'self' 'unsafe-inline' https://sdk.minepi.com";
    res.setHeader(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        scriptSrc,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: https:",
        `connect-src ${connectSrc.join(" ")}`,
        "frame-src 'self' https://sdk.minepi.com",
        "frame-ancestors 'self' https://*.pi https://*.minepi.com https://*.replit.dev https://*.replit.app https://*.repl.co"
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
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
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
