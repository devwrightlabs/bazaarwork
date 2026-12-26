/**
 * Public PegPay pricing client shared by Express and the Cloudflare Worker.
 * Prefers the PEGPAY service binding (https://pi-gateway.internal) to avoid
 * Cloudflare Error 1042, then falls back to the public PegPay HTTP API.
 * Read-only. Never enables paid upgrades.
 */

export const DEFAULT_PEGPAY_PUBLIC_API_URL = 'https://pi-gateway-app.pages.dev'
export const PEGPAY_SERVICE_ORIGIN = 'https://pi-gateway.internal'
export const PEGPAY_CACHE_TTL_MS = 900_000
export const PEGPAY_FALLBACK_RATE = 0.0526
export const PEGPAY_ATTRIBUTION = 'Powered by PegPay'

export type PegPaySource = 'service-binding' | 'upstream' | 'cache' | 'fallback'

export interface PegPayBinding {
  fetch: typeof fetch
}

export interface PegPayEnv {
  PEGPAY?: PegPayBinding
  PEGPAY_API_URL?: string
  PEGPAY_API_KEY?: string
  PEGPAYAPIKEY?: string
  PIPEG_API_URL?: string
  PIPEG_API_KEY?: string
}

export interface PegPayPriceResult {
  piUsdRate: number
  rateUsdPerPi: number
  fetchedAt: string
  cacheTtlMs: number
  source: PegPaySource
  degraded: boolean
  attribution: typeof PEGPAY_ATTRIBUTION
}

interface CacheEntry {
  rate: number
  fetchedAtMs: number
  source: 'service-binding' | 'upstream'
}

const cache = new Map<string, CacheEntry>()

export function resetPegPayCache(): void {
  cache.clear()
}

export function parsePegPayRate(json: unknown): number | null {
  if (!json || typeof json !== 'object') return null
  const data = json as Record<string, unknown>
  const raw = data.piUsdRate ?? data.priceUsd ?? data.piUsd ?? data.price ?? data.rate
  const rate = typeof raw === 'string' || typeof raw === 'number' ? Number(raw) : NaN
  return Number.isFinite(rate) && rate > 0 ? rate : null
}

function apiKeyOf(env: PegPayEnv): string {
  return String(env.PEGPAY_API_KEY || env.PEGPAYAPIKEY || env.PIPEG_API_KEY || '').trim()
}

function configOf(env: PegPayEnv) {
  const useBinding = Boolean(env.PEGPAY && typeof env.PEGPAY.fetch === 'function')
  const rawUrl = String(env.PEGPAY_API_URL || env.PIPEG_API_URL || '').trim()
  const fallbackUrl = (rawUrl || DEFAULT_PEGPAY_PUBLIC_API_URL).replace(/\/+$/, '')
  return {
    useBinding,
    baseUrl: useBinding ? PEGPAY_SERVICE_ORIGIN : fallbackUrl,
    cacheKey: useBinding ? 'service:PEGPAY' : fallbackUrl,
    apiKey: apiKeyOf(env),
    liveSource: (useBinding ? 'service-binding' : 'upstream') as 'service-binding' | 'upstream',
  }
}

