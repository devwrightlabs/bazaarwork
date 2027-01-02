import type { PiMode } from '../types'

export const PI_MODE: PiMode = 'live'

let piInitialized = false

export function hasPiSdk(): boolean {
  return typeof window !== 'undefined' && Boolean(window.Pi)
}

function isPiUrl(value: string | undefined): boolean {
  if (!value) return false
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false
    const host = url.hostname.toLowerCase()
    return host === 'pinet.com' || host.endsWith('.pinet.com') ||
      host === 'minepi.com' || host.endsWith('.minepi.com')
  } catch {
    return false
  }
}

// The Pi SDK is loaded for every visitor, so window.Pi alone does not identify Pi.
export function isPiBrowserEnvironment(): boolean {
  if (typeof window === 'undefined') return false
  const ua = navigator.userAgent || ''
  const ancestors = Array.from(
    (window.location as unknown as { ancestorOrigins?: ArrayLike<string> }).ancestorOrigins ?? [],
  )
  return hasPiSdk() && (
    /PiBrowser/i.test(ua) ||
    isPiUrl(document.referrer) ||
    ancestors.some((origin) => isPiUrl(String(origin))) ||
    isPiUrl(window.location.href)
  )
}

/**
 * True only when this page is running inside sandbox.minepi.com (Pi Developer Portal
 * sandbox). Checks ancestor origins, the referrer, and the hostname.
 */
export function isPiSandbox(): boolean {
  try {
    const origins = Array.from((window.location as unknown as { ancestorOrigins?: ArrayLike<string> }).ancestorOrigins ?? [])
    if (origins.some((o) => String(o).includes('sandbox.minepi.com'))) return true
    if (document.referrer.includes('sandbox.minepi.com')) return true
    return window.location.hostname === 'sandbox.minepi.com'
  } catch {
    return false
  }
}

/** { version: '2.0', sandbox: true } only inside sandbox.minepi.com; otherwise { version: '2.0' } with no sandbox key. */
export function piInitOptions(): { version: '2.0'; sandbox?: true } {
  return isPiSandbox() ? { version: '2.0', sandbox: true } : { version: '2.0' }
}

async function ensurePiInit(): Promise<NonNullable<Window['Pi']>> {
  if (typeof window === 'undefined' || !window.Pi) {
    throw new Error('Please open BazaarWork in the Pi Browser to sign in with Pi.')
  }
  if (!piInitialized) {
    await Promise.resolve(window.Pi.init(piInitOptions()))
    piInitialized = true
  }
  return window.Pi
}

/**
 * Runs official Pi SDK authentication and returns ONLY { accessToken }.
 * Browser-returned uid/username are intentionally ignored; identity comes strictly
 * from server-side Pi Platform GET /v2/me verification.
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
