import { SERVICE_UNAVAILABLE, UNEXPECTED_SERVER_ERROR, publicClientMessage } from '../shared/apiErrors'
import { Router, type Request, type Response, type NextFunction } from 'express'
import { z } from 'zod'
import { storage } from './storage'
import { piPayments, PI_MODE } from './pi'
import { exchangePiAccessToken, PiAuthError } from './pi/live'
import { getPegPayPrice, quotePegPayUsd } from '../shared/pegpay'
import { getBuyerProtectionStatus } from '../shared/buyerProtection'
import {
  calculateBuyerFee,
  getConfiguredFeeBps,
  getConfiguredFeeMinPi,
  toMicroPi,
  sumMicroPiToPi,
  GIG_BOOST_PRICES_PI,
  GIG_BOOST_DURATION_DAYS,
  PRO_SUBSCRIPTION_PRICE_PI,
  PRO_SUBSCRIPTION_DURATION_DAYS,
  PRO_SUBSCRIPTION_INCLUDED_BOOST_CREDITS,
  BID_BOOST_PRICE_PI,
  type RevenueSource,
} from '../shared/fees'
import { getPiUsdRate, usdToLockedPi, RATE_LOCK_WINDOW_MS } from '../shared/piPrice'
import { generateWatermarkedPreview } from '../shared/watermark'
import { redactContactInfo } from '../shared/redaction'
import { createPiPegQuote, verifyPiPegSettlement } from '../shared/piPeg'
import { assertPaidRailReady, checkSupportAdminToken, isPaidRailConfigured } from '../shared/paymentRail'
import {
  STARTER_PROPOSAL_TEMPLATES,
  checkFeatureAdminToken,
  checkTier2PatchLock,
  isFlagRowRuntimeEnabled,
  isValidFlagKey,
  requireFeature,
} from '../shared/featureFlags'
import { normalizeGigPackages, getPackageForTier, normalizeTierKey, computeOnTimeScore, type OnTimeStats, type PortfolioItem } from '../shared/marketplace'
import { parsePagination } from '../shared/pagination'
import { applySponsoredPlacement, selectBoostsByGig } from '../shared/placement'
import { boostDedupeKey, countOnceInMemory, MemoryBoostDedupe } from '../shared/boostTracking'
import { headGuard } from './headGuard'
import { checkInquiryAttachments, safeStoredInquiryAttachments } from '../shared/inquiryAttachments'
import { attachUser, requireAuth, requireApprovedFreelancer, signSessionToken, sessionKeys, verifySessionToken } from './auth'
import { cookieSessionVersion } from '../shared/sessionToken'
import { cookieMutationAllowed, CSRF_FORBIDDEN_MESSAGE } from '../shared/csrf'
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

function publicUser(
  u: {
    id: string
    username: string
    displayName: string
    avatar: string
    bio: string
    country: string
    isFreelancer: boolean
    freelancerStatus: string
    shopName: string | null
    foundingFreelancer?: boolean
    skills: string[]
    verifiedSkills?: string[]
    portfolio?: PortfolioItem[]
    level: string
    responseTime: string
    sellerRating: number
    sellerReviewCount: number
    clientRating: number
    clientReviewCount: number
    completedOrders: number
  },
  onTime?: OnTimeStats,
  rep?: ReputationIndex,
) {
  const stats = onTime ?? computeOnTimeScore([], 0)
  const honest = rep ? honestUserStats(rep, u.id) : null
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
    totalDeliveredOrders: stats.totalDeliveredOrders,
  }
}

import { buildReputationIndex, honestGigStats, honestUserStats, honestSellerLevel, type ReputationIndex } from '../shared/reputation'

async function loadReputation(): Promise<ReputationIndex> {
  const { reviewRows, completed } = await storage.reputationRows()
  return buildReputationIndex(reviewRows, completed)
}

