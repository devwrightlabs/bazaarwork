export type PiMode = 'mock' | 'live'

export interface PiAuthResult {
  piUid: string
  username: string
}

export interface PiAuthProvider {
  mode: PiMode
  /** Verify a sign-in payload coming from the client and return the canonical Pi identity. */
  verify(payload: unknown): Promise<PiAuthResult>
}

export interface PayoutArgs {
  uid: string
  amountPi: number
  memo: string
  metadata: Record<string, unknown>
}

export interface PiPaymentProvider {
  mode: PiMode
  /** Server-side approval of a user-to-app (U2A) escrow funding payment. */
  approve(paymentId: string): Promise<void>
  /** Server-side completion of a U2A escrow funding payment. */
  complete(paymentId: string, txid: string): Promise<void>
  /** App-to-user (A2U) payout releasing escrow to the seller. */
  payout(args: PayoutArgs): Promise<{ paymentId: string; txid?: string }>
  /** App-to-user (A2U) refund returning escrow to the buyer. */
  refund(args: PayoutArgs): Promise<{ paymentId: string; txid?: string }>
}
