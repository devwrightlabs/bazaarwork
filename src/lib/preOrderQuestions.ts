// "Ask before you order" question starters for BazaarWork gig pages.
// Buyers often pay before confirming scope, files, or timing. These one-tap
// starters prefill a clear question to the seller. Nothing is sent automatically.

export interface PreOrderQuestion {
  id: string
  label: string
  message: string
}

function cleanTitle(title: string): string {
  const trimmed = (title ?? '').replace(/\s+/g, ' ').trim()
  if (!trimmed) return 'this service'
  return '"' + (trimmed.length > 80 ? trimmed.slice(0, 77) + '...' : trimmed) + '"'
}

function revisionText(revisions: number): string {
  if (!Number.isFinite(revisions) || revisions <= 0) return 'any revisions'
  if (revisions >= 999) return 'unlimited revisions'
  return revisions + ' revision' + (revisions === 1 ? '' : 's')
}

export function estimatedDeliveryDate(deliveryDays: number, from: Date = new Date()): Date | null {
  if (!Number.isFinite(deliveryDays) || deliveryDays <= 0) return null
  const days = Math.min(365, Math.ceil(deliveryDays))
  const date = new Date(from.getTime())
  date.setDate(date.getDate() + days)
  return date
}

export function formatDeliveryDate(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

export function buildPreOrderQuestions(input: {
  gigTitle: string
  packageName: string
  deliveryDays: number
  revisions: number
}): PreOrderQuestion[] {
  const title = cleanTitle(input.gigTitle)
  const pkg = (input.packageName ?? '').replace(/\s+/g, ' ').trim() || 'selected'
  const days = Number.isFinite(input.deliveryDays) && input.deliveryDays > 0 ? Math.ceil(input.deliveryDays) : null
  const delivery = days
    ? 'Can you deliver the ' + pkg + ' package for ' + title + ' within ' + days + ' day' + (days === 1 ? '' : 's') + ' of ordering?'
    : 'How soon can you deliver the ' + pkg + ' package for ' + title + '?'
  return [
    {
      id: 'scope',
      label: 'Does this cover what I need?',
      message: 'Hi! Before I order ' + title + ', does the ' + pkg + ' package cover what I need? Here is what I have in mind: ',
    },
    {
      id: 'files',
      label: 'Which files will I get?',
      message: 'Hi! For ' + title + ', which final files and formats are included in the ' + pkg + ' package?',
    },
    {
      id: 'timing',
      label: 'Can you meet the delivery time?',
      message: 'Hi! ' + delivery,
    },
    {
      id: 'revisions',
      label: 'How do revisions work?',
      message: 'Hi! For ' + title + ', the ' + pkg + ' package lists ' + revisionText(input.revisions) + '. How do revision requests work if I need changes?',
    },
  ]
}
