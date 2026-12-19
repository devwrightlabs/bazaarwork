import { Router, type Request, type Response, type NextFunction } from 'express'
import { z } from 'zod'
import { storage } from './storage'
import { piPayments, PI_MODE } from './pi'
import { exchangePiAccessToken, PiAuthError } from './pi/live'
import { getBuyerProtectionStatus } from '../shared/buyerProtection'
import { attachUser, requireAuth, requireApprovedFreelancer, signSessionToken } from './auth'
import {
  insertGigSchema,
  applicationSchema,
  createOrderSchema,
  reviewSchema,
  gigsQuerySchema,
  type GigPackages,
} from '../shared/schema'

export const CATEGORIES = [
  { id: '1', name: 'Development', icon: '💻', slug: 'development' },
  { id: '2', name: 'Design', icon: '🎨', slug: 'design' },
  { id: '3', name: 'Writing', icon: '✍️', slug: 'writing' },
  { id: '4', name: 'Marketing', icon: '📣', slug: 'marketing' },
  { id: '5', name: 'Video', icon: '🎬', slug: 'video' },
  { id: '6', name: 'Music', icon: '🎵', slug: 'music' },
  { id: '7', name: 'Translation', icon: '🌐', slug: 'translation' },
  { id: '8', name: 'Business', icon: '📊', slug: 'business' },
]

const PACKAGE_TIERS = ['basic', 'standard', 'premium'] as const

function h(fn: (req: Request, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next)
}

function publicUser(u: {
  id: string
  username: string
  displayName: string
  avatar: string
  bio: string
  country: string
  isFreelancer: boolean
  freelancerStatus: string
  shopName: string | null
  skills: string[]
  level: string
  responseTime: string
  sellerRating: number
  sellerReviewCount: number
  clientRating: number
  clientReviewCount: number
  completedOrders: number
}) {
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
    completedOrders: u.completedOrders,
  }
}

