import { z } from 'zod'
import { SERVICE_UNAVAILABLE, UNEXPECTED_SERVER_ERROR, clientError, isSellerApiRequest } from '../shared/apiErrors'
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
  type ComplianceTier,
  type FeatureFlagAuditRow,
  type FeatureFlagRow,
  type FeatureStage,
} from '../shared/featureFlags'

/** Atomic replay guard for live Pi payments in D1: true only on first insert of pi_payment_id. */
async function consumeD1PiPayment(env: Env, piPaymentId: string, userId: string, purpose: string, amountPi: number): Promise<boolean> {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS consumed_pi_payments (
    pi_payment_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    purpose TEXT NOT NULL,
    amount_pi REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run()
  try {
    const res = await env.DB.prepare('INSERT OR IGNORE INTO consumed_pi_payments (pi_payment_id, user_id, purpose, amount_pi, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(piPaymentId, userId, purpose, amountPi, new Date().toISOString()).run()
    return Number(res.meta?.changes ?? 0) === 1
  } catch (err) {
    if (/UNIQUE constraint failed|PRIMARY KEY/i.test(String(err))) return false
    throw err
  }
}
import { isValidAppRoute, applyNotFoundSeo } from '../shared/routes'
import { getPegPayPrice, quotePegPayUsd } from '../shared/pegpay'
import { normalizeGigPackages, getPackageForTier, normalizeTierKey, computeOnTimeScore, compareOnTimeScores, injectGigMetaTags, type OnTimeStats, type PortfolioItem, type InquiryAttachment } from '../shared/marketplace'
import { buildReputationIndex, honestGigStats, honestUserStats, honestSellerLevel, type ReputationIndex } from '../shared/reputation'
import { parsePagination } from '../shared/pagination'
import { applySponsoredPlacement, selectBoostsByGig } from '../shared/placement'
import { boostDedupeKey, countOnceInWorker } from '../shared/boostTracking'
import { isPublicHeadAllowed } from '../shared/headRoutes'
import {
  issueSessionToken,
  sessionKeysFromEnv,
  verifySessionToken,
  type VerifiedSession,
} from '../shared/sessionToken'
import { cookieMutationAllowed, CSRF_FORBIDDEN_MESSAGE } from '../shared/csrf'

function mapD1FeatureFlag(r: Record<string, unknown>): FeatureFlagRow {
  return {
    key: String(r.key),
    enabled: Number(r.enabled) === 1 || r.enabled === true,
    stage: String(r.stage ?? 'wave1') as FeatureStage,
    complianceTier: Number(r.compliance_tier ?? 0) as ComplianceTier,
    requiresLegalSignoff: Number(r.requires_legal_signoff) === 1 || r.requires_legal_signoff === true,
    legalSignoffRef: r.legal_signoff_ref != null ? String(r.legal_signoff_ref) : null,
    description: String(r.description ?? ''),
    updatedBy: String(r.updated_by ?? 'system'),
    updatedAt: String(r.updated_at ?? new Date().toISOString()),
  }
}

function mapD1FeatureFlagAudit(r: Record<string, unknown>): FeatureFlagAuditRow {
  return {
    id: Number(r.id),
    flagKey: String(r.flag_key),
    previousEnabled: Number(r.previous_enabled) === 1 || r.previous_enabled === true,
    newEnabled: Number(r.new_enabled) === 1 || r.new_enabled === true,
    actor: String(r.actor ?? 'admin_token'),
    reason: String(r.reason ?? ''),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  }
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
  run(): Promise<{ success: boolean }>
}

interface D1Database {
  prepare(query: string): D1PreparedStatement
  batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<{ results: T[]; success: boolean }[]>
}

interface Fetcher {
  fetch(request: Request): Promise<Response>
}

interface Env {
  DB: D1Database
  ASSETS: Fetcher
  SESSION_SECRET?: string
  PI_MODE?: string
  PI_API_KEY?: string
  PI_PLATFORM_ME_URL?: string
  PLATFORM_FEE_BPS?: string
  PI_USD_RATE?: string
  PLATFORM_FEE_MIN_PI?: string
  PIPEG_API_URL?: string
  PIPEG_API_KEY?: string
  PEGPAY?: { fetch: typeof fetch }
  PEGPAY_API_URL?: string
  PEGPAY_API_KEY?: string
  PEGPAYAPIKEY?: string
  ALLOW_SIMULATED_PAYMENTS?: string
  SUPPORT_ADMIN_TOKEN?: string
  FEATURE_ADMIN_TOKEN?: string
  ALLOW_TIER2_FLAGS?: string
  ALLOW_TIER1_FLAGS?: string
  VALIDATION_KEY_TXT?: string
  VALADATIONKEYTXT?: string
}

const DEFAULT_PI_PLATFORM_ME_URL = 'https://api.minepi.com/v2/me'

const PERMISSIONS_POLICY_HEADER = 'camera=(), microphone=(), geolocation=(), payment=()'

const CSP_HEADER = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "script-src 'self' https://sdk.minepi.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: https:",
  "connect-src 'self' https://socialchain.app",
  "frame-ancestors 'self' https://*.pinet.com https://*.minepi.com",
].join('; ')

const CATEGORIES = [
  { id: '1', name: 'Development', icon: '💻', slug: 'development' },
  { id: '2', name: 'Design', icon: '🎨', slug: 'design' },
  { id: '3', name: 'Writing', icon: '✍️', slug: 'writing' },
  { id: '4', name: 'Marketing', icon: '📣', slug: 'marketing' },
  { id: '5', name: 'Video', icon: '🎬', slug: 'video' },
  { id: '6', name: 'Music', icon: '🎵', slug: 'music' },
  { id: '7', name: 'Translation', icon: '🌐', slug: 'translation' },
  { id: '8', name: 'Business', icon: '📊', slug: 'business' },
]

function uid(prefix = ''): string {
  const bytes = new Uint8Array(10)
  crypto.getRandomValues(bytes)
  return prefix + Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14)
}

function parseJson<T>(val: unknown, fallback: T): T {
  if (typeof val !== 'string') return (val as T) ?? fallback
  try {
    return JSON.parse(val) as T
  } catch {
    return fallback
  }
}

function mapUser(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    piUid: String(r.pi_uid),
    username: String(r.username),
    displayName: String(r.display_name),
    avatar: String(r.avatar),
    bio: String(r.bio ?? ''),
    country: String(r.country ?? ''),
    isClient: Boolean(r.is_client),
    isFreelancer: Boolean(r.is_freelancer),
    freelancerStatus: String(r.freelancer_status ?? 'none'),
    shopName: r.shop_name ? String(r.shop_name) : null,
    foundingFreelancer: Boolean(r.founding_freelancer),
    skills: parseJson<string[]>(r.skills, []),
    verifiedSkills: parseJson<string[]>(r.verified_skills, []),
    portfolio: parseJson<PortfolioItem[]>(r.portfolio, []),
    responseTime: String(r.response_time ?? '1 hour'),
    level: String(r.level ?? 'New'),
    sellerRating: Number(r.seller_rating ?? 0),
    sellerReviewCount: Number(r.seller_review_count ?? 0),
    clientRating: Number(r.client_rating ?? 0),
    clientReviewCount: Number(r.client_review_count ?? 0),
    completedOrders: Number(r.completed_orders ?? 0),
    createdAt: String(r.created_at),
  }
}

function publicUser(u: ReturnType<typeof mapUser>, onTime?: OnTimeStats, rep?: ReputationIndex) {
  const stats = onTime ?? computeOnTimeScore([], 0)
  const { piUid: _piUid, isClient: _isClient, createdAt: _createdAt, ...pub } = u
  const honest = rep ? honestUserStats(rep, u.id) : null
  return {
    ...pub,
    ...(honest ? { ...honest, level: honestSellerLevel(u.level, honest) } : {}),
    onTimeDeliveryScore: stats.onTimeDeliveryScore ?? null,
    onTimeOrders: stats.onTimeOrders,
    totalDeliveredOrders: stats.totalDeliveredOrders,
  }
}

async function loadReputationD1(db: D1Database): Promise<ReputationIndex> {
  const [revRows, ordRows] = await Promise.all([
    db.prepare('SELECT gig_id, target_id, role, rating FROM reviews').all(),
    db.prepare("SELECT seller_id FROM orders WHERE status = 'completed'").all(),
  ])
  return buildReputationIndex(
    revRows.results.map((r) => ({ gigId: r.gig_id ? String(r.gig_id) : null, targetId: String(r.target_id), role: String(r.role), rating: Number(r.rating) })),
    ordRows.results.map((o) => ({ sellerId: String(o.seller_id) })),
  )
}

async function getSellerOnTime(db: D1Database, sellerId: string, completedOrders: number): Promise<OnTimeStats> {
  const rows = (
    await db
      .prepare('SELECT funded_at, delivered_at, delivery_days FROM orders WHERE seller_id = ? AND delivered_at IS NOT NULL')
      .bind(sellerId)
      .all()
  ).results
  return computeOnTimeScore(
    rows.map((r) => ({
      fundedAt: r.funded_at ? String(r.funded_at) : null,
      deliveredAt: r.delivered_at ? String(r.delivered_at) : null,
      deliveryDays: Number(r.delivery_days ?? 3),
    })),
    completedOrders,
  )
}

// Cloudflare D1 allows at most 100 bound parameters per statement.
const D1_ID_CHUNK_SIZE = 90
const PUBLIC_SELLER_COLUMNS = [
  'id', 'username', 'display_name', 'avatar', 'bio', 'country', 'is_freelancer',
  'freelancer_status', 'shop_name', 'founding_freelancer', 'skills', 'verified_skills',
  'portfolio', 'response_time', 'level', 'seller_rating', 'seller_review_count',
  'client_rating', 'client_review_count', 'completed_orders',
].join(', ')

async function selectByIds(db: D1Database, ids: string[], select: string, column: 'id' | 'seller_id', suffix = ''): Promise<Record<string, unknown>[]> {
  const unique = [...new Set(ids)]
  const rows: Record<string, unknown>[] = []
  for (let i = 0; i < unique.length; i += D1_ID_CHUNK_SIZE) {
    const chunk = unique.slice(i, i + D1_ID_CHUNK_SIZE)
    const placeholders = chunk.map(() => '?').join(', ')
    const result = await db.prepare(select + ' WHERE ' + column + ' IN (' + placeholders + ')' + suffix).bind(...chunk).all()
    rows.push(...result.results)
  }
  return rows
}

async function loadSellerOnTimeD1(db: D1Database, sellerIds: string[]): Promise<Map<string, OnTimeStats>> {
  const rows = await selectByIds(
    db,
    sellerIds,
    'SELECT seller_id, funded_at, delivered_at, delivery_days FROM orders',
    'seller_id',
    ' AND delivered_at IS NOT NULL',
  )
  const bySeller = new Map<string, Parameters<typeof computeOnTimeScore>[0]>()
  for (const r of rows) {
    const id = String(r.seller_id)
    const orders = bySeller.get(id) ?? []
    orders.push({
      fundedAt: r.funded_at ? String(r.funded_at) : null,
      deliveredAt: r.delivered_at ? String(r.delivered_at) : null,
      deliveryDays: Number(r.delivery_days ?? 3),
    })
    bySeller.set(id, orders)
  }
  return new Map(Array.from(bySeller, ([id, orders]) => [id, computeOnTimeScore(orders, 0)]))
}

interface WorkerBoost {
  gigId: string
  placement: string
}

async function loadActiveBoostsD1(db: D1Database): Promise<Map<string, WorkerBoost>> {
  const rows = (await db.prepare(
    "SELECT gig_id, placement, expires_at FROM gig_boosts WHERE status = 'active' ORDER BY created_at DESC",
  ).all()).results
  const now = Date.now()
  const active: WorkerBoost[] = []
  for (const r of rows) {
    const raw = String(r.expires_at)
    // SQLite datetime('now') produces UTC timestamps without a timezone suffix.
    const expires = /^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}/.test(raw) ? raw.replace(' ', 'T') + 'Z' : raw
    if (!(new Date(expires).getTime() > now)) continue
    active.push({
      gigId: String(r.gig_id),
      placement: String(r.placement),
    })
  }
  return selectBoostsByGig(active)
}

function mapMilestone(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    orderId: String(r.order_id),
    position: Number(r.position ?? 1),
    title: String(r.title),
    description: String(r.description ?? ''),
    amountPi: Number(r.amount_pi),
    subtotalPi: r.subtotal_pi != null ? Number(r.subtotal_pi) : Number(r.amount_pi),
    feeBps: Number(r.fee_bps ?? 500),
    platformFeePi: Number(r.platform_fee_pi ?? 0),
    totalPi: r.total_pi != null ? Number(r.total_pi) : Number(r.amount_pi) + Number(r.platform_fee_pi ?? 0),
    subtotalUsd: r.subtotal_usd != null ? Number(r.subtotal_usd) : null,
    lockedPiUsdRate: r.locked_pi_usd_rate != null ? Number(r.locked_pi_usd_rate) : null,
    rateLockedAt: r.rate_locked_at ? String(r.rate_locked_at) : null,
    rateLockExpiresAt: r.rate_lock_expires_at ? String(r.rate_lock_expires_at) : null,
    dueDays: Number(r.due_days ?? 3),
    status: String(r.status ?? 'pending'),
    deliverableNote: r.deliverable_note ? String(r.deliverable_note) : null,
    submittedAt: r.submitted_at ? String(r.submitted_at) : null,
    approvedAt: r.approved_at ? String(r.approved_at) : null,
    releasedAt: r.released_at ? String(r.released_at) : null,
    createdAt: String(r.created_at),
  }
}

function mapGig(r: Record<string, unknown>, seller?: ReturnType<typeof mapUser>, sellerOnTime?: OnTimeStats, rep?: ReputationIndex) {
  return {
    id: String(r.id),
    sellerId: String(r.seller_id),
    title: String(r.title),
    description: String(r.description),
    category: String(r.category),
    image: String(r.image),
    tags: parseJson<string[]>(r.tags, []),
    pricingMode: String(r.pricing_mode ?? 'pi_fixed'),
    packages: normalizeGigPackages(parseJson<Record<string, any>>(r.packages, {})),
    deliveryDays: Number(r.delivery_days ?? 3),
    active: Boolean(r.active),
    featured: Boolean(r.featured),
    ...(rep ? honestGigStats(rep, String(r.id)) : { rating: Number(r.rating ?? 0), reviewCount: Number(r.review_count ?? 0) }),
    createdAt: String(r.created_at),
    ...(seller ? { seller: publicUser(seller, sellerOnTime, rep) } : {}),
  }
}

function mapEscrow(r: Record<string, unknown> | null) {
  if (!r) return null
  return {
    id: String(r.id),
    orderId: String(r.order_id),
    provider: String(r.provider),
    providerPaymentId: r.provider_payment_id ? String(r.provider_payment_id) : null,
    amountPi: Number(r.amount_pi),
    status: String(r.status),
    fundedAt: r.funded_at ? String(r.funded_at) : null,
    releasedAt: r.released_at ? String(r.released_at) : null,
    refundedAt: r.refunded_at ? String(r.refunded_at) : null,
  }
}

