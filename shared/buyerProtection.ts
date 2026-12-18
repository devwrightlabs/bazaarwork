export interface BuyerProtectionOrderInput {
  status: string
  deliveryDays: number
  fundedAt: Date | string | null | undefined
}

export interface BuyerProtectionStatus {
  eligibleForBuyerRefund: boolean
  canCancelUnfunded: boolean
  canOpenDispute: boolean
  isOverdue: boolean
  deadlineAt: string | null
  reason: 'overdue_non_delivery' | 'disputed_order' | null
  summary: string
}

const MS_PER_DAY = 24 * 60 * 60 * 1000

export function getBuyerProtectionStatus(
  order: BuyerProtectionOrderInput,
  now: Date = new Date(),
): BuyerProtectionStatus {
  const fundedDate = order.fundedAt ? new Date(order.fundedAt) : null
  const hasValidFundedDate = fundedDate !== null && !Number.isNaN(fundedDate.getTime())
  const deadlineDate = hasValidFundedDate
    ? new Date(fundedDate.getTime() + Math.max(1, order.deliveryDays) * MS_PER_DAY)
    : null
  const deadlineAt = deadlineDate ? deadlineDate.toISOString() : null

  const isActiveUndelivered = order.status === 'funded' || order.status === 'in_progress'
  const isOverdue = isActiveUndelivered && deadlineDate !== null && now.getTime() >= deadlineDate.getTime()

  if (order.status === 'created') {
    return {
      eligibleForBuyerRefund: false,
      canCancelUnfunded: true,
      canOpenDispute: false,
      isOverdue: false,
      deadlineAt: null,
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
      deadlineAt,
      reason: 'overdue_non_delivery',
      summary: 'Delivery deadline has passed without delivery. You are eligible for an immediate 100% Buyer-Protection escrow refund.',
    }
  }

  if (order.status === 'disputed') {
    return {
      eligibleForBuyerRefund: true,
      canCancelUnfunded: false,
      canOpenDispute: false,
      isOverdue: false,
      deadlineAt,
      reason: 'disputed_order',
      summary: 'This order is under dispute. Under BazaarWork Buyer Protection, you may claim a full escrow refund if the issue cannot be resolved.',
    }
  }

  if (isActiveUndelivered) {
    return {
      eligibleForBuyerRefund: false,
      canCancelUnfunded: false,
      canOpenDispute: true,
      isOverdue: false,
      deadlineAt,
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
      deadlineAt,
      reason: null,
      summary: 'Review the delivery before releasing escrow. If the delivery does not match your order, open a dispute to activate Buyer-Protection refund eligibility.',
    }
  }

  return {
    eligibleForBuyerRefund: false,
    canCancelUnfunded: false,
    canOpenDispute: false,
    isOverdue: false,
    deadlineAt,
    reason: null,
    summary:
      order.status === 'refunded'
        ? 'Escrow has been refunded to the buyer.'
        : order.status === 'cancelled'
          ? 'This order was cancelled before funding.'
          : 'This order is completed and escrow has been released.',
  }
}
