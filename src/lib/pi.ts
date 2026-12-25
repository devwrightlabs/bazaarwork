import type { PiMode } from '../types'

export const PI_MODE: PiMode = 'live'

let piInitialized = false

export function hasPiSdk(): boolean {
  return typeof window !== 'undefined' && Boolean(window.Pi)
}

export function isPiBrowserEnvironment(): boolean {
  if (typeof window === 'undefined') return false
  const ua = navigator.userAgent || ''
  const inIframe = (() => {
    try {
      return window.self !== window.top
    } catch {
      return true
    }
  })()
  return hasPiSdk() && (/PiBrowser/i.test(ua) || inIframe || /pinet.com|minepi.com/i.test(document.referrer || ''))
}

async function ensurePiInit(): Promise<NonNullable<Window['Pi']>> {
  if (typeof window === 'undefined' || !window.Pi) {
    throw new Error('Please open BazaarWork in the Pi Browser to sign in with Pi.')
  }
  if (!piInitialized) {
    // Official Pi SDK v2.0 spec: do NOT pass sandbox (auto-detected by Pi SDK).
    await Promise.resolve(window.Pi.init({ version: '2.0' }))
    piInitialized = true
  }
  return window.Pi
}

/**
 * Runs official Pi SDK authentication and returns ONLY { accessToken }.
 * Browser-returned uid/username are intentionally ignored; identity comes strictly
 * from server-side Pi App Studio /pi/auth/v1/login exchange.
 */
export const PI_AUTH_TIMEOUT_MS = 4_000
/** Snappy timeout for visitors outside Pi Browser / PiNet (regular Chrome/Safari). */
export const PI_AUTH_TIMEOUT_OUTSIDE_PI_BROWSER_MS = 4_000
export const PI_BROWSER_REQUIRED_MSG = 'Please open BazaarWork in the Pi Browser to sign in with Pi.'

export async function authenticateWithPi(
  timeoutMs = isPiBrowserEnvironment() ? PI_AUTH_TIMEOUT_MS : PI_AUTH_TIMEOUT_OUTSIDE_PI_BROWSER_MS,
): Promise<{ accessToken: string }> {
  const pi = await ensurePiInit()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const auth = await Promise.race([
      pi.authenticate(['username'], () => {}),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(PI_BROWSER_REQUIRED_MSG)), timeoutMs)
      }),
    ])
    if (!auth?.accessToken) {
      throw new Error('Pi authentication did not return an accessToken.')
    }
    return { accessToken: auth.accessToken }
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

/**
 * Drives escrow funding. In mock payment mode this completes directly;
 * when live Pi payments are enabled, uses Pi SDK createPayment.
 */
export async function fundEscrowPayment(args: {
  orderId: string
  amountPi: number
  title: string
  approve: (paymentId: string) => Promise<void>
  complete: (paymentId: string, txid: string) => Promise<void>
}): Promise<void> {
  if (import.meta.env.VITE_PI_PAYMENTS_MODE !== 'live') {
    await args.complete('', '')
    return
  }
  const pi = await ensurePiInit()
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
