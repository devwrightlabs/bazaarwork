import type { PublicUser } from '../types'

export function deliveryLabel(user: Pick<PublicUser, 'totalDeliveredOrders' | 'onTimeDeliveryScore'>): string {
  return (user.totalDeliveredOrders ?? 0) > 0
    ? (user.onTimeDeliveryScore ?? 100) + '% On-Time Delivery Score'
    : 'No deliveries yet'
}