export function createApiRouter(): Router {
  const router = Router()
  router.use(headGuard)
  // Malformed percent-encoding never reaches :key decoding (which throws URIError / 500).
  router.use((req, res, next) => {
    if (req.method !== 'PATCH') return next()
    const raw = String(req.originalUrl || req.url || '').split('?')[0]
    const match = raw.match(/\/admin\/features\/([^/]+)$/)
    if (!match) return next()
    try {
      decodeURIComponent(match[1])
    } catch {
      return res.status(400).json({ error: 'INVALID_FLAG_KEY', message: 'Flag key is not valid URL encoding.' })
    }
    next()
  })
  router.use(attachUser)
  router.use((req, res, next) => {
    if (req.sessionAuthSource !== 'cookie' || !req.currentUser) return next()
    const allowed = cookieMutationAllowed({
      method: req.method,
      path: req.originalUrl.split('?')[0],
      origin: req.headers.origin,
      requestedWith: req.get('X-Requested-With'),
      dev: process.env.NODE_ENV !== 'production',
    })
    if (!allowed) return res.status(403).json({ error: CSRF_FORBIDDEN_MESSAGE })
    next()
  })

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
      await new Promise<void>((resolve, reject) => {
        req.session.regenerate((err) => err ? reject(err) : resolve())
      })
      req.session.userId = user.id
      const sessionToken = await signSessionToken(user.id)
      const secret = sessionKeys()[0]?.secret
      if (secret) req.session.sessionVersion = await cookieSessionVersion(secret, req.session.id)
      const issued = await verifySessionToken(sessionToken)
      return res.json({ user, sessionToken, piMode: 'live', ...(issued ? { sessionVersion: issued.sessionVersion } : {}) })
    } catch (err) {
      if (err instanceof PiAuthError) {
        const message = publicClientMessage(err, 'Pi authentication failed.')
        return res.status(err.status).json({ error: message })
      }
      console.error('[login error]', err)
      return res.status(500).json({ error: UNEXPECTED_SERVER_ERROR })
    }
  })

  router.get('/pegpay/price', async (req, res) => {
    try {
      const refresh = String(req.query.refresh || '') === '1'
      const price = await getPegPayPrice(process.env, refresh)
      res.setHeader('Cache-Control', 'no-store')
      return res.status(200).json(price)
    } catch {
      return res.status(200).json({
        piUsdRate: 0.0526,
        rateUsdPerPi: 0.0526,
        fetchedAt: new Date().toISOString(),
        cacheTtlMs: 900000,
        source: 'fallback',
        degraded: true,
        attribution: 'Powered by PegPay',
      })
    }
  })

  router.post('/pegpay/quote', async (req, res) => {
    try {
      const refresh = String(req.query.refresh || '') === '1'
      const quote = await quotePegPayUsd(process.env, req.body || {}, refresh)
      res.setHeader('Cache-Control', 'no-store')
      if ('error' in quote) return res.status(400).json(quote)
      return res.status(200).json(quote)
    } catch {
      return res.status(200).json({
        piUsdRate: 0.0526,
        rateUsdPerPi: 0.0526,
        piAmount: null,
        fetchedAt: new Date().toISOString(),
        cacheTtlMs: 900000,
        source: 'fallback',
        degraded: true,
        attribution: 'Powered by PegPay',
      })
    }
  })

  router.post('/auth/pi', handlePiAuth)
  router.post('/auth/login', handlePiAuth)

  router.get(
    '/auth/me',
    h(async (req, res) => {
      if (!req.currentUser) return res.json({ user: null, piMode: 'live' })
      res.setHeader('Cache-Control', 'no-store')
      const sessionVersion = req.sessionAuth?.sessionVersion ?? req.session.sessionVersion
      const rep = await loadReputation()
      const honest = honestUserStats(rep, req.currentUser.id)
      res.json({
        user: { ...req.currentUser, ...honest, level: honestSellerLevel(req.currentUser.level, honest) },
        piMode: 'live',
        ...(sessionVersion ? { sessionVersion } : {}),
        ...(req.reissuedSessionToken ? { sessionToken: req.reissuedSessionToken } : {}),
      })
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
  const portfolioItemSchema = z.object({
    id: z.string().optional(),
    title: z.string().min(1).max(120),
    description: z.string().max(600).optional(),
    category: z.string().max(60).optional(),
    imageUrl: z.string().max(1000).optional(),
    linkUrl: z.string().max(1000).optional(),
    url: z.string().max(1000).optional(),
  })

  const profilePatch = z.object({
    displayName: z.string().min(2).max(60).optional(),
    bio: z.string().max(1000).optional(),
    country: z.string().max(60).optional(),
    avatar: z.string().url().optional(),
    shopName: z.string().min(2).max(60).optional(),
    skills: z.array(z.string().min(1).max(40)).max(20).optional(),
    verifiedSkills: z.array(z.string().min(1).max(40)).max(15).optional(),
    portfolio: z.array(portfolioItemSchema).max(12).optional(),
    isClient: z.boolean().optional(),
  })

  const handleProfileUpdate = h(async (req, res) => {
    const patch = profilePatch.parse(req.body)
    const user = await storage.updateUser(req.currentUser!.id, patch)
    res.json({ user })
  })

  router.patch('/me', requireAuth, handleProfileUpdate)
  router.put('/me/profile', requireAuth, handleProfileUpdate)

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
      const pagination = parsePagination(req.query)
      const params = gigsQuerySchema.parse({
        category: req.query.category,
        q: req.query.q,
        minBudget: req.query.minBudget,
        maxBudget: req.query.maxBudget,
        sort: req.query.sort,
      })
      const [gigs, activeBoosts] = await Promise.all([
        storage.listGigs(params),
        storage.listActiveGigBoosts(),
      ])
      const boostByGig = selectBoostsByGig(activeBoosts)
      const sellerOnTimeMap = new Map<string, OnTimeStats>()
      const rep = await loadReputation()
      const uniqueSellers = new Map(gigs.map((g) => [g.seller.id, g.seller]))
      await Promise.all(
        Array.from(uniqueSellers.values()).map(async (s) => {
          const ord = await storage.listSellerDeliveredOrders(s.id)
          sellerOnTimeMap.set(s.id, computeOnTimeScore(ord, 0))
        }),
      )
      const mapped = gigs.map((g) => {
        const boost = boostByGig.get(g.id)
        return {
          ...g,
          ...honestGigStats(rep, g.id),
          packages: normalizeGigPackages(g.packages as Record<string, any>),
          seller: publicUser(g.seller, sellerOnTimeMap.get(g.seller.id), rep),
          isSponsored: Boolean(boost),
          sponsoredPlacement: boost?.placement ?? null,
        }
      })
      applySponsoredPlacement(mapped, params.sort, (g) => g.sponsoredPlacement, (g) => g.seller.onTimeDeliveryScore)
      if (pagination) {
        res.json(mapped.slice(pagination.offset, pagination.offset + pagination.limit))
        return
      }
      res.json(mapped)
    }),
  )

  router.get(
    '/gigs/:id',
    h(async (req, res) => {
      const rep = await loadReputation()
      const gig = await storage.getGig(String(req.params.id))
      if (!gig) return res.status(404).json({ error: 'Gig not found.' })
      const reviews = await storage.listReviewsForGig(gig.id)
      const sellerOrders = await storage.listSellerDeliveredOrders(gig.seller.id)
      const onTime = computeOnTimeScore(sellerOrders, 0)
      res.json({
        ...gig,
        ...honestGigStats(rep, gig.id),
        packages: normalizeGigPackages(gig.packages as Record<string, any>),
        seller: publicUser(gig.seller, onTime, rep),
        reviews,
      })
    }),
  )

  router.post(
    '/gigs',
    requireApprovedFreelancer,
    h(async (req, res) => {
      const data = insertGigSchema.parse(req.body)
      const normalizedPkgs = normalizeGigPackages(data.packages as Record<string, any>)
      const gig = await storage.createGig(req.currentUser!.id, {
        title: data.title,
        description: data.description,
        category: data.category,
        image: data.image,
        tags: data.tags ?? [],
        pricingMode: data.pricingMode ?? 'pi_fixed',
        packages: normalizedPkgs as GigPackages,
        deliveryDays: data.deliveryDays ?? normalizedPkgs.basic.deliveryDays,
      })
      res.status(201).json({ gig: { ...gig, packages: normalizedPkgs } })
    }),
  )

  router.get(
    '/me/gigs',
    requireAuth,
    h(async (req, res) => {
      const rep = await loadReputation()
      const gigs = await storage.listGigs({ sellerId: req.currentUser!.id, activeOnly: false })
      res.json(gigs.map((g) => ({ ...g, ...honestGigStats(rep, g.id), packages: normalizeGigPackages(g.packages as Record<string, any>), seller: publicUser(g.seller, undefined, rep) })))
    }),
  )

  // ---------- Saved gigs (bookmarks) ----------
  router.get(
    '/me/saved',
    requireAuth,
    h(async (req, res) => {
      const rep = await loadReputation()
      const gigs = await storage.listSavedGigs(req.currentUser!.id)
      res.json(gigs.map((g) => ({ ...g, ...honestGigStats(rep, g.id), seller: publicUser(g.seller, undefined, rep) })))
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
  const handlePublicProfile = h(async (req, res) => {
    try {
      const user = await storage.getUser(String(req.params.id))
      if (!user) return res.status(404).json({ error: 'User not found.' })
      const rep = await loadReputation()
      const [userGigs, reviews, sellerOrders] = await Promise.all([
        storage.listGigs({ sellerId: user.id }),
        storage.listReviewsForUser(user.id),
        storage.listSellerDeliveredOrders(user.id),
      ])
      const onTime = computeOnTimeScore(sellerOrders, 0)
      res.json({
        user: publicUser(user, onTime, rep),
        gigs: userGigs.map((g) => ({
          ...g,
          ...honestGigStats(rep, g.id),
          packages: normalizeGigPackages(g.packages as Record<string, any>),
          seller: publicUser(g.seller, onTime, rep),
        })),
        reviews,
      })
    } catch (err) {
      console.error('[seller profile error]', err)
      if (res.headersSent) throw err
      return res.status(503).set({ 'Retry-After': '30', 'Cache-Control': 'no-store' }).json({ error: SERVICE_UNAVAILABLE })
    }
  })
  router.get('/users/:id', handlePublicProfile)
  router.get('/sellers/:id', handlePublicProfile)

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
      const milestones = await storage.listMilestones(order.id)
      res.json({ order: { ...order, milestones, buyerProtection: getBuyerProtectionStatus(order) } })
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
      const tierKey = normalizeTierKey(data.packageTier)
      const pkg = getPackageForTier(gig.packages as Record<string, any>, tierKey) as {
        price: number
        priceUsd?: number
        deliveryDays: number
        revisions: number
      }
      let subtotalPi = pkg.price
      let subtotalUsd: number | null = null
      let lockedPiUsdRate: number | null = null
      let rateLockedAt: Date | null = null
      let rateLockExpiresAt: Date | null = null

      if (gig.pricingMode === 'usd_pegged' && typeof pkg.priceUsd === 'number' && pkg.priceUsd > 0) {
        const quote = await getPiUsdRate({
          fallbackRate: process.env.PI_USD_RATE,
          disableLiveFetch: process.env.NODE_ENV === 'test',
        })
        lockedPiUsdRate = quote.piUsdRate
        subtotalUsd = pkg.priceUsd
        subtotalPi = usdToLockedPi(pkg.priceUsd, lockedPiUsdRate)
        rateLockedAt = new Date()
        rateLockExpiresAt = new Date(rateLockedAt.getTime() + RATE_LOCK_WINDOW_MS)
      }

      if (data.milestones && data.milestones.length > 0) {
        const sum = data.milestones.reduce((acc, m) => acc + m.amountPi, 0)
        if (Math.abs(sum - subtotalPi) > 0.01) {
          return res.status(400).json({ error: `Milestone amounts (${sum} Pi) must sum to the package price (${subtotalPi} Pi).` })
        }
      }

      const feeBps = getConfiguredFeeBps(process.env.PLATFORM_FEE_BPS)
      const feeMinPi = getConfiguredFeeMinPi(process.env.PLATFORM_FEE_MIN_PI)
      const fee = calculateBuyerFee(subtotalPi, feeBps, feeMinPi)
      const maxRevisions = pkg.revisions > 0 ? Math.min(pkg.revisions, 99) : 2
      const order = await storage.createOrder({
        gigId: gig.id,
        buyerId: req.currentUser!.id,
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
        status: 'created',
      })
      await storage.createEscrow({
        orderId: order.id,
        provider: PI_MODE,
        amountPi: fee.totalPi,
        status: 'awaiting_funding',
      })
      await storage.createLedgerEntry({
        orderId: order.id,
        buyerId: req.currentUser!.id,
        freelancerId: gig.sellerId,
        revenueSource: 'buyer_service_fee',
        subtotalMicroPi: fee.subtotalMicroPi,
        feeBps: fee.feeBps,
        feeMicroPi: fee.feeMicroPi,
        totalMicroPi: fee.totalMicroPi,
        subtotalPi: fee.subtotalPi,
        feePi: fee.feePi,
        totalPi: fee.totalPi,
        status: 'pending',
        metadata: { gigId: gig.id, packageTier: tierKey, pricingMode: gig.pricingMode, subtotalUsd, lockedPiUsdRate },
      })
      const createdMilestones =
        data.milestones && data.milestones.length > 0
          ? await storage.createMilestones(
              data.milestones.map((m, idx) => ({
                orderId: order.id,
                position: idx + 1,
                title: m.title,
                description: m.description,
                amountPi: m.amountPi,
                dueDays: m.dueDays,
                status: 'pending' as const,
              })),
            )
          : []
      res.status(201).json({ order: { ...order, milestones: createdMilestones }, piMode: PI_MODE })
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
      await storage.fundAllPendingMilestones(order.id)
      await storage.updateLedgerStatusByOrder(order.id, 'collected')
      const updated = await storage.updateOrder(order.id, { status: 'in_progress', fundedAt: new Date() })
      const milestones = await storage.listMilestones(order.id)
      res.json({ order: { ...updated, milestones } })
    }),
  )

  router.post(
    '/orders/:id/deliver',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'seller')
      if (!order) return
      if (!['funded', 'in_progress', 'revision_requested'].includes(order.status)) {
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
      await storage.unlockOrderDeliverables(order.id)
      await storage.updateLedgerStatusByOrder(order.id, 'collected')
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
      if (!['funded', 'in_progress', 'delivered', 'revision_requested'].includes(order.status)) {
        return res.status(400).json({ error: 'Only active orders can be disputed.' })
      }
      const reason = z.string().min(4).max(1000).parse(req.body?.reason ?? '')
      const updated = await storage.updateOrder(order.id, { status: 'disputed', disputeReason: reason, disputedAt: new Date() })
      await storage.createDisputeEvent({
        orderId: order.id,
        actorId: req.currentUser!.id,
        actorRole: order.buyerId === req.currentUser!.id ? 'buyer' : 'seller',
        eventType: 'dispute_opened',
        summary: reason,
      })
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
      if (!['funded', 'in_progress', 'delivered', 'revision_requested', 'disputed'].includes(order.status)) {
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
      await storage.updateLedgerStatusByOrder(order.id, 'refunded')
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
        reviewerRole: isBuyer ? 'buyer' : 'seller',
        rating: data.rating,
        comment: data.comment,
      })
      await storage.recomputeUserRating(targetId, role)
      if (isBuyer) await storage.recomputeGigRating(order.gigId)
      res.status(201).json({ review })
    }),
  )


  // ---------- Order Milestones ----------
  router.get(
    '/orders/:id/milestones',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'any')
      if (!order) return
      const milestones = await storage.listMilestones(order.id)
      res.json({ milestones })
    }),
  )

  router.post(
    '/orders/:id/milestones/:milestoneId/submit',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'seller')
      if (!order) return
      if (!['funded', 'in_progress', 'revision_requested'].includes(order.status)) {
        return res.status(400).json({ error: 'Order must be funded and in progress to submit a milestone.' })
      }
      const ms = await storage.getMilestone(String(req.params.milestoneId))
      if (!ms || ms.orderId !== order.id) return res.status(404).json({ error: 'Milestone not found.' })
      if (!['funded', 'submitted'].includes(ms.status)) {
        return res.status(400).json({ error: 'Milestone must be funded before submission.' })
      }
      const note = z.string().min(2).max(2000).parse(req.body?.deliverableNote ?? '')
      const updated = await storage.updateMilestone(ms.id, {
        status: 'submitted',
        deliverableNote: note,
        submittedAt: new Date(),
      })
      res.json({ milestone: updated })
    }),
  )

  router.post(
    '/orders/:id/milestones/:milestoneId/approve',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'buyer')
      if (!order) return
      const ms = await storage.getMilestone(String(req.params.milestoneId))
      if (!ms || ms.orderId !== order.id) return res.status(404).json({ error: 'Milestone not found.' })
      if (ms.status !== 'submitted') {
        return res.status(400).json({ error: 'Milestone must be submitted by the seller before approval.' })
      }
      const seller = await storage.getUser(order.sellerId)
      await piPayments.payout({
        uid: seller!.piUid,
        amountPi: ms.amountPi,
        memo: `BazaarWork milestone release: ${ms.title}`,
        metadata: { orderId: order.id, milestoneId: ms.id },
      })
      const now = new Date()
      const updatedMs = await storage.updateMilestone(ms.id, {
        status: 'released',
        approvedAt: now,
        releasedAt: now,
      })
      const allMs = await storage.listMilestones(order.id)
      const allReleased = allMs.length > 0 && allMs.every((m) => m.status === 'released')
      let updatedOrder = order
      if (allReleased) {
        await storage.updateEscrow(order.id, { status: 'released', releasedAt: now })
        await storage.unlockOrderDeliverables(order.id)
        await storage.updateLedgerStatusByOrder(order.id, 'collected')
        await storage.updateOrder(order.id, { status: 'completed', deliveredAt: order.deliveredAt ?? now, completedAt: now })
        await storage.updateUser(order.sellerId, { completedOrders: (seller!.completedOrders ?? 0) + 1 })
        updatedOrder = (await storage.getOrder(order.id))!
      }
      res.json({ milestone: updatedMs, orderCompleted: allReleased, order: updatedOrder })
    }),
  )

  // ---------- One-Tap Rebooking ----------
  router.post(
    '/orders/:id/rebook',
    requireAuth,
    h(async (req, res) => {
      const prev = await loadOrderForParty(req, res, 'buyer')
      if (!prev) return
      if (prev.status !== 'completed') {
        return res.status(400).json({ error: 'Only completed orders can be rebooked in one tap.' })
      }
      const gig = await storage.getGig(prev.gigId)
      if (!gig) return res.status(404).json({ error: 'Original gig is no longer available.' })
      const tierKey = normalizeTierKey(prev.packageTier)
      const pkg = getPackageForTier(gig.packages as Record<string, any>, tierKey)
      const prevMilestones = await storage.listMilestones(prev.id)
      const fee = calculateBuyerFee(pkg.price, getConfiguredFeeBps(process.env.PLATFORM_FEE_BPS), getConfiguredFeeMinPi(process.env.PLATFORM_FEE_MIN_PI))
      const newOrder = await storage.createOrder({
        gigId: gig.id,
        buyerId: req.currentUser!.id,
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
        status: 'created',
      })
      await storage.createEscrow({
        orderId: newOrder.id,
        provider: PI_MODE,
        amountPi: fee.totalPi,
        status: 'awaiting_funding',
      })
      await storage.createLedgerEntry({
        orderId: newOrder.id,
        buyerId: req.currentUser!.id,
        freelancerId: gig.sellerId,
        revenueSource: 'buyer_service_fee',
        subtotalMicroPi: fee.subtotalMicroPi,
        feeBps: fee.feeBps,
        feeMicroPi: fee.feeMicroPi,
        totalMicroPi: fee.totalMicroPi,
        subtotalPi: fee.subtotalPi,
        feePi: fee.feePi,
        totalPi: fee.totalPi,
        status: 'pending',
        metadata: { rebookedFrom: prev.id, gigId: gig.id, packageTier: tierKey },
      })
      const clonedMilestones =
        prevMilestones.length > 0
          ? await storage.createMilestones(
              prevMilestones.map((m) => ({
                orderId: newOrder.id,
                position: m.position,
                title: m.title,
                description: m.description,
                amountPi: m.amountPi,
                dueDays: m.dueDays,
                status: 'pending' as const,
              })),
            )
          : []
      res.status(201).json({ order: { ...newOrder, milestones: clonedMilestones } })
    }),
  )

  // ---------- Revision Request Workflow ----------
  router.post(
    '/orders/:id/request-revision',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'buyer')
      if (!order) return
      if (order.status !== 'delivered') {
        return res.status(400).json({ error: 'Revisions can only be requested on delivered orders.' })
      }
      if (order.revisionCount >= order.maxRevisions) {
        return res.status(400).json({ error: `All ${order.maxRevisions} included revisions have been used. You may open a dispute if deliverables do not match the scope.` })
      }
      const note = z.string().min(4).max(1500).parse(req.body?.note ?? '')
      const updated = await storage.updateOrder(order.id, {
        status: 'revision_requested',
        revisionCount: order.revisionCount + 1,
        revisionNote: note,
        revisionRequestedAt: new Date(),
      })
      await storage.createDisputeEvent({
        orderId: order.id,
        actorId: req.currentUser!.id,
        actorRole: 'buyer',
        eventType: 'revision_requested',
        summary: note,
      })
      res.json({ order: updated })
    }),
  )

  // ---------- Pre-Booking Inquiries & Chat ----------
  const attachmentSchema = z.object({
    name: z.string().min(1).max(160),
    mimeType: z.string().min(1).max(100),
    size: z.number().int().min(0).max(5 * 1024 * 1024),
    url: z.string().min(1).max(200_000),
  })

  router.post(
    '/inquiries',
    requireAuth,
    h(async (req, res) => {
      const schema = z.object({
        gigId: z.string().optional(),
        sellerId: z.string().min(1),
        message: z.string().max(2000).optional(),
        attachments: z.array(attachmentSchema).max(3).default([]),
      })
      const data = schema.parse(req.body)
      if (data.sellerId === req.currentUser!.id) {
        return res.status(400).json({ error: 'You cannot start an inquiry with yourself.' })
      }
      const seller = await storage.getUser(data.sellerId)
      if (!seller) return res.status(404).json({ error: 'Seller not found.' })
      const inquiry = await storage.findOrCreateInquiry({
        gigId: data.gigId ?? null,
        buyerId: req.currentUser!.id,
        sellerId: data.sellerId,
      })
      let firstMessage = null
      let contactRedacted = false
      if (data.message && data.message.trim()) {
        const red = redactContactInfo(data.message.trim())
        contactRedacted = red.redacted
        const att = checkInquiryAttachments(data.attachments)
        if (!att.ok) return res.status(400).json({ error: att.error })
        firstMessage = await storage.addInquiryMessage({
          inquiryId: inquiry.id,
          senderId: req.currentUser!.id,
          body: red.text,
          attachments: att.attachments,
        })
      }
      res.status(201).json({ inquiry, message: firstMessage, contactRedacted })
    }),
  )

  router.get(
    '/inquiries',
    requireAuth,
    h(async (req, res) => {
      const list = await storage.listInquiriesForUser(req.currentUser!.id)
      const rep = await loadReputation()
      const enriched = await Promise.all(
        list.map(async (inq) => {
          const [buyer, seller, gig, msgs] = await Promise.all([
            storage.getUser(inq.buyerId),
            storage.getUser(inq.sellerId),
            inq.gigId ? storage.getGig(inq.gigId) : Promise.resolve(undefined),
            storage.listInquiryMessages(inq.id),
          ])
          return {
            ...inq,
            buyer: buyer ? publicUser(buyer, undefined, rep) : undefined,
            seller: seller ? publicUser(seller, undefined, rep) : undefined,
            gig: gig ? { id: gig.id, title: gig.title, image: gig.image } : undefined,
            lastMessage: msgs.length
              ? { ...msgs[msgs.length - 1], attachments: safeStoredInquiryAttachments(msgs[msgs.length - 1].attachments) }
              : null,
            messageCount: msgs.length,
          }
        }),
      )
      res.json({ inquiries: enriched })
    }),
  )

  router.get(
    '/inquiries/:id/messages',
    requireAuth,
    h(async (req, res) => {
      const inq = await storage.getInquiry(String(req.params.id))
      if (!inq) return res.status(404).json({ error: 'Inquiry not found.' })
      if (inq.buyerId !== req.currentUser!.id && inq.sellerId !== req.currentUser!.id) {
        return res.status(403).json({ error: 'You do not have access to this conversation.' })
      }
      const messages = await storage.listInquiryMessages(inq.id)
      // Stored rows are left unchanged; only the displayed copy is filtered.
      res.json({
        inquiry: inq,
        messages: messages.map((m) => ({ ...m, attachments: safeStoredInquiryAttachments(m.attachments) })),
      })
    }),
  )

  router.post(
    '/inquiries/:id/messages',
    requireAuth,
    h(async (req, res) => {
      const inq = await storage.getInquiry(String(req.params.id))
      if (!inq) return res.status(404).json({ error: 'Inquiry not found.' })
      if (inq.buyerId !== req.currentUser!.id && inq.sellerId !== req.currentUser!.id) {
        return res.status(403).json({ error: 'You do not have access to this conversation.' })
      }
      const schema = z.object({
        body: z.string().min(1).max(2000),
        attachments: z.array(attachmentSchema).max(3).default([]),
      })
      const data = schema.parse(req.body)
      const att = checkInquiryAttachments(data.attachments)
      if (!att.ok) return res.status(400).json({ error: att.error })
      const red = redactContactInfo(data.body.trim())
      const message = await storage.addInquiryMessage({
        inquiryId: inq.id,
        senderId: req.currentUser!.id,
        body: red.text,
        attachments: att.attachments,
      })
      res.status(201).json({ message, contactRedacted: red.redacted })
    }),
  )


  // ---------- Live Pi/USD Rate Service (Feature 3) ----------
  router.get(
    '/rates/pi-usd',
    h(async (_req, res) => {
      const quote = await getPiUsdRate({
        fallbackRate: process.env.PI_USD_RATE,
        disableLiveFetch: process.env.NODE_ENV === 'test',
      })
      res.json(quote)
    }),
  )

  // ---------- Unified Platform Revenue Ledger (Feature 1 & 4) ----------
  const handlePlatformRevenue = h(async (_req, res) => {
    const entries = await storage.listLedgerEntries(200)
    const collected = entries.filter((e) => e.status === 'collected')
    const pending = entries.filter((e) => e.status === 'pending')
    const sources: RevenueSource[] = ['buyer_service_fee', 'gig_boost', 'pro_subscription', 'bid_boost']
    const bySource = Object.fromEntries(
      sources.map((src) => {
        const rows = collected.filter((e) => e.revenueSource === src)
        return [
          src,
          {
            revenuePi: sumMicroPiToPi(rows.map((r) => r.feeMicroPi)),
            gmvPi: sumMicroPiToPi(rows.map((r) => r.subtotalMicroPi)),
            count: rows.length,
          },
        ]
      }),
    )
    res.json({
      totalPlatformRevenuePi: sumMicroPiToPi(collected.map((e) => e.feeMicroPi)),
      pendingRevenuePi: sumMicroPiToPi(pending.map((e) => e.feeMicroPi)),
      totalGmvPi: sumMicroPiToPi(collected.map((e) => e.subtotalMicroPi)),
      transactionCount: collected.length,
      feeBps: getConfiguredFeeBps(process.env.PLATFORM_FEE_BPS),
      freelancerCommissionBps: 0,
      bySource,
      recentEntries: entries.slice(0, 50),
    })
  })
  router.get('/platform/revenue', requireAuth, handlePlatformRevenue)
  router.get('/admin/revenue', requireAuth, handlePlatformRevenue)

  // ---------- Watermarked Deliverable Locker (Feature 2) ----------
  router.post(
    '/orders/:id/deliverables',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'seller')
      if (!order) return
      const schema = z.object({
        filename: z.string().min(1).max(180),
        mimeType: z.string().min(1).max(120).default('application/octet-stream'),
        data: z.string().min(1).max(500_000),
      })
      const input = schema.parse(req.body)
      const { previewUrl, watermarkText } = generateWatermarkedPreview({
        filename: input.filename,
        mimeType: input.mimeType,
        originalData: input.data,
        orderId: order.id,
      })
      const row = await storage.createDeliverable({
        orderId: order.id,
        sellerId: req.currentUser!.id,
        filename: input.filename,
        mimeType: input.mimeType,
        sizeBytes: Buffer.byteLength(input.data, 'utf8'),
        previewWatermarkedUrl: previewUrl,
        originalFileData: input.data,
        watermarkText,
        unlockedAt: order.status === 'completed' ? new Date() : null,
      })
      res.status(201).json({
        deliverable: {
          id: row.id,
          orderId: row.orderId,
          filename: row.filename,
          mimeType: row.mimeType,
          sizeBytes: row.sizeBytes,
          previewWatermarkedUrl: row.previewWatermarkedUrl,
          watermarkText: row.watermarkText,
          locked: order.status !== 'completed',
          unlockedAt: row.unlockedAt,
          createdAt: row.createdAt,
        },
      })
    }),
  )

  router.get(
    '/orders/:id/deliverables',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'any')
      if (!order) return
      const rows = await storage.listDeliverables(order.id)
      const isUnlocked = order.status === 'completed'
      const isSeller = order.sellerId === req.currentUser!.id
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
          createdAt: d.createdAt,
        })),
      })
    }),
  )

  router.get(
    '/orders/:id/deliverables/:deliverableId/download',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'any')
      if (!order) return
      const del = await storage.getDeliverable(String(req.params.deliverableId))
      if (!del || del.orderId !== order.id) return res.status(404).json({ error: 'Deliverable not found.' })
      const isSeller = order.sellerId === req.currentUser!.id
      if (!isSeller && order.status !== 'completed') {
        return res.status(403).json({ error: 'Deliverable is locked until order completion and escrow release.' })
      }
      res.json({
        id: del.id,
        filename: del.filename,
        mimeType: del.mimeType,
        sizeBytes: del.sizeBytes,
        originalFileData: del.originalFileData,
        unlockedAt: del.unlockedAt,
      })
    }),
  )

  // ---------- Seller-Side Advertising & Visibility Suite (Feature 4, 0% Seller Commission) ----------
  router.post(
    '/boosts/gigs',
    requireAuth,
    h(async (req, res) => {
      const schema = z.object({
        gigId: z.string().min(1),
        placement: z.enum(['category_pin', 'homepage_spotlight']),
        useProCredit: z.boolean().optional().default(false),
        durationDays: z.number().int().min(1).max(30).optional(),
        piPaymentId: z.string().optional(),
      })
      const data = schema.parse(req.body)
      const gig = await storage.getGig(data.gigId)
      if (!gig) return res.status(404).json({ error: 'Gig not found.' })
      if (gig.sellerId !== req.currentUser!.id) {
        return res.status(403).json({ error: 'You can only boost your own gigs.' })
      }
      const days = data.durationDays ?? GIG_BOOST_DURATION_DAYS
      let pricePi: number = GIG_BOOST_PRICES_PI[data.placement]
      let usedCredit = false
      if (data.useProCredit) {
        const sub = await storage.getActiveProSubscription(req.currentUser!.id)
        if (!sub || sub.boostCreditsRemaining < 1) {
          return res.status(400).json({ error: 'No active Verified Pioneer Pro boost credits available.' })
        }
        await storage.decrementProBoostCredit(sub.id)
        pricePi = 0
        usedCredit = true
      }
      const startsAt = new Date()
      const expiresAt = new Date(startsAt.getTime() + days * 24 * 60 * 60 * 1000)
      const rail = await assertPaidRailReady(process.env, {
        piPaymentId: data.piPaymentId,
        expectedAmountPi: pricePi,
        usingCredit: usedCredit,
        expectedPiUid: req.currentUser!.piUid,
        consumePayment: (pid) => storage.consumePiPayment({ piPaymentId: pid, userId: req.currentUser!.id, purpose: 'gig_boost', amountPi: pricePi }),
      })
      if (!rail.ok) {
        return res.status(rail.status ?? 503).json({ error: rail.error, code: rail.code })
      }
      const boost = await storage.createGigBoost({
        gigId: gig.id,
        sellerId: req.currentUser!.id,
        placement: data.placement,
        pricePi,
        startsAt,
        expiresAt,
        status: 'active',
      })
      const micro = toMicroPi(pricePi)
      await storage.createLedgerEntry({
        orderId: null,
        buyerId: req.currentUser!.id,
        freelancerId: req.currentUser!.id,
        revenueSource: 'gig_boost',
        subtotalMicroPi: micro,
        feeBps: 10000,
        feeMicroPi: micro,
        totalMicroPi: micro,
        subtotalPi: pricePi,
        feePi: pricePi,
        totalPi: pricePi,
        status: 'collected',
        metadata: { gigId: gig.id, boostId: boost.id, placement: data.placement, usedCredit },
      })
      res.status(201).json({ boost, usedCredit })
    }),
  )

  router.get(
    '/boosts/gigs/me',
    requireAuth,
    h(async (req, res) => {
      const boosts = await storage.listSellerGigBoosts(req.currentUser!.id)
      res.json({ boosts })
    }),
  )

  const boostTracking = new MemoryBoostDedupe()
  for (const metric of ['impression', 'click'] as const) {
    router.post(
      '/boosts/gigs/:boostId/' + metric,
      h(async (req, res) => {
        const boostId = String(req.params.boostId)
        const boost = await storage.getActiveGigBoostOwner(boostId)
        if (!boost) return res.status(404).json({ error: 'Not found.' })
        if (req.currentUser?.id !== boost.sellerId) {
          const key = await boostDedupeKey(req.ip || req.socket.remoteAddress || 'unknown', boostId, metric, process.env.SESSION_SECRET)
          const result = await countOnceInMemory(boostTracking, key, async () =>
            Boolean(await storage.incrementBoostMetric(boostId, metric === 'impression' ? 'impressions' : 'clicks')),
          )
          if (result === 'missing') return res.status(404).json({ error: 'Not found.' })
        }
        res.json({ ok: true })
      }),
    )
  }

  // Verified Pioneer Pro Subscription (190 Pi/mo)
  router.get(
    '/subscriptions/pro/me',
    requireAuth,
    h(async (req, res) => {
      const subscription = await storage.getActiveProSubscription(req.currentUser!.id)
      res.json({
        active: Boolean(subscription),
        subscription,
        planPricePi: PRO_SUBSCRIPTION_PRICE_PI,
        includedBoostCredits: PRO_SUBSCRIPTION_INCLUDED_BOOST_CREDITS,
      })
    }),
  )

  router.post(
    '/subscriptions/pro',
    requireAuth,
    h(async (req, res) => {
      const rail = await assertPaidRailReady(process.env, {
        piPaymentId: typeof req.body?.piPaymentId === 'string' ? req.body.piPaymentId : undefined,
        expectedAmountPi: PRO_SUBSCRIPTION_PRICE_PI,
        expectedPiUid: req.currentUser!.piUid,
        consumePayment: (pid) => storage.consumePiPayment({ piPaymentId: pid, userId: req.currentUser!.id, purpose: 'pro_subscription', amountPi: PRO_SUBSCRIPTION_PRICE_PI }),
      })
      if (!rail.ok) {
        return res.status(rail.status ?? 503).json({ error: rail.error, code: rail.code })
      }
      const startsAt = new Date()
      const expiresAt = new Date(startsAt.getTime() + PRO_SUBSCRIPTION_DURATION_DAYS * 24 * 60 * 60 * 1000)
      const subscription = await storage.createProSubscription({
        userId: req.currentUser!.id,
        plan: 'verified_pioneer_pro',
        pricePi: PRO_SUBSCRIPTION_PRICE_PI,
        boostCreditsRemaining: PRO_SUBSCRIPTION_INCLUDED_BOOST_CREDITS,
        startsAt,
        expiresAt,
        status: 'active',
      })
      const micro = toMicroPi(PRO_SUBSCRIPTION_PRICE_PI)
      await storage.createLedgerEntry({
        orderId: null,
        buyerId: req.currentUser!.id,
        freelancerId: req.currentUser!.id,
        revenueSource: 'pro_subscription',
        subtotalMicroPi: micro,
        feeBps: 10000,
        feeMicroPi: micro,
        totalMicroPi: micro,
        subtotalPi: PRO_SUBSCRIPTION_PRICE_PI,
        feePi: PRO_SUBSCRIPTION_PRICE_PI,
        totalPi: PRO_SUBSCRIPTION_PRICE_PI,
        status: 'collected',
        metadata: { subscriptionId: subscription.id, plan: 'verified_pioneer_pro' },
      })
      res.status(201).json({ subscription })
    }),
  )

  // Job Briefs & Featured Proposal Bid Boosts
  router.get(
    '/briefs',
    h(async (_req, res) => {
      const briefs = await storage.listJobBriefs()
      const rep = await loadReputation()
      const enriched = await Promise.all(
        briefs.map(async (b) => {
          const [buyer, proposals] = await Promise.all([
            storage.getUser(b.buyerId),
            storage.listBriefProposals(b.id),
          ])
          return {
            ...b,
            buyer: buyer ? publicUser(buyer, undefined, rep) : undefined,
            proposalCount: proposals.length,
          }
        }),
      )
      res.json({ briefs: enriched })
    }),
  )

  router.post(
    '/briefs',
    requireAuth,
    h(async (req, res) => {
      const schema = z.object({
        title: z.string().min(5).max(160),
        description: z.string().min(10).max(2000),
        category: z.string().min(2).max(40).default('development'),
        budgetPi: z.number().positive(),
        budgetUsd: z.number().positive().optional(),
      })
      const data = schema.parse(req.body)
      const brief = await storage.createJobBrief({
        buyerId: req.currentUser!.id,
        title: data.title.trim(),
        description: data.description.trim(),
        category: data.category,
        budgetPi: data.budgetPi,
        budgetUsd: data.budgetUsd ?? null,
      })
      res.status(201).json({ brief })
    }),
  )

  router.get(
    '/briefs/:id',
    h(async (req, res) => {
      const brief = await storage.getJobBrief(String(req.params.id))
      if (!brief) return res.status(404).json({ error: 'Job brief not found.' })
      const rep = await loadReputation()
      const [buyer, proposals] = await Promise.all([
        storage.getUser(brief.buyerId),
        storage.listBriefProposals(brief.id),
      ])
      const enrichedProposals = await Promise.all(
        proposals.map(async (p) => {
      const rep = await loadReputation()
          const fl = await storage.getUser(p.freelancerId)
          return { ...p, freelancer: fl ? publicUser(fl, undefined, rep) : undefined }
        }),
      )
      res.json({ brief: { ...brief, buyer: buyer ? publicUser(buyer, undefined, rep) : undefined }, proposals: enrichedProposals })
    }),
  )

  router.post(
    '/briefs/:id/proposals',
    requireAuth,
    h(async (req, res) => {
      const brief = await storage.getJobBrief(String(req.params.id))
      if (!brief) return res.status(404).json({ error: 'Job brief not found.' })
      if (brief.buyerId === req.currentUser!.id) {
        return res.status(400).json({ error: 'You cannot submit a proposal on your own job brief.' })
      }
      const schema = z.object({
        coverLetter: z.string().min(10).max(2000),
        bidPi: z.number().positive(),
        deliveryDays: z.number().int().positive().default(5),
      })
      const data = schema.parse(req.body)
      const proposal = await storage.createBriefProposal({
        briefId: brief.id,
        freelancerId: req.currentUser!.id,
        coverLetter: data.coverLetter.trim(),
        bidPi: data.bidPi,
        deliveryDays: data.deliveryDays,
      })
      res.status(201).json({ proposal })
    }),
  )

  router.post(
    '/briefs/:id/proposals/:proposalId/boost',
    requireAuth,
    h(async (req, res) => {
      const proposal = await storage.getBriefProposal(String(req.params.proposalId))
      if (!proposal || proposal.briefId !== String(req.params.id)) {
        return res.status(404).json({ error: 'Proposal not found.' })
      }
      if (proposal.freelancerId !== req.currentUser!.id) {
        return res.status(403).json({ error: 'You can only boost your own proposal.' })
      }
      const useProCredit = Boolean(req.body?.useProCredit)
      let pricePi = BID_BOOST_PRICE_PI
      let usedCredit = false
      if (useProCredit) {
        const sub = await storage.getActiveProSubscription(req.currentUser!.id)
        if (!sub || sub.boostCreditsRemaining < 1) {
          return res.status(400).json({ error: 'No active Pro boost credits available.' })
        }
        await storage.decrementProBoostCredit(sub.id)
        pricePi = 0
        usedCredit = true
      } else {
        const rail = await assertPaidRailReady(process.env, {
          piPaymentId: typeof req.body?.piPaymentId === 'string' ? req.body.piPaymentId : undefined,
          expectedAmountPi: pricePi,
          usingCredit: false,
          expectedPiUid: req.currentUser!.piUid,
          consumePayment: (pid) => storage.consumePiPayment({ piPaymentId: pid, userId: req.currentUser!.id, purpose: 'bid_boost', amountPi: pricePi }),
        })
        if (!rail.ok) {
          return res.status(rail.status || 503).json({ error: rail.error, code: rail.code })
        }
      }
      const updated = await storage.markProposalFeatured(proposal.id)
      const micro = toMicroPi(pricePi)
      await storage.createLedgerEntry({
        orderId: null,
        buyerId: req.currentUser!.id,
        freelancerId: req.currentUser!.id,
        revenueSource: 'bid_boost',
        subtotalMicroPi: micro,
        feeBps: 10000,
        feeMicroPi: micro,
        totalMicroPi: micro,
        subtotalPi: pricePi,
        feePi: pricePi,
        totalPi: pricePi,
        status: 'collected',
        metadata: { briefId: proposal.briefId, proposalId: proposal.id, usedCredit },
      })
      res.json({ proposal: updated, pricePi, usedCredit })
    }),
  )


  // ---------- Monthly Recurring Retainers ----------
  router.post(
    '/retainers',
    requireAuth,
    h(async (req, res) => {
      const schema = z.object({
        gigId: z.string().min(1),
        monthlySubtotalPi: z.number().positive().optional(),
        billingCycleDays: z.number().int().min(7).max(90).default(30),
        title: z.string().min(3).max(160).optional(),
      })
      const data = schema.parse(req.body)
      const gig = await storage.getGig(data.gigId)
      if (!gig) return res.status(404).json({ error: 'Gig not found.' })
      if (gig.sellerId === req.currentUser!.id) {
        return res.status(400).json({ error: 'You cannot start a retainer on your own gig.' })
      }
      const basicPkg = getPackageForTier(gig.packages as Record<string, any>, 'basic')
      const subtotalPi = data.monthlySubtotalPi ?? basicPkg.price
      const fee = calculateBuyerFee(
        subtotalPi,
        getConfiguredFeeBps(process.env.PLATFORM_FEE_BPS),
        getConfiguredFeeMinPi(process.env.PLATFORM_FEE_MIN_PI),
      )
      const nextBillingAt = new Date(Date.now() + data.billingCycleDays * 86_400_000)
      const retainer = await storage.createRetainer({
        gigId: gig.id,
        buyerId: req.currentUser!.id,
        sellerId: gig.sellerId,
        title: data.title?.trim() || `Monthly Retainer: ${gig.title}`,
        monthlySubtotalPi: fee.subtotalPi,
        feeBps: fee.feeBps,
        platformFeePi: fee.feePi,
        totalMonthlyPi: fee.totalPi,
        billingCycleDays: data.billingCycleDays,
        cyclesCompleted: 1,
        status: 'active',
        nextBillingAt,
      })
      await storage.createLedgerEntry({
        orderId: null,
        buyerId: req.currentUser!.id,
        freelancerId: gig.sellerId,
        revenueSource: 'buyer_service_fee',
        subtotalMicroPi: fee.subtotalMicroPi,
        feeBps: fee.feeBps,
        feeMicroPi: fee.feeMicroPi,
        totalMicroPi: fee.totalMicroPi,
        subtotalPi: fee.subtotalPi,
        feePi: fee.feePi,
        totalPi: fee.totalPi,
        status: 'collected',
        metadata: { retainerId: retainer.id, cycle: 1, feeFloorApplied: fee.feeFloorApplied },
      })
      res.status(201).json({ retainer, feeBreakdown: fee })
    }),
  )

  router.get(
    '/retainers/me',
    requireAuth,
    h(async (req, res) => {
      const list = await storage.listRetainersForUser(req.currentUser!.id)
      res.json({ retainers: list })
    }),
  )

  router.post(
    '/retainers/:id/renew',
    requireAuth,
    h(async (req, res) => {
      const ret = await storage.getRetainer(String(req.params.id))
      if (!ret) return res.status(404).json({ error: 'Retainer not found.' })
      if (ret.buyerId !== req.currentUser!.id) return res.status(403).json({ error: 'Only the buyer can renew a retainer cycle.' })
      if (ret.status !== 'active') return res.status(400).json({ error: 'Retainer must be active to renew.' })
      const fee = calculateBuyerFee(
        ret.monthlySubtotalPi,
        ret.feeBps,
        getConfiguredFeeMinPi(process.env.PLATFORM_FEE_MIN_PI),
      )
      const nextCycle = ret.cyclesCompleted + 1
      const updated = await storage.updateRetainer(ret.id, {
        cyclesCompleted: nextCycle,
        nextBillingAt: new Date(Date.now() + ret.billingCycleDays * 86_400_000),
      })
      await storage.createLedgerEntry({
        orderId: null,
        buyerId: ret.buyerId,
        freelancerId: ret.sellerId,
        revenueSource: 'buyer_service_fee',
        subtotalMicroPi: fee.subtotalMicroPi,
        feeBps: fee.feeBps,
        feeMicroPi: fee.feeMicroPi,
        totalMicroPi: fee.totalMicroPi,
        subtotalPi: fee.subtotalPi,
        feePi: fee.feePi,
        totalPi: fee.totalPi,
        status: 'collected',
        metadata: { retainerId: ret.id, cycle: nextCycle, freelancerPayoutPi: fee.freelancerPayoutPi },
      })
      res.json({ retainer: updated, cycleCharged: nextCycle, feeBreakdown: fee })
    }),
  )

  for (const action of ['pause', 'resume', 'cancel'] as const) {
    router.post(
      `/retainers/:id/${action}`,
      requireAuth,
      h(async (req, res) => {
        const ret = await storage.getRetainer(String(req.params.id))
        if (!ret) return res.status(404).json({ error: 'Retainer not found.' })
        if (ret.buyerId !== req.currentUser!.id && ret.sellerId !== req.currentUser!.id) {
          return res.status(403).json({ error: 'Forbidden.' })
        }
        const nextStatus = action === 'pause' ? 'paused' : action === 'resume' ? 'active' : 'cancelled'
        const updated = await storage.updateRetainer(ret.id, { status: nextStatus })
        res.json({ retainer: updated })
      }),
    )
  }

  // ---------- Dispute Evidence Timeline ----------
  router.get(
    '/orders/:id/dispute-timeline',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'any')
      if (!order) return
      const events = await storage.listDisputeEvents(order.id)
      res.json({ orderId: order.id, status: order.status, events })
    }),
  )

  router.post(
    '/orders/:id/dispute-evidence',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'any')
      if (!order) return
      if (!['disputed', 'revision_requested', 'delivered'].includes(order.status)) {
        return res.status(400).json({ error: 'Evidence can be submitted during delivery review, revision, or dispute.' })
      }
      const schema = z.object({
        summary: z.string().min(4).max(1500),
        evidenceUrl: z.string().max(1000).optional(),
        evidenceHash: z.string().max(128).optional(),
      })
      const data = schema.parse(req.body)
      const isBuyer = order.buyerId === req.currentUser!.id
      const event = await storage.createDisputeEvent({
        orderId: order.id,
        actorId: req.currentUser!.id,
        actorRole: isBuyer ? 'buyer' : 'seller',
        eventType: isBuyer ? 'evidence_submitted' : 'seller_response',
        summary: data.summary.trim(),
        evidenceUrl: data.evidenceUrl?.trim() || null,
        evidenceHash: data.evidenceHash?.trim() || null,
      })
      res.status(201).json({ event })
    }),
  )

  // ---------- In-App Order Chat with Pre-Completion Contact Redaction ----------
  router.get(
    '/orders/:id/messages',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'any')
      if (!order) return
      const messages = await storage.listOrderMessages(order.id)
      res.json({ orderId: order.id, redactionActive: order.status !== 'completed', messages })
    }),
  )

  router.post(
    '/orders/:id/messages',
    requireAuth,
    h(async (req, res) => {
      const order = await loadOrderForParty(req, res, 'any')
      if (!order) return
      const bodyText = z.string().min(1).max(2000).parse(req.body?.body ?? '').trim()
      const shouldRedact = order.status !== 'completed'
      const red = shouldRedact ? redactContactInfo(bodyText) : { text: bodyText, redacted: false, redactionCount: 0, matchedTypes: [] }
      const message = await storage.createOrderMessage({
        orderId: order.id,
        senderId: req.currentUser!.id,
        body: red.text,
        contactRedacted: red.redacted,
      })
      res.status(201).json({ message, contactRedacted: red.redacted, matchedTypes: red.matchedTypes })
    }),
  )

  // ---------- PiPeg USD-Locked Settlement Adapter ----------
  router.post(
    '/payments/pipeg/quote',
    requireAuth,
    h(async (req, res) => {
      const schema = z.object({
        orderId: z.string().optional(),
        subtotalUsd: z.number().positive(),
      })
      const data = schema.parse(req.body)
      const rateQuote = await getPiUsdRate({
        fallbackRate: process.env.PI_USD_RATE,
        disableLiveFetch: process.env.NODE_ENV === 'test',
      })
      const subtotalPi = usdToLockedPi(data.subtotalUsd, rateQuote.piUsdRate)
      const fee = calculateBuyerFee(
        subtotalPi,
        getConfiguredFeeBps(process.env.PLATFORM_FEE_BPS),
        getConfiguredFeeMinPi(process.env.PLATFORM_FEE_MIN_PI),
      )
      const quote = await createPiPegQuote(
        {
          orderId: data.orderId ?? null,
          subtotalUsd: data.subtotalUsd,
          lockedPiUsdRate: rateQuote.piUsdRate,
          subtotalPi: fee.subtotalPi,
          feePi: fee.feePi,
          totalPi: fee.totalPi,
        },
        { apiUrl: process.env.PIPEG_API_URL, apiKey: process.env.PIPEG_API_KEY },
      )
      res.status(201).json({ quote, feeBreakdown: fee })
    }),
  )

  router.post(
    '/payments/pipeg/verify',
    requireAuth,
    h(async (req, res) => {
      const schema = z.object({
        quoteId: z.string().min(4),
        totalPi: z.number().positive(),
        txid: z.string().optional(),
      })
      const data = schema.parse(req.body)
      const verification = await verifyPiPegSettlement(data, {
        apiUrl: process.env.PIPEG_API_URL,
        apiKey: process.env.PIPEG_API_KEY,
        allowSimulated: process.env.ALLOW_SIMULATED_PAYMENTS === 'true',
      })
      if (verification.unconfigured) {
        return res.status(503).json({
          error: 'Live PiPeg settlement rail is not configured.',
          code: 'PAYMENT_RAIL_UNCONFIGURED',
          verification,
        })
      }
      res.json({ verification })
    }),
  )


  // ---------- Billing Rail Status ----------
  router.get('/billing/status', (_req, res) => {
    res.json({
      paidUpgradesAvailable: isPaidRailConfigured(process.env),
      mode: process.env.PI_API_KEY?.trim()
        ? 'live'
        : process.env.ALLOW_SIMULATED_PAYMENTS === 'true'
          ? 'simulated'
          : 'unconfigured',
    })
  })

  // ---------- Portable Support & Feedback Hub (/support) ----------
  router.get(
    '/support/items',
    h(async (req, res) => {
      const items = await storage.listSupportItems({ viewerId: req.currentUser?.id ?? null })
      res.json({ items })
    }),
  )

  router.get(
    '/support/items/:id',
    h(async (req, res) => {
      const item = await storage.getSupportItem(String(req.params.id))
      if (!item) return res.status(404).json({ error: 'Support item not found.' })
      if (item.visibility === 'private') {
        const adminCheck = checkSupportAdminToken(
          process.env.SUPPORT_ADMIN_TOKEN,
          req.header('x-support-admin-token'),
          req.header('authorization'),
        )
        if (adminCheck !== 'valid') {
          if (!req.currentUser) {
            return res.status(401).json({ error: 'Sign in with Pi to view your private support ticket.' })
          }
          if (item.authorId !== req.currentUser.id) {
            return res.status(403).json({ error: 'You do not have permission to view this private ticket.' })
          }
        }
      }
      res.json({ item })
    }),
  )

  router.post(
    '/support/items',
    h(async (req, res) => {
      const schema = z.object({
        kind: z.enum(['bug', 'feature', 'ticket']),
        visibility: z.enum(['public', 'private']).optional(),
        title: z.string().min(4).max(160),
        description: z.string().min(8).max(3000),
        category: z.string().max(60).optional().default('general'),
        contactEmail: z.string().email().max(160).optional().or(z.literal('')),
      })
      const data = schema.parse(req.body)
      const visibility = data.kind === 'ticket' ? 'private' : (data.visibility ?? 'public')
      if (visibility === 'private' && !req.currentUser) {
        return res.status(401).json({ error: 'Sign in with Pi to submit a private support ticket.' })
      }
      const item = await storage.createSupportItem({
        kind: data.kind,
        visibility,
        title: data.title.trim(),
        description: data.description.trim(),
        category: data.category.trim() || 'general',
        status: 'open',
        authorId: req.currentUser?.id ?? null,
        authorUsername: req.currentUser ? '@' + req.currentUser.username : 'Anonymous Pioneer',
        contactEmail: data.contactEmail?.trim() || null,
        upvoteCount: 0,
      })
      res.status(201).json({ item })
    }),
  )

  router.post(
    '/support/items/:id/upvote',
    h(async (req, res) => {
      const item = await storage.getSupportItem(String(req.params.id))
      if (!item) return res.status(404).json({ error: 'Support item not found.' })
      if (item.visibility === 'private' && (!req.currentUser || item.authorId !== req.currentUser.id)) {
        return res.status(403).json({ error: 'Cannot upvote another user’s private ticket.' })
      }
      const voterKey = req.currentUser
        ? 'u:' + req.currentUser.id
        : 'anon:' + (req.header('x-voter-id') || req.ip || 'guest')
      const result = await storage.upvoteSupportItem(item.id, voterKey)
      res.json(result)
    }),
  )

  router.get(
    '/support/admin/items',
    h(async (req, res) => {
      const adminCheck = checkSupportAdminToken(
        process.env.SUPPORT_ADMIN_TOKEN,
        req.header('x-support-admin-token'),
        req.header('authorization'),
      )
      if (adminCheck === 'unconfigured') {
        return res.status(503).json({ error: 'Support admin triage is not configured.' })
      }
      if (adminCheck === 'invalid') {
        return res.status(403).json({ error: 'Invalid support admin token.' })
      }
      const items = await storage.listSupportItems({ includeAllPrivate: true })
      res.json({ items })
    }),
  )

  router.patch(
    '/support/admin/items/:id',
    h(async (req, res) => {
      const adminCheck = checkSupportAdminToken(
        process.env.SUPPORT_ADMIN_TOKEN,
        req.header('x-support-admin-token'),
        req.header('authorization'),
      )
      if (adminCheck === 'unconfigured') {
        return res.status(503).json({ error: 'Support admin triage is not configured.' })
      }
      if (adminCheck === 'invalid') {
        return res.status(403).json({ error: 'Invalid support admin token.' })
      }
      const schema = z.object({
        status: z.enum(['open', 'triaged', 'in_progress', 'resolved', 'closed']).optional(),
        adminNote: z.string().max(1500).nullable().optional(),
      })
      const data = schema.parse(req.body)
      const updated = await storage.updateSupportItemAdmin(String(req.params.id), data)
      if (!updated) return res.status(404).json({ error: 'Support item not found.' })
      res.json({ item: updated })
    }),
  )