function mapOrder(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    gigId: String(r.gig_id),
    buyerId: String(r.buyer_id),
    sellerId: String(r.seller_id),
    packageTier: String(r.package_tier),
    title: String(r.title),
    amountPi: Number(r.amount_pi),
    deliveryDays: Number(r.delivery_days),
    requirements: String(r.requirements ?? ''),
    status: String(r.status),
    deliveryNote: r.delivery_note ? String(r.delivery_note) : null,
    disputeReason: r.dispute_reason ? String(r.dispute_reason) : null,
    revisionCount: Number(r.revision_count ?? 0),
    maxRevisions: Number(r.max_revisions ?? 2),
    revisionNote: r.revision_note ? String(r.revision_note) : null,
    revisionRequestedAt: r.revision_requested_at ? String(r.revision_requested_at) : null,
    createdAt: String(r.created_at),
    fundedAt: r.funded_at ? String(r.funded_at) : null,
    deliveredAt: r.delivered_at ? String(r.delivered_at) : null,
    disputedAt: r.disputed_at ? String(r.disputed_at) : null,
    completedAt: r.completed_at ? String(r.completed_at) : null,
  }
}

function signaturesMatch(a: string, b: string): boolean {
  const ab = new TextEncoder().encode(a)
  const bb = new TextEncoder().encode(b)
  let diff = ab.length ^ bb.length
  const len = Math.max(ab.length, bb.length)
  for (let i = 0; i < len; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0)
  }
  return diff === 0
}

function sessionCookie(token: string): string {
  return `bw_sid=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=2592000`
}

function getCookie(req: Request, name: string): string | null {
  const raw = req.headers.get('cookie') ?? ''
  for (const part of raw.split(';')) {
    const [k, ...rest] = part.trim().split('=')
    if (k === name) return decodeURIComponent(rest.join('='))
  }
  return null
}

function normalizeBoostTime(value: unknown): string {
  const raw = String(value)
  // SQLite datetime('now') stores UTC without a timezone suffix.
  const time = /^[0-9]{4}-[0-9]{2}-[0-9]{2}[ T][0-9]{2}:[0-9]{2}:[0-9]{2}(?:[.][0-9]+)?$/.test(raw)
    ? raw.replace(' ', 'T') + 'Z'
    : raw
  const date = new Date(time)
  return Number.isNaN(date.getTime()) ? raw : date.toISOString()
}

function mapD1GigBoost(r: Record<string, unknown>) {
  return {
    id: r.id,
    gigId: r.gig_id,
    sellerId: r.seller_id,
    placement: r.placement,
    pricePi: r.price_pi,
    impressions: r.impressions,
    clicks: r.clicks,
    startsAt: normalizeBoostTime(r.starts_at),
    expiresAt: normalizeBoostTime(r.expires_at),
    status: r.status,
    createdAt: normalizeBoostTime(r.created_at),
  }
}

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': PERMISSIONS_POLICY_HEADER,
      'Content-Security-Policy': CSP_HEADER,
      ...extraHeaders,
    },
  })
}

async function enrichOrder(db: D1Database, row: Record<string, unknown>) {
  const rep = await loadReputationD1(db)
  const o = mapOrder(row)
  const [gigRow, buyerRow, sellerRow, escrowRow, msRows] = await Promise.all([
    db.prepare('SELECT * FROM gigs WHERE id = ?').bind(o.gigId).first(),
    db.prepare('SELECT * FROM users WHERE id = ?').bind(o.buyerId).first(),
    db.prepare('SELECT * FROM users WHERE id = ?').bind(o.sellerId).first(),
    db.prepare('SELECT * FROM escrow WHERE order_id = ?').bind(o.id).first(),
    db.prepare('SELECT * FROM order_milestones WHERE order_id = ? ORDER BY position ASC').bind(o.id).all(),
  ])
  return {
    ...o,
    gig: gigRow ? mapGig(gigRow, undefined, undefined, rep) : undefined,
    buyer: buyerRow ? publicUser(mapUser(buyerRow), undefined, rep) : undefined,
    seller: sellerRow ? publicUser(mapUser(sellerRow), undefined, rep) : undefined,
    escrow: mapEscrow(escrowRow),
    milestones: msRows.results.map(mapMilestone),
    buyerProtection: getBuyerProtectionStatus(o),
  }
}

function contentTypeForPath(pathname: string): string | null {
  const lower = pathname.toLowerCase()
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'text/javascript; charset=utf-8'
  if (lower.endsWith('.css')) return 'text/css; charset=utf-8'
  if (lower.endsWith('.html') || lower === '/' || !lower.includes('.')) return 'text/html; charset=utf-8'
  if (lower.endsWith('.svg')) return 'image/svg+xml'
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.ico')) return 'image/x-icon'
  return null
}

// ---------- Pre-booking inquiries (production Worker) ----------
// Uses the existing D1 tables inquiries and inquiry_messages. No schema changes.
// A thread row is created only when the first message is sent. Opening the chat
// (the current client calls POST /api/inquiries with no message) returns the
// existing thread, or a signed "pending" draft id that is not stored anywhere.
const INQUIRY_PENDING_PREFIX = 'inqdraft_'
const INQUIRY_UNAVAILABLE = 'Messaging is unavailable right now. Your question was not sent. Copy it and try again later.'

function inquiryB64urlEncode(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function inquiryB64urlDecode(text: string): string | null {
  try {
    const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4)
    const bin = atob(padded)
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

async function inquiryDraftSignature(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('bazaarwork-inquiry-draft:' + payload))
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32)
}

interface InquiryDraftRef {
  buyerId: string
  sellerId: string
  gigId: string | null
}

async function makeInquiryDraftId(ref: InquiryDraftRef, secret: string): Promise<string> {
  const payload = inquiryB64urlEncode(JSON.stringify([ref.buyerId, ref.sellerId, ref.gigId]))
  return INQUIRY_PENDING_PREFIX + payload + '.' + (await inquiryDraftSignature(payload, secret))
}

async function readInquiryDraftId(id: string, secret: string): Promise<InquiryDraftRef | null> {
  if (!id.startsWith(INQUIRY_PENDING_PREFIX)) return null
  const rest = id.slice(INQUIRY_PENDING_PREFIX.length)
  const dot = rest.lastIndexOf('.')
  if (dot <= 0) return null
  const payload = rest.slice(0, dot)
  const sig = rest.slice(dot + 1)
  if (!signaturesMatch(await inquiryDraftSignature(payload, secret), sig)) return null
  const decoded = inquiryB64urlDecode(payload)
  if (!decoded) return null
  try {
    const parsed = JSON.parse(decoded)
    if (!Array.isArray(parsed) || parsed.length !== 3) return null
    const [buyerId, sellerId, gigId] = parsed
    if (typeof buyerId !== 'string' || typeof sellerId !== 'string') return null
    if (gigId !== null && typeof gigId !== 'string') return null
    return { buyerId, sellerId, gigId }
  } catch {
    return null
  }
}

function mapInquiry(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    gigId: r.gig_id ? String(r.gig_id) : null,
    buyerId: String(r.buyer_id),
    sellerId: String(r.seller_id),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }
}

function mapInquiryMessage(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    inquiryId: String(r.inquiry_id),
    senderId: String(r.sender_id),
    body: String(r.body ?? ''),
    attachments: safeStoredInquiryAttachments(r.attachments),
    createdAt: String(r.created_at),
  }
}

function draftInquiry(id: string, ref: InquiryDraftRef) {
  const now = new Date().toISOString()
  return { id, gigId: ref.gigId, buyerId: ref.buyerId, sellerId: ref.sellerId, createdAt: now, updatedAt: now, pending: true }
}

// Find the thread between two users, in either direction.
// With a gig, match that gig. Without a gig (profile contact), reuse the most
// recent thread between the two users, the same way the Express server does.
async function findInquiryBetween(db: D1Database, a: string, b: string, gigId: string | null) {
  const row = gigId
    ? await db
        .prepare('SELECT * FROM inquiries WHERE ((buyer_id = ? AND seller_id = ?) OR (buyer_id = ? AND seller_id = ?)) AND gig_id = ? ORDER BY updated_at DESC LIMIT 1')
        .bind(a, b, b, a, gigId)
        .first()
    : await db
        .prepare('SELECT * FROM inquiries WHERE ((buyer_id = ? AND seller_id = ?) OR (buyer_id = ? AND seller_id = ?)) ORDER BY updated_at DESC LIMIT 1')
        .bind(a, b, b, a)
        .first()
  return row ? mapInquiry(row as Record<string, unknown>) : null
}


// Create the thread only if no matching thread exists, in one statement, so two
// first messages sent at the same moment share one conversation. Uses the
// existing inquiries table; no schema change.
async function ensureInquiryThread(db: D1Database, buyerId: string, sellerId: string, gigId: string | null) {
  const existing = await findInquiryBetween(db, buyerId, sellerId, gigId)
  if (existing) return existing
  const id = uid('inq_')
  const now = new Date().toISOString()
  if (gigId) {
    await db
      .prepare(
        'INSERT INTO inquiries (id, gig_id, buyer_id, seller_id, created_at, updated_at) SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM inquiries WHERE ((buyer_id = ? AND seller_id = ?) OR (buyer_id = ? AND seller_id = ?)) AND gig_id = ?)',
      )
      .bind(id, gigId, buyerId, sellerId, now, now, buyerId, sellerId, sellerId, buyerId, gigId)
      .run()
  } else {
    await db
      .prepare(
        'INSERT INTO inquiries (id, gig_id, buyer_id, seller_id, created_at, updated_at) SELECT ?, NULL, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM inquiries WHERE (buyer_id = ? AND seller_id = ?) OR (buyer_id = ? AND seller_id = ?))',
      )
      .bind(id, buyerId, sellerId, now, now, buyerId, sellerId, sellerId, buyerId)
      .run()
  }
  return await findInquiryBetween(db, buyerId, sellerId, gigId)
}

type InquiryAttachmentCheck = { ok: true; attachments: InquiryAttachment[] } | { ok: false; error: string }

function checkInquiryAttachments(raw: unknown): InquiryAttachmentCheck {
  if (raw == null) return { ok: true, attachments: [] }
  if (!Array.isArray(raw)) return { ok: false, error: 'Attachments must be a list.' }
  if (raw.length > 3) return { ok: false, error: 'You can attach up to 3 files.' }
  const out: InquiryAttachment[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') return { ok: false, error: 'Invalid attachment.' }
    const a = item as Record<string, unknown>
    const name = typeof a.name === 'string' ? a.name : ''
    const mimeType = typeof a.mimeType === 'string' ? a.mimeType : ''
    const size = typeof a.size === 'number' ? a.size : NaN
    const url = typeof a.url === 'string' ? a.url : ''
    if (!name || name.length > 160 || !mimeType || mimeType.length > 100) return { ok: false, error: 'Invalid attachment.' }
    if (!Number.isInteger(size) || size < 0 || size > 5 * 1024 * 1024) return { ok: false, error: 'Attachment is too large.' }
    if (!url || url.length > 200_000) return { ok: false, error: 'Invalid attachment.' }
    if (!inquiryAttachmentUrlAllowed(url, mimeType, name)) {
      return { ok: false, error: 'Attachments must be an https link or a supported file (image, PDF, text, CSV, or JSON).' }
    }
    out.push({ name, mimeType, size, url })
  }
  return { ok: true, attachments: out }
}


// Attachment links: https URLs, or inline data URLs of the file types the chat
// lets people attach (.txt, .md, .pdf, .png, .jpg, .jpeg, .webp, .json, .csv).
const INQUIRY_ATTACHMENT_DATA_TYPES = new Set([
  'text/plain',
  'text/markdown',
  'text/x-markdown',
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/json',
  'text/csv',
  'application/csv',
])
const INQUIRY_ATTACHMENT_EXTENSIONS = new Set(['txt', 'md', 'pdf', 'png', 'jpg', 'jpeg', 'webp', 'json', 'csv'])

function inquiryAttachmentUrlAllowed(url: string, mimeType: string, name: string): boolean {
  if (/^https:\/\//i.test(url)) {
    try {
      const parsed = new URL(url)
      return parsed.protocol === 'https:' && !parsed.username && !parsed.password
    } catch {
      return false
    }
  }
  const match = /^data:([^;,]*)((?:;[^;,=]+(?:=[^;,]*)?)*)(;base64)?,/i.exec(url)
  if (!match) return false
  const dataType = match[1].trim().toLowerCase()
  if (INQUIRY_ATTACHMENT_DATA_TYPES.has(dataType)) return true
  // Browsers sometimes leave the type empty or use application/octet-stream.
  if (dataType === '' || dataType === 'application/octet-stream') {
    const ext = name.toLowerCase().split('.').pop() || ''
    const declared = mimeType.toLowerCase().split(';')[0].trim()
    return INQUIRY_ATTACHMENT_EXTENSIONS.has(ext) && (declared === '' || declared === 'application/octet-stream' || INQUIRY_ATTACHMENT_DATA_TYPES.has(declared))
  }
  return false
}

// Messages saved before attachment links were restricted may still hold unsafe
// URLs (javascript:, http:, data:text/html, ...). Recheck every stored
// attachment with the same rules used when a message is sent, and drop any
// attachment that would not be accepted today.
function safeStoredInquiryAttachments(raw: unknown): InquiryAttachment[] {
  const parsed = parseJson<unknown>(raw, [])
  if (!Array.isArray(parsed)) return []
  const out: InquiryAttachment[] = []
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue
    const a = item as Record<string, unknown>
    const name = typeof a.name === 'string' ? a.name : ''
    const mimeType = typeof a.mimeType === 'string' ? a.mimeType : ''
    const size = typeof a.size === 'number' && Number.isFinite(a.size) ? a.size : 0
    const url = typeof a.url === 'string' ? a.url : ''
    if (!name || !url || url.length > 200_000) continue
    if (!inquiryAttachmentUrlAllowed(url, mimeType, name)) continue
    out.push({ name, mimeType, size, url })
  }
  return out
}

function inquiryTablesMissing(err: unknown): boolean {
  return err instanceof Error && /no such table:\s*(inquiries|inquiry_messages)/i.test(err.message)
}

