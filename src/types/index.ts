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
  onTimeDeliveryScore?: number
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
  packages: GigPackages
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