export function createApiRouter(): Router {
  const router = Router()
  router.use(attachUser)

  // ---------- Auth ----------
  const handlePiAuth = h(async (req, res) => {
    // Extract ONLY accessToken; explicitly ignore any client-supplied uid, username, user, query params, or headers.
    const rawBody = req.body as { accessToken?: unknown; payload?: { accessToken?: unknown } } | undefined
    const accessToken =
      typeof rawBody?.accessToken === 'string'
        ? rawBody.accessToken
        : typeof rawBody?.payload?.accessToken === 'string'
          ? rawBody.payload.accessToken
          : ''

    if (!accessToken.trim()) {
      return res.status(401).json({ error: 'Pi sign-in requires a valid Pi accessToken.' })
    }

    try {
      const identity = await exchangePiAccessToken(accessToken)
      let user = await storage.getUserByPiUid(identity.piUid)
      if (!user) {
        user = await storage.createUserFromPi(identity.piUid, identity.username)
      } else if (user.username !== identity.username) {
        user = await storage.updateUser(user.id, { username: identity.username })
      }
      req.session.userId = user.id
      const sessionToken = signSessionToken(user.id)
      return res.json({ user, sessionToken, piMode: 'live' })
    } catch (err) {
      const status = err instanceof PiAuthError ? err.status : 401
      const message = err instanceof Error ? err.message : 'Pi authentication failed.'
      return res.status(status).json({ error: message })
    }
  })

  router.post('/auth/pi', handlePiAuth)
  router.post('/auth/login', handlePiAuth)

  router.get(
    '/auth/me',
    h(async (req, res) => {
      res.json({ user: req.currentUser ?? null, piMode: 'live' })
    }),
  )

  router.post(
    '/auth/logout',
    h(async (req, res) => {
      await new Promise<void>((resolve) => req.session.destroy(() => resolve()))
      res.json({ ok: true })
    }),
  )

  // ---------- Profile / roles ----------
  const profilePatch = z.object({
    displayName: z.string().min(2).max(60).optional(),
    bio: z.string().max(1000).optional(),
    country: z.string().max(60).optional(),
    avatar: z.string().url().optional(),
    isClient: z.boolean().optional(),
  })

  router.patch(
    '/me',
    requireAuth,
    h(async (req, res) => {
      const patch = profilePatch.parse(req.body)
      const user = await storage.updateUser(req.currentUser!.id, patch)
      res.json({ user })
    }),
  )

  // ---------- Freelancer onboarding + vetting ----------
  router.post(
    '/freelancer/apply',
    requireAuth,
    h(async (req, res) => {
      const data = applicationSchema.parse(req.body)
      await storage.createApplication({ ...data, userId: req.currentUser!.id, status: 'pending' })
      const user = await storage.updateUser(req.currentUser!.id, {
        shopName: data.shopName,
        bio: data.bio,
        skills: data.skills,
        portfolio: data.portfolio,
        freelancerStatus: 'pending',
      })
      res.json({ user })
    }),
  )

  // Simulated vetting review. In live mode this would be a human/automated review queue;
  // in mock mode we run lightweight checks and auto-decide.
  router.post(
    '/freelancer/vet',
    requireAuth,
    h(async (req, res) => {
      const app = await storage.getLatestApplication(req.currentUser!.id)
      if (!app) return res.status(400).json({ error: 'Submit a freelancer application first.' })
      const passes = app.bio.length >= 20 && app.skills.length >= 1 && app.shopName.length >= 2
      const status = passes ? 'approved' : 'rejected'
      const user = await storage.updateUser(req.currentUser!.id, {
        freelancerStatus: status,
        isFreelancer: passes,
        level: passes ? 'Rising' : req.currentUser!.level,
      })
      res.json({ user, vetting: { status } })
    }),
  )

  // ---------- Categories ----------
  router.get(
    '/categories',
    h(async (_req, res) => {
      const all = await storage.listGigs({})
      const counts = new Map<string, number>()
      for (const g of all) counts.set(g.category, (counts.get(g.category) ?? 0) + 1)
      res.json(CATEGORIES.map((c) => ({ ...c, gigCount: counts.get(c.slug) ?? 0 })))
    }),
  )

  // ---------- Gigs ----------
  router.get(
    '/gigs',
    h(async (req, res) => {
      const params = gigsQuerySchema.parse({
        category: req.query.category,
        q: req.query.q,
        minBudget: req.query.minBudget,
        maxBudget: req.query.maxBudget,
        sort: req.query.sort,
      })
      const gigs = await storage.listGigs(params)
      res.json(gigs.map((g) => ({ ...g, seller: publicUser(g.seller) })))
    }),
  )

  router.get(
    '/gigs/:id',
    h(async (req, res) => {
      const gig = await storage.getGig(String(req.params.id))
      if (!gig) return res.status(404).json({ error: 'Gig not found.' })
      const reviews = await storage.listReviewsForGig(gig.id)
      res.json({ ...gig, seller: publicUser(gig.seller), reviews })
    }),
  )

  router.post(
    '/gigs',
    requireApprovedFreelancer,
    h(async (req, res) => {
      const data = insertGigSchema.parse(req.body)
      const gig = await storage.createGig(req.currentUser!.id, {
        title: data.title,
        description: data.description,
        category: data.category,
        image: data.image,
        tags: data.tags ?? [],
        packages: data.packages as GigPackages,
        deliveryDays: data.deliveryDays ?? 3,
      })
      res.status(201).json({ gig })
    }),
  )

  router.get(
    '/me/gigs',
    requireAuth,
    h(async (req, res) => {
      const gigs = await storage.listGigs({ sellerId: req.currentUser!.id, activeOnly: false })
      res.json(gigs.map((g) => ({ ...g, seller: publicUser(g.seller) })))
    }),
  )

  // ---------- Saved gigs (bookmarks) ----------
  router.get(
    '/me/saved',
    requireAuth,
    h(async (req, res) => {
      const gigs = await storage.listSavedGigs(req.currentUser!.id)
      res.json(gigs.map((g) => ({ ...g, seller: publicUser(g.seller) })))
    }),
  )

  router.get(
    '/me/saved/ids',
    requireAuth,
    h(async (req, res) => {
      const ids = await storage.listSavedGigIds(req.currentUser!.id)
      res.json(ids)
    }),
  )

  router.post(
    '/me/saved/:gigId',
    requireAuth,
    h(async (req, res) => {
      const gigId = String(req.params.gigId)
      const gig = await storage.getGig(gigId)
      if (!gig) return res.status(404).json({ error: 'Gig not found.' })
      await storage.saveGig(req.currentUser!.id, gigId)
      res.status(201).json({ saved: true, gigId })
    }),
  )

  router.delete(
    '/me/saved/:gigId',
    requireAuth,
    h(async (req, res) => {
      const gigId = String(req.params.gigId)
      await storage.unsaveGig(req.currentUser!.id, gigId)
      res.json({ saved: false, gigId })
    }),
  )

  // ---------- Users (public profiles) ----------
  router.get(
    '/users/:id',
    h(async (req, res) => {
      const user = await storage.getUser(String(req.params.id))
      if (!user) return res.status(404).json({ error: 'User not found.' })
      const gigs = await storage.listGigs({ sellerId: user.id })
      const reviews = await storage.listReviewsForUser(user.id)
      res.json({
        user: publicUser(user),
        gigs: gigs.map((g) => ({ ...g, seller: publicUser(g.seller) })),
        reviews,
      })
    }),
  )

  // ---------- Orders ----------
  router.get(
    '/orders',
    requireAuth,
    h(async (req, res) => {
      const [asBuyer, asSeller] = await Promise.all([
        storage.listOrdersForBuyer(req.currentUser!.id),
        storage.listOrdersForSeller(req.currentUser!.id),
      ])
      res.json({ asBuyer, asSeller })
    }),
  )

  router.get(
    '/orders/:id',
    requireAuth,
    h(async (req, res) => {
      const order = await storage.getOrder(String(req.params.id))
      if (!order) return res.status(404).json({ error: 'Order not found.' })
      if (order.buyerId !== req.currentUser!.id && order.sellerId !== req.currentUser!.id) {
        return res.status(403).json({ error: 'You do not have access to this order.' })
      }
      res.json({ order: { ...order, buyerProtection: getBuyerProtectionStatus(order) } })
    }),
  )

  router.post(
    '/orders',
    requireAuth,
    h(async (req, res) => {
      const data = createOrderSchema.parse(req.body)
      const gig = await storage.getGig(data.gigId)
      if (!gig) return res.status(404).json({ error: 'Gig not found.' })
      if (gig.sellerId === req.currentUser!.id) {
        return res.status(400).json({ error: 'You cannot order your own gig.' })
      }
      const pkg = (gig.packages as GigPackages)[data.packageTier]
      const order = await storage.createOrder({
        gigId: gig.id,
        buyerId: req.currentUser!.id,
        sellerId: gig.sellerId,
        packageTier: data.packageTier,
        title: gig.title,
        amountPi: pkg.price,
        deliveryDays: pkg.deliveryDays,
        requirements: data.requirements,
        status: 'created',
      })
      await storage.createEscrow({
        orderId: order.id,
        provider: PI_MODE,
        amountPi: pkg.price,
        status: 'awaiting_funding',
      })
      res.status(201).json({ order, piMode: PI_MODE })
    }),
  )

  async function loadOrderForParty(req: Request, res: Response, party: 'buyer' | 'seller' | 'any') {
    const order = await storage.getOrder(String(req.params.id))
    if (!order) {
      res.status(404).json({ error: 'Order not found.' })
      return null
    }
    const uid = req.currentUser!.id
    const isBuyer = order.buyerId === uid
    const isSeller = order.sellerId === uid
    if (party === 'buyer' && !isBuyer) {
      res.status(403).json({ error: 'Only the buyer can do that.' })
      return null
    }
    if (party === 'seller' && !isSeller) {
      res.status(403).json({ error: 'Only the seller can do that.' })
      return null
    }
    if (party === 'any' && !isBuyer && !isSeller) {
      res.status(403).json({ error: 'You do not have access to this order.' })
      return null
    }
    return order
  }

  // Live U2A approval/completion hooks (no-ops in mock mode)
  router.post(
    '/orders/:id/approve-payment',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'buyer')
      if (!order) return
      const paymentId = String(req.body?.paymentId ?? '')
      await piPayments.approve(paymentId)
      await storage.updateEscrow(order.id, { providerPaymentId: paymentId })
      res.json({ ok: true })
    }),
  )

  router.post(
    '/orders/:id/fund',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'buyer')
      if (!order) return
      if (order.status !== 'created') return res.status(400).json({ error: 'Order is already funded.' })
      if (PI_MODE === 'live') {
        const paymentId = String(req.body?.paymentId ?? '')
        const txid = String(req.body?.txid ?? '')
        if (!paymentId || !txid) return res.status(400).json({ error: 'Live funding requires paymentId and txid.' })
        await piPayments.complete(paymentId, txid)
        await storage.updateEscrow(order.id, { providerPaymentId: paymentId })
      }
      await storage.updateEscrow(order.id, { status: 'held', fundedAt: new Date() })
      const updated = await storage.updateOrder(order.id, { status: 'in_progress', fundedAt: new Date() })
      res.json({ order: updated })
    }),
  )

  router.post(
    '/orders/:id/deliver',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'seller')
      if (!order) return
      if (!['funded', 'in_progress'].includes(order.status)) {
        return res.status(400).json({ error: 'Order must be funded and in progress to deliver.' })
      }
      const note = z.string().max(2000).default('').parse(req.body?.deliveryNote ?? '')
      const updated = await storage.updateOrder(order.id, {
        status: 'delivered',
        deliveryNote: note,
        deliveredAt: new Date(),
      })
      res.json({ order: updated })
    }),
  )

  router.post(
    '/orders/:id/complete',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'buyer')
      if (!order) return
      if (order.status !== 'delivered') {
        return res.status(400).json({ error: 'Order must be delivered before you can release payment.' })
      }
      const seller = await storage.getUser(order.sellerId)
      await piPayments.payout({
        uid: seller!.piUid,
        amountPi: order.amountPi,
        memo: `BazaarWork escrow release for ${order.title}`,
        metadata: { orderId: order.id },
      })
      await storage.updateEscrow(order.id, { status: 'released', releasedAt: new Date() })
      const updated = await storage.updateOrder(order.id, { status: 'completed', completedAt: new Date() })
      await storage.updateUser(order.sellerId, { completedOrders: (seller!.completedOrders ?? 0) + 1 })
      res.json({ order: updated })
    }),
  )

  router.post(
    '/orders/:id/cancel',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'buyer')
      if (!order) return
      if (order.status !== 'created') {
        return res.status(400).json({ error: 'Only unfunded orders can be cancelled.' })
      }
      const updated = await storage.updateOrder(order.id, { status: 'cancelled' })
      res.json({ order: updated })
    }),
  )

  router.post(
    '/orders/:id/dispute',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'any')
      if (!order) return
      if (!['funded', 'in_progress', 'delivered'].includes(order.status)) {
        return res.status(400).json({ error: 'Only active orders can be disputed.' })
      }
      const reason = z.string().min(4).max(1000).parse(req.body?.reason ?? '')
      const updated = await storage.updateOrder(order.id, { status: 'disputed', disputeReason: reason, disputedAt: new Date() })
      res.json({ order: updated })
    }),
  )

  router.post(
    '/orders/:id/refund',
    requireAuth,
    // Refunds support both seller voluntary refunds AND Buyer-Protection refunds:
    // - Sellers may voluntarily refund funded/in_progress/delivered/disputed orders.
    // - Buyers may claim a direct 100% Buyer-Protection escrow refund when:
    //   (1) the order is funded/in_progress and past its delivery deadline (overdue non-delivery), or
    //   (2) the order is in 'disputed' status (so buyers are never trapped by an unresponsive seller).
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'any')
      if (!order) return
      if (!['funded', 'in_progress', 'delivered', 'disputed'].includes(order.status)) {
        return res.status(400).json({ error: 'This order cannot be refunded.' })
      }

      const isSeller = order.sellerId === req.currentUser!.id
      const protection = getBuyerProtectionStatus(order)

      if (!isSeller && !protection.eligibleForBuyerRefund) {
        return res.status(400).json({
          error: protection.inReviewWindow
            ? protection.summary
            : order.status === 'delivered'
              ? 'Open a dispute first to initiate the 48-hour seller-response and review window.'
              : 'Buyer-Protection refund is available once the delivery deadline passes or after opening a dispute.',
          reviewWindowEndsAt: protection.reviewWindowEndsAt,
        })
      }

      const refundInitiator = isSeller ? 'seller' : 'buyer_protection'
      const reasonText = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 1000) : ''
      const buyer = await storage.getUser(order.buyerId)
      await piPayments.refund({
        uid: buyer!.piUid,
        amountPi: order.amountPi,
        memo: `BazaarWork ${isSeller ? 'escrow' : 'buyer-protection'} refund for ${order.title}`,
        metadata: { orderId: order.id, initiator: refundInitiator },
      })
      await storage.updateEscrow(order.id, { status: 'refunded', refundedAt: new Date() })
      const updated = await storage.updateOrder(order.id, {
        status: 'refunded',
        ...(reasonText && !order.disputeReason ? { disputeReason: reasonText } : {}),
      })
      res.json({ order: updated, refundInitiator })
    }),
  )

  // ---------- Reviews (double-sided) ----------
  router.post(
    '/orders/:id/review',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'any')
      if (!order) return
      if (order.status !== 'completed') {
        return res.status(400).json({ error: 'You can only review completed orders.' })
      }
      const data = reviewSchema.parse({ ...req.body, orderId: order.id })
      const existing = await storage.getReviewForOrderByAuthor(order.id, req.currentUser!.id)
      if (existing) return res.status(409).json({ error: 'You already reviewed this order.' })

      const isBuyer = order.buyerId === req.currentUser!.id
      const role = isBuyer ? 'freelancer' : 'client'
      const targetId = isBuyer ? order.sellerId : order.buyerId
      const review = await storage.createReview({
        orderId: order.id,
        gigId: isBuyer ? order.gigId : null,
        authorId: req.currentUser!.id,
        targetId,
        role,
        rating: data.rating,
        comment: data.comment,
      })
      await storage.recomputeUserRating(targetId, role)
      if (isBuyer) await storage.recomputeGigRating(order.gigId)
      res.status(201).json({ review })
    }),
  )

  router.use((req, res) => {
    res.status(404).json({ error: `Unknown API endpoint: ${req.method} ${req.path}` })
  })

  return router
}

export { PACKAGE_TIERS }
