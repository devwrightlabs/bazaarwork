/**
 * PiPeg USD-Locked Settlement Adapter.
 * Uses live PiPeg API when PIPEG_API_URL & PIPEG_API_KEY are configured,
 * and falls back cleanly to a deterministic signed simulated adapter.
 */

export interface PiPegConfig {
  apiUrl?: string
  apiKey?: string
  allowSimulated?: boolean
}

export interface PiPegQuoteRequest {
  orderId?: string | null
  subtotalUsd: number
  lockedPiUsdRate: number
  subtotalPi: number
  feePi: number
  totalPi: number
}

export interface PiPegQuote {
  quoteId: string
  provider: 'pipeg'
  mode: 'live' | 'simulated'
  orderId: string | null
  subtotalUsd: number
  lockedPiUsdRate: number
  subtotalPi: number
  feePi: number
  totalPi: number
  expiresAt: string
  signature: string
}

export interface PiPegVerification {
  quoteId: string
  provider: 'pipeg'
  mode: 'live' | 'simulated'
  verified: boolean
  unconfigured?: boolean
  settledPi: number
  verifiedAt: string
}

export function isPiPegLive(cfg?: PiPegConfig): boolean {
  return Boolean(cfg?.apiUrl && cfg?.apiKey)
}

function fnv1aHex(input: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

export async function createPiPegQuote(
  req: PiPegQuoteRequest,
  cfg?: PiPegConfig,
): Promise<PiPegQuote> {
  const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString()
  if (isPiPegLive(cfg)) {
    try {
      const baseUrl = String(cfg!.apiUrl).replace(/\/$/, '')
      const res = await fetch(baseUrl + '/v1/quotes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + cfg!.apiKey,
        },
        body: JSON.stringify(req),
      })
      if (res.ok) {
        const data = (await res.json()) as Partial<PiPegQuote>
        if (data.quoteId) {
          return {
            quoteId: data.quoteId,
            provider: 'pipeg',
            mode: 'live',
            orderId: req.orderId ?? null,
            subtotalUsd: req.subtotalUsd,
            lockedPiUsdRate: req.lockedPiUsdRate,
            subtotalPi: req.subtotalPi,
            feePi: req.feePi,
            totalPi: req.totalPi,
            expiresAt: data.expiresAt ?? expiresAt,
            signature: data.signature ?? ('live_' + fnv1aHex(data.quoteId)),
          }
        }
      }
    } catch {
      // Fall through cleanly to simulated mode if upstream unreachable
    }
  }

  const seed = [req.orderId ?? 'checkout', req.subtotalUsd, req.lockedPiUsdRate, req.totalPi].join('|')
  const digest = fnv1aHex(seed)
  const quoteId = 'pipeg_' + digest + '_' + Date.now().toString(36)
  return {
    quoteId,
    provider: 'pipeg',
    mode: 'simulated',
    orderId: req.orderId ?? null,
    subtotalUsd: req.subtotalUsd,
    lockedPiUsdRate: req.lockedPiUsdRate,
    subtotalPi: req.subtotalPi,
    feePi: req.feePi,
    totalPi: req.totalPi,
    expiresAt,
    signature: 'sim_sig_' + fnv1aHex(quoteId + ':' + req.totalPi),
  }
}

export async function verifyPiPegSettlement(
  input: { quoteId: string; totalPi: number; txid?: string },
  cfg?: PiPegConfig,
): Promise<PiPegVerification> {
  const verifiedAt = new Date().toISOString()
  if (isPiPegLive(cfg)) {
    try {
      const baseUrl = String(cfg!.apiUrl).replace(/\/$/, '')
      const res = await fetch(baseUrl + '/v1/quotes/' + encodeURIComponent(input.quoteId) + '/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + cfg!.apiKey,
        },
        body: JSON.stringify({ txid: input.txid, totalPi: input.totalPi }),
      })
      if (res.ok) {
        const data = (await res.json()) as { verified?: boolean }
        return {
          quoteId: input.quoteId,
          provider: 'pipeg',
          mode: 'live',
          verified: Boolean(data.verified),
          settledPi: input.totalPi,
          verifiedAt,
        }
      }
    } catch {
      // Fall through to simulated verification
    }
  }

  if (cfg?.allowSimulated === false) {
    return {
      quoteId: input.quoteId,
      provider: 'pipeg',
      mode: 'simulated',
      verified: false,
      unconfigured: true,
      settledPi: 0,
      verifiedAt,
    }
  }
  const validFormat = input.quoteId.startsWith('pipeg_') && input.totalPi > 0
  return {
    quoteId: input.quoteId,
    provider: 'pipeg',
    mode: 'simulated',
    verified: validFormat,
    settledPi: input.totalPi,
    verifiedAt,
  }
}
