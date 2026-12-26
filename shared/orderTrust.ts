/** Order trust helpers for extra-work proposals, quiet check-ins, and chat safety. */

export const STROOPS_PER_PI = 10_000_000n
export const BUYER_FEE_BPS = 500n

export interface ExtraRequestLine {
  id: string
  label: string
  extraPi: string
  extraDays: number
}

export interface ExtraRequestTotals {
  originalStroops: bigint
  extraStroops: bigint
  buyerFeeStroops: bigint
  freelancerCommissionStroops: bigint
  extraTotalStroops: bigint
  newTotalStroops: bigint
  addedDays: number
  originalPi: string
  extraPi: string
  buyerFeePi: string
  freelancerCommissionPi: string
  extraTotalPi: string
  newTotalPi: string
}

export function piToStroops(value: string | number): bigint {
  const raw = typeof value === 'number' ? value.toFixed(8) : String(value).trim()
  if (!raw || raw === '.') return 0n
  const negative = raw.startsWith('-')
  const clean = negative ? raw.slice(1) : raw
  if (!/^\d*(\.\d*)?$/.test(clean)) return 0n
  const [whole = '0', frac = ''] = clean.split('.')
  const fracPadded = (frac + '00000000').slice(0, 8)
  let stroops = BigInt(whole || '0') * STROOPS_PER_PI + BigInt(fracPadded.slice(0, 7) || '0')
  if (Number(fracPadded[7] ?? '0') >= 5) stroops += 1n
  return negative ? -stroops : stroops
}

export function stroopsToPi(stroops: bigint): string {
  const negative = stroops < 0n
  const abs = negative ? -stroops : stroops
  const whole = abs / STROOPS_PER_PI
  const frac = abs % STROOPS_PER_PI
  const fracStr = frac.toString().padStart(7, '0').replace(/0+$/, '')
  const text = fracStr ? whole.toString() + '.' + fracStr : whole.toString()
  return (negative ? '-' : '') + text
}

export function formatPiLabel(stroops: bigint): string {
  return stroopsToPi(stroops) + ' Pi'
}

function feeOn(stroops: bigint): bigint {
  if (stroops <= 0n) return 0n
  return (stroops * BUYER_FEE_BPS + 5000n) / 10000n
}

export function computeExtraRequestTotals(
  originalPi: string | number,
  lines: ExtraRequestLine[],
): ExtraRequestTotals {
  const originalStroops = piToStroops(originalPi)
  let extraStroops = 0n
  let addedDays = 0
  for (const line of lines) {
    const amount = piToStroops(line.extraPi)
    if (amount > 0n) extraStroops += amount
    if (Number.isFinite(line.extraDays) && line.extraDays > 0) addedDays += Math.trunc(line.extraDays)
  }
  const buyerFeeStroops = feeOn(extraStroops)
  const extraTotalStroops = extraStroops + buyerFeeStroops
  const newTotalStroops = originalStroops + extraTotalStroops
  return {
    originalStroops,
    extraStroops,
    buyerFeeStroops,
    freelancerCommissionStroops: 0n,
    extraTotalStroops,
    newTotalStroops,
    addedDays,
    originalPi: stroopsToPi(originalStroops),
    extraPi: stroopsToPi(extraStroops),
    buyerFeePi: stroopsToPi(buyerFeeStroops),
    freelancerCommissionPi: '0',
    extraTotalPi: stroopsToPi(extraTotalStroops),
    newTotalPi: stroopsToPi(newTotalStroops),
  }
}

export function formatExtraRequestProposal(
  originalPi: string | number,
  lines: ExtraRequestLine[],
): string {
  const totals = computeExtraRequestTotals(originalPi, lines)
  const rows = [
    'Extra request proposal',
    'Original order ' + totals.originalPi + ' Pi',
  ]
  for (const line of lines) {
    const label = line.label.trim() || 'Extra work'
    rows.push('- ' + label + ': +' + stroopsToPi(piToStroops(line.extraPi)) + ' Pi, +' + Math.max(0, Math.trunc(line.extraDays || 0)) + ' day(s)')
  }
  rows.push('Extra +' + totals.extraPi + ' Pi')
  rows.push('5% buyer fee on extra +' + totals.buyerFeePi + ' Pi')
  rows.push('Freelancer commission: 0 Pi')
  rows.push('New total ' + totals.newTotalPi + ' Pi')
  rows.push('Added delivery days: ' + totals.addedDays)
  rows.push('Original order terms stay unchanged until the buyer accepts.')
  rows.push('Powered by PegPay')
  return rows.join('\n')
}

export function looksLikeNewRequest(text: string): boolean {
  return /\b(can you also|could you also|one more|also add|extra request)\b/i.test(text)
}

export const QUIET_THRESHOLD_MS = 48 * 60 * 60 * 1000
export const DUE_SOON_MS = 24 * 60 * 60 * 1000

