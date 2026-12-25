export const DISPUTE_REVIEW_WINDOW_HOURS = 48

export const PROTECTED_SHOWCASE_SELLERS = new Set([
  'alexrivera',
  'priyasharma',
  'marcochen',
  'fatimaalrashid',
  'lucasmoreira',
  'davidkim',
])

export interface BuyerProtectionOrderInput {
  status: string
  deliveryDays: number
  fundedAt: Date | string | null | undefined
  deliveredAt?: Date | string | null | undefined
  disputedAt?: Date | string | null | undefined
}

export interface BuyerProtectionStatus {
  eligibleForBuyerRefund: boolean
  canCancelUnfunded: boolean
  canOpenDispute: boolean
  isOverdue: boolean
  inReviewWindow: boolean
  deadlineAt: string | null
  reviewWindowEndsAt: string | null
  reason: 'overdue_non_delivery' | 'disputed_order' | 'dispute_review_window' | null
  summary: string
}

const MS_PER_HOUR = 60 * 60 * 1000
const MS_PER_DAY = 24 * MS_PER_HOUR

function toValidDate(val: Date | string | null | undefined): Date | null {
  if (!val) return null
  const d = new Date(val)
  return Number.isNaN(d.getTime()) ? null : d
}

export function getBuyerProtectionStatus(
  order: BuyerProtectionOrderInput,
  now: Date = new Date(),
): BuyerProtectionStatus {
  const fundedDate = toValidDate(order.fundedAt)
  const deliveredDate = toValidDate(order.deliveredAt)
  const disputedDate = toValidDate(order.disputedAt)

  const deadlineDate = fundedDate
    ? new Date(fundedDate.getTime() + Math.max(1, order.deliveryDays) * MS_PER_DAY)
    : null
  const deadlineAt = deadlineDate ? deadlineDate.toISOString() : null

  const isActiveUndelivered =
    (order.status === 'funded' || order.status === 'in_progress' || order.status === 'revision_requested') && deliveredDate === null
  const isOverdue = isActiveUndelivered && deadlineDate !== null && now.getTime() >= deadlineDate.getTime()

  if (order.status === 'created') {
    return {
      eligibleForBuyerRefund: false,
      canCancelUnfunded: true,
      canOpenDispute: false,
      isOverdue: false,
      inReviewWindow: false,
      deadlineAt: null,
      reviewWindowEndsAt: null,
      reason: null,
      summary: 'Escrow has not been funded yet. You may cancel this order at no cost.',
    }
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
      reason: 'overdue_non_delivery',
      summary: 'Delivery deadline has passed without delivery. You are eligible for an immediate 100% Buyer-Protection escrow refund.',
    }
  }

  if (order.status === 'disputed') {
    // If work was already delivered, enforce a 48-hour seller-response / review window before buyer self-refund
    if (deliveredDate !== null) {
      const reviewStart = disputedDate ?? now
      const reviewEnd = new Date(reviewStart.getTime() + DISPUTE_REVIEW_WINDOW_HOURS * MS_PER_HOUR)
      const reviewWindowEndsAt = reviewEnd.toISOString()
      if (now.getTime() < reviewEnd.getTime()) {
        return {
          eligibleForBuyerRefund: false,
          canCancelUnfunded: false,
          canOpenDispute: false,
          isOverdue: false,
          inReviewWindow: true,
          deadlineAt,
          reviewWindowEndsAt,
          reason: 'dispute_review_window',
          summary: `Delivered orders under dispute require a ${DISPUTE_REVIEW_WINDOW_HOURS}-hour seller-response and review window before buyer self-refund unlocks (unlocks ${reviewWindowEndsAt}).`,
        }
      }
      return {
        eligibleForBuyerRefund: true,
        canCancelUnfunded: false,
        canOpenDispute: false,
        isOverdue: false,
        inReviewWindow: false,
        deadlineAt,
        reviewWindowEndsAt,
        reason: 'disputed_order',
        summary: 'The 48-hour dispute review window has elapsed without resolution. You may now claim a full Buyer-Protection escrow refund.',
      }
    }

    // Undelivered order under dispute: buyer can claim Buyer-Protection refund directly
    return {
      eligibleForBuyerRefund: true,
      canCancelUnfunded: false,
      canOpenDispute: false,
      isOverdue: false,
      inReviewWindow: false,
      deadlineAt,
      reviewWindowEndsAt: null,
      reason: 'disputed_order',
      summary: 'This undelivered order is under dispute. Under BazaarWork Buyer Protection, you may claim a full escrow refund.',
    }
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
      summary: 'Your Pi is held in escrow. If the seller misses the delivery deadline or fails to meet requirements, you can open a dispute or claim an automatic overdue refund.',
    }
  }

  if (order.status === 'delivered') {
    return {
      eligibleForBuyerRefund: false,
      canCancelUnfunded: false,
      canOpenDispute: true,
      isOverdue: false,
      inReviewWindow: false,
      deadlineAt,
      reviewWindowEndsAt: null,
      reason: null,
      summary: `Review the delivery before releasing escrow. If the delivery does not match your order, open a dispute (subject to a ${DISPUTE_REVIEW_WINDOW_HOURS}-hour seller-response review window).`,
    }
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
    summary:
      order.status === 'refunded'
        ? 'Escrow has been refunded to the buyer.'
        : order.status === 'cancelled'
          ? 'This order was cancelled before funding.'
          : 'This order is completed and escrow has been released.',
  }
}
