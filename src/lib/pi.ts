import type { PiMode } from '../types'
import { setDevUsername } from './pi-dev-mock'

export const PI_MODE: PiMode = import.meta.env.VITE_PI_MODE === 'live' ? 'live' : 'mock'

// Re-export so callers can set the dev username without importing pi-dev-mock directly.
export { setDevUsername }

/**
 * Dynamically load the Pi SDK script (live mode only). Resolves once the SDK
 * is available on window.Pi. Safe to call multiple times (idempotent).
 */
let piSdkLoaded = false
function loadPiSdk(): Promise<void> {
  if (piSdkLoaded || window.Pi) {
    piSdkLoaded = true
    return Promise.resolve()
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://sdk.minepi.com/pi-sdk.js'
    script.onload = () => { piSdkLoaded = true; resolve() }
    script.onerror = () => reject(new Error('Failed to load Pi SDK. Make sure you are inside the Pi Browser.'))
    document.head.appendChild(script)
  })
}

function getPi(): NonNullable<Window['Pi']> {
  if (!window.Pi) {
    throw new Error('Pi SDK not found. Open BazaarWork inside the Pi Browser to use live Pi mode.')
  }
  return window.Pi
}

/**
 * Returns the login payload to send to the backend.
 *
 * BOTH mock and live modes now go through window.Pi.authenticate() so the
 * Pi Allow/Deny popup is always exercised (in dev: the app's own pi-dev-mock
 * renders it; in live: the real Pi Browser SDK handles it).
 *
 * - mock/dev: the resolved auth carries username → send `{ username }` to backend
 *   (preserves the exact existing mock-auth contract; e2e unchanged).
 * - live: send `{ accessToken }` to backend as before.
 *
 * Pass `devUsername` (from the Login input) so the dev mock shows the right name.
 * On Deny, the promise rejects → caller shows a graceful error.
 */
export async function getLoginPayload(devUsername?: string): Promise<Record<string, unknown>> {
  // In live mode, ensure the Pi SDK is loaded dynamically before first use.
  if (PI_MODE === 'live') {
    await loadPiSdk()
  }

  const pi = getPi()

  // Tell the dev mock which username to sign in as (no-op in live mode / QA harness).
  if (devUsername) {
    setDevUsername(devUsername)
  }

  await Promise.resolve(pi.init({ version: '2.0' }))
  const auth = await pi.authenticate(['username'], () => {})

  if (PI_MODE === 'mock') {
    // In mock mode the dev-mock resolves with user.username; send that as the
    // backend mock payload (same contract as before; e2e hits the backend directly
    // and this code path is never exercised by the e2e suite).
    return { username: auth.user.username }
  }

  // Live: send the Pi access token for server-side verification.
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
  await loadPiSdk()
  const pi = getPi()
  // Sign-in uses the 'username' scope only; payment capability requires separate
  // 'payments' consent, so request it here right before creating the U2A payment.
  await Promise.resolve(pi.init({ version: '2.0' }))
  await pi.authenticate(['payments'], () => {})
  await new Promise<void>((resolve, reject) => {
    pi.createPayment(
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
