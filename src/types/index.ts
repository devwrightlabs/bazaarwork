export type FreelancerStatus = 'none' | 'pending' | 'approved' | 'rejected'

export type OrderStatus =
  | 'created'
  | 'funded'
  | 'in_progress'
  | 'delivered'
  | 'revision_requested'
  | 'completed'
  | 'disputed'
  | 'refunded'
  | 'cancelled'

export type EscrowStatus = 'awaiting_funding' | 'held' | 'released' | 'refunded'

export type MilestoneStatus = 'pending' | 'funded' | 'submitted' | 'approved' | 'released'

export interface GigPackage {
  name: string
  description: string
  price: number
  priceUsd?: number
  deliveryDays: number
  revisions: number
  features: string[]
}

export interface GigPackages {
  basic: GigPackage
  standard: GigPackage
  pro: GigPackage
  premium?: GigPackage
}

export interface PortfolioItem {
  id?: string
  title: string
  description?: string
  category?: string
  imageUrl?: string
  linkUrl?: string
  url?: string
}

export interface PublicUser {
  id: string
  username: string
  displayName: string
  avatar: string
  bio: string
  country: string
  isFreelancer: boolean
  freelancerStatus: FreelancerStatus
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
  onTimeDeliveryScore?: number | null
  onTimeOrders?: number
  totalDeliveredOrders?: number
}

export interface SessionUser extends PublicUser {
  isClient: boolean
  piUid: string
  portfolio: PortfolioItem[]
}

export interface Gig {
  id: string
  sellerId: string
  title: string
  description: string
  category: string
  image: string
  tags: string[]
  pricingMode?: 'pi_fixed' | 'usd_pegged'
  packages: GigPackages
  isSponsored?: boolean
  sponsoredPlacement?: 'category_pin' | 'homepage_spotlight' | null
  boostId?: string | null
  boostImpressions?: number
  boostClicks?: number
  deliveryDays: number
  active: boolean
  featured: boolean
  rating: number
  reviewCount: number
  createdAt: string
  seller: PublicUser
}

export interface GigReview {
  id: string
  rating: number
  comment: string
  createdAt: string
  authorName: string
  authorAvatar: string
}

export interface UserReview extends GigReview {
  role: 'client' | 'freelancer'
  reviewerRole?: 'buyer' | 'seller'
}

export interface EscrowInfo {
  id: string
  status: EscrowStatus
  amountPi: number
  subtotalPi?: number
  feeBps?: number
  platformFeePi?: number
  totalPi?: number
  subtotalUsd?: number | null
  lockedPiUsdRate?: number | null
  rateLockedAt?: string | null
  rateLockExpiresAt?: string | null
  provider: string
  fundedAt: string | null
  releasedAt: string | null
  refundedAt: string | null
}

export interface OrderMilestone {
  id: string
  orderId: string
  position: number
  title: string
  description: string
  amountPi: number
  dueDays: number
  status: MilestoneStatus
  deliverableNote: string | null
  submittedAt: string | null
  approvedAt: string | null
  releasedAt: string | null
  createdAt: string
}

export interface Order {
  id: string
  gigId: string
  buyerId: string
  sellerId: string
  packageTier: 'basic' | 'standard' | 'pro' | 'premium'
  title: string
  amountPi: number
  subtotalPi?: number
  feeBps?: number
  platformFeePi?: number
  totalPi?: number
  subtotalUsd?: number | null
  lockedPiUsdRate?: number | null
  rateLockedAt?: string | null
  rateLockExpiresAt?: string | null
  deliveryDays: number
  requirements: string
  status: OrderStatus
  deliveryNote: string | null
  disputeReason: string | null
  revisionCount?: number
  maxRevisions?: number
  revisionNote?: string | null
  revisionRequestedAt?: string | null
  createdAt: string
  fundedAt: string | null
  deliveredAt: string | null
  disputedAt?: string | null
  completedAt: string | null
  gig?: Gig
  buyer?: PublicUser
  seller?: PublicUser
  escrow?: EscrowInfo | null
  milestones?: OrderMilestone[]
  buyerProtection?: {
    eligibleForBuyerRefund: boolean
    canCancelUnfunded: boolean
    canOpenDispute: boolean
    isOverdue: boolean
    inReviewWindow?: boolean
    deadlineAt: string | null
    reviewWindowEndsAt?: string | null
    reason: 'overdue_non_delivery' | 'disputed_order' | 'dispute_review_window' | null
    summary: string
  }
}

export interface InquiryAttachment {
  name: string
  mimeType: string
  size: number
  url: string
}

export interface InquiryMessage {
  id: string
  inquiryId: string
  senderId: string
  body: string
  attachments: InquiryAttachment[]
  createdAt: string
}

