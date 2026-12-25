/**
 * USD-pegged pricing & live Pi/USD conversion lock for BazaarWork.
 * Working conservative baseline from Pi Idea Vetter report: 1 Pi ≈ $0.0526 ($1 ≈ 19.01 Pi).
 * External price feeds are strictly read-only and cached; tests can set a deterministic override.
 */

import { fromMicroPi } from './fees'

export const DEFAULT_PI_USD_RATE = 0.0526
export const RATE_LOCK_WINDOW_MS = 15 * 60 * 1000 // 15-minute checkout lock

export interface PiUsdRateQuote {
  piUsdRate: number
  usdPerPi: number
  piPerUsd: number
  source: 'live_coingecko' | 'configured_fallback' | 'test_override'
  fetchedAt: string
  lockWindowMinutes: number
}

let cachedQuote: { quote: PiUsdRateQuote; expiresAtMs: number } | null = null
let testRateOverride: number | null = null

export function setTestPiUsdRate(rate: number | null): void {
  testRateOverride = rate
  cachedQuote = null
}

export function buildRateQuote(piUsdRate: number, source: PiUsdRateQuote['source']): PiUsdRateQuote {
  const safeRate = Number.isFinite(piUsdRate) && piUsdRate > 0 ? Number(piUsdRate.toFixed(6)) : DEFAULT_PI_USD_RATE
  return {
    piUsdRate: safeRate,
    usdPerPi: safeRate,
    piPerUsd: Number((1 / safeRate).toFixed(4)),
    source,
    fetchedAt: new Date().toISOString(),
    lockWindowMinutes: Math.round(RATE_LOCK_WINDOW_MS / 60_000),
  }
}

/**
 * Convert a USD amount to exact Pi at a given piUsdRate (USD per 1 Pi),
 * using integer micro-USD / micro-Pi half-up math rounded to 2 decimal places (0.01 Pi).
 */
export function usdToLockedPi(usdAmount: number, piUsdRate: number): number {
  if (!Number.isFinite(usdAmount) || usdAmount <= 0) {
    throw new Error(`Invalid USD amount: ${usdAmount}`)
  }
  if (!Number.isFinite(piUsdRate) || piUsdRate <= 0) {
    throw new Error(`Invalid Pi/USD rate: ${piUsdRate}`)
  }
  // Scale USD by 1e6 and rate by 1e6; compute centi-Pi (0.01 Pi) with exact BigInt half-up rounding
  const usdMicro = BigInt(Math.round(usdAmount * 1_000_000))
  const rateMicro = BigInt(Math.round(piUsdRate * 1_000_000))
  const centiPi = (usdMicro * 100n + rateMicro / 2n) / rateMicro
  const microPi = Number(centiPi * 10_000n)
  return fromMicroPi(microPi)
}

/**
 * Fetch live Pi/USD rate with 60s in-memory cache and safe fallback.
 * Never throws; always returns a valid PiUsdRateQuote.
 */
export async function getPiUsdRate(options?: {
  fallbackRate?: number | string | null
  disableLiveFetch?: boolean
}): Promise<PiUsdRateQuote> {
  if (testRateOverride !== null) {
    return buildRateQuote(testRateOverride, 'test_override')
  }
  const now = Date.now()
  if (cachedQuote && cachedQuote.expiresAtMs > now) {
    return cachedQuote.quote
  }

  const envFallback =
    options?.fallbackRate !== undefined && options?.fallbackRate !== null && options?.fallbackRate !== ''
      ? Number(options.fallbackRate)
      : DEFAULT_PI_USD_RATE
  const safeFallback = Number.isFinite(envFallback) && envFallback > 0 ? envFallback : DEFAULT_PI_USD_RATE

  if (!options?.disableLiveFetch) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 3000)
      try {
        const res = await fetch(
          'https://api.coingecko.com/api/v3/simple/price?ids=pi-network&vs_currencies=usd',
          { signal: controller.signal, headers: { Accept: 'application/json' } },
        )
        if (res.ok) {
          const data = (await res.json()) as { 'pi-network'?: { usd?: number } }
          const usd = data?.['pi-network']?.usd
          if (typeof usd === 'number' && Number.isFinite(usd) && usd > 0) {
            const quote = buildRateQuote(usd, 'live_coingecko')
            cachedQuote = { quote, expiresAtMs: now + 60_000 }
            return quote
          }
        }
      } finally {
        clearTimeout(timer)
      }
    } catch {
      /* fall through to configured fallback */
    }
  }

  const fallbackQuote = buildRateQuote(safeFallback, 'configured_fallback')
  cachedQuote = { quote: fallbackQuote, expiresAtMs: now + 30_000 }
  return fallbackQuote
}