// ---------- Fail-Closed Feature Flags (FEATURE_FLAGS_SPEC.md v1.0.0) ----------
  router.get(
    '/features',
    h(async (_req, res) => {
      res.setHeader('Cache-Control', 'no-store')
      const updatedAt = new Date().toISOString()
      try {
        const rows = await storage.listFeatureFlags()
        const flags: Record<string, boolean> = {}
        for (const r of rows) {
          flags[r.key] = isFlagRowRuntimeEnabled(r, process.env)
        }
        return res.json({ flags, degraded: false, updatedAt })
      } catch {
        return res.json({ flags: {}, degraded: true, updatedAt })
      }
    }),
  )

  router.get(
    '/admin/features',
    h(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store')
      const authStatus = checkFeatureAdminToken(
        process.env,
        typeof req.headers['x-admin-token'] === 'string' ? req.headers['x-admin-token'] : undefined,
        typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined,
      )
      if (authStatus === 'unconfigured') {
        return res.status(503).json({ error: 'ADMIN_UNAVAILABLE' })
      }
      if (authStatus === 'unauthorized') {
        return res.status(401).json({ error: 'UNAUTHORIZED' })
      }
      try {
        const [flags, audit] = await Promise.all([
          storage.listFeatureFlags(),
          storage.listFeatureFlagAudit(25),
        ])
        return res.json({
          flags,
          audit,
          tier1_paused: process.env.ALLOW_TIER1_FLAGS !== 'true',
          updatedAt: new Date().toISOString(),
        })
      } catch {
        return res.status(503).json({ error: 'FLAGS_UNAVAILABLE', message: 'Feature flag tables are not available yet.' })
      }
    }),
  )

  router.patch(
    '/admin/features/:key',
    h(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store')
      // 1. Verify admin auth (503 if secret unset / <16 chars, 401 if invalid)
      const authStatus = checkFeatureAdminToken(
        process.env,
        typeof req.headers['x-admin-token'] === 'string' ? req.headers['x-admin-token'] : undefined,
        typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined,
      )
      if (authStatus === 'unconfigured') {
        return res.status(503).json({ error: 'ADMIN_UNAVAILABLE' })
      }
      if (authStatus === 'unauthorized') {
        return res.status(401).json({ error: 'UNAUTHORIZED' })
      }

      // 2. Validate key and enabled boolean (400 otherwise)
      let key = String(req.params.key || '')
      try {
        key = decodeURIComponent(key)
      } catch {
        return res.status(400).json({ error: 'INVALID_FLAG_KEY', message: 'Flag key is not valid URL encoding.' })
      }
      if (!isValidFlagKey(key) || typeof req.body?.enabled !== 'boolean') {
        return res.status(400).json({ error: 'INVALID_REQUEST', message: 'Valid flag key and boolean enabled are required.' })
      }
      const nextEnabled: boolean = req.body.enabled
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 240) : ''

      // 3. Fetch existing flag row (404 if unknown — never auto-create)
      let existing
      try {
        existing = await storage.getFeatureFlag(key)
      } catch {
        return res.status(503).json({ error: 'FLAGS_UNAVAILABLE', message: 'Feature flag tables are not available yet.' })
      }
      if (!existing) {
        return res.status(404).json({ error: 'FLAG_NOT_FOUND', flag: key })
      }

      // 4. Tier 2 Compliance Lock (403 COMPLIANCE_LOCKED)
      const lock = checkTier2PatchLock(existing, nextEnabled, process.env)
      if (lock.locked) {
        return res.status(lock.status).json(lock.body)
      }

      // 4b. Tier 1 monetization pause (403 MONETIZATION_PAUSED). Disabling is always allowed.
      if (existing.complianceTier === 1 && nextEnabled && process.env.ALLOW_TIER1_FLAGS !== 'true') {
        return res.status(403).json({
          error: 'MONETIZATION_PAUSED',
          message: 'Tier 1 monetization flags stay paused until ALLOW_TIER1_FLAGS is enabled.',
          flag: key,
        })
      }

      // 5. Atomically update flag + append audit record
      const actor = req.currentUser?.username ? `@${req.currentUser.username}` : 'admin_token'
      try {
        const result = await storage.toggleFeatureFlag({ key, enabled: nextEnabled, actor, reason })
        if (!result) {
          return res.status(404).json({ error: 'FLAG_NOT_FOUND', flag: key })
        }
        return res.json(result)
      } catch {
        return res.status(503).json({ error: 'FLAGS_UNAVAILABLE', message: 'Feature flag tables are not available yet.' })
      }
    }),
  )

  // Layer 1 server-gated Wave 1A endpoint (proposal_templates)
  router.get(
    '/proposal-templates',
    h(async (_req, res) => {
      res.setHeader('Cache-Control', 'no-store')
      const blocked = await requireFeature((k) => storage.getFeatureFlag(k), process.env, 'proposal_templates')
      if (blocked) {
        return res.status(blocked.status).json(blocked.body)
      }
      return res.json({ templates: STARTER_PROPOSAL_TEMPLATES })
    }),
  )


  router.use((req, res) => {
    res.status(404).json({ error: `Unknown API endpoint: ${req.method} ${req.path}` })
  })
  return router
}

export { PACKAGE_TIERS }
