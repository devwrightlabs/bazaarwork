import { pgTable, text, integer, boolean, timestamp, jsonb, doublePrecision, uniqueIndex } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import { createInsertSchema } from 'drizzle-zod'
import { z } from 'zod'
import { nanoid } from 'nanoid'

const id = () => text('id').primaryKey().$defaultFn(() => nanoid())

export const freelancerStatusEnum = ['none', 'pending', 'approved', 'rejected'] as const
export const orderStatusEnum = [
  'created',
  'funded',
  'in_progress',
  'delivered',
  'revision_requested',
  'completed',
  'disputed',
  'refunded',
  'cancelled',
] as const
export const escrowStatusEnum = ['awaiting_funding', 'held', 'released', 'refunded'] as const
export const milestoneStatusEnum = ['pending', 'funded', 'submitted', 'approved', 'released'] as const
export const reviewerRoleEnum = ['buyer', 'seller'] as const
export const reviewRoleEnum = ['client', 'freelancer'] as const

export const gigSortEnum = ['newest', 'budget_asc', 'budget_desc', 'rating'] as const

export const users = pgTable('users', {
  id: id(),
  piUid: text('pi_uid').notNull().unique(),
  username: text('username').notNull(),
  displayName: text('display_name').notNull(),
  avatar: text('avatar').notNull(),
  bio: text('bio').notNull().default(''),
  country: text('country').notNull().default(''),
  isClient: boolean('is_client').notNull().default(true),
  isFreelancer: boolean('is_freelancer').notNull().default(false),
  freelancerStatus: text('freelancer_status', { enum: freelancerStatusEnum }).notNull().default('none'),
  shopName: text('shop_name'),
  foundingFreelancer: boolean('founding_freelancer').notNull().default(false),
  skills: jsonb('skills').$type<string[]>().notNull().default([]),
  verifiedSkills: jsonb('verified_skills').$type<string[]>().notNull().default([]),
  portfolio: jsonb('portfolio').$type<PortfolioItem[]>().notNull().default([]),
  responseTime: text('response_time').notNull().default('1 hour'),
  level: text('level').notNull().default('New'),
  sellerRating: doublePrecision('seller_rating').notNull().default(0),
  sellerReviewCount: integer('seller_review_count').notNull().default(0),
  clientRating: doublePrecision('client_rating').notNull().default(0),
  clientReviewCount: integer('client_review_count').notNull().default(0),
  completedOrders: integer('completed_orders').notNull().default(0),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const gigs = pgTable('gigs', {
  id: id(),
  sellerId: text('seller_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description').notNull(),
  category: text('category').notNull(),
  image: text('image').notNull(),
  tags: jsonb('tags').$type<string[]>().notNull().default([]),
  packages: jsonb('packages').$type<GigPackages>().notNull(),
  deliveryDays: integer('delivery_days').notNull().default(3),
  active: boolean('active').notNull().default(true),
  featured: boolean('featured').notNull().default(false),
  rating: doublePrecision('rating').notNull().default(0),
  reviewCount: integer('review_count').notNull().default(0),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const savedGigs = pgTable('saved_gigs', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  gigId: text('gig_id').notNull().references(() => gigs.id, { onDelete: 'cascade' }),
  savedAt: timestamp('saved_at').notNull().defaultNow(),
}, (t) => ({
  uniqueUserGig: uniqueIndex('saved_gigs_user_gig_unique').on(t.userId, t.gigId),
}))

export const orders = pgTable('orders', {
  id: id(),
  gigId: text('gig_id').notNull().references(() => gigs.id, { onDelete: 'restrict' }),
  buyerId: text('buyer_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  sellerId: text('seller_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  packageTier: text('package_tier').notNull(),
  title: text('title').notNull(),
  amountPi: doublePrecision('amount_pi').notNull(),
  deliveryDays: integer('delivery_days').notNull(),
  requirements: text('requirements').notNull().default(''),
  status: text('status', { enum: orderStatusEnum }).notNull().default('created'),
  deliveryNote: text('delivery_note'),
  disputeReason: text('dispute_reason'),
  revisionCount: integer('revision_count').notNull().default(0),
  maxRevisions: integer('max_revisions').notNull().default(2),
  revisionNote: text('revision_note'),
  revisionRequestedAt: timestamp('revision_requested_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  fundedAt: timestamp('funded_at'),
  deliveredAt: timestamp('delivered_at'),
  disputedAt: timestamp('disputed_at'),
  completedAt: timestamp('completed_at'),
})

export const escrow = pgTable('escrow', {
  id: id(),
  orderId: text('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }).unique(),
  provider: text('provider').notNull(),
  providerPaymentId: text('provider_payment_id'),
  amountPi: doublePrecision('amount_pi').notNull(),
  status: text('status', { enum: escrowStatusEnum }).notNull().default('awaiting_funding'),
  fundedAt: timestamp('funded_at'),
  releasedAt: timestamp('released_at'),
  refundedAt: timestamp('refunded_at'),
})

export const reviews = pgTable('reviews', {
  id: id(),
  orderId: text('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  gigId: text('gig_id').references(() => gigs.id, { onDelete: 'set null' }),
  authorId: text('author_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  targetId: text('target_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: text('role', { enum: reviewRoleEnum }).notNull(),
  reviewerRole: text('reviewer_role', { enum: reviewerRoleEnum }).notNull().default('buyer'),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull().default(''),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => ({
  uniqueAuthorOrder: uniqueIndex('reviews_order_author_unique').on(t.orderId, t.authorId),
}))


export interface PortfolioItem {
  id?: string
  title: string
  description?: string
  category?: string
  imageUrl?: string
  linkUrl?: string
  url?: string
}

export interface InquiryAttachment {
  name: string
  mimeType: string
  size: number
  url: string
}

export const orderMilestones = pgTable('order_milestones', {
  id: id(),
  orderId: text('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  amountPi: doublePrecision('amount_pi').notNull(),
  dueDays: integer('due_days').notNull().default(2),
  status: text('status', { enum: milestoneStatusEnum }).notNull().default('pending'),
  deliverableNote: text('deliverable_note'),
  submittedAt: timestamp('submitted_at'),
  approvedAt: timestamp('approved_at'),
  releasedAt: timestamp('released_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const inquiries = pgTable('inquiries', {
  id: id(),
  gigId: text('gig_id').references(() => gigs.id, { onDelete: 'set null' }),
  buyerId: text('buyer_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  sellerId: text('seller_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const inquiryMessages = pgTable('inquiry_messages', {
  id: id(),
  inquiryId: text('inquiry_id').notNull().references(() => inquiries.id, { onDelete: 'cascade' }),
  senderId: text('sender_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  body: text('body').notNull(),
  attachments: jsonb('attachments').$type<InquiryAttachment[]>().notNull().default([]),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const freelancerApplications = pgTable('freelancer_applications', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  shopName: text('shop_name').notNull(),
  bio: text('bio').notNull(),
  skills: jsonb('skills').$type<string[]>().notNull().default([]),
  portfolio: jsonb('portfolio').$type<{ title: string; url: string }[]>().notNull().default([]),
  status: text('status', { enum: freelancerStatusEnum }).notNull().default('pending'),
  submittedAt: timestamp('submitted_at').notNull().defaultNow(),
  reviewedAt: timestamp('reviewed_at'),
})

// ---------- Relations ----------

export const usersRelations = relations(users, ({ many }) => ({
  gigs: many(gigs),
}))

export const gigsRelations = relations(gigs, ({ one }) => ({
  seller: one(users, { fields: [gigs.sellerId], references: [users.id] }),
}))

// savedGigs only needs forward relations to user + gig for db.query.savedGigs usage.
export const savedGigsRelations = relations(savedGigs, ({ one }) => ({
  user: one(users, { fields: [savedGigs.userId], references: [users.id] }),
  gig: one(gigs, { fields: [savedGigs.gigId], references: [gigs.id] }),
}))

export const ordersRelations = relations(orders, ({ one }) => ({
  gig: one(gigs, { fields: [orders.gigId], references: [gigs.id] }),
  buyer: one(users, { fields: [orders.buyerId], references: [users.id] }),
  seller: one(users, { fields: [orders.sellerId], references: [users.id] }),
  escrow: one(escrow, { fields: [orders.id], references: [escrow.orderId] }),
}))

// ---------- Types ----------

export type GigPackage = {
  name: string
  description: string
  price: number
  deliveryDays: number
  revisions: number
  features: string[]
}
export type GigPackages = {
  basic: GigPackage
  standard: GigPackage
  pro?: GigPackage
  premium?: GigPackage
}

export type User = typeof users.$inferSelect
export type Gig = typeof gigs.$inferSelect
export type SavedGig = typeof savedGigs.$inferSelect
export type Order = typeof orders.$inferSelect
export type OrderMilestone = typeof orderMilestones.$inferSelect
export type Inquiry = typeof inquiries.$inferSelect
export type InquiryMessage = typeof inquiryMessages.$inferSelect
export type Escrow = typeof escrow.$inferSelect
export type Review = typeof reviews.$inferSelect
export type FreelancerApplication = typeof freelancerApplications.$inferSelect

// ---------- Validation schemas ----------

export const gigPackageSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(''),
  price: z.number().positive(),
  deliveryDays: z.number().int().positive(),
  revisions: z.number().int().min(0),
  features: z.array(z.string()).default([]),
})

export const insertGigSchema = createInsertSchema(gigs, {
  packages: z.object({
    basic: gigPackageSchema,
    standard: gigPackageSchema,
    pro: gigPackageSchema.optional(),
    premium: gigPackageSchema.optional(),
  }).refine((p) => Boolean(p.pro || p.premium), { message: 'Pro package tier is required.' }),
  tags: z.array(z.string()).default([]),
}).omit({ id: true, sellerId: true, rating: true, reviewCount: true, createdAt: true, active: true, featured: true })

export const applicationSchema = z.object({
  shopName: z.string().min(2).max(60),
  bio: z.string().min(20).max(1000),
  skills: z.array(z.string().min(1)).min(1).max(15),
  portfolio: z.array(z.object({ title: z.string().min(1), url: z.string().url() })).max(8).default([]),
})

export const orderMilestoneInputSchema = z.object({
  title: z.string().min(2).max(120),
  description: z.string().max(600).default(''),
  amountPi: z.number().positive(),
  dueDays: z.number().int().positive().default(2),
})

export const createOrderSchema = z.object({
  gigId: z.string().min(1),
  packageTier: z.enum(['basic', 'standard', 'pro', 'premium']),
  requirements: z.string().max(2000).default(''),
  milestones: z.array(orderMilestoneInputSchema).max(6).optional(),
})

export const reviewSchema = z.object({
  orderId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(1000).default(''),
})

export const gigsQuerySchema = z.object({
  category: z.string().max(80).optional(),
  q: z.string().max(200).optional(),
  minBudget: z.coerce.number().positive().optional(),
  maxBudget: z.coerce.number().positive().optional(),
  sort: z.enum(gigSortEnum).optional(),
})
