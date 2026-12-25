import type { OrderStatus } from '../types'

export const statusColors: Record<OrderStatus, string> = {
  created: 'var(--text-muted)',
  funded: 'var(--primary-light)',
  in_progress: 'var(--accent)',
  delivered: 'var(--primary-light)',
  revision_requested: 'var(--warning)',
  completed: 'var(--success)',
  disputed: 'var(--warning)',
  refunded: 'var(--error)',
  cancelled: 'var(--error)',
}

export const statusLabels: Record<OrderStatus, string> = {
  created: 'Awaiting Funding',
  funded: 'Funded',
  in_progress: 'In Progress',
  delivered: 'Delivered',
  revision_requested: 'Revision Requested',
  completed: 'Completed',
  disputed: 'Disputed',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}
