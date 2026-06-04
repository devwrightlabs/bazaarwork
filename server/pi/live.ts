import type { PiAuthProvider, PiPaymentProvider, PayoutArgs } from './types'

const PI_API_BASE = process.env.PI_API_BASE || 'https://api.minepi.com'

function requireApiKey(): string {
  const key = process.env.PI_API_KEY
  if (!key) {
    throw new Error(
      'Live Pi mode requires PI_API_KEY (from the Pi Developer Portal). Set it as a secret or switch PI_MODE=mock.',
    )
  }
  return key
}

/**
 * Live identity verification: the Pi SDK in the Pi Browser produces an accessToken.
 * We confirm it server-side against the Pi Platform /me endpoint.
 */
export const liveAuth: PiAuthProvider = {
  mode: 'live',
  async verify(payload: unknown) {
    const p = (payload ?? {}) as { accessToken?: string }
    if (!p.accessToken) throw new Error('Live sign-in requires a Pi accessToken from the Pi SDK.')
    const res = await fetch(`${PI_API_BASE}/v2/me`, {
      headers: { Authorization: `Bearer ${p.accessToken}` },
    })
    if (!res.ok) throw new Error(`Pi /me verification failed (${res.status}).`)
    const me = (await res.json()) as { uid: string; username: string }
    return { piUid: me.uid, username: me.username }
  },
}

async function piFetch(path: string, init: RequestInit) {
  const res = await fetch(`${PI_API_BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Key ${requireApiKey()}`, ...(init.headers || {}) },
  })
  if (!res.ok) throw new Error(`Pi Platform request failed ${path} (${res.status})`)
  return res.json()
}

/**
 * Live payments use the Pi Platform API. Funding (U2A) is approved/completed here;
 * payouts/refunds (A2U) are created server-side. A2U also requires the app wallet
 * private key + Pi server SDK to sign and submit the transaction in production.
 */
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
