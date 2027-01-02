import type { PublicUser } from '../types'

type DeliveryUser = Pick<PublicUser, 'totalDeliveredOrders' | 'onTimeDeliveryScore'>

export function onTimeScore(user: DeliveryUser): number | null {
  if ((user.totalDeliveredOrders ?? 0) <= 0) return null
  const score = user.onTimeDeliveryScore
  return typeof score === 'number' && Number.isFinite(score) ? score : null
}

export function deliveryLabel(user: DeliveryUser): string {
  if ((user.totalDeliveredOrders ?? 0) <= 0) return 'No deliveries yet'
  const score = onTimeScore(user)
  return score === null ? 'On-time rate not yet available' : score + '% On-Time Delivery Score'
}
