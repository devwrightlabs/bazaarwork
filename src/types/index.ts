export type FreelancerStatus = 'none' | 'pending' | 'approved' | 'rejected'

export type OrderStatus =
  | 'created'
  | 'funded'
  | 'in_progress'
  | 'delivered'
  | 'completed'
  | 'disputed'
  | 'refunded'
  | 'cancelled'

export type EscrowStatus = 'awaiting_funding' | 'held' | 'released' | 'refunded'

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
  premium: GigPackage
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
  skills: string[]
  level: string
  responseTime: string
  sellerRating: number
  sellerReviewCount: number
  clientRating: number
  clientReviewCount: number
  completedOrders: number
}

export interface SessionUser extends PublicUser {
  isClient: boolean
  piUid: string
  portfolio: { title: string; url: string }[]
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

export interface Order {
  id: string
  gigId: string
  buyerId: string
  sellerId: string
  packageTier: 'basic' | 'standard' | 'premium'
  title: string
  amountPi: number
  deliveryDays: number
  requirements: string
  status: OrderStatus
  deliveryNote: string | null
  disputeReason: string | null
  createdAt: string
  fundedAt: string | null
  deliveredAt: string | null
  disputedAt?: string | null
  completedAt: string | null
  gig?: Gig
  buyer?: PublicUser
  seller?: PublicUser
  escrow?: EscrowInfo | null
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
