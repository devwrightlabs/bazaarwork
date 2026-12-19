/**
 * Exact integer micro-Pi monetization math for BazaarWork.
 * 1 Pi = 1,000,000 micro-Pi. All fee calculations use BigInt half-up rounding
 * so there is ZERO IEEE-754 floating-point drift.
 *
 * Core guarantee: Freelancer commission is ALWAYS 0% (freelancer receives 100% of subtotalPi).
 */

export const MICRO_PI_SCALE = 1_000_000
export const DEFAULT_PLATFORM_FEE_BPS = 500 // 5.00% buyer-side service fee

export type RevenueSource =
  | 'buyer_service_fee'
  | 'gig_boost'
  | 'pro_subscription'
  | 'bid_boost'

export type LedgerStatus = 'pending' | 'collected' | 'refunded'

export const GIG_BOOST_PRICES_PI = {
  category_pin: 38,
  homepage_spotlight: 95,
} as const

export const GIG_BOOST_DURATION_DAYS = 7
export const PRO_SUBSCRIPTION_PRICE_PI = 190
export const PRO_SUBSCRIPTION_DURATION_DAYS = 30
export const PRO_SUBSCRIPTION_INCLUDED_BOOST_CREDITS = 2
export const BID_BOOST_PRICE_PI = 15

export interface BuyerFeeBreakdown {
  subtotalMicroPi: number
  feeBps: number
  feeMicroPi: number
  totalMicroPi: number
  subtotalPi: number
  feePi: number
  totalPi: number
  freelancerPayoutPi: number
  freelancerCommissionBps: 0
}

/** Parse PLATFORM_FEE_BPS env var safely, defaulting to 500 (5%). */
export function getConfiguredFeeBps(raw?: string | number | null): number {
  if (raw === undefined || raw === null || raw === '') return DEFAULT_PLATFORM_FEE_BPS
  const n = typeof raw === 'number' ? raw : Number.parseInt(String(raw).trim(), 10)
  if (!Number.isFinite(n) || n < 0 || n > 5000) return DEFAULT_PLATFORM_FEE_BPS
  return Math.trunc(n)
}

/** Convert a decimal Pi amount to exact integer micro-Pi using half-up string/decimal scaling. */
export function toMicroPi(piAmount: number): number {
  if (!Number.isFinite(piAmount) || piAmount < 0) {
    throw new Error(`Invalid Pi amount: ${piAmount}`)
  }
  // Use fixed 8-decimal string parsing to avoid binary float multiplication drift (e.g. 19.99 * 1e6)
  const fixed = piAmount.toFixed(8)
  const [wholeStr, fracStr = ''] = fixed.split('.')
  const microStr = fracStr.slice(0, 6).padEnd(6, '0')
  const roundDigit = Number(fracStr[6] ?? '0')
  let micro = BigInt(wholeStr) * BigInt(MICRO_PI_SCALE) + BigInt(microStr)
  if (roundDigit >= 5) micro += 1n
  return Number(micro)
}

/** Convert integer micro-Pi back to clean decimal Pi (up to 6 decimal places, no trailing noise). */
export function fromMicroPi(microPi: number): number {
  const safe = Math.round(microPi)
  return Number((safe / MICRO_PI_SCALE).toFixed(6))
}

/**
 * Compute exact buyer-side service fee using BigInt half-up division:
 *   feeMicroPi = floor((subtotalMicroPi * feeBps + 5000) / 10000)
 * Freelancer always receives 100% of subtotalPi (0% seller commission).
 */
export function calculateBuyerFee(subtotalPi: number, feeBps = DEFAULT_PLATFORM_FEE_BPS): BuyerFeeBreakdown {
  const bps = getConfiguredFeeBps(feeBps)
  const subtotalMicro = BigInt(toMicroPi(subtotalPi))
  const feeMicro = (subtotalMicro * BigInt(bps) + 5000n) / 10000n
  const totalMicro = subtotalMicro + feeMicro

  const subtotalMicroPi = Number(subtotalMicro)
  const feeMicroPi = Number(feeMicro)
  const totalMicroPi = Number(totalMicro)
  const exactSubtotalPi = fromMicroPi(subtotalMicroPi)

  return {
    subtotalMicroPi,
    feeBps: bps,
    feeMicroPi,
    totalMicroPi,
    subtotalPi: exactSubtotalPi,
    feePi: fromMicroPi(feeMicroPi),
    totalPi: fromMicroPi(totalMicroPi),
    freelancerPayoutPi: exactSubtotalPi,
    freelancerCommissionBps: 0,
  }
}

/** Sum an array of integer micro-Pi amounts and return exact decimal Pi. */
export function sumMicroPiToPi(microAmounts: number[]): number {
  let total = 0n
  for (const m of microAmounts) {
    total += BigInt(Math.round(m))
  }
  return fromMicroPi(Number(total))
}
