import type { PiAuthProvider, PiPaymentProvider, PayoutArgs } from './types'

const DEFAULT_PI_PLATFORM_ME_URL = 'https://api.minepi.com/v2/me'
const PI_API_BASE = process.env.PI_API_BASE || 'https://api.minepi.com'

export function getPiPlatformMeUrl(): string {
  return process.env.PI_PLATFORM_ME_URL || DEFAULT_PI_PLATFORM_ME_URL
}

export class PiAuthError extends Error {
  status: number
  constructor(message: string, status = 401) {
    super(message)
    this.status = status
  }
}

/**
 * Verify a Pi access token with the Pi Platform API: GET https://api.minepi.com/v2/me
 * using Authorization: Bearer <accessToken>. Trusts ONLY uid and username returned by Pi.
 */
export async function exchangePiAccessToken(
  accessToken: string,
  meUrl: string = getPiPlatformMeUrl(),
): Promise<{ piUid: string; username: string }> {
  const token = typeof accessToken === 'string' ? accessToken.trim() : ''
  if (!token) {
    throw new PiAuthError('Pi authentication requires a valid accessToken.', 401)
  }

  let res: Response
  try {
    res = await fetch(meUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    })
  } catch {
    throw new PiAuthError('Pi authentication service is unreachable.', 401)
  }

  if (res.status !== 200) {
    console.warn('[pi auth] upstream authentication failed', { status: res.status })
    throw new PiAuthError('Pi authentication failed.', 401)
  }

  const data = (await res.json().catch(() => null)) as {
    uid?: unknown
    username?: unknown
  } | null

  const uid = typeof data?.uid === 'string' ? data.uid.trim() : ''
  const username = typeof data?.username === 'string' ? data.username.trim() : ''
  if (!uid || !username) {
    throw new PiAuthError('Pi authentication returned an invalid user identity.', 401)
  }

  return { piUid: uid, username }
}

export const liveAuth: PiAuthProvider = {
  mode: 'live',
  async verify(payload: unknown) {
    const p = (payload ?? {}) as { accessToken?: unknown }
    if (typeof p.accessToken !== 'string' || !p.accessToken.trim()) {
      throw new PiAuthError('Pi sign-in requires a Pi accessToken from the Pi SDK.', 401)
    }
    return exchangePiAccessToken(p.accessToken)
  },
}

function requireApiKey(): string {
  const key = process.env.PI_API_KEY
  if (!key) {
    throw new Error(
      'Live Pi payments require PI_API_KEY (from the Pi Developer Portal). Set it as a secret or keep payments in mock mode.',
    )
  }
  return key
}

async function piFetch(path: string, init: RequestInit) {
  const res = await fetch(`${PI_API_BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Key ${requireApiKey()}`, ...(init.headers || {}) },
  })
  if (!res.ok) throw new Error(`Pi Platform request failed ${path} (${res.status})`)
  return res.json()
}

export const livePayments: PiPaymentProvider = {
  mode: 'live',
  async approve(paymentId: string) {
    await piFetch(`/v2/payments/${paymentId}/approve`, { method: 'POST' })
  },
  async complete(paymentId: string, txid: string) {
    await piFetch(`/v2/payments/${paymentId}/complete`, { method: 'POST', body: JSON.stringify({ txid }) })
  },
  async payout(args: PayoutArgs) {
    const created = (await piFetch('/v2/payments', {
      method: 'POST',
      body: JSON.stringify({
        payment: { amount: args.amountPi, memo: args.memo, metadata: args.metadata, uid: args.uid },
      }),
    })) as { identifier: string }
    return { paymentId: created.identifier }
  },
  async refund(args: PayoutArgs) {
    const created = (await piFetch('/v2/payments', {
      method: 'POST',
      body: JSON.stringify({
        payment: { amount: args.amountPi, memo: args.memo, metadata: { ...args.metadata, refund: true }, uid: args.uid },
      }),
    })) as { identifier: string }
    return { paymentId: created.identifier }
  },
}
