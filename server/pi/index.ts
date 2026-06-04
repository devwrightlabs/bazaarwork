import type { PiMode, PiAuthProvider, PiPaymentProvider } from './types'
import { mockAuth, mockPayments } from './mock'
import { liveAuth, livePayments } from './live'

export const PI_MODE: PiMode = process.env.PI_MODE === 'live' ? 'live' : 'mock'

export const piAuth: PiAuthProvider = PI_MODE === 'live' ? liveAuth : mockAuth
export const piPayments: PiPaymentProvider = PI_MODE === 'live' ? livePayments : mockPayments

export * from './types'