export interface InquiryThread {
  id: string
  gigId: string | null
  buyerId: string
  sellerId: string
  createdAt: string
  updatedAt: string
  buyer?: PublicUser
  seller?: PublicUser
  gig?: { id: string; title: string; image: string }
  lastMessage?: InquiryMessage | null
  messageCount?: number
}

export interface Category {
  id: string
  name: string
  icon: string
  slug: string
  gigCount: number
}

export type PiMode = 'mock' | 'live'

export type GigSort = 'newest' | 'budget_asc' | 'budget_desc' | 'rating'

export interface SavedGig {
  id: string
  userId: string
  gigId: string
  savedAt: string
}

export interface PiUsdRateQuote {
  piUsdRate: number
  usdPerPi: number
  piPerUsd: number
  source: 'live_coingecko' | 'configured_fallback' | 'test_override'
  fetchedAt: string
  lockWindowMinutes: number
}

export interface OrderDeliverable {
  id: string
  orderId: string
  filename: string
  mimeType: string
  sizeBytes: number
  previewWatermarkedUrl: string
  watermarkText: string
  locked: boolean
  canDownloadOriginal?: boolean
  downloadUrl?: string | null
  unlockedAt: string | null
  createdAt: string
}

export interface GigBoost {
  id: string
  gigId: string
  sellerId: string
  placement: 'category_pin' | 'homepage_spotlight'
  pricePi: number
  impressions: number
  clicks: number
  startsAt: string
  expiresAt: string
  status: 'active' | 'expired'
  createdAt: string
}

export interface ProSubscription {
  id: string
  userId: string
  plan: 'verified_pioneer_pro'
  pricePi: number
  boostCreditsRemaining: number
  startsAt: string
  expiresAt: string
  status: 'active' | 'expired'
}

export interface JobBrief {
  id: string
  buyerId: string
  title: string
  description: string
  category: string
  budgetPi: number
  budgetUsd: number | null
  status: 'open' | 'closed'
  createdAt: string
  buyer?: PublicUser
  proposalCount?: number
}

export interface BriefProposal {
  id: string
  briefId: string
  freelancerId: string
  coverLetter: string
  bidPi: number
  deliveryDays: number
  featured: boolean
  boostedAt: string | null
  createdAt: string
  freelancer?: PublicUser
}

export interface PlatformRevenueSummary {
  totalPlatformRevenuePi: number
  pendingRevenuePi: number
  totalGmvPi: number
  transactionCount: number
  feeBps: number
  freelancerCommissionBps: 0
  bySource: Record<
    'buyer_service_fee' | 'gig_boost' | 'pro_subscription' | 'bid_boost',
    { revenuePi: number; gmvPi: number; count: number }
  >
  recentEntries: Array<{
    id: string
    orderId: string | null
    revenueSource: string
    subtotalPi: number
    feePi: number
    totalPi: number
    status: string
    createdAt: string
  }>
}

export interface Retainer {
  id: string
  gigId: string
  buyerId: string
  sellerId: string
  title: string
  monthlySubtotalPi: number
  feeBps: number
  platformFeePi: number
  totalMonthlyPi: number
  billingCycleDays: number
  cyclesCompleted: number
  status: 'active' | 'paused' | 'cancelled'
  nextBillingAt: string
  createdAt: string
}

export interface DisputeEvent {
  id: string
  orderId: string
  actorId: string
  actorRole: 'buyer' | 'seller' | 'system'
  eventType: 'dispute_opened' | 'evidence_submitted' | 'seller_response' | 'revision_requested' | 'resolved'
  summary: string
  evidenceUrl?: string | null
  evidenceHash?: string | null
  createdAt: string
}

export interface OrderMessage {
  id: string
  orderId: string
  senderId: string
  body: string
  contactRedacted: boolean
  createdAt: string
}

export interface PiPegQuote {
  quoteId: string
  provider: 'pipeg'
  mode: 'live' | 'simulated'
  orderId: string | null
  subtotalUsd: number
  lockedPiUsdRate: number
  subtotalPi: number
  feePi: number
  totalPi: number
  expiresAt: string
  signature: string
}

export interface SupportItem {
  id: string
  kind: 'bug' | 'feature' | 'ticket'
  visibility: 'public' | 'private'
  title: string
  description: string
  category: string
  status: 'open' | 'triaged' | 'in_progress' | 'resolved' | 'closed'
  authorId: string | null
  authorUsername: string
  contactEmail: string | null
  upvoteCount: number
  adminNote: string | null
  createdAt: string
  updatedAt: string
}

export interface BillingStatus {
  paidUpgradesAvailable: boolean
  mode: 'live' | 'simulated' | 'unconfigured'
}