const router = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname
    const method = request.method.toUpperCase()
    const piMode = env.PI_MODE === 'live' ? 'live' : 'mock'
    // Fail closed: never fall back to a built-in secret. Without SESSION_SECRET,
    // sessions are not trusted and sign-in / inquiry drafts are refused.
    const configuredSecret = typeof env.SESSION_SECRET === 'string' ? env.SESSION_SECRET.trim() : ''
    const secret: string | null = configuredSecret ? configuredSecret : null

    // Domain validation key: always text/plain, never the SPA HTML shell.
    if (path === '/validation-key.txt' && (method === 'GET' || method === 'HEAD')) {
      const key = (env.VALIDATION_KEY_TXT || env.VALADATIONKEYTXT || '').trim()
      return new Response(method === 'HEAD' ? null : key || 'validation-key.txt not configured', {
        status: key ? 200 : 404,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    }

    if (!path.startsWith('/api')) {
      const assetRes = await env.ASSETS.fetch(request)
      const headers = new Headers(assetRes.headers)
      headers.delete('x-frame-options')
      headers.set('x-content-type-options', 'nosniff')
      headers.set('referrer-policy', 'strict-origin-when-cross-origin')
      headers.set('permissions-policy', PERMISSIONS_POLICY_HEADER)
      headers.set('content-security-policy', CSP_HEADER)
      if (path === '/og-image.png') {
        const ct = (headers.get('content-type') || '').toLowerCase()
        if (assetRes.status === 200 && !ct.includes('text/html')) {
          headers.set('content-type', 'image/png')
          headers.set('cache-control', 'public, max-age=86400')
          return new Response(assetRes.body, { status: 200, headers })
        }
        return new Response(null, { status: 404, headers })
      }

      if (path === '/sitemap.xml' || path === '/manifest.json' || path === '/robots.txt') {
        const ct = (headers.get('content-type') || '').toLowerCase()
        if (assetRes.status === 200 && !ct.includes('text/html')) {
          const type = path === '/sitemap.xml'
            ? 'application/xml; charset=utf-8'
            : path === '/robots.txt'
              ? 'text/plain; charset=utf-8'
              : 'application/manifest+json; charset=utf-8'
          headers.set('content-type', type)
          headers.set('x-content-type-options', 'nosniff')
          headers.set('cache-control', 'public, max-age=3600')
          return new Response(assetRes.body, { status: 200, headers })
        }
        return new Response(null, { status: 404, headers })
      }
      if (path === '/favicon.ico') {
        const ct = (headers.get('content-type') || '').toLowerCase()
        if (assetRes.status === 200 && !ct.includes('text/html')) {
          headers.set('content-type', 'image/x-icon')
          headers.set('cache-control', 'public, max-age=86400')
          return new Response(assetRes.body, { status: 200, headers })
        }
        return new Response(null, { status: 404, headers })
      }
      const expectedCt = contentTypeForPath(path)
      if (expectedCt && !headers.get('content-type')) {
        headers.set('content-type', expectedCt)
      }
      const gigPageMatch = method === 'GET' ? path.match(/^\/gig\/([^/]+)$/) : null
      let gigMissing = false
      if (gigPageMatch && assetRes.status === 200) {
        try {
          const gRow = await env.DB.prepare('SELECT * FROM gigs WHERE id = ?').bind(gigPageMatch[1]).first()
          if (gRow) {
            const sRow = await env.DB.prepare('SELECT display_name FROM users WHERE id = ?').bind(String(gRow.seller_id)).first()
            const gig = mapGig(gRow)
            const basic = getPackageForTier(gig.packages as Record<string, any>, 'basic')
            const html = await assetRes.text()
            const injected = injectGigMetaTags(
              html,
              {
                id: gig.id,
                title: gig.title,
                description: gig.description,
                image: gig.image,
                pricePi: basic.price,
                sellerName: sRow ? String(sRow.display_name) : 'Pi Freelancer',
              },
              url.origin,
            )
            headers.set('content-type', 'text/html; charset=utf-8')
            return new Response(injected, { status: 200, headers })
          }
          gigMissing = true
        } catch {
          /* fall back to original asset response */
        }
      }
      const sellerPageMatch = method === 'GET' ? path.match(/^\/seller\/([^/]+)\/?$/) : null
      let sellerMissing = false
      if (sellerPageMatch && assetRes.status === 200) {
        let sellerId = sellerPageMatch[1]
        try {
          sellerId = decodeURIComponent(sellerId)
        } catch {
          /* use the raw id if the path is malformed */
        }
        try {
          const seller = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(sellerId).first()
          sellerMissing = !seller
        } catch {
          const html = applyNotFoundSeo(await assetRes.text())
          headers.set('content-type', 'text/html; charset=utf-8')
          headers.set('retry-after', '30')
          headers.set('x-robots-tag', 'noindex, nofollow')
          headers.set('cache-control', 'no-store')
          headers.delete('content-length')
          headers.delete('etag')
          return new Response(html, {
            status: 503,
            statusText: 'Service Unavailable',
            headers,
          })
        }
      }
      const responseCt = (headers.get('content-type') || '').toLowerCase()
      const isHtmlFallback = responseCt.includes('text/html')
      const finalStatus = isHtmlFallback && (!isValidAppRoute(path) || gigMissing || sellerMissing) ? 404 : assetRes.status
      if (isHtmlFallback && finalStatus === 404) {
        const html = applyNotFoundSeo(await assetRes.text())
        headers.set('content-type', 'text/html; charset=utf-8')
        headers.set('x-robots-tag', 'noindex, nofollow')
        return new Response(html, {
          status: 404,
          statusText: 'Not Found',
          headers,
        })
      }
      return new Response(assetRes.body, {
        status: finalStatus,
        statusText: finalStatus === 404 ? 'Not Found' : assetRes.statusText,
        headers,
      })
    }

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204 })
    }

    try {
      if (path === '/api/pegpay/price' && method === 'GET') {
        try {
          const refresh = url.searchParams.get('refresh') === '1'
          const price = await getPegPayPrice(env, refresh)
          return json(price, 200, { 'Cache-Control': 'no-store' })
        } catch {
          return json({
            piUsdRate: 0.0526,
            rateUsdPerPi: 0.0526,
            fetchedAt: new Date().toISOString(),
            cacheTtlMs: 900000,
            source: 'fallback',
            degraded: true,
            attribution: 'Powered by PegPay',
          }, 200, { 'Cache-Control': 'no-store' })
        }
      }

      if (path === '/api/pegpay/quote' && method === 'POST') {
        try {
          const refresh = url.searchParams.get('refresh') === '1'
          const body = await request.json().catch(() => ({}))
          const quote = await quotePegPayUsd(env, body || {}, refresh)
          if ('error' in quote) return json(quote, 400, { 'Cache-Control': 'no-store' })
          return json(quote, 200, { 'Cache-Control': 'no-store' })
        } catch {
          return json({
            piUsdRate: 0.0526,
            rateUsdPerPi: 0.0526,
            piAmount: null,
            fetchedAt: new Date().toISOString(),
            cacheTtlMs: 900000,
            source: 'fallback',
            degraded: true,
            attribution: 'Powered by PegPay',
          }, 200, { 'Cache-Control': 'no-store' })
        }
      }

      if (path === '/api/health' && method === 'GET') {
        return json({ ok: true, piMode, runtime: 'cloudflare-workers-d1', paidUpgradesAvailable: isPaidRailConfigured(env) })
      }

      // Resolve authenticated user from Authorization: Bearer <token> or signed bw_sid cookie
      let currentUser: ReturnType<typeof mapUser> | null = null
      const authHeader = request.headers.get('authorization') ?? ''
      const hasBearer = authHeader.startsWith('Bearer ')
      const bearerToken = hasBearer ? authHeader.slice(7).trim() : null
      const cookieToken = hasBearer ? null : getCookie(request, 'bw_sid')
      const rawToken = bearerToken || cookieToken
      let sessionAuth: VerifiedSession | null = null
      let sessionAuthSource: 'bearer' | 'cookie' | null = null
      if (rawToken && secret) {
        sessionAuth = await verifySessionToken(rawToken, sessionKeysFromEnv(env))
        if (sessionAuth) {
          const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(sessionAuth.userId).first()
          if (row) {
            currentUser = mapUser(row)
            sessionAuthSource = hasBearer ? 'bearer' : 'cookie'
          } else {
            sessionAuth = null
          }
        }
      }

      if (currentUser && sessionAuthSource === 'cookie' && !cookieMutationAllowed({
        method,
        path,
        origin: request.headers.get('origin'),
        requestedWith: request.headers.get('x-requested-with'),
        dev: env.PI_MODE !== 'live',
      })) {
        return json({ error: CSRF_FORBIDDEN_MESSAGE }, 403)
      }

      const body = method === 'POST' || method === 'PATCH' || method === 'PUT' ? await request.json().catch(() => ({})) as Record<string, unknown> : {}

      // ---------- Auth ----------
      if (path === '/api/auth/me' && method === 'GET') {
        if (!currentUser) return json({ user: null, piMode: 'live' })
        const rep = await loadReputationD1(env.DB)
        const honest = honestUserStats(rep, currentUser.id)
        const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
        if (sessionAuth?.reissueToken) {
          headers['X-Session-Token'] = sessionAuth.reissueToken
          headers['Set-Cookie'] = sessionCookie(sessionAuth.reissueToken)
        }
        return json({
          user: { ...currentUser, ...honest, level: honestSellerLevel(currentUser.level, honest) },
          piMode: 'live',
          ...(sessionAuth ? { sessionVersion: sessionAuth.sessionVersion } : {}),
          ...(sessionAuth?.reissueToken ? { sessionToken: sessionAuth.reissueToken } : {}),
        }, 200, headers)
      }

      if ((path === '/api/auth/pi' || path === '/api/auth/login') && method === 'POST') {
        if (!secret) {
          return json({ error: 'Sign-in is unavailable right now. Please try again later.', code: 'SESSION_UNAVAILABLE' }, 503)
        }
        // Extract ONLY accessToken; explicitly ignore any client-supplied uid, username, user, query params, or headers.
        const payload = (body.payload as Record<string, unknown> | undefined) ?? body
        const accessToken =
          typeof body.accessToken === 'string'
            ? body.accessToken.trim()
            : typeof payload?.accessToken === 'string'
              ? payload.accessToken.trim()
              : ''
        if (!accessToken) {
          return json({ error: 'Pi sign-in requires a valid Pi accessToken.' }, 401)
        }

        const meUrl = env.PI_PLATFORM_ME_URL || DEFAULT_PI_PLATFORM_ME_URL
        let meRes: Response
        try {
          meRes = await fetch(meUrl, {
            method: 'GET',
            headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
          })
        } catch {
          return json({ error: 'Pi authentication service is unreachable.' }, 401)
        }

        if (meRes.status !== 200) {
          console.warn('[pi auth] upstream authentication failed', { status: meRes.status })
          return json({ error: 'Pi authentication failed.' }, 401)
        }

        const meData = (await meRes.json().catch(() => null)) as {
          uid?: unknown
          username?: unknown
        } | null

        const piUid = typeof meData?.uid === 'string' ? meData.uid.trim() : ''
        const piUsername = typeof meData?.username === 'string' ? meData.username.trim() : ''
        if (!piUid || !piUsername) {
          return json({ error: 'Pi authentication returned an invalid user identity.' }, 401)
        }

        let row = await env.DB.prepare('SELECT * FROM users WHERE pi_uid = ?').bind(piUid).first()
        if (!row) {
          const newId = uid('usr_')
          const now = new Date().toISOString()
          const avatar = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(piUsername)}`
          await env.DB.prepare(
            'INSERT INTO users (id, pi_uid, username, display_name, avatar, bio, country, is_client, is_freelancer, freelancer_status, skills, portfolio, response_time, level, seller_rating, seller_review_count, client_rating, client_review_count, completed_orders, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, ?)'
          ).bind(newId, piUid, piUsername, piUsername, avatar, '', '', 'none', '[]', '[]', '1 hour', 'New', now).run()
          row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(newId).first()
        } else if (String(row.username) !== piUsername) {
          await env.DB.prepare('UPDATE users SET username = ? WHERE id = ?').bind(piUsername, String(row.id)).run()
          row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(String(row.id)).first()
        }

        const user = mapUser(row!)
        const sessionToken = await issueSessionToken(user.id, sessionKeysFromEnv(env))
        const issued = await verifySessionToken(sessionToken, sessionKeysFromEnv(env))
        return json({ user, sessionToken, piMode: 'live', ...(issued ? { sessionVersion: issued.sessionVersion } : {}) }, 200, {
          'Set-Cookie': sessionCookie(sessionToken),
        })
      }

      if (path === '/api/auth/logout' && method === 'POST') {
        return json({ ok: true }, 200, {
          'Set-Cookie': 'bw_sid=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0',
        })
      }

      // ---------- Categories ----------
      if (path === '/api/categories' && method === 'GET') {
        const rows = (await env.DB.prepare('SELECT category, COUNT(*) as cnt FROM gigs WHERE active = 1 GROUP BY category').all()).results
        const counts = new Map(rows.map((r) => [String(r.category), Number(r.cnt)]))
        return json(CATEGORIES.map((c) => ({ ...c, gigCount: counts.get(c.slug) ?? 0 })))
      }

      // ---------- Gigs ----------
      if (path === '/api/gigs' && method === 'GET') {
        const q = (url.searchParams.get('q') ?? '').trim().toLowerCase()
        const category = (url.searchParams.get('category') ?? '').trim()
        const minBudget = url.searchParams.get('minBudget') ? Number(url.searchParams.get('minBudget')) : undefined
        const maxBudget = url.searchParams.get('maxBudget') ? Number(url.searchParams.get('maxBudget')) : undefined
        const sort = url.searchParams.get('sort') ?? undefined
        if (sort && !['newest', 'budget_asc', 'budget_desc', 'rating', 'on_time'].includes(sort)) {
          return json({ error: 'Invalid sort parameter.' }, 400)
        }

        const pagination = parsePagination(url.searchParams)
        const rep = await loadReputationD1(env.DB)
        const gigRows = (await env.DB.prepare('SELECT * FROM gigs WHERE active = 1 ORDER BY created_at DESC').all()).results
        const originalRows = new Map(gigRows.map((g) => [String(g.id), g]))
        let list = gigRows.map((g) => mapGig(g, undefined, undefined, rep))
        if (category && category !== 'all') list = list.filter((g) => g.category === category)
        if (q) {
          list = list.filter(
            (g) =>
              g.title.toLowerCase().includes(q) ||
              g.description.toLowerCase().includes(q) ||
              g.tags.some((t) => t.toLowerCase().includes(q)),
          )
        }
        if (minBudget !== undefined && !Number.isNaN(minBudget)) {
          list = list.filter((g) => (g.packages?.basic?.price ?? 0) >= minBudget)
        }
        if (maxBudget !== undefined && !Number.isNaN(maxBudget)) {
          list = list.filter((g) => (g.packages?.basic?.price ?? 0) <= maxBudget)
        }
        // Use the same tie order as Express before applying stable sorts.
        list.sort((a, b) => (+new Date(b.createdAt) - +new Date(a.createdAt)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        let sortingScores: Map<string, OnTimeStats> | undefined

        if (!sort) list.sort((a, b) => Number(b.featured) - Number(a.featured) || +new Date(b.createdAt) - +new Date(a.createdAt))
        else if (sort === 'budget_asc') list.sort((a, b) => (a.packages?.basic?.price ?? 0) - (b.packages?.basic?.price ?? 0))
        else if (sort === 'budget_desc') list.sort((a, b) => (b.packages?.basic?.price ?? 0) - (a.packages?.basic?.price ?? 0))
        else if (sort === 'rating') list.sort((a, b) => b.rating - a.rating)
        else if (sort === 'newest') list.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
        else if (sort === 'on_time') {
          // The filtered set must be ranked before selecting a page.
          sortingScores = await loadSellerOnTimeD1(env.DB, list.map((g) => g.sellerId))
          const scores = sortingScores
          list.sort((a, b) => compareOnTimeScores(scores.get(a.sellerId)?.onTimeDeliveryScore, scores.get(b.sellerId)?.onTimeDeliveryScore))
        }

        const boostByGig = await loadActiveBoostsD1(env.DB)
        applySponsoredPlacement(
          list,
          sort,
          (g) => boostByGig.get(g.id)?.placement,
          (g) => sortingScores?.get(g.sellerId)?.onTimeDeliveryScore,
        )

        // Pagination is optional; requests without it still receive the full array.
        if (pagination) {
          list = list.slice(pagination.offset, pagination.offset + pagination.limit)
        }

        const sellerIds = [...new Set(list.map((g) => g.sellerId))]
        const userRows = await selectByIds(env.DB, sellerIds, 'SELECT ' + PUBLIC_SELLER_COLUMNS + ' FROM users', 'id')
        const userMap = new Map(userRows.map((u) => [String(u.id), mapUser(u)]))
        const sellerOnTime = sortingScores ?? await loadSellerOnTimeD1(env.DB, sellerIds)

        return json(list.map((g) => {
          const boost = boostByGig.get(g.id)
          return {
            ...mapGig(originalRows.get(g.id)!, userMap.get(g.sellerId), sellerOnTime.get(g.sellerId), rep),
            isSponsored: Boolean(boost),
            sponsoredPlacement: boost?.placement ?? null,
          }
        }))
      }

      const gigMatch = path.match(/^\/api\/gigs\/([^/]+)$/)
      if (gigMatch && method === 'GET') {
        const rep = await loadReputationD1(env.DB)
        const gRow = await env.DB.prepare('SELECT * FROM gigs WHERE id = ?').bind(gigMatch[1]).first()
        if (!gRow) return json({ error: 'Gig not found.' }, 404)
        const sRow = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(String(gRow.seller_id)).first()
        const revRows = (await env.DB.prepare('SELECT r.*, u.display_name, u.avatar FROM reviews r LEFT JOIN users u ON r.author_id = u.id WHERE r.gig_id = ? ORDER BY r.created_at DESC').bind(gigMatch[1]).all()).results
        const reviews = revRows.map((r) => ({
          id: String(r.id),
          rating: Number(r.rating),
          comment: String(r.comment ?? ''),
          createdAt: String(r.created_at),
          authorName: String(r.display_name ?? 'Pioneer'),
          authorAvatar: String(r.avatar ?? ''),
        }))
        const onTime = sRow ? await getSellerOnTime(env.DB, String(sRow.id), 0) : undefined
        return json({ ...mapGig(gRow, sRow ? mapUser(sRow) : undefined, onTime, rep), reviews })
      }

      // ---------- Users ----------
      const userMatch = path.match(/^\/api\/(?:users|sellers)\/([^/]+)$/)
      if (userMatch && method === 'GET') {
        try {
          const uRow = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userMatch[1]).first()
          if (!uRow) return json({ error: 'User not found.' }, 404)
          const rep = await loadReputationD1(env.DB)
          const u = mapUser(uRow)
          const gRows = (await env.DB.prepare('SELECT * FROM gigs WHERE seller_id = ? AND active = 1').bind(u.id).all()).results
          const rRows = (await env.DB.prepare('SELECT r.*, a.display_name, a.avatar FROM reviews r LEFT JOIN users a ON r.author_id = a.id WHERE r.target_id = ? ORDER BY r.created_at DESC').bind(u.id).all()).results
          const onTime = await getSellerOnTime(env.DB, u.id, 0)
          return json({
            user: publicUser(u, onTime, rep),
            gigs: gRows.map((g) => mapGig(g, u, onTime, rep)),
            reviews: rRows.map((r) => ({
              id: String(r.id),
              rating: Number(r.rating),
              comment: String(r.comment ?? ''),
              role: String(r.role),
              createdAt: String(r.created_at),
              authorName: String(r.display_name ?? 'Pioneer'),
              authorAvatar: String(r.avatar ?? ''),
            })),
          })
        } catch (err) {
          console.error('[seller profile error]', err)
          return json({ error: SERVICE_UNAVAILABLE }, 503, { 'Retry-After': '30', 'Cache-Control': 'no-store' })
        }
      }


      // Live Pi/USD rate service (Feature 3)
      if (path === '/api/rates/pi-usd' && method === 'GET') {
        const quote = await getPiUsdRate({ fallbackRate: env.PI_USD_RATE })
        return json(quote)
      }

      // Boost impression / click counters (Feature 4)
      const boostMetricMatch = path.match(/^\/api\/boosts\/gigs\/([^/]+)\/(impression|click)$/)
      if (boostMetricMatch && method === 'POST') {
        const [, boostId, metric] = boostMetricMatch
        const col = metric === 'impression' ? 'impressions' : 'clicks'
        const boost = await env.DB.prepare('SELECT status, expires_at, seller_id FROM gig_boosts WHERE id = ?').bind(boostId).first()
        const rawExpiry = boost ? String(boost.expires_at) : ''
        // SQLite timestamps without a timezone suffix are UTC.
        const expiry = /^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}/.test(rawExpiry)
          ? rawExpiry.replace(' ', 'T') + 'Z'
          : rawExpiry
        if (!boost || boost.status !== 'active' || !(new Date(expiry).getTime() > Date.now())) {
          return json({ error: 'Not found.' }, 404)
        }
        if (!currentUser || currentUser.id !== String(boost.seller_id)) {
          const type = metric === 'impression' ? 'impression' : 'click'
          const key = await boostDedupeKey(request.headers.get('cf-connecting-ip') || 'unknown', boostId, type, env.SESSION_SECRET)
          const result = await countOnceInWorker(url.origin, key, async () => {
            const updated = await env.DB.prepare(
              `UPDATE gig_boosts SET ${col} = ${col} + 1 WHERE id = ? AND status = 'active' AND expires_at = ? RETURNING 1 AS updated`,
            ).bind(boostId, String(boost.expires_at)).first()
            return Boolean(updated)
          })
          if (result === 'missing') return json({ error: 'Not found.' }, 404)
        }
        return json({ ok: true })
      }

      // Public Job Briefs listing & detail (Feature 4)
      if (path === '/api/briefs' && method === 'GET') {
        const rows = (await env.DB.prepare('SELECT * FROM job_briefs ORDER BY created_at DESC').all()).results
        return json({ briefs: rows })
      }
      const briefDetailMatch = path.match(/^\/api\/briefs\/([^/]+)$/)
      if (briefDetailMatch && method === 'GET') {
        const brief = await env.DB.prepare('SELECT * FROM job_briefs WHERE id = ?').bind(briefDetailMatch[1]).first()
        if (!brief) return json({ error: 'Job brief not found.' }, 404)
        const proposals = (await env.DB.prepare('SELECT * FROM brief_proposals WHERE brief_id = ? ORDER BY featured DESC, boosted_at DESC, created_at DESC').bind(briefDetailMatch[1]).all()).results
        return json({ brief, proposals })
      }

      // ---------- Authenticated routes below ----------

      if (path === '/api/billing/status' && method === 'GET') {
        return json({
          paidUpgradesAvailable: isPaidRailConfigured(env),
          mode: env.PI_API_KEY?.trim() ? 'live' : env.ALLOW_SIMULATED_PAYMENTS === 'true' ? 'simulated' : 'unconfigured',
        })
      }

      // ---------- Portable Support & Feedback Hub (Public + Private + Fail-Closed Admin) ----------
      const mapSupport = (r: Record<string, unknown>) => ({
        id: String(r.id),
        kind: String(r.kind),
        visibility: String(r.visibility ?? 'public'),
        title: String(r.title),
        description: String(r.description),
        category: String(r.category ?? 'general'),
        status: String(r.status ?? 'open'),
        authorId: r.author_id ? String(r.author_id) : null,
        authorUsername: String(r.author_username ?? 'Anonymous Pioneer'),
        contactEmail: r.contact_email ? String(r.contact_email) : null,
        upvoteCount: Number(r.upvote_count ?? 0),
        adminNote: r.admin_note ? String(r.admin_note) : null,
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      })

      if (path === '/api/support/items' && method === 'GET') {
        const rows = currentUser
          ? (await env.DB.prepare("SELECT * FROM support_items WHERE visibility = 'public' OR author_id = ? ORDER BY upvote_count DESC, created_at DESC").bind(currentUser.id).all()).results
          : (await env.DB.prepare("SELECT * FROM support_items WHERE visibility = 'public' ORDER BY upvote_count DESC, created_at DESC").all()).results
        return json({ items: rows.map(mapSupport) })
      }

      if (path === '/api/support/items' && method === 'POST') {
        const kind = String(body.kind ?? '')
        if (!['bug', 'feature', 'ticket'].includes(kind)) return json({ error: 'Invalid kind.' }, 400)
        const title = String(body.title ?? '').trim()
        const description = String(body.description ?? '').trim()
        if (title.length < 4 || description.length < 8) return json({ error: 'Title and description are required.' }, 400)
        const visibility = kind === 'ticket' ? 'private' : (body.visibility === 'private' ? 'private' : 'public')
        if (visibility === 'private' && !currentUser) {
          return json({ error: 'Sign in with Pi to submit a private support ticket.' }, 401)
        }
        const id = uid('sup_')
        const now = new Date().toISOString()
        const category = String(body.category ?? 'general').slice(0, 60)
        const contactEmail = body.contactEmail ? String(body.contactEmail).trim().slice(0, 160) : null
        const authorUsername = currentUser ? '@' + currentUser.username : 'Anonymous Pioneer'
        await env.DB.prepare(
          'INSERT INTO support_items (id, kind, visibility, title, description, category, status, author_id, author_username, contact_email, upvote_count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)'
        ).bind(id, kind, visibility, title.slice(0, 160), description.slice(0, 3000), category, 'open', currentUser?.id ?? null, authorUsername, contactEmail, now, now).run()
        const created = await env.DB.prepare('SELECT * FROM support_items WHERE id = ?').bind(id).first()
        return json({ item: mapSupport(created!) }, 201)
      }

      const supUpvoteMatch = path.match(/^\/api\/support\/items\/([^/]+)\/upvote$/)
      if (supUpvoteMatch && method === 'POST') {
        const itemId = supUpvoteMatch[1]
        const row = await env.DB.prepare('SELECT * FROM support_items WHERE id = ?').bind(itemId).first()
        if (!row) return json({ error: 'Support item not found.' }, 404)
        if (String(row.visibility) === 'private' && (!currentUser || String(row.author_id) !== currentUser.id)) {
          return json({ error: 'Cannot upvote another user’s private ticket.' }, 403)
        }
        const voterKey = currentUser ? 'u:' + currentUser.id : 'anon:' + (request.headers.get('x-voter-id') || request.headers.get('cf-connecting-ip') || 'guest')
        const existing = await env.DB.prepare('SELECT id FROM support_upvotes WHERE item_id = ? AND voter_key = ?').bind(itemId, voterKey).first()
        if (existing) return json({ item: mapSupport(row), alreadyVoted: true })
        const now = new Date().toISOString()
        await env.DB.prepare('INSERT INTO support_upvotes (id, item_id, voter_key, created_at) VALUES (?, ?, ?, ?)').bind(uid('upv_'), itemId, voterKey, now).run()
        await env.DB.prepare('UPDATE support_items SET upvote_count = upvote_count + 1, updated_at = ? WHERE id = ?').bind(now, itemId).run()
        const updated = await env.DB.prepare('SELECT * FROM support_items WHERE id = ?').bind(itemId).first()
        return json({ item: mapSupport(updated!), alreadyVoted: false })
      }

      const supItemMatch = path.match(/^\/api\/support\/items\/([^/]+)$/)
      if (supItemMatch && method === 'GET') {
        const row = await env.DB.prepare('SELECT * FROM support_items WHERE id = ?').bind(supItemMatch[1]).first()
        if (!row) return json({ error: 'Support item not found.' }, 404)
        if (String(row.visibility) === 'private') {
          const adminCheck = checkSupportAdminToken(env.SUPPORT_ADMIN_TOKEN, request.headers.get('x-support-admin-token') ?? undefined, authHeader)
          if (adminCheck !== 'valid') {
            if (!currentUser) return json({ error: 'Sign in with Pi to view your private support ticket.' }, 401)
            if (String(row.author_id) !== currentUser.id) return json({ error: 'You do not have permission to view this private ticket.' }, 403)
          }
        }
        return json({ item: mapSupport(row) })
      }

      if (path === '/api/support/admin/items' && method === 'GET') {
        const adminCheck = checkSupportAdminToken(env.SUPPORT_ADMIN_TOKEN, request.headers.get('x-support-admin-token') ?? undefined, authHeader)
        if (adminCheck === 'unconfigured') return json({ error: 'Support admin triage is not configured.' }, 503)
        if (adminCheck === 'invalid') return json({ error: 'Invalid support admin token.' }, 403)
        const rows = (await env.DB.prepare('SELECT * FROM support_items ORDER BY created_at DESC').all()).results
        return json({ items: rows.map(mapSupport) })
      }

      const supAdminMatch = path.match(/^\/api\/support\/admin\/items\/([^/]+)$/)
      if (supAdminMatch && method === 'PATCH') {
        const adminCheck = checkSupportAdminToken(env.SUPPORT_ADMIN_TOKEN, request.headers.get('x-support-admin-token') ?? undefined, authHeader)
        if (adminCheck === 'unconfigured') return json({ error: 'Support admin triage is not configured.' }, 503)
        if (adminCheck === 'invalid') return json({ error: 'Invalid support admin token.' }, 403)
        const existing = await env.DB.prepare('SELECT * FROM support_items WHERE id = ?').bind(supAdminMatch[1]).first()
        if (!existing) return json({ error: 'Support item not found.' }, 404)
        const status = body.status && ['open', 'triaged', 'in_progress', 'resolved', 'closed'].includes(String(body.status)) ? String(body.status) : String(existing.status)
        const adminNote = body.adminNote !== undefined ? (body.adminNote === null ? null : String(body.adminNote).slice(0, 1500)) : (existing.admin_note ? String(existing.admin_note) : null)
        const now = new Date().toISOString()
        await env.DB.prepare('UPDATE support_items SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?').bind(status, adminNote, now, supAdminMatch[1]).run()
        const updated = await env.DB.prepare('SELECT * FROM support_items WHERE id = ?').bind(supAdminMatch[1]).first()
        return json({ item: mapSupport(updated!) })
      }

      // ---------- Fail-Closed Feature Flags (FEATURE_FLAGS_SPEC.md v1.0.0) ----------
      if (path === '/api/features' && method === 'GET') {
        const updatedAt = new Date().toISOString()
        try {
          const rows = (await env.DB.prepare('SELECT * FROM feature_flags ORDER BY compliance_tier ASC, key ASC').all()).results
          const flags: Record<string, boolean> = {}
          for (const raw of rows) {
            const f = mapD1FeatureFlag(raw)
            flags[f.key] = isFlagRowRuntimeEnabled(f, env)
          }
          return json({ flags, degraded: false, updatedAt }, 200, { 'Cache-Control': 'no-store' })
        } catch {
          return json({ flags: {}, degraded: true, updatedAt }, 200, { 'Cache-Control': 'no-store' })
        }
      }

      if (path === '/api/admin/features' && method === 'GET') {
        const authStatus = checkFeatureAdminToken(env, request.headers.get('x-admin-token') ?? undefined, authHeader)
        if (authStatus === 'unconfigured') return json({ error: 'ADMIN_UNAVAILABLE' }, 503, { 'Cache-Control': 'no-store' })
        if (authStatus === 'unauthorized') return json({ error: 'UNAUTHORIZED' }, 401, { 'Cache-Control': 'no-store' })
        try {
          const flagRows = (await env.DB.prepare('SELECT * FROM feature_flags ORDER BY compliance_tier ASC, key ASC').all()).results
          const auditRows = (await env.DB.prepare('SELECT * FROM feature_flag_audit ORDER BY id DESC LIMIT 25').all()).results
          return json({
            flags: flagRows.map(mapD1FeatureFlag),
            audit: auditRows.map(mapD1FeatureFlagAudit),
            tier1_paused: env.ALLOW_TIER1_FLAGS !== 'true',
            updatedAt: new Date().toISOString(),
          }, 200, { 'Cache-Control': 'no-store' })
        } catch {
          return json({ error: 'FLAGS_UNAVAILABLE', message: 'Feature flag tables are not available yet.' }, 503, { 'Cache-Control': 'no-store' })
        }
      }

      const adminFlagMatch = path.match(/^\/api\/admin\/features\/([^/]+)$/)
      if (adminFlagMatch && method === 'PATCH') {
        const authStatus = checkFeatureAdminToken(env, request.headers.get('x-admin-token') ?? undefined, authHeader)
        if (authStatus === 'unconfigured') return json({ error: 'ADMIN_UNAVAILABLE' }, 503, { 'Cache-Control': 'no-store' })
        if (authStatus === 'unauthorized') return json({ error: 'UNAUTHORIZED' }, 401, { 'Cache-Control': 'no-store' })
        let key: string
        try {
          key = decodeURIComponent(adminFlagMatch[1])
        } catch {
          return json({ error: 'INVALID_FLAG_KEY', message: 'Flag key is not valid URL encoding.' }, 400, { 'Cache-Control': 'no-store' })
        }
        if (!isValidFlagKey(key) || typeof body.enabled !== 'boolean') {
          return json({ error: 'INVALID_REQUEST', message: 'Valid flag key and boolean enabled are required.' }, 400, { 'Cache-Control': 'no-store' })
        }
        const nextEnabled = body.enabled as boolean
        const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 240) : ''
        let rawExisting: Record<string, unknown> | null
        try {
          rawExisting = await env.DB.prepare('SELECT * FROM feature_flags WHERE key = ?').bind(key).first()
        } catch {
          return json({ error: 'FLAGS_UNAVAILABLE', message: 'Feature flag tables are not available yet.' }, 503, { 'Cache-Control': 'no-store' })
        }
        if (!rawExisting) {
          return json({ error: 'FLAG_NOT_FOUND', flag: key }, 404, { 'Cache-Control': 'no-store' })
        }
        const existing = mapD1FeatureFlag(rawExisting)
        const lock = checkTier2PatchLock(existing, nextEnabled, env)
        if (lock.locked) {
          return json(lock.body, lock.status, { 'Cache-Control': 'no-store' })
        }
        if (existing.complianceTier === 1 && nextEnabled && env.ALLOW_TIER1_FLAGS !== 'true') {
          return json({
            error: 'MONETIZATION_PAUSED',
            message: 'Tier 1 monetization flags stay paused until ALLOW_TIER1_FLAGS is enabled.',
            flag: key,
          }, 403, { 'Cache-Control': 'no-store' })
        }
        const now = new Date().toISOString()
        const actor = currentUser?.username ? `@${currentUser.username}` : 'admin_token'
        let updatedRaw: Record<string, unknown> | null
        let latestAuditRaw: Record<string, unknown> | null
        try {
          await env.DB.batch([
            env.DB.prepare('UPDATE feature_flags SET enabled = ?, updated_by = ?, updated_at = ? WHERE key = ?')
              .bind(nextEnabled ? 1 : 0, actor, now, key),
            env.DB.prepare('INSERT INTO feature_flag_audit (flag_key, previous_enabled, new_enabled, actor, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)')
              .bind(key, existing.enabled ? 1 : 0, nextEnabled ? 1 : 0, actor, reason, now),
          ])
          updatedRaw = await env.DB.prepare('SELECT * FROM feature_flags WHERE key = ?').bind(key).first()
          latestAuditRaw = await env.DB.prepare('SELECT * FROM feature_flag_audit WHERE flag_key = ? ORDER BY id DESC LIMIT 1').bind(key).first()
        } catch {
          return json({ error: 'FLAGS_UNAVAILABLE', message: 'Feature flag tables are not available yet.' }, 503, { 'Cache-Control': 'no-store' })
        }
        return json({
          flag: updatedRaw ? mapD1FeatureFlag(updatedRaw) : { ...existing, enabled: nextEnabled, updatedBy: actor, updatedAt: now },
          audit: latestAuditRaw ? mapD1FeatureFlagAudit(latestAuditRaw) : { id: 0, flagKey: key, previousEnabled: existing.enabled, newEnabled: nextEnabled, actor, reason, createdAt: now },
        }, 200, { 'Cache-Control': 'no-store' })
      }

      if (path === '/api/proposal-templates' && method === 'GET') {
        const readRow = async (k: string) => {
          const r = await env.DB.prepare('SELECT * FROM feature_flags WHERE key = ?').bind(k).first()
          return r ? mapD1FeatureFlag(r) : null
        }
        const blocked = await requireFeature(readRow, env, 'proposal_templates')
        if (blocked) return json(blocked.body, blocked.status, { 'Cache-Control': 'no-store' })
        return json({ templates: STARTER_PROPOSAL_TEMPLATES }, 200, { 'Cache-Control': 'no-store' })
      }

      if (!currentUser) {
        return json({ error: 'Sign in with Pi to continue.' }, 401)
      }

      // My gigs (seller dashboard)
      if (path === '/api/me/gigs' && method === 'GET') {
        const rep = await loadReputationD1(env.DB)
        const rows = (await env.DB.prepare('SELECT * FROM gigs WHERE seller_id = ? ORDER BY created_at DESC').bind(currentUser.id).all()).results
        return json(rows.map((g) => mapGig(g, currentUser, undefined, rep)))
      }

      // Profile patch / PUT /api/me/profile
      if ((path === '/api/me' && method === 'PATCH') || (path === '/api/me/profile' && method === 'PUT')) {
        const displayName = body.displayName ? String(body.displayName) : currentUser.displayName
        const bio = body.bio !== undefined ? String(body.bio) : currentUser.bio
        const country = body.country !== undefined ? String(body.country) : currentUser.country
        const avatar = body.avatar ? String(body.avatar) : currentUser.avatar
        const shopName = body.shopName !== undefined ? (body.shopName ? String(body.shopName) : null) : currentUser.shopName
        const skills = Array.isArray(body.skills) ? body.skills : currentUser.skills
        const verifiedSkills = Array.isArray(body.verifiedSkills) ? body.verifiedSkills : currentUser.verifiedSkills
        const portfolio = Array.isArray(body.portfolio) ? body.portfolio : currentUser.portfolio
        await env.DB.prepare('UPDATE users SET display_name = ?, bio = ?, country = ?, avatar = ?, shop_name = ?, skills = ?, verified_skills = ?, portfolio = ? WHERE id = ?')
          .bind(displayName, bio, country, avatar, shopName, JSON.stringify(skills), JSON.stringify(verifiedSkills), JSON.stringify(portfolio), currentUser.id).run()
        const updated = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(currentUser.id).first()
        return json({ user: mapUser(updated!) })
      }

      // Freelancer apply & vet
      if (path === '/api/freelancer/apply' && method === 'POST') {
        const shopName = String(body.shopName ?? '').trim()
        const bio = String(body.bio ?? '').trim()
        const skills = Array.isArray(body.skills) ? body.skills : []
        const portfolio = Array.isArray(body.portfolio) ? body.portfolio : []
        if (shopName.length < 2 || bio.length < 20 || skills.length < 1) {
          return json({ error: 'Validation failed.' }, 400)
        }
        await env.DB.prepare('INSERT INTO freelancer_applications (id, user_id, shop_name, bio, skills, portfolio, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(uid('app_'), currentUser.id, shopName, bio, JSON.stringify(skills), JSON.stringify(portfolio), 'pending', new Date().toISOString()).run()
        await env.DB.prepare('UPDATE users SET shop_name = ?, bio = ?, skills = ?, portfolio = ?, freelancer_status = ? WHERE id = ?')
          .bind(shopName, bio, JSON.stringify(skills), JSON.stringify(portfolio), 'pending', currentUser.id).run()
        const updated = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(currentUser.id).first()
        return json({ user: mapUser(updated!) }, 201)
      }

      if (path === '/api/freelancer/vet' && method === 'POST') {
        if (currentUser.freelancerStatus !== 'pending') {
          return json({ error: 'No pending freelancer application.' }, 400)
        }
        await env.DB.prepare('UPDATE users SET is_freelancer = 1, freelancer_status = ? WHERE id = ?').bind('approved', currentUser.id).run()
        await env.DB.prepare('UPDATE freelancer_applications SET status = ? WHERE user_id = ?').bind('approved', currentUser.id).run()
        const updated = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(currentUser.id).first()
        return json({ user: mapUser(updated!) })
      }

      // Create gig
      if (path === '/api/gigs' && method === 'POST') {
        if (!currentUser.isFreelancer || currentUser.freelancerStatus !== 'approved') {
          return json({ error: 'Complete freelancer onboarding and vetting before selling services.' }, 403)
        }
        const id = uid('gig_')
        const now = new Date().toISOString()
        await env.DB.prepare(
          'INSERT INTO gigs (id, seller_id, title, description, category, image, tags, packages, delivery_days, active, featured, rating, review_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0, 0, ?)'
        ).bind(
          id,
          currentUser.id,
          String(body.title ?? ''),
          String(body.description ?? ''),
          String(body.category ?? 'development'),
          String(body.image ?? 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=600&q=80'),
          JSON.stringify(Array.isArray(body.tags) ? body.tags : []),
          JSON.stringify(normalizeGigPackages((body.packages ?? {}) as Record<string, any>)),
          Number(body.deliveryDays ?? 3),
          now,
        ).run()
        const created = await env.DB.prepare('SELECT * FROM gigs WHERE id = ?').bind(id).first()
        const rep = await loadReputationD1(env.DB)
        return json({ gig: mapGig(created!, currentUser, undefined, rep) }, 201)
      }

      // Saved gigs
      if (path === '/api/me/saved' && method === 'GET') {
        const rep = await loadReputationD1(env.DB)
        const rows = (await env.DB.prepare('SELECT g.* FROM saved_gigs s JOIN gigs g ON s.gig_id = g.id WHERE s.user_id = ? ORDER BY s.saved_at DESC').bind(currentUser.id).all()).results
        const userRows = (await env.DB.prepare('SELECT * FROM users').all()).results
        const userMap = new Map(userRows.map((u) => [String(u.id), mapUser(u)]))
        return json(rows.map((g) => mapGig(g, userMap.get(String(g.seller_id)), undefined, rep)))
      }
      if (path === '/api/me/saved/ids' && method === 'GET') {
        const rows = (await env.DB.prepare('SELECT gig_id FROM saved_gigs WHERE user_id = ?').bind(currentUser.id).all()).results
        return json(rows.map((r) => String(r.gig_id)))
      }
      const savedMatch = path.match(/^\/api\/me\/saved\/([^/]+)$/)
      if (savedMatch && method === 'POST') {
        const gRow = await env.DB.prepare('SELECT id FROM gigs WHERE id = ?').bind(savedMatch[1]).first()
        if (!gRow) return json({ error: 'Gig not found.' }, 404)
        await env.DB.prepare('INSERT OR IGNORE INTO saved_gigs (id, user_id, gig_id, saved_at) VALUES (?, ?, ?, ?)')
          .bind(uid('sav_'), currentUser.id, savedMatch[1], new Date().toISOString()).run()
        return json({ saved: true, gigId: savedMatch[1] }, 201)
      }
      if (savedMatch && method === 'DELETE') {
        await env.DB.prepare('DELETE FROM saved_gigs WHERE user_id = ? AND gig_id = ?').bind(currentUser.id, savedMatch[1]).run()
        return json({ saved: false, gigId: savedMatch[1] })
      }

      // ---------- Orders & Buyer Protection ----------
      if (path === '/api/orders' && method === 'GET') {
        const [bRows, sRows] = await Promise.all([
          env.DB.prepare('SELECT * FROM orders WHERE buyer_id = ? ORDER BY created_at DESC').bind(currentUser.id).all(),
          env.DB.prepare('SELECT * FROM orders WHERE seller_id = ? ORDER BY created_at DESC').bind(currentUser.id).all(),
        ])
        const [asBuyer, asSeller] = await Promise.all([
          Promise.all(bRows.results.map((r) => enrichOrder(env.DB, r))),
          Promise.all(sRows.results.map((r) => enrichOrder(env.DB, r))),
        ])
        return json({ asBuyer, asSeller })
      }

      if (path === '/api/orders' && method === 'POST') {
        const gigId = String(body.gigId ?? '')
        const packageTier = String(body.packageTier ?? 'basic')
        const requirements = String(body.requirements ?? '').slice(0, 2000)
        if (!gigId || !['basic', 'standard', 'premium'].includes(packageTier)) {
          return json({ error: 'Validation failed.' }, 400)
        }
        const gRow = await env.DB.prepare('SELECT * FROM gigs WHERE id = ?').bind(gigId).first()
        if (!gRow) return json({ error: 'Gig not found.' }, 404)
        const gig = mapGig(gRow)
        if (gig.sellerId === currentUser.id) return json({ error: 'You cannot order your own gig.' }, 400)
        const pkg = gig.packages[packageTier]
        if (!pkg) return json({ error: 'Invalid package tier.' }, 400)

        const orderId = uid('ord_')
        const now = new Date().toISOString()
        await env.DB.prepare(
          'INSERT INTO orders (id, gig_id, buyer_id, seller_id, package_tier, title, amount_pi, delivery_days, requirements, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).bind(orderId, gig.id, currentUser.id, gig.sellerId, packageTier, gig.title, pkg.price, pkg.deliveryDays, requirements, 'created', now).run()
        await env.DB.prepare(
          'INSERT INTO escrow (id, order_id, provider, amount_pi, status) VALUES (?, ?, ?, ?, ?)'
        ).bind(uid('esc_'), orderId, piMode, pkg.price, 'awaiting_funding').run()
        const oRow = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first()
        return json({ order: await enrichOrder(env.DB, oRow!), piMode }, 201)
      }

      const orderDetailMatch = path.match(/^\/api\/orders\/([^/]+)$/)
      if (orderDetailMatch && method === 'GET') {
        const oRow = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderDetailMatch[1]).first()
        if (!oRow) return json({ error: 'Order not found.' }, 404)
        if (String(oRow.buyer_id) !== currentUser.id && String(oRow.seller_id) !== currentUser.id) {
          return json({ error: 'You do not have access to this order.' }, 403)
        }
        return json({ order: await enrichOrder(env.DB, oRow) })
      }

      const orderActionMatch = path.match(/^\/api\/orders\/([^/]+)\/(approve-payment|fund|deliver|complete|cancel|dispute|refund|review)$/)
      if (orderActionMatch && method === 'POST') {
        const [, orderId, action] = orderActionMatch
        const oRow = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first()
        if (!oRow) return json({ error: 'Order not found.' }, 404)
        const order = mapOrder(oRow)
        const isBuyer = order.buyerId === currentUser.id
        const isSeller = order.sellerId === currentUser.id
        if (!isBuyer && !isSeller) return json({ error: 'You do not have access to this order.' }, 403)

        const now = new Date().toISOString()

        if (action === 'approve-payment') {
          if (!isBuyer) return json({ error: 'Only the buyer can do that.' }, 403)
          const paymentId = String(body.paymentId ?? '')
          await env.DB.prepare('UPDATE escrow SET provider_payment_id = ? WHERE order_id = ?').bind(paymentId, orderId).run()
          return json({ ok: true })
        }

        if (action === 'fund') {
          if (!isBuyer) return json({ error: 'Only the buyer can do that.' }, 403)
          if (order.status !== 'created') return json({ error: 'Order is already funded.' }, 400)
          await env.DB.prepare('UPDATE escrow SET status = ?, funded_at = ? WHERE order_id = ?').bind('held', now, orderId).run()
          await env.DB.prepare('UPDATE order_milestones SET status = ? WHERE order_id = ? AND status = ?').bind('funded', orderId, 'pending').run()
          await env.DB.prepare('UPDATE orders SET status = ?, funded_at = ? WHERE id = ?').bind('in_progress', now, orderId).run()
          const updated = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first()
          return json({ order: await enrichOrder(env.DB, updated!) })
        }

        if (action === 'cancel') {
          if (!isBuyer) return json({ error: 'Only the buyer can do that.' }, 403)
          if (order.status !== 'created') return json({ error: 'Only unfunded orders can be cancelled.' }, 400)
          await env.DB.prepare('UPDATE orders SET status = ? WHERE id = ?').bind('cancelled', orderId).run()
          const updated = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first()
          return json({ order: await enrichOrder(env.DB, updated!) })
        }

        if (action === 'deliver') {
          if (!isSeller) return json({ error: 'Only the seller can do that.' }, 403)
          if (!['funded', 'in_progress', 'revision_requested'].includes(order.status)) {
            return json({ error: 'Order must be funded and in progress to deliver.' }, 400)
          }
          const note = String(body.deliveryNote ?? '').slice(0, 2000)
          await env.DB.prepare('UPDATE orders SET status = ?, delivery_note = ?, delivered_at = ? WHERE id = ?')
            .bind('delivered', note, now, orderId).run()
          const updated = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first()
          return json({ order: await enrichOrder(env.DB, updated!) })
        }

        if (action === 'complete') {
          if (!isBuyer) return json({ error: 'Only the buyer can do that.' }, 403)
          if (order.status !== 'delivered') {
            return json({ error: 'Order must be delivered before you can release payment.' }, 400)
          }
          await env.DB.prepare('UPDATE escrow SET status = ?, released_at = ? WHERE order_id = ?').bind('released', now, orderId).run()
          await env.DB.prepare('UPDATE orders SET status = ?, completed_at = ? WHERE id = ?').bind('completed', now, orderId).run()
          await env.DB.prepare('UPDATE users SET completed_orders = completed_orders + 1 WHERE id = ?').bind(order.sellerId).run()
          const updated = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first()
          return json({ order: await enrichOrder(env.DB, updated!) })
        }

        if (action === 'dispute') {
          if (!['funded', 'in_progress', 'delivered', 'revision_requested'].includes(order.status)) {
            return json({ error: 'Only active orders can be disputed.' }, 400)
          }
          const reason = String(body.reason ?? '').trim()
          if (reason.length < 4 || reason.length > 1000) {
            return json({ error: 'Dispute reason must be between 4 and 1000 characters.' }, 400)
          }
          await env.DB.prepare('UPDATE orders SET status = ?, dispute_reason = ?, disputed_at = ? WHERE id = ?').bind('disputed', reason, now, orderId).run()
          const updated = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first()
          return json({ order: await enrichOrder(env.DB, updated!) })
        }

        if (action === 'refund') {
          if (!['funded', 'in_progress', 'delivered', 'revision_requested', 'disputed'].includes(order.status)) {
            return json({ error: 'This order cannot be refunded.' }, 400)
          }
          const protection = getBuyerProtectionStatus(order)
          if (!isSeller && !protection.eligibleForBuyerRefund) {
            return json({
              error: protection.inReviewWindow
                ? protection.summary
                : order.status === 'delivered'
                  ? 'Open a dispute first to initiate the 48-hour seller-response and review window.'
                  : 'Buyer-Protection refund is available once the delivery deadline passes or after opening a dispute.',
              reviewWindowEndsAt: protection.reviewWindowEndsAt,
            }, 400)
          }
          const refundInitiator = isSeller ? 'seller' : 'buyer_protection'
          const reasonText = typeof body.reason === 'string' ? body.reason.trim().slice(0, 1000) : ''
          await env.DB.prepare('UPDATE escrow SET status = ?, refunded_at = ? WHERE order_id = ?').bind('refunded', now, orderId).run()
          if (reasonText && !order.disputeReason) {
            await env.DB.prepare('UPDATE orders SET status = ?, dispute_reason = ? WHERE id = ?').bind('refunded', reasonText, orderId).run()
          } else {
            await env.DB.prepare('UPDATE orders SET status = ? WHERE id = ?').bind('refunded', orderId).run()
          }
          const updated = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first()
          return json({ order: await enrichOrder(env.DB, updated!), refundInitiator })
        }

        if (action === 'rebook') {
          if (!isBuyer) return json({ error: 'Only the buyer can rebook this order.' }, 403)
          if (order.status !== 'completed') return json({ error: 'Only completed orders can be rebooked in one tap.' }, 400)
          const gRow = await env.DB.prepare('SELECT * FROM gigs WHERE id = ?').bind(order.gigId).first()
          if (!gRow) return json({ error: 'Original gig is no longer available.' }, 404)
          const gig = mapGig(gRow)
          const tierKey = normalizeTierKey(order.packageTier)
          const pkg = getPackageForTier(gig.packages as Record<string, any>, tierKey)
          const newOrderId = uid('ord_')
          await env.DB.prepare(
            'INSERT INTO orders (id, gig_id, buyer_id, seller_id, package_tier, title, amount_pi, delivery_days, requirements, max_revisions, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
          ).bind(newOrderId, gig.id, currentUser.id, gig.sellerId, tierKey, gig.title, pkg.price, pkg.deliveryDays, order.requirements, order.maxRevisions, 'created', now).run()
          await env.DB.prepare(
            'INSERT INTO escrow (id, order_id, provider, amount_pi, status) VALUES (?, ?, ?, ?, ?)'
          ).bind(uid('esc_'), newOrderId, piMode, pkg.price, 'awaiting_funding').run()
          const prevMs = (await env.DB.prepare('SELECT * FROM order_milestones WHERE order_id = ? ORDER BY position ASC').bind(orderId).all()).results.map(mapMilestone)
          for (const m of prevMs) {
            await env.DB.prepare(
              'INSERT INTO order_milestones (id, order_id, position, title, description, amount_pi, due_days, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            ).bind(uid('ms_'), newOrderId, m.position, m.title, m.description, m.amountPi, m.dueDays, 'pending', now).run()
          }
          const created = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(newOrderId).first()
          return json({ order: await enrichOrder(env.DB, created!) }, 201)
        }

        if (action === 'request-revision') {
          if (!isBuyer) return json({ error: 'Only the buyer can request a revision.' }, 403)
          if (order.status !== 'delivered') return json({ error: 'Revisions can only be requested on delivered orders.' }, 400)
          if (order.revisionCount >= order.maxRevisions) {
            return json({ error: `All ${order.maxRevisions} included revisions have been used.` }, 400)
          }
          const note = String(body.note ?? '').trim()
          if (note.length < 4) return json({ error: 'Please describe the requested revision (at least 4 characters).' }, 400)
          await env.DB.prepare(
            'UPDATE orders SET status = ?, revision_count = revision_count + 1, revision_note = ?, revision_requested_at = ? WHERE id = ?'
          ).bind('revision_requested', note.slice(0, 1500), now, orderId).run()
          const updated = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first()
          return json({ order: await enrichOrder(env.DB, updated!) })
        }

        if (action === 'review') {
          if (order.status !== 'completed') return json({ error: 'You can only review completed orders.' }, 400)
          const existing = await env.DB.prepare('SELECT id FROM reviews WHERE order_id = ? AND author_id = ?').bind(orderId, currentUser.id).first()
          if (existing) return json({ error: 'You already reviewed this order.' }, 409)
          const rating = Number(body.rating)
          const comment = String(body.comment ?? '').slice(0, 1000)
          if (!Number.isInteger(rating) || rating < 1 || rating > 5) return json({ error: 'Invalid rating.' }, 400)
          const role = isBuyer ? 'freelancer' : 'client'
          const reviewerRole = isBuyer ? 'buyer' : 'seller'
          const targetId = isBuyer ? order.sellerId : order.buyerId
          const revId = uid('rev_')
          await env.DB.prepare(
            'INSERT INTO reviews (id, order_id, gig_id, author_id, target_id, role, reviewer_role, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
          ).bind(revId, orderId, isBuyer ? order.gigId : null, currentUser.id, targetId, role, reviewerRole, rating, comment, now).run()
          // Recompute aggregate ratings in D1
          const agg = await env.DB.prepare('SELECT AVG(rating) as avg, COUNT(*) as cnt FROM reviews WHERE target_id = ? AND role = ?').bind(targetId, role).first()
          const avg = Number(agg?.avg ?? 0)
          const cnt = Number(agg?.cnt ?? 0)
          if (role === 'freelancer') {
            await env.DB.prepare('UPDATE users SET seller_rating = ?, seller_review_count = ? WHERE id = ?').bind(avg, cnt, targetId).run()
            const gAgg = await env.DB.prepare('SELECT AVG(rating) as avg, COUNT(*) as cnt FROM reviews WHERE gig_id = ? AND role = ?').bind(order.gigId, 'freelancer').first()
            await env.DB.prepare('UPDATE gigs SET rating = ?, review_count = ? WHERE id = ?').bind(Number(gAgg?.avg ?? 0), Number(gAgg?.cnt ?? 0), order.gigId).run()
          } else {
            await env.DB.prepare('UPDATE users SET client_rating = ?, client_review_count = ? WHERE id = ?').bind(avg, cnt, targetId).run()
          }
          return json({ review: { id: revId, orderId, rating, comment, role, reviewerRole, createdAt: now } }, 201)
        }
      }


      // Platform Revenue Ledger (Feature 1 & 4)
      if ((path === '/api/platform/revenue' || path === '/api/admin/revenue') && method === 'GET') {
        const rows = (await env.DB.prepare('SELECT * FROM platform_fee_ledger ORDER BY created_at DESC LIMIT 200').all()).results
        const collected = rows.filter((r) => String(r.status) === 'collected')
        const pending = rows.filter((r) => String(r.status) === 'pending')
        const sources: RevenueSource[] = ['buyer_service_fee', 'gig_boost', 'pro_subscription', 'bid_boost']
        const bySource = Object.fromEntries(
          sources.map((src) => {
            const sub = collected.filter((r) => String(r.revenue_source) === src)
            return [src, { revenuePi: sumMicroPiToPi(sub.map((x) => Number(x.fee_micro_pi ?? 0))), gmvPi: sumMicroPiToPi(sub.map((x) => Number(x.subtotal_micro_pi ?? 0))), count: sub.length }]
          }),
        )
        return json({
          totalPlatformRevenuePi: sumMicroPiToPi(collected.map((x) => Number(x.fee_micro_pi ?? 0))),
          pendingRevenuePi: sumMicroPiToPi(pending.map((x) => Number(x.fee_micro_pi ?? 0))),
          totalGmvPi: sumMicroPiToPi(collected.map((x) => Number(x.subtotal_micro_pi ?? 0))),
          transactionCount: collected.length,
          feeBps: getConfiguredFeeBps(env.PLATFORM_FEE_BPS),
          freelancerCommissionBps: 0,
          bySource,
          recentEntries: rows.slice(0, 50),
        })
      }

      // Watermarked Deliverable Locker (Feature 2)
      const delivListMatch = path.match(/^\/api\/orders\/([^/]+)\/deliverables$/)
      if (delivListMatch) {
        const oRow = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(delivListMatch[1]).first()
        if (!oRow) return json({ error: 'Order not found.' }, 404)
        const ord = mapOrder(oRow)
        if (ord.buyerId !== currentUser.id && ord.sellerId !== currentUser.id) return json({ error: 'Forbidden.' }, 403)
        if (method === 'GET') {
          const rows = (await env.DB.prepare('SELECT * FROM order_deliverables WHERE order_id = ? ORDER BY created_at DESC').bind(ord.id).all()).results
          const isUnlocked = ord.status === 'completed'
          const isSeller = ord.sellerId === currentUser.id
          return json({
            locked: !isUnlocked,
            deliverables: rows.map((d) => ({
              id: String(d.id),
              orderId: String(d.order_id),
              filename: String(d.filename),
              mimeType: String(d.mime_type),
              sizeBytes: Number(d.size_bytes ?? 0),
              previewWatermarkedUrl: String(d.preview_watermarked_url),
              watermarkText: String(d.watermark_text),
              locked: !isUnlocked,
              canDownloadOriginal: isUnlocked || isSeller,
              downloadUrl: isUnlocked || isSeller ? `/api/orders/${ord.id}/deliverables/${String(d.id)}/download` : null,
              unlockedAt: d.unlocked_at ? String(d.unlocked_at) : null,
              createdAt: String(d.created_at),
            })),
          })
        }
        if (method === 'POST') {
          if (ord.sellerId !== currentUser.id) return json({ error: 'Only the seller can upload deliverables.' }, 403)
          const filename = String(body.filename ?? '').trim()
          const mimeType = String(body.mimeType ?? 'application/octet-stream').trim()
          const data = String(body.data ?? '')
          if (!filename || !data) return json({ error: 'filename and data are required.' }, 400)
          const { previewUrl, watermarkText } = generateWatermarkedPreview({ filename, mimeType, originalData: data, orderId: ord.id })
          const delId = uid('del_')
          const now = new Date().toISOString()
          await env.DB.prepare(
            'INSERT INTO order_deliverables (id, order_id, seller_id, filename, mime_type, size_bytes, preview_watermarked_url, original_file_data, watermark_text, unlocked_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
          ).bind(delId, ord.id, currentUser.id, filename, mimeType, new TextEncoder().encode(data).length, previewUrl, data, watermarkText, ord.status === 'completed' ? now : null, now).run()
          return json({ deliverable: { id: delId, orderId: ord.id, filename, mimeType, previewWatermarkedUrl: previewUrl, watermarkText, locked: ord.status !== 'completed', createdAt: now } }, 201)
        }
      }

      const delivDlMatch = path.match(/^\/api\/orders\/([^/]+)\/deliverables\/([^/]+)\/download$/)
      if (delivDlMatch && method === 'GET') {
        const [, ordId, delId] = delivDlMatch
        const oRow = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(ordId).first()
        if (!oRow) return json({ error: 'Order not found.' }, 404)
        const ord = mapOrder(oRow)
        if (ord.buyerId !== currentUser.id && ord.sellerId !== currentUser.id) return json({ error: 'Forbidden.' }, 403)
        const dRow = await env.DB.prepare('SELECT * FROM order_deliverables WHERE id = ? AND order_id = ?').bind(delId, ordId).first()
        if (!dRow) return json({ error: 'Deliverable not found.' }, 404)
        if (ord.sellerId !== currentUser.id && ord.status !== 'completed') {
          return json({ error: 'Deliverable is locked until order completion and escrow release.' }, 403)
        }
        return json({ id: String(dRow.id), filename: String(dRow.filename), mimeType: String(dRow.mime_type), sizeBytes: Number(dRow.size_bytes ?? 0), originalFileData: String(dRow.original_file_data), unlockedAt: dRow.unlocked_at ? String(dRow.unlocked_at) : null })
      }

      // Gig Boosts & Verified Pioneer Pro (Feature 4)
      if (path === '/api/boosts/gigs' && method === 'POST') {
        const gigId = String(body.gigId ?? '')
        const placement = String(body.placement ?? '') as 'category_pin' | 'homepage_spotlight'
        if (!gigId || !['category_pin', 'homepage_spotlight'].includes(placement)) return json({ error: 'Invalid boost parameters.' }, 400)
        const gRow = await env.DB.prepare('SELECT * FROM gigs WHERE id = ?').bind(gigId).first()
        if (!gRow) return json({ error: 'Gig not found.' }, 404)
        if (String(gRow.seller_id) !== currentUser.id) return json({ error: 'You can only boost your own gigs.' }, 403)
        let pricePi: number = GIG_BOOST_PRICES_PI[placement]
        let usedCredit = false
        if (body.useProCredit) {
          const sub = await env.DB.prepare("SELECT * FROM pro_subscriptions WHERE user_id = ? AND status = 'active' AND boost_credits_remaining > 0 ORDER BY expires_at DESC LIMIT 1").bind(currentUser.id).first()
          if (!sub || new Date(String(sub.expires_at)).getTime() <= Date.now()) return json({ error: 'No active Pro boost credits available.' }, 400)
          await env.DB.prepare('UPDATE pro_subscriptions SET boost_credits_remaining = boost_credits_remaining - 1 WHERE id = ?').bind(String(sub.id)).run()
          pricePi = 0
          usedCredit = true
        }
        const now = new Date()
        const expiresAt = new Date(now.getTime() + GIG_BOOST_DURATION_DAYS * 86_400_000).toISOString()
        const rail = await assertPaidRailReady(env, { piPaymentId: body.piPaymentId ? String(body.piPaymentId) : undefined, expectedAmountPi: pricePi, usingCredit: usedCredit , expectedPiUid: currentUser.piUid, consumePayment: (pid) => consumeD1PiPayment(env, pid, currentUser.id, 'gig_boost', pricePi) })
        if (!rail.ok) return json({ error: rail.error, code: rail.code }, rail.status ?? 503)
        const boostId = uid('bst_')
        await env.DB.prepare('INSERT INTO gig_boosts (id, gig_id, seller_id, placement, price_pi, impressions, clicks, starts_at, expires_at, status, created_at) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)')
          .bind(boostId, gigId, currentUser.id, placement, pricePi, now.toISOString(), expiresAt, 'active', now.toISOString()).run()
        const micro = toMicroPi(pricePi)
        await env.DB.prepare('INSERT INTO platform_fee_ledger (id, order_id, buyer_id, freelancer_id, revenue_source, subtotal_micro_pi, fee_bps, fee_micro_pi, total_micro_pi, subtotal_pi, fee_pi, total_pi, status, metadata, created_at) VALUES (?, NULL, ?, ?, ?, ?, 10000, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(uid('led_'), currentUser.id, currentUser.id, 'gig_boost', micro, micro, micro, pricePi, pricePi, pricePi, 'collected', JSON.stringify({ gigId, boostId, placement, usedCredit }), now.toISOString()).run()
        const boost = mapD1GigBoost({
          id: boostId,
          gig_id: gigId,
          seller_id: currentUser.id,
          placement,
          price_pi: pricePi,
          impressions: 0,
          clicks: 0,
          starts_at: now.toISOString(),
          expires_at: expiresAt,
          status: 'active',
          created_at: now.toISOString(),
        })
        return json({ boost, usedCredit }, 201)
      }

      if (path === '/api/boosts/gigs/me' && method === 'GET') {
        const rows = (await env.DB.prepare('SELECT * FROM gig_boosts WHERE seller_id = ? ORDER BY created_at DESC').bind(currentUser.id).all()).results as Record<string, unknown>[]
        const boosts = rows.map(mapD1GigBoost)
        // Stored timestamps can mix SQLite and ISO formats; sort by the actual instant.
        boosts.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        return json({ boosts })
      }

      if (path === '/api/subscriptions/pro/me' && method === 'GET') {
        const sub = await env.DB.prepare("SELECT * FROM pro_subscriptions WHERE user_id = ? AND status = 'active' ORDER BY expires_at DESC LIMIT 1").bind(currentUser.id).first()
        const active = Boolean(sub && new Date(String(sub.expires_at)).getTime() > Date.now())
        return json({ active, subscription: active ? sub : null, planPricePi: PRO_SUBSCRIPTION_PRICE_PI, includedBoostCredits: PRO_SUBSCRIPTION_INCLUDED_BOOST_CREDITS })
      }

      if (path === '/api/subscriptions/pro' && method === 'POST') {
        const rail = await assertPaidRailReady(env, { piPaymentId: body.piPaymentId ? String(body.piPaymentId) : undefined, expectedAmountPi: PRO_SUBSCRIPTION_PRICE_PI , expectedPiUid: currentUser.piUid, consumePayment: (pid) => consumeD1PiPayment(env, pid, currentUser.id, 'pro_subscription', PRO_SUBSCRIPTION_PRICE_PI) })
        if (!rail.ok) return json({ error: rail.error, code: rail.code }, rail.status ?? 503)
        const now = new Date()
        const expiresAt = new Date(now.getTime() + PRO_SUBSCRIPTION_DURATION_DAYS * 86_400_000).toISOString()
        const subId = uid('pro_')
        await env.DB.prepare('INSERT INTO pro_subscriptions (id, user_id, plan, price_pi, boost_credits_remaining, starts_at, expires_at, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(subId, currentUser.id, 'verified_pioneer_pro', PRO_SUBSCRIPTION_PRICE_PI, PRO_SUBSCRIPTION_INCLUDED_BOOST_CREDITS, now.toISOString(), expiresAt, 'active', now.toISOString()).run()
        const micro = toMicroPi(PRO_SUBSCRIPTION_PRICE_PI)
        await env.DB.prepare('INSERT INTO platform_fee_ledger (id, order_id, buyer_id, freelancer_id, revenue_source, subtotal_micro_pi, fee_bps, fee_micro_pi, total_micro_pi, subtotal_pi, fee_pi, total_pi, status, metadata, created_at) VALUES (?, NULL, ?, ?, ?, ?, 10000, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(uid('led_'), currentUser.id, currentUser.id, 'pro_subscription', micro, micro, micro, PRO_SUBSCRIPTION_PRICE_PI, PRO_SUBSCRIPTION_PRICE_PI, PRO_SUBSCRIPTION_PRICE_PI, 'collected', JSON.stringify({ subscriptionId: subId }), now.toISOString()).run()
        return json({ subscription: { id: subId, plan: 'verified_pioneer_pro', pricePi: PRO_SUBSCRIPTION_PRICE_PI, boostCreditsRemaining: PRO_SUBSCRIPTION_INCLUDED_BOOST_CREDITS, expiresAt, status: 'active' } }, 201)
      }

      if (path === '/api/briefs' && method === 'POST') {
        const title = String(body.title ?? '').trim()
        const description = String(body.description ?? '').trim()
        const category = String(body.category ?? 'development')
        const budgetPi = Number(body.budgetPi ?? 0)
        if (title.length < 5 || description.length < 10 || budgetPi <= 0) return json({ error: 'Invalid job brief.' }, 400)
        const briefId = uid('brf_')
        const now = new Date().toISOString()
        await env.DB.prepare('INSERT INTO job_briefs (id, buyer_id, title, description, category, budget_pi, budget_usd, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(briefId, currentUser.id, title, description, category, budgetPi, body.budgetUsd ? Number(body.budgetUsd) : null, 'open', now).run()
        return json({ brief: { id: briefId, buyerId: currentUser.id, title, description, category, budgetPi, status: 'open', createdAt: now } }, 201)
      }

      const briefPropMatch = path.match(/^\/api\/briefs\/([^/]+)\/proposals$/)
      if (briefPropMatch && method === 'POST') {
        const bRow = await env.DB.prepare('SELECT * FROM job_briefs WHERE id = ?').bind(briefPropMatch[1]).first()
        if (!bRow) return json({ error: 'Job brief not found.' }, 404)
        if (String(bRow.buyer_id) === currentUser.id) return json({ error: 'Cannot propose on your own brief.' }, 400)
        const coverLetter = String(body.coverLetter ?? '').trim()
        const bidPi = Number(body.bidPi ?? 0)
        const deliveryDays = Number(body.deliveryDays ?? 5)
        if (coverLetter.length < 10 || bidPi <= 0) return json({ error: 'Invalid proposal.' }, 400)
        const propId = uid('prp_')
        const now = new Date().toISOString()
        await env.DB.prepare('INSERT INTO brief_proposals (id, brief_id, freelancer_id, cover_letter, bid_pi, delivery_days, featured, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)')
          .bind(propId, briefPropMatch[1], currentUser.id, coverLetter, bidPi, deliveryDays, now).run()
        return json({ proposal: { id: propId, briefId: briefPropMatch[1], freelancerId: currentUser.id, coverLetter, bidPi, deliveryDays, featured: false, createdAt: now } }, 201)
      }

      const propBoostMatch = path.match(/^\/api\/briefs\/([^/]+)\/proposals\/([^/]+)\/boost$/)
      if (propBoostMatch && method === 'POST') {
        const [, briefId, propId] = propBoostMatch
        const pRow = await env.DB.prepare('SELECT * FROM brief_proposals WHERE id = ? AND brief_id = ?').bind(propId, briefId).first()
        if (!pRow) return json({ error: 'Proposal not found.' }, 404)
        if (String(pRow.freelancer_id) !== currentUser.id) return json({ error: 'You can only boost your own proposal.' }, 403)
        const now = new Date().toISOString()
        const pricePi = BID_BOOST_PRICE_PI
        const rail = await assertPaidRailReady(env, { piPaymentId: body.piPaymentId ? String(body.piPaymentId) : undefined, expectedAmountPi: pricePi, usingCredit: false , expectedPiUid: currentUser.piUid, consumePayment: (pid) => consumeD1PiPayment(env, pid, currentUser.id, 'bid_boost', pricePi) })
        if (!rail.ok) return json({ error: rail.error, code: rail.code }, rail.status ?? 503)
        await env.DB.prepare('UPDATE brief_proposals SET featured = 1, boosted_at = ? WHERE id = ?').bind(now, propId).run()
        const micro = toMicroPi(pricePi)
        await env.DB.prepare('INSERT INTO platform_fee_ledger (id, order_id, buyer_id, freelancer_id, revenue_source, subtotal_micro_pi, fee_bps, fee_micro_pi, total_micro_pi, subtotal_pi, fee_pi, total_pi, status, metadata, created_at) VALUES (?, NULL, ?, ?, ?, ?, 10000, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(uid('led_'), currentUser.id, currentUser.id, 'bid_boost', micro, micro, micro, pricePi, pricePi, pricePi, 'collected', JSON.stringify({ briefId, proposalId: propId }), now).run()
        return json({ proposal: { id: propId, featured: true, boostedAt: now }, pricePi })
      }


      // Monthly Recurring Retainers (Worker parity)
      if (path === '/api/retainers' && method === 'POST') {
        const gigId = String(body.gigId ?? '')
        const gRow = await env.DB.prepare('SELECT * FROM gigs WHERE id = ?').bind(gigId).first()
        if (!gRow) return json({ error: 'Gig not found.' }, 404)
        const gig = mapGig(gRow)
        if (gig.sellerId === currentUser.id) return json({ error: 'Cannot start retainer on own gig.' }, 400)
        const basic = getPackageForTier(gig.packages as Record<string, any>, 'basic')
        const subtotalPi = Number(body.monthlySubtotalPi ?? basic.price)
        const billingCycleDays = Number(body.billingCycleDays ?? 30)
        const fee = calculateBuyerFee(subtotalPi, getConfiguredFeeBps(env.PLATFORM_FEE_BPS), getConfiguredFeeMinPi(env.PLATFORM_FEE_MIN_PI))
        const now = new Date()
        const nextBillingAt = new Date(now.getTime() + billingCycleDays * 86_400_000).toISOString()
        const retId = uid('ret_')
        const title = String(body.title ?? `Monthly Retainer: ${gig.title}`).slice(0, 160)
        await env.DB.prepare(
          'INSERT INTO retainers (id, gig_id, buyer_id, seller_id, title, monthly_subtotal_pi, fee_bps, platform_fee_pi, total_monthly_pi, billing_cycle_days, cycles_completed, status, next_billing_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)'
        ).bind(retId, gig.id, currentUser.id, gig.sellerId, title, fee.subtotalPi, fee.feeBps, fee.feePi, fee.totalPi, billingCycleDays, 'active', nextBillingAt, now.toISOString(), now.toISOString()).run()
        await env.DB.prepare(
          'INSERT INTO platform_fee_ledger (id, order_id, buyer_id, freelancer_id, revenue_source, subtotal_micro_pi, fee_bps, fee_micro_pi, total_micro_pi, subtotal_pi, fee_pi, total_pi, status, metadata, created_at) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).bind(uid('led_'), currentUser.id, gig.sellerId, 'buyer_service_fee', fee.subtotalMicroPi, fee.feeBps, fee.feeMicroPi, fee.totalMicroPi, fee.subtotalPi, fee.feePi, fee.totalPi, 'collected', JSON.stringify({ retainerId: retId, cycle: 1 }), now.toISOString()).run()
        return json({ retainer: { id: retId, gigId: gig.id, title, monthlySubtotalPi: fee.subtotalPi, platformFeePi: fee.feePi, totalMonthlyPi: fee.totalPi, cyclesCompleted: 1, status: 'active', nextBillingAt }, feeBreakdown: fee }, 201)
      }

      if (path === '/api/retainers/me' && method === 'GET') {
        const rows = (await env.DB.prepare('SELECT * FROM retainers WHERE buyer_id = ? OR seller_id = ? ORDER BY created_at DESC').bind(currentUser.id, currentUser.id).all()).results
        return json({ retainers: rows })
      }

      const retActionMatch = path.match(/^\/api\/retainers\/([^/]+)\/(renew|pause|resume|cancel)$/)
      if (retActionMatch && method === 'POST') {
        const [, retId, action] = retActionMatch
        const rRow = await env.DB.prepare('SELECT * FROM retainers WHERE id = ?').bind(retId).first()
        if (!rRow) return json({ error: 'Retainer not found.' }, 404)
        if (String(rRow.buyer_id) !== currentUser.id && String(rRow.seller_id) !== currentUser.id) return json({ error: 'Forbidden.' }, 403)
        const now = new Date()
        if (action === 'renew') {
          if (String(rRow.buyer_id) !== currentUser.id) return json({ error: 'Only buyer can renew.' }, 403)
          if (String(rRow.status) !== 'active') return json({ error: 'Retainer must be active.' }, 400)
          const fee = calculateBuyerFee(Number(rRow.monthly_subtotal_pi), Number(rRow.fee_bps), getConfiguredFeeMinPi(env.PLATFORM_FEE_MIN_PI))
          const nextCycle = Number(rRow.cycles_completed ?? 1) + 1
          const nextBillingAt = new Date(now.getTime() + Number(rRow.billing_cycle_days ?? 30) * 86_400_000).toISOString()
          await env.DB.prepare('UPDATE retainers SET cycles_completed = ?, next_billing_at = ?, updated_at = ? WHERE id = ?').bind(nextCycle, nextBillingAt, now.toISOString(), retId).run()
          await env.DB.prepare('INSERT INTO platform_fee_ledger (id, order_id, buyer_id, freelancer_id, revenue_source, subtotal_micro_pi, fee_bps, fee_micro_pi, total_micro_pi, subtotal_pi, fee_pi, total_pi, status, metadata, created_at) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .bind(uid('led_'), String(rRow.buyer_id), String(rRow.seller_id), 'buyer_service_fee', fee.subtotalMicroPi, fee.feeBps, fee.feeMicroPi, fee.totalMicroPi, fee.subtotalPi, fee.feePi, fee.totalPi, 'collected', JSON.stringify({ retainerId: retId, cycle: nextCycle }), now.toISOString()).run()
          return json({ retainer: { id: retId, cyclesCompleted: nextCycle, status: 'active', nextBillingAt }, cycleCharged: nextCycle, feeBreakdown: fee })
        }
        const nextStatus = action === 'pause' ? 'paused' : action === 'resume' ? 'active' : 'cancelled'
        await env.DB.prepare('UPDATE retainers SET status = ?, updated_at = ? WHERE id = ?').bind(nextStatus, now.toISOString(), retId).run()
        return json({ retainer: { id: retId, status: nextStatus } })
      }

      // Dispute Evidence Timeline (Worker parity)
      const dispTlMatch = path.match(/^\/api\/orders\/([^/]+)\/(dispute-timeline|dispute-evidence)$/)
      if (dispTlMatch) {
        const [, ordId, kind] = dispTlMatch
        const oRow = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(ordId).first()
        if (!oRow) return json({ error: 'Order not found.' }, 404)
        const ord = mapOrder(oRow)
        if (ord.buyerId !== currentUser.id && ord.sellerId !== currentUser.id) return json({ error: 'Forbidden.' }, 403)
        if (kind === 'dispute-timeline' && method === 'GET') {
          const events = (await env.DB.prepare('SELECT * FROM dispute_events WHERE order_id = ? ORDER BY created_at ASC').bind(ordId).all()).results
          return json({ orderId: ordId, status: ord.status, events })
        }
        if (kind === 'dispute-evidence' && method === 'POST') {
          const summary = String(body.summary ?? '').trim()
          if (summary.length < 4) return json({ error: 'Evidence summary is required.' }, 400)
          const isBuyer = ord.buyerId === currentUser.id
          const evId = uid('dev_')
          const now = new Date().toISOString()
          await env.DB.prepare('INSERT INTO dispute_events (id, order_id, actor_id, actor_role, event_type, summary, evidence_url, evidence_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .bind(evId, ordId, currentUser.id, isBuyer ? 'buyer' : 'seller', isBuyer ? 'evidence_submitted' : 'seller_response', summary.slice(0, 1500), body.evidenceUrl ? String(body.evidenceUrl) : null, body.evidenceHash ? String(body.evidenceHash) : null, now).run()
          return json({ event: { id: evId, orderId: ordId, actorRole: isBuyer ? 'buyer' : 'seller', summary, createdAt: now } }, 201)
        }
      }

      // In-App Order Chat with Pre-Completion Contact Redaction (Worker parity)
      const ordMsgMatch = path.match(/^\/api\/orders\/([^/]+)\/messages$/)
      if (ordMsgMatch) {
        const ordId = ordMsgMatch[1]
        const oRow = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(ordId).first()
        if (!oRow) return json({ error: 'Order not found.' }, 404)
        const ord = mapOrder(oRow)
        if (ord.buyerId !== currentUser.id && ord.sellerId !== currentUser.id) return json({ error: 'Forbidden.' }, 403)
        if (method === 'GET') {
          const msgs = (await env.DB.prepare('SELECT * FROM order_messages WHERE order_id = ? ORDER BY created_at ASC').bind(ordId).all()).results
          return json({ orderId: ordId, redactionActive: ord.status !== 'completed', messages: msgs })
        }
        if (method === 'POST') {
          const txt = String(body.body ?? '').trim()
          if (!txt) return json({ error: 'Message body is required.' }, 400)
          const red = ord.status !== 'completed' ? redactContactInfo(txt.slice(0, 2000)) : { text: txt.slice(0, 2000), redacted: false, redactionCount: 0, matchedTypes: [] }
          const msgId = uid('omsg_')
          const now = new Date().toISOString()
          await env.DB.prepare('INSERT INTO order_messages (id, order_id, sender_id, body, contact_redacted, created_at) VALUES (?, ?, ?, ?, ?, ?)')
            .bind(msgId, ordId, currentUser.id, red.text, red.redacted ? 1 : 0, now).run()
          return json({ message: { id: msgId, orderId: ordId, senderId: currentUser.id, body: red.text, contactRedacted: red.redacted, createdAt: now }, contactRedacted: red.redacted }, 201)
        }
      }

      // PiPeg USD-Locked Settlement Adapter (Worker parity)
      if (path === '/api/payments/pipeg/quote' && method === 'POST') {
        const subtotalUsd = Number(body.subtotalUsd ?? 0)
        if (!(subtotalUsd > 0)) return json({ error: 'subtotalUsd must be positive.' }, 400)
        const rateQuote = await getPiUsdRate({ fallbackRate: env.PI_USD_RATE })
        const subtotalPi = usdToLockedPi(subtotalUsd, rateQuote.piUsdRate)
        const fee = calculateBuyerFee(subtotalPi, getConfiguredFeeBps(env.PLATFORM_FEE_BPS), getConfiguredFeeMinPi(env.PLATFORM_FEE_MIN_PI))
        const quote = await createPiPegQuote(
          { orderId: body.orderId ? String(body.orderId) : null, subtotalUsd, lockedPiUsdRate: rateQuote.piUsdRate, subtotalPi: fee.subtotalPi, feePi: fee.feePi, totalPi: fee.totalPi },
          { apiUrl: env.PIPEG_API_URL, apiKey: env.PIPEG_API_KEY },
        )
        return json({ quote, feeBreakdown: fee }, 201)
      }

      if (path === '/api/payments/pipeg/verify' && method === 'POST') {
        const quoteId = String(body.quoteId ?? '')
        const totalPi = Number(body.totalPi ?? 0)
        if (!quoteId || !(totalPi > 0)) return json({ error: 'quoteId and totalPi are required.' }, 400)
        const verification = await verifyPiPegSettlement(
          { quoteId, totalPi, txid: body.txid ? String(body.txid) : undefined },
          { apiUrl: env.PIPEG_API_URL, apiKey: env.PIPEG_API_KEY, allowSimulated: env.ALLOW_SIMULATED_PAYMENTS === 'true' },
        )
        if (verification.unconfigured) {
          return json({ error: 'Live PiPeg settlement rail is not configured.', code: 'PAYMENT_RAIL_UNCONFIGURED', verification }, 503)
        }
        return json({ verification })
      }

      // ---------- Pre-Booking Inquiries & Chat ----------
      const inquiryMessagesMatch = path.match(/^\/api\/inquiries\/([^/]+)\/messages$/)
      if (path === '/api/inquiries' || inquiryMessagesMatch) {
        if (!secret) {
          return json({ error: INQUIRY_UNAVAILABLE, code: 'INQUIRIES_UNAVAILABLE' }, 503)
        }
        const me = currentUser.id
        try {
          if (path === '/api/inquiries' && method === 'GET') {
            const rows = (
              await env.DB.prepare('SELECT * FROM inquiries WHERE buyer_id = ? OR seller_id = ? ORDER BY updated_at DESC')
                .bind(me, me)
                .all()
            ).results as Record<string, unknown>[]
            const rep = rows.length ? await loadReputationD1(env.DB) : null
            const enriched = []
            for (const row of rows) {
              const inq = mapInquiry(row)
              const [buyerRow, sellerRow, gigRow, msgRows] = await Promise.all([
                env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(inq.buyerId).first(),
                env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(inq.sellerId).first(),
                inq.gigId ? env.DB.prepare('SELECT id, title, image FROM gigs WHERE id = ?').bind(inq.gigId).first() : Promise.resolve(null),
                env.DB.prepare('SELECT * FROM inquiry_messages WHERE inquiry_id = ? ORDER BY created_at ASC').bind(inq.id).all(),
              ])
              const msgs = (msgRows.results as Record<string, unknown>[]).map(mapInquiryMessage)
              enriched.push({
                ...inq,
                buyer: buyerRow ? publicUser(mapUser(buyerRow as Record<string, unknown>), undefined, rep ?? undefined) : undefined,
                seller: sellerRow ? publicUser(mapUser(sellerRow as Record<string, unknown>), undefined, rep ?? undefined) : undefined,
                gig: gigRow ? { id: String(gigRow.id), title: String(gigRow.title), image: String(gigRow.image) } : undefined,
                lastMessage: msgs[msgs.length - 1] ?? null,
                messageCount: msgs.length,
              })
            }
            return json({ inquiries: enriched })
          }

          if (path === '/api/inquiries' && method === 'POST') {
            const sellerId = typeof body.sellerId === 'string' ? body.sellerId.trim() : ''
            const gigId = typeof body.gigId === 'string' && body.gigId.trim() ? body.gigId.trim() : null
            if (!sellerId) return json({ error: 'sellerId is required.' }, 400)
            if (sellerId === me) return json({ error: 'You cannot start an inquiry with yourself.' }, 400)
            const messageText = typeof body.message === 'string' ? body.message.trim() : ''
            if (messageText.length > 2000) return json({ error: 'Message must be 2000 characters or fewer.' }, 400)
            const att = checkInquiryAttachments(body.attachments)
            if (!att.ok) return json({ error: att.error }, 400)
            const sellerRow = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(sellerId).first()
            if (!sellerRow) return json({ error: 'Seller not found.' }, 404)
            if (gigId) {
              const gigRow = await env.DB.prepare('SELECT seller_id FROM gigs WHERE id = ?').bind(gigId).first()
              if (!gigRow) return json({ error: 'Gig not found.' }, 404)
              if (String(gigRow.seller_id) !== sellerId) return json({ error: 'That gig does not belong to this seller.' }, 400)
            }

            const existing = await findInquiryBetween(env.DB, me, sellerId, gigId)
            const hasContent = Boolean(messageText) || att.attachments.length > 0
            if (!hasContent) {
              // Opening a chat must not create a thread.
              if (existing) return json({ inquiry: existing, message: null, contactRedacted: false })
              const draftId = await makeInquiryDraftId({ buyerId: me, sellerId, gigId }, secret)
              return json({ inquiry: draftInquiry(draftId, { buyerId: me, sellerId, gigId }), message: null, contactRedacted: false, pending: true })
            }

            let inquiry = existing
            if (!inquiry) {
              inquiry = await ensureInquiryThread(env.DB, me, sellerId, gigId)
            }
            if (!inquiry) return json({ error: 'Inquiry not found.' }, 404)
            const outgoing = messageText || 'Attached ' + att.attachments.map((a) => a.name).join(', ')
            const red = redactContactInfo(outgoing.slice(0, 2000))
            const msgId = uid('imsg_')
            const sentAt = new Date().toISOString()
            await env.DB.prepare('INSERT INTO inquiry_messages (id, inquiry_id, sender_id, body, attachments, created_at) VALUES (?, ?, ?, ?, ?, ?)')
              .bind(msgId, inquiry.id, me, red.text, JSON.stringify(att.attachments), sentAt)
              .run()
            await env.DB.prepare('UPDATE inquiries SET updated_at = ? WHERE id = ?').bind(sentAt, inquiry.id).run()
            return json(
              {
                inquiry: { ...inquiry, updatedAt: sentAt },
                message: { id: msgId, inquiryId: inquiry.id, senderId: me, body: red.text, attachments: att.attachments, createdAt: sentAt },
                contactRedacted: red.redacted,
              },
              201,
            )
          }

          if (inquiryMessagesMatch && (method === 'GET' || method === 'POST')) {
            let rawId: string
            try {
              rawId = decodeURIComponent(inquiryMessagesMatch[1])
            } catch {
              return json({ error: 'Inquiry not found.' }, 404)
            }
            let inquiry: ReturnType<typeof mapInquiry> | null = null
            let draft: InquiryDraftRef | null = null

            if (rawId.startsWith(INQUIRY_PENDING_PREFIX)) {
              draft = await readInquiryDraftId(rawId, secret)
              if (!draft) return json({ error: 'Inquiry not found.' }, 404)
              // Only the buyer who opened this draft can use it.
              if (draft.buyerId !== me) return json({ error: 'You do not have access to this conversation.' }, 403)
              inquiry = await findInquiryBetween(env.DB, draft.buyerId, draft.sellerId, draft.gigId)
            } else {
              const row = await env.DB.prepare('SELECT * FROM inquiries WHERE id = ?').bind(rawId).first()
              if (!row) return json({ error: 'Inquiry not found.' }, 404)
              inquiry = mapInquiry(row as Record<string, unknown>)
              if (inquiry.buyerId !== me && inquiry.sellerId !== me) {
                return json({ error: 'You do not have access to this conversation.' }, 403)
              }
            }

            if (method === 'GET') {
              if (!inquiry) return json({ inquiry: draftInquiry(rawId, draft!), messages: [] })
              const msgs = (
                await env.DB.prepare('SELECT * FROM inquiry_messages WHERE inquiry_id = ? ORDER BY created_at ASC').bind(inquiry.id).all()
              ).results as Record<string, unknown>[]
              return json({ inquiry, messages: msgs.map(mapInquiryMessage) })
            }

            const text = typeof body.body === 'string' ? body.body.trim() : ''
            const att = checkInquiryAttachments(body.attachments)
            if (!att.ok) return json({ error: att.error }, 400)
            if (!text && att.attachments.length === 0) return json({ error: 'Message body is required.' }, 400)
            if (text.length > 2000) return json({ error: 'Message must be 2000 characters or fewer.' }, 400)

            if (!inquiry && draft) {
              // First send creates the thread, or joins the one a simultaneous first send created.
              const sellerRow = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(draft.sellerId).first()
              if (!sellerRow) return json({ error: 'Seller not found.' }, 404)
              inquiry = await ensureInquiryThread(env.DB, draft.buyerId, draft.sellerId, draft.gigId)
            }
            if (!inquiry) return json({ error: 'Inquiry not found.' }, 404)

            const outgoing = text || 'Attached ' + att.attachments.map((a) => a.name).join(', ')
            const red = redactContactInfo(outgoing)
            const msgId = uid('imsg_')
            const sentAt = new Date().toISOString()
            await env.DB.prepare('INSERT INTO inquiry_messages (id, inquiry_id, sender_id, body, attachments, created_at) VALUES (?, ?, ?, ?, ?, ?)')
              .bind(msgId, inquiry.id, me, red.text, JSON.stringify(att.attachments), sentAt)
              .run()
            await env.DB.prepare('UPDATE inquiries SET updated_at = ? WHERE id = ?').bind(sentAt, inquiry.id).run()
            return json(
              {
                message: { id: msgId, inquiryId: inquiry.id, senderId: me, body: red.text, attachments: att.attachments, createdAt: sentAt },
                contactRedacted: red.redacted,
              },
              201,
            )
          }

          return json({ error: `Unknown API endpoint: ${method} ${path}` }, 404)
        } catch (err) {
          if (inquiryTablesMissing(err)) {
            return json({ error: INQUIRY_UNAVAILABLE, code: 'INQUIRIES_UNAVAILABLE' }, 503)
          }
          throw err
        }
      }

      return json({ error: `Unknown API endpoint: ${method} ${path}` }, 404)
    } catch (err) {
      if (err instanceof z.ZodError) {
        return json({ error: 'Validation failed.', details: err.flatten() }, 400)
      }
      const client = clientError(err)
      if (client) return json({ error: client.message }, client.status)
      console.error('[api error]', err)
      if (isSellerApiRequest(method, path)) {
        return json({ error: SERVICE_UNAVAILABLE }, 503, { 'Retry-After': '30', 'Cache-Control': 'no-store' })
      }
      return json({ error: UNEXPECTED_SERVER_ERROR }, 500, { 'Cache-Control': 'no-store' })
    }
  },
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname
    if (request.method.toUpperCase() === 'HEAD' && path.startsWith('/api')) {
      if (!isPublicHeadAllowed(path)) {
        const headers = new Headers(json(null).headers)
        headers.delete('Content-Type')
        headers.set('Allow', 'GET')
        return new Response(null, { status: 405, headers })
      }
      // API routes match GET explicitly; answer HEAD through the same handler.
      const response = await router.fetch(new Request(request, { method: 'GET' }), env)
      await response.body?.cancel()
      return new Response(null, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      })
    }
    const response = await router.fetch(request, env)
    return applyLegacyReissue(request, response, env)
  },
}

async function applyLegacyReissue(request: Request, response: Response, env: Env): Promise<Response> {
  const secret = typeof env.SESSION_SECRET === 'string' ? env.SESSION_SECRET.trim() : ''
  if (!secret || response.status === 204) return response
  const authHeader = request.headers.get('authorization') ?? ''
  const hasBearer = authHeader.startsWith('Bearer ')
  const rawToken = hasBearer ? authHeader.slice(7).trim() : getCookie(request, 'bw_sid')
  if (!rawToken) return response
  const verified = await verifySessionToken(rawToken, sessionKeysFromEnv(env))
  if (!verified?.reissueToken) return response
  const headers = new Headers(response.headers)
  headers.set('X-Session-Token', verified.reissueToken)
  const existingCookie = headers.get('Set-Cookie') ?? ''
  if (!hasBearer && !existingCookie.includes('bw_sid=')) {
    headers.append('Set-Cookie', sessionCookie(verified.reissueToken))
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}
