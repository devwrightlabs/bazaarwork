/**
 * Shared Fail-Closed Payment Rail & Support Admin Token Guards.
 *
 * Paid upgrades (Gig Boosts, Verified Pioneer Pro, Featured Bid Boosts) NEVER activate
 * for free in production when PI_API_KEY is unset. They require either:
 *   1. Live Pi payment verification via PI_API_KEY + piPaymentId, OR
 *   2. Redeeming an already-earned active Pro boost credit, OR
 *   3. Explicit dev/test opt-in ALLOW_SIMULATED_PAYMENTS === "true" (MUST remain unset in prod).
 */

export interface PaymentRailEnv {
  PI_API_KEY?: string
  ALLOW_SIMULATED_PAYMENTS?: string
}

export interface PaidRailOptions {
  piPaymentId?: string
  expectedAmountPi: number
  usingCredit?: boolean
  /** Pi uid of the authenticated buyer of the upgrade; when set, the payment must belong to them. */
  expectedPiUid?: string | null
  /** Injectable fetch for deterministic unit tests (defaults to global fetch). */
  fetchImpl?: typeof fetch
  /** Atomic replay guard: returns false if this piPaymentId was already consumed. */
  consumePayment?: (piPaymentId: string) => Promise<boolean>
}

export interface PaidRailCheckResult {
  ok: boolean
  status?: number
  error?: string
  code?: string
  mode?: 'live' | 'credit' | 'simulated'
}

export const PAYMENT_RAIL_UNCONFIGURED_ERROR =
  'Live Pi payment rail is not configured. Paid upgrades are unavailable until live billing is enabled.'

export function isPaidRailConfigured(env: PaymentRailEnv): boolean {
  return Boolean(env.PI_API_KEY?.trim()) || env.ALLOW_SIMULATED_PAYMENTS === 'true'
}

export async function assertPaidRailReady(
  env: PaymentRailEnv,
  opts: PaidRailOptions,
): Promise<PaidRailCheckResult> {
  if (opts.usingCredit) {
    return { ok: true, mode: 'credit' }
  }

  if (env.ALLOW_SIMULATED_PAYMENTS === 'true' && !opts.piPaymentId?.trim()) {
    return { ok: true, mode: 'simulated' }
  }

  const apiKey = env.PI_API_KEY?.trim()
  if (apiKey) {
    const pid = opts.piPaymentId?.trim()
    if (!pid) {
      return {
        ok: false,
        status: 400,
        error: 'A verified Pi payment ID (piPaymentId) is required for live paid upgrades.',
        code: 'PI_PAYMENT_REQUIRED',
      }
    }
    try {
      const doFetch = opts.fetchImpl ?? fetch
      const res = await doFetch(`https://api.minepi.com/v2/payments/${encodeURIComponent(pid)}`, {
        headers: { Authorization: `Key ${apiKey}` },
      })
      if (!res.ok) {
        return {
          ok: false,
          status: 402,
          error: 'Could not verify Pi payment with Pi Network.',
          code: 'PI_PAYMENT_VERIFICATION_FAILED',
        }
      }
      const data = (await res.json()) as {
        amount?: unknown
        user_uid?: unknown
        status?: {
          developer_completed?: boolean
          transaction_verified?: boolean
          cancelled?: boolean
          user_cancelled?: boolean
        } | null
      }
      if (data.status?.cancelled || data.status?.user_cancelled) {
        return { ok: false, status: 402, error: 'Pi payment was cancelled.', code: 'PI_PAYMENT_CANCELLED' }
      }
      if (!Boolean(data.status?.transaction_verified || data.status?.developer_completed)) {
        return {
          ok: false,
          status: 402,
          error: 'Pi payment has not been completed and verified on-chain.',
          code: 'PI_PAYMENT_NOT_COMPLETED',
        }
      }
      if (
        typeof data.amount !== 'number' ||
        !Number.isFinite(data.amount) ||
        data.amount + 1e-6 < opts.expectedAmountPi
      ) {
        return {
          ok: false,
          status: 402,
          error: `Pi payment amount is missing, non-numeric, or less than the required upgrade price (${opts.expectedAmountPi} Pi).`,
          code: 'PI_PAYMENT_UNDERPAID',
        }
      }
      if (
        opts.expectedPiUid &&
        typeof data.user_uid === 'string' &&
        data.user_uid.length > 0 &&
        data.user_uid !== opts.expectedPiUid
      ) {
        return {
          ok: false,
          status: 403,
          error: 'Pi payment belongs to a different Pioneer account.',
          code: 'PI_PAYMENT_USER_MISMATCH',
        }
      }
      if (opts.consumePayment) {
        const consumed = await opts.consumePayment(pid)
        if (!consumed) {
          return {
            ok: false,
            status: 409,
            error: 'This Pi payment ID has already been used for an upgrade.',
            code: 'PI_PAYMENT_ALREADY_USED',
          }
        }
      }
      return { ok: true, mode: 'live' }
    } catch {
      return {
        ok: false,
        status: 502,
        error: 'Pi payment verification service unreachable.',
        code: 'PI_PAYMENT_UPSTREAM_ERROR',
      }
    }
  }

  if (env.ALLOW_SIMULATED_PAYMENTS === 'true') {
    return { ok: true, mode: 'simulated' }
  }

  return {
    ok: false,
    status: 503,
    error: PAYMENT_RAIL_UNCONFIGURED_ERROR,
    code: 'PAYMENT_RAIL_UNCONFIGURED',
  }
}

/** Constant-time string comparison (safe in both Node and Cloudflare Workers). */
export function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder()
  const ba = enc.encode(a)
  const bb = enc.encode(b)
  const len = Math.max(ba.length, bb.length)
  let diff = ba.length ^ bb.length
  for (let i = 0; i < len; i++) {
    diff |= (ba[i] ?? 0) ^ (bb[i] ?? 0)
  }
  return diff === 0
}

export type AdminTokenStatus = 'unconfigured' | 'invalid' | 'valid'

/**
 * Strictly fail-closed check for SUPPORT_ADMIN_TOKEN:
 * - If envToken is unset/empty -> 'unconfigured' (caller MUST return HTTP 503)
 * - If provided header is missing or mismatched -> 'invalid' (caller MUST return HTTP 403)
 * - Otherwise -> 'valid'
 */
export function checkSupportAdminToken(
  envToken: string | undefined,
  headerToken: string | undefined,
  authHeader?: string | undefined,
): AdminTokenStatus {
  const expected = envToken?.trim()
  if (!expected) return 'unconfigured'
  let provided = headerToken?.trim() ?? ''
  if (!provided && authHeader?.toLowerCase().startsWith('bearer ')) {
    provided = authHeader.slice(7).trim()
  }
  if (!provided) return 'invalid'
  return constantTimeEqual(provided, expected) ? 'valid' : 'invalid'
}
