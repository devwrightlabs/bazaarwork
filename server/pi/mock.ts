import { nanoid } from 'nanoid'
import type { PiAuthProvider, PiPaymentProvider, PayoutArgs } from './types'

/**
 * Mock identity: the client dev-login sends a chosen username. We derive a stable
 * Pi UID from it so the same username always maps to the same account anchor.
 */
export const mockAuth: PiAuthProvider = {
  mode: 'mock',
  async verify(payload: unknown) {
    const p = (payload ?? {}) as { username?: string; displayName?: string }
    const username = (p.username || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '')
    if (!username || username.length < 3) {
      throw new Error('A username of at least 3 characters is required for mock sign-in.')
    }
    return { piUid: `mock_${username}`, username }
  },
}

/**
 * Mock payments: no real blockchain. Escrow state transitions are driven directly
 * by the order routes; these methods simply succeed and return synthetic ids.
 */
export const mockPayments: PiPaymentProvider = {
  mode: 'mock',
  async approve() {},
  async complete() {},
  async payout(_args: PayoutArgs) {
    return { paymentId: `mock_payout_${nanoid(10)}`, txid: `mock_tx_${nanoid(12)}` }
  },
  async refund(_args: PayoutArgs) {
    return { paymentId: `mock_refund_${nanoid(10)}`, txid: `mock_tx_${nanoid(12)}` }
  },
}