export interface QuietCheckInput {
  status: string
  createdAt: string
  fundedAt?: string | null
  deliveredAt?: string | null
  deliveryDays: number
  lastMessageAt?: string | null
  now?: number
}

export interface QuietCheckResult {
  active: boolean
  quiet: boolean
  dueSoon: boolean
  overdue: boolean
  deliveredWaiting: boolean
  showStrip: boolean
  headline: string
  detail: string
  dueAt: string | null
}

const ACTIVE = new Set(['funded', 'in_progress', 'delivered', 'revision_requested'])

export function evaluateGoneQuiet(input: QuietCheckInput): QuietCheckResult {
  const now = input.now ?? Date.now()
  const active = ACTIVE.has(input.status)
  const start = Date.parse(input.fundedAt || input.createdAt)
  const due = Number.isFinite(start) ? start + Math.max(0, input.deliveryDays) * 24 * 60 * 60 * 1000 : NaN
  const stamps = [input.lastMessageAt, input.deliveredAt, input.fundedAt, input.createdAt]
    .map((value) => (value ? Date.parse(value) : NaN))
    .filter((value) => Number.isFinite(value))
  const lastActivity = stamps.length ? Math.max(...stamps) : now
  const quiet = active && now - lastActivity >= QUIET_THRESHOLD_MS
  const deliveredWaiting = input.status === 'delivered'
  const overdue = active && Number.isFinite(due) && now > due && input.status !== 'delivered'
  const dueSoon = active && Number.isFinite(due) && !overdue && due - now <= DUE_SOON_MS && due >= now
  const showStrip = active && (quiet || dueSoon || overdue || deliveredWaiting)
  let headline = 'Delivery check-in'
  let detail = 'A short check-in can keep this order moving.'
  if (deliveredWaiting) {
    headline = 'Delivered · waiting on buyer'
    detail = 'The delivery is in. A polite check-in can confirm the buyer has seen it.'
  } else if (overdue) {
    headline = 'Expected delivery date has passed'
    detail = 'The expected delivery window has passed. Check in without changing the order.'
  } else if (dueSoon) {
    headline = 'Delivery date is coming up'
    detail = 'The expected delivery date is within a day. Confirm the timeline if useful.'
  } else if (quiet) {
    headline = 'This order has been quiet'
    detail = 'There has been no recent update. A friendly check-in is optional.'
  }
  return {
    active,
    quiet,
    dueSoon,
    overdue,
    deliveredWaiting,
    showStrip,
    headline,
    detail,
    dueAt: Number.isFinite(due) ? new Date(due).toISOString() : null,
  }
}

export const NUDGE_TEMPLATES = [
  {
    id: 'progress',
    label: 'Friendly progress check',
    body: 'Hi, just checking in on progress for this order. Let me know if everything is on track.',
  },
  {
    id: 'timeline',
    label: 'Confirm delivery timeline',
    body: 'Hi, could you confirm the expected delivery timeline for this order?',
  },
  {
    id: 'input',
    label: 'Ask if any input is needed',
    body: 'Hi, checking whether you need any input from me to keep this order moving.',
  },
] as const

export type ChatSafetyKind = 'off_platform' | 'upfront_fee' | 'passphrase'

export interface ChatSafetyResult {
  risky: boolean
  kinds: ChatSafetyKind[]
  messages: string[]
}

const OFF_PLATFORM = [
  /\bwhats\s*app\b/i,
  /\btelegram\b/i,
  /t\.me\//i,
  /@telegram\b/i,
  /\bdiscord\b/i,
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  /(?:\+?\d[\d\s().-]{7,}\d)/,
  /\b(paypal|venmo|cash\s*app|cashapp|zelle)\b/i,
]

const UPFRONT = [
  /send upfront/i,
  /pay deposit first/i,
  /direct wallet/i,
  /outside bazaarwork/i,
  /advance fee/i,
  /pay before order/i,
  /upfront fee/i,
]

const PASSPHRASE = [
  /passphrase/i,
  /24[-\s]?words?/i,
  /seed phrase/i,
  /secret key/i,
  /recovery phrase/i,
  /wallet words/i,
]

export function detectChatSafetyRisks(text: string): ChatSafetyResult {
  const value = text || ''
  const kinds: ChatSafetyKind[] = []
  const messages: string[] = []
  if (PASSPHRASE.some((re) => re.test(value))) {
    kinds.push('passphrase')
    messages.push('Never share your 24-word Pi passphrase — BazaarWork and Pi Network will never ask for it.')
  }
  if (UPFRONT.some((re) => re.test(value))) {
    kinds.push('upfront_fee')
    messages.push('This message asks you to pay a fee or move off BazaarWork. Real clients never charge you to apply or start.')
  }
  if (OFF_PLATFORM.some((re) => re.test(value))) {
    kinds.push('off_platform')
    messages.push('Keep communication and Pi payments inside BazaarWork.')
  }
  return { risky: kinds.length > 0, kinds, messages }
}
