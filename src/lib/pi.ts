import type { PiMode } from '../types'

export const PI_MODE: PiMode = import.meta.env.VITE_PI_MODE === 'live' ? 'live' : 'mock'

interface PiAuthResult {
  accessToken: string
  user: { uid: string; username: string }
}

interface PiPaymentData {
  amount: number
  memo: string
  metadata: Record<string, unknown>
}

interface PiPaymentCallbacks {
  onReadyForServerApproval: (paymentId: string) => void
  onReadyForServerCompletion: (paymentId: string, txid: string) => void
  onCancel: (paymentId: string) => void
  onError: (error: Error, payment?: unknown) => void
}

interface PiSDK {
  init: (config: { version: string; sandbox?: boolean }) => Promise<void> | void
  authenticate: (
    scopes: string[],
    onIncompletePaymentFound: (payment: unknown) => void,
  ) => Promise<PiAuthResult>
  createPayment: (data: PiPaymentData, callbacks: PiPaymentCallbacks) => void
}

declare global {
  interface Window {
    Pi?: PiSDK
  }
}

function getPi(): PiSDK {
  if (!window.Pi) {
    throw new Error('Pi SDK not found. Open BazaarWork inside the Pi Browser to use live Pi mode.')
  }
  return window.Pi
}

/**
 * Returns the login payload to send to the backend.
 * - mock: a chosen username (dev login)
 * - live: a Pi accessToken obtained from the Pi SDK in the Pi Browser
 */
export async function getLoginPayload(mockUsername?: string): Promise<Record<string, unknown>> {
  if (PI_MODE === 'mock') {
    return { username: mockUsername ?? '' }
  }
  const Pi = getPi()
  // Pi.init resolves a Promise once the SDK is fully ready; await it before authenticating.
  await Promise.resolve(Pi.init({ version: '2.0' }))
  const auth = await Pi.authenticate(['username'], () => {})
  return { accessToken: auth.accessToken }
}

/**
 * Drives escrow funding. In mock mode this resolves immediately and the caller
 * simply hits the fund endpoint. In live mode it runs the Pi U2A payment flow.
 */
export async function fundEscrowPayment(args: {
  orderId: string
  amountPi: number
  title: string
  approve: (paymentId: string) => Promise<void>
  complete: (paymentId: string, txid: string) => Promise<void>
}): Promise<void> {
  if (PI_MODE === 'mock') {
    await args.complete('', '')
    return
  }
  const Pi = getPi()
  // Sign-in uses the 'username' scope only; payment capability requires separate
  // 'payments' consent, so request it here right before creating the U2A payment.
  await Promise.resolve(Pi.init({ version: '2.0' }))
  await Pi.authenticate(['payments'], () => {})
  await new Promise<void>((resolve, reject) => {
    Pi.createPayment(
      {
        amount: args.amountPi,
        memo: `BazaarWork escrow for ${args.title}`,
        metadata: { orderId: args.orderId },
      },
      {
        onReadyForServerApproval: (paymentId) => {
          args.approve(paymentId).catch(reject)
        },
        onReadyForServerCompletion: (paymentId, txid) => {
          args.complete(paymentId, txid).then(resolve).catch(reject)
        },
        onCancel: () => reject(new Error('Payment cancelled.')),
        onError: (error) => reject(error),
      },
    )
  })
}