async function pegpayFetch(env: PegPayEnv, url: string, init: RequestInit): Promise<Response> {
  const cfg = configOf(env)
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : null
  try {
    const reqInit = { ...init, signal: ctrl ? ctrl.signal : undefined }
    if (cfg.useBinding && env.PEGPAY) return await env.PEGPAY.fetch(url, reqInit)
    return await fetch(url, reqInit)
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function fetchLiveRate(env: PegPayEnv): Promise<{ rate: number; source: 'service-binding' | 'upstream' } | null> {
  const cfg = configOf(env)
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (cfg.apiKey) headers.Authorization = 'Bearer ' + cfg.apiKey
  try {
    const res = await pegpayFetch(env, cfg.baseUrl + '/v1/dashboard/price', { method: 'GET', headers })
    if (!res || !res.ok) return null
    const json = await res.json().catch(() => null)
    const rate = parsePegPayRate(json)
    if (!rate) return null
    return { rate, source: cfg.liveSource }
  } catch {
    return null
  }
}

function result(rate: number, fetchedAtMs: number, source: PegPaySource, degraded: boolean): PegPayPriceResult {
  return {
    piUsdRate: rate,
    rateUsdPerPi: rate,
    fetchedAt: new Date(fetchedAtMs).toISOString(),
    cacheTtlMs: PEGPAY_CACHE_TTL_MS,
    source,
    degraded,
    attribution: PEGPAY_ATTRIBUTION,
  }
}

export async function getPegPayPrice(env: PegPayEnv, refresh = false): Promise<PegPayPriceResult> {
  const cfg = configOf(env)
  const now = Date.now()
  const cached = cache.get(cfg.cacheKey)
  if (!refresh && cached && now - cached.fetchedAtMs <= PEGPAY_CACHE_TTL_MS && cached.rate > 0) {
    return result(cached.rate, cached.fetchedAtMs, 'cache', false)
  }
  const live = await fetchLiveRate(env)
  if (live) {
    cache.set(cfg.cacheKey, { rate: live.rate, fetchedAtMs: now, source: live.source })
    return result(live.rate, now, live.source, false)
  }
  if (cached && cached.rate > 0) {
    return result(cached.rate, cached.fetchedAtMs, 'cache', true)
  }
  return result(PEGPAY_FALLBACK_RATE, now, 'fallback', true)
}

function roundPi(usdAmount: number, rate: number): number {
  const pi = usdAmount / rate
  return Math.round(pi * 10000) / 10000
}

export async function quotePegPayUsd(
  env: PegPayEnv,
  input: { usdAmount?: unknown; usdCents?: unknown },
  refresh = false,
): Promise<(PegPayPriceResult & { usdAmount: number; piAmount: number }) | { error: string }> {
  let usdAmount: number | null = null
  if (input.usdAmount !== undefined && input.usdAmount !== null && input.usdAmount !== '') {
    usdAmount = Number(input.usdAmount)
  } else if (input.usdCents !== undefined && input.usdCents !== null && input.usdCents !== '') {
    usdAmount = Number(input.usdCents) / 100
  }
  if (usdAmount === null || !Number.isFinite(usdAmount) || usdAmount <= 0 || usdAmount > 100000) {
    return { error: 'Provide a positive usdAmount or usdCents.' }
  }
  usdAmount = Math.round(usdAmount * 100) / 100

  const cfg = configOf(env)
  if (cfg.apiKey) {
    try {
      const res = await pegpayFetch(env, cfg.baseUrl + '/v1/quotes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: 'Bearer ' + cfg.apiKey,
        },
        body: JSON.stringify({ usdAmount }),
      })
      if (res.ok) {
        const json = await res.json().catch(() => null) as Record<string, unknown> | null
        const rate = parsePegPayRate(json)
        const piRaw = json && (json.piAmount ?? json.amountPi)
        const piAmount = typeof piRaw === 'number' || typeof piRaw === 'string' ? Number(piRaw) : NaN
        if (rate && Number.isFinite(piAmount) && piAmount > 0) {
          const now = Date.now()
          cache.set(cfg.cacheKey, { rate, fetchedAtMs: now, source: cfg.liveSource })
          return {
            ...result(rate, now, cfg.liveSource, false),
            usdAmount,
            piAmount: Math.round(piAmount * 10000) / 10000,
          }
        }
      }
    } catch {
      /* fall through to public price */
    }
  }

  const price = await getPegPayPrice(env, refresh)
  return {
    ...price,
    usdAmount,
    piAmount: roundPi(usdAmount, price.piUsdRate),
  }
}

export const MILESTONE_SPLITS: Record<2 | 3 | 4, number[]> = {
  2: [50, 50],
  3: [30, 40, 30],
  4: [25, 25, 25, 25],
}

export function splitMilestonePi(amountPi: number, count: 2 | 3 | 4): number[] {
  const splits = MILESTONE_SPLITS[count]
  const totalMicro = Math.round(amountPi * 1_000_000)
  const parts: number[] = []
  let used = 0
  for (let i = 0; i < splits.length; i++) {
    if (i === splits.length - 1) {
      parts.push((totalMicro - used) / 1_000_000)
    } else {
      const micro = Math.round((totalMicro * splits[i]) / 100)
      used += micro
      parts.push(micro / 1_000_000)
    }
  }
  return parts
}

export function buyerServiceFeePi(amountPi: number): number {
  return Math.round(amountPi * 0.05 * 1_000_000) / 1_000_000
}

export function formatPiAmount(amountPi: number): string {
  const rounded = Math.round(amountPi * 10000) / 10000
  const text = Number.isInteger(rounded) ? String(rounded) : String(rounded)
  return text + ' Pi'
}
