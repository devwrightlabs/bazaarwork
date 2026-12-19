import type { PiAuthProvider, PiPaymentProvider, PayoutArgs } from './types'

const DEFAULT_APP_STUDIO_AUTH_URL =
  'https://backend.appstudio-u7cm9zhmha0ruwv8.piappengine.com/pi/auth/v1/login'
const PI_API_BASE = process.env.PI_API_BASE || 'https://api.minepi.com'

export function getAppStudioAuthUrl(): string {
  return process.env.PI_APP_STUDIO_AUTH_URL || DEFAULT_APP_STUDIO_AUTH_URL
}

export class PiAuthError extends Error {
  status: number
  constructor(message: string, status = 401) {
    super(message)
    this.status = status
  }
}

/**
 * Official Pi App Studio server-side token exchange.
 * Sends ONLY { accessToken } to App Studio /pi/auth/v1/login and trusts ONLY
 * user.uid and user.username returned by App Studio. No Pi API key is required.
 */
export async function exchangePiAccessToken(
  accessToken: string,
  authUrl: string = getAppStudioAuthUrl(),
): Promise<{ piUid: string; username: string }> {
  const token = typeof accessToken === 'string' ? accessToken.trim() : ''
  if (!token) {
    throw new PiAuthError('Pi authentication requires a valid accessToken.', 401)
  }

  let res: Response
  try {
    res = await fetch(authUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessToken: token }),
    })
  } catch {
    throw new PiAuthError('Pi App Studio authentication service is unreachable.', 401)
  }

  if (res.status !== 200) {
    throw new PiAuthError(`Pi App Studio authentication failed (${res.status}).`, 401)
  }

  const data = (await res.json().catch(() => null)) as {
    sessionToken?: unknown
    user?: { uid?: unknown; username?: unknown }
  } | null

  const uid = typeof data?.user?.uid === 'string' ? data.user.uid.trim() : ''
  const username = typeof data?.user?.username === 'string' ? data.user.username.trim() : ''
  if (!uid || !username) {
    throw new PiAuthError('Pi App Studio returned an invalid user identity.', 401)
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
