import { publishAuthChange } from './authSync'
import type { FeatureFlagRow, FeatureFlagAuditRow, ProposalTemplate } from '../../shared/featureFlags'
import type {
  Category,
  Gig,
  GigReview,
  GigSort,
  InquiryAttachment,
  InquiryMessage,
  InquiryThread,
  Order,
  OrderMilestone,
  OrderDeliverable,
  PiUsdRateQuote,
  PlatformRevenueSummary,
  GigBoost,
  ProSubscription,
  JobBrief,
  BriefProposal,
  Retainer,
  DisputeEvent,
  OrderMessage,
  PiPegQuote,
  SupportItem,
  BillingStatus,
  PortfolioItem,
  PublicUser,
  SessionUser,
  UserReview,
} from '../types'

const BASE = '/api'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

const SESSION_TOKEN_KEY = 'bw_session_token'

export function getStoredSessionToken(): string | null {
  try {
    return localStorage.getItem(SESSION_TOKEN_KEY) || sessionStorage.getItem(SESSION_TOKEN_KEY)
  } catch {
    try {
      return sessionStorage.getItem(SESSION_TOKEN_KEY)
    } catch {
      return null
    }
  }
}

export function setStoredSessionToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(SESSION_TOKEN_KEY, token)
    else localStorage.removeItem(SESSION_TOKEN_KEY)
  } catch {
    /* ignore storage errors in restricted WebViews */
  }
  if (token) {
    try { sessionStorage.setItem(SESSION_TOKEN_KEY, token) } catch { /* ignore */ }
  } else {
    clearTabSessionToken()
  }
}

// A different tab changed the session. Remove only this tab's fallback token
// without overwriting the shared token that the other tab may have written.
export function clearTabSessionToken(): void {
  try {
    sessionStorage.removeItem(SESSION_TOKEN_KEY)
  } catch {
    /* ignore */
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (options.body) headers['Content-Type'] = 'application/json'
  const token = getStoredSessionToken()
  if (token) headers['Authorization'] = `Bearer ${token}`
  // Custom header lets cookie-only mutations pass the CSRF guard.
  headers['X-Requested-With'] = 'BazaarWork'

  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    ...options,
    headers: { ...headers, ...(options.headers as Record<string, string> | undefined) },
  })
  const reissued = res.headers.get('X-Session-Token')
  // Store a legacy upgrade only if this request's credential is still current.
  if (reissued && token !== null && token === getStoredSessionToken()) {
    setStoredSessionToken(reissued)
  }
  const text = await res.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch (err) {
      // Preserve the HTTP status when an error response (for example a gateway error) is not JSON.
      if (res.ok) throw err
    }
  }
  if (!res.ok) {
    if (res.status === 401 && token === getStoredSessionToken()) {
      // A delayed 401 from an earlier session must not clear a newer one.
      setStoredSessionToken(null)
      if (token !== null) publishAuthChange({ type: 'signout' })
    }
    const error = typeof data === 'object' && data !== null && 'error' in data ? data.error : undefined
    throw new ApiError(typeof error === 'string' && error ? error : `Request failed (${res.status})`, res.status)
  }
  return data as T
}

export const api = {
  // auth (Pi Auth ONLY — sends ONLY { accessToken })
  me: async () => {
    const token = getStoredSessionToken()
    const res = await request<{ user: SessionUser | null; piMode: 'mock' | 'live'; sessionVersion?: string; sessionToken?: string }>('/auth/me')
    if (res.sessionToken && token !== null && token === getStoredSessionToken()) {
      setStoredSessionToken(res.sessionToken)
    }
    return res
  },
  loginPi: async (accessToken: string) => {
    const res = await request<{ user: SessionUser; sessionToken?: string; sessionVersion?: string; piMode: 'mock' | 'live' }>('/auth/pi', {
      method: 'POST',
      body: JSON.stringify({ accessToken }),
    })
    if (res.sessionToken) setStoredSessionToken(res.sessionToken)
    return res
  },
  logout: async () => {
    setStoredSessionToken(null)
    return request<{ ok: true }>('/auth/logout', { method: 'POST' })
  },
  updateProfile: (
    patch: Partial<{
      displayName: string
      bio: string
      country: string
      avatar: string
      shopName: string
      skills: string[]
      verifiedSkills: string[]
      portfolio: PortfolioItem[]
      isClient: boolean
    }>,
  ) => request<{ user: SessionUser }>('/me/profile', { method: 'PUT', body: JSON.stringify(patch) }),

  // freelancer onboarding
  applyFreelancer: (data: { shopName: string; bio: string; skills: string[]; portfolio: PortfolioItem[] }) =>
    request<{ user: SessionUser }>('/freelancer/apply', { method: 'POST', body: JSON.stringify(data) }),
  runVetting: () => request<{ user: SessionUser; vetting: { status: string } }>('/freelancer/vet', { method: 'POST' }),

  // catalog
  categories: () => request<Category[]>('/categories'),
  gigs: (params: { category?: string; q?: string; minBudget?: number; maxBudget?: number; sort?: GigSort } = {}, signal?: AbortSignal) => {
    const qs = new URLSearchParams()
    if (params.category) qs.set('category', params.category)
    if (params.q) qs.set('q', params.q)
    if (params.minBudget != null) qs.set('minBudget', String(params.minBudget))
    if (params.maxBudget != null) qs.set('maxBudget', String(params.maxBudget))
    if (params.sort) qs.set('sort', params.sort)
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return request<Gig[]>(`/gigs${suffix}`, signal ? { signal } : {})
  },
  gig: (id: string) => request<Gig & { reviews: GigReview[] }>(`/gigs/${id}`),
  myGigs: () => request<Gig[]>('/me/gigs'),
  createGig: (data: unknown) => request<{ gig: Gig }>('/gigs', { method: 'POST', body: JSON.stringify(data) }),

  // saved gigs
  savedGigs: () => request<Gig[]>('/me/saved'),
  savedGigIds: () => request<string[]>('/me/saved/ids'),
  saveGig: (gigId: string) =>
    request<{ saved: true; gigId: string }>(`/me/saved/${encodeURIComponent(gigId)}`, { method: 'POST' }),
  unsaveGig: (gigId: string) =>
    request<{ saved: false; gigId: string }>(`/me/saved/${encodeURIComponent(gigId)}`, { method: 'DELETE' }),

  // users / sellers
  user: (id: string, signal?: AbortSignal) => request<{ user: PublicUser; gigs: Gig[]; reviews: UserReview[] }>(`/sellers/${encodeURIComponent(id)}`, signal ? { signal } : {}),

  // orders
  orders: () => request<{ asBuyer: Order[]; asSeller: Order[] }>('/orders'),
  order: (id: string) => request<{ order: Order }>(`/orders/${id}`),
  createOrder: (data: {
    gigId: string
    packageTier: string
    requirements: string
    milestones?: { title: string; description?: string; amountPi: number; dueDays: number }[]
  }) => request<{ order: Order; piMode: 'mock' | 'live' }>('/orders', { method: 'POST', body: JSON.stringify(data) }),
  approvePayment: (id: string, paymentId: string) =>
    request<{ ok: true }>(`/orders/${id}/approve-payment`, { method: 'POST', body: JSON.stringify({ paymentId }) }),
  fundOrder: (id: string, body: { paymentId?: string; txid?: string } = {}) =>
    request<{ order: Order }>(`/orders/${id}/fund`, { method: 'POST', body: JSON.stringify(body) }),
  deliverOrder: (id: string, deliveryNote: string) =>
    request<{ order: Order }>(`/orders/${id}/deliver`, { method: 'POST', body: JSON.stringify({ deliveryNote }) }),
  requestRevision: (id: string, note: string) =>
    request<{ order: Order }>(`/orders/${id}/request-revision`, { method: 'POST', body: JSON.stringify({ note }) }),
  completeOrder: (id: string) => request<{ order: Order }>(`/orders/${id}/complete`, { method: 'POST' }),
  rebookOrder: (id: string) => request<{ order: Order }>(`/orders/${id}/rebook`, { method: 'POST' }),
  cancelOrder: (id: string) => request<{ order: Order }>(`/orders/${id}/cancel`, { method: 'POST' }),
  disputeOrder: (id: string, reason: string) =>
    request<{ order: Order }>(`/orders/${id}/dispute`, { method: 'POST', body: JSON.stringify({ reason }) }),
  refundOrder: (id: string, reason?: string) =>
    request<{ order: Order; refundInitiator?: 'seller' | 'buyer_protection' }>(`/orders/${id}/refund`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    }),
  reviewOrder: (id: string, rating: number, comment: string) =>
    request<{ review: unknown }>(`/orders/${id}/review`, { method: 'POST', body: JSON.stringify({ rating, comment }) }),

  // order milestones
  milestones: (orderId: string) => request<{ milestones: OrderMilestone[] }>(`/orders/${orderId}/milestones`),
  submitMilestone: (orderId: string, milestoneId: string, deliverableNote: string) =>
    request<{ milestone: OrderMilestone }>(`/orders/${orderId}/milestones/${milestoneId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ deliverableNote }),
    }),
  approveMilestone: (orderId: string, milestoneId: string) =>
    request<{ milestone: OrderMilestone; orderCompleted: boolean; order: Order }>(
      `/orders/${orderId}/milestones/${milestoneId}/approve`,
      { method: 'POST' },
    ),

  // pre-booking inquiries
  startInquiry: (data: {
    gigId?: string
    sellerId: string
    message?: string
    attachments?: InquiryAttachment[]
  }) => request<{ inquiry: InquiryThread; message: InquiryMessage | null; contactRedacted?: boolean }>('/inquiries', { method: 'POST', body: JSON.stringify(data) }),
  inquiries: () => request<{ inquiries: InquiryThread[] }>('/inquiries'),
  inquiryMessages: (inquiryId: string) =>
    request<{ inquiry: InquiryThread; messages: InquiryMessage[] }>(`/inquiries/${inquiryId}/messages`),
  sendInquiryMessage: (inquiryId: string, body: string, attachments: InquiryAttachment[] = []) =>
    request<{ message: InquiryMessage; contactRedacted?: boolean }>(`/inquiries/${inquiryId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body, attachments }),
    }),

  // Feature 1: Platform Revenue Ledger
  platformRevenue: () => request<PlatformRevenueSummary>('/platform/revenue'),

  // Feature 2: Watermarked Deliverable Locker
  deliverables: (orderId: string) =>
    request<{ locked: boolean; deliverables: OrderDeliverable[] }>(`/orders/${orderId}/deliverables`),
  uploadDeliverable: (orderId: string, data: { filename: string; mimeType: string; data: string }) =>
    request<{ deliverable: OrderDeliverable }>(`/orders/${orderId}/deliverables`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  downloadDeliverable: (orderId: string, deliverableId: string) =>
    request<{ id: string; filename: string; mimeType: string; originalFileData: string }>(
      `/orders/${orderId}/deliverables/${deliverableId}/download`,
    ),

  // Feature 3: Live Pi/USD Rate
  piUsdRate: () => request<PiUsdRateQuote>('/rates/pi-usd'),

  // Feature 4: Seller Advertising & Visibility Suite
  boostGig: (data: { gigId: string; placement: 'category_pin' | 'homepage_spotlight'; useProCredit?: boolean }) =>
    request<{ boost: GigBoost; usedCredit: boolean }>('/boosts/gigs', { method: 'POST', body: JSON.stringify(data) }),
  myBoosts: () => request<{ boosts: GigBoost[] }>('/boosts/gigs/me'),
  recordBoostImpression: (boostId: string) =>
    request<{ ok: true }>(`/boosts/gigs/${boostId}/impression`, { method: 'POST' }),
  recordBoostClick: (boostId: string) =>
    request<{ ok: true }>(`/boosts/gigs/${boostId}/click`, { method: 'POST' }),
  proSubscription: () =>
    request<{ active: boolean; subscription: ProSubscription | null; planPricePi: number; includedBoostCredits: number }>(
      '/subscriptions/pro/me',
    ),
  subscribePro: () => request<{ subscription: ProSubscription }>('/subscriptions/pro', { method: 'POST' }),
  briefs: () => request<{ briefs: JobBrief[] }>('/briefs'),
  brief: (id: string) => request<{ brief: JobBrief; proposals: BriefProposal[] }>(`/briefs/${id}`),
  createBrief: (data: { title: string; description: string; category: string; budgetPi: number; budgetUsd?: number }) =>
    request<{ brief: JobBrief }>('/briefs', { method: 'POST', body: JSON.stringify(data) }),
  submitProposal: (briefId: string, data: { coverLetter: string; bidPi: number; deliveryDays: number }) =>
    request<{ proposal: BriefProposal }>(`/briefs/${briefId}/proposals`, { method: 'POST', body: JSON.stringify(data) }),
  boostProposal: (briefId: string, proposalId: string, useProCredit = false) =>
    request<{ proposal: BriefProposal; pricePi: number; usedCredit: boolean }>(
      `/briefs/${briefId}/proposals/${proposalId}/boost`,
      { method: 'POST', body: JSON.stringify({ useProCredit }) },
    ),
  createRetainer: (data: { gigId: string; monthlySubtotalPi?: number; billingCycleDays?: number; title?: string }) =>
    request<{ retainer: Retainer }>('/retainers', { method: 'POST', body: JSON.stringify(data) }),
  myRetainers: () => request<{ retainers: Retainer[] }>('/retainers/me'),
  renewRetainer: (id: string) => request<{ retainer: Retainer; cycleCharged: number }>(`/retainers/${id}/renew`, { method: 'POST' }),
  pauseRetainer: (id: string) => request<{ retainer: Retainer }>(`/retainers/${id}/pause`, { method: 'POST' }),
  resumeRetainer: (id: string) => request<{ retainer: Retainer }>(`/retainers/${id}/resume`, { method: 'POST' }),
  cancelRetainer: (id: string) => request<{ retainer: Retainer }>(`/retainers/${id}/cancel`, { method: 'POST' }),
  disputeTimeline: (orderId: string) =>
    request<{ orderId: string; status: string; events: DisputeEvent[] }>(`/orders/${orderId}/dispute-timeline`),
  submitDisputeEvidence: (orderId: string, data: { summary: string; evidenceUrl?: string; evidenceHash?: string }) =>
    request<{ event: DisputeEvent }>(`/orders/${orderId}/dispute-evidence`, { method: 'POST', body: JSON.stringify(data) }),
  orderMessages: (orderId: string) =>
    request<{ orderId: string; redactionActive: boolean; messages: OrderMessage[] }>(`/orders/${orderId}/messages`),
  sendOrderMessage: (orderId: string, body: string) =>
    request<{ message: OrderMessage; contactRedacted: boolean }>(`/orders/${orderId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),
  piPegQuote: (data: { orderId?: string; subtotalUsd: number }) =>
    request<{ quote: PiPegQuote }>('/payments/pipeg/quote', { method: 'POST', body: JSON.stringify(data) }),
  piPegVerify: (data: { quoteId: string; totalPi: number; txid?: string }) =>
    request<{ verification: { quoteId: string; verified: boolean; mode: 'live' | 'simulated' } }>('/payments/pipeg/verify', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  billingStatus: () => request<BillingStatus>('/billing/status'),
  supportItems: () => request<{ items: SupportItem[] }>('/support/items'),
  createSupportItem: (data: {
    kind: 'bug' | 'feature' | 'ticket'
    visibility?: 'public' | 'private'
    title: string
    description: string
    category?: string
    contactEmail?: string
  }) => request<{ item: SupportItem }>('/support/items', { method: 'POST', body: JSON.stringify(data) }),
  upvoteSupportItem: (id: string) =>
    request<{ item: SupportItem; alreadyVoted: boolean }>(`/support/items/${id}/upvote`, { method: 'POST' }),

  // Fail-closed feature flags (FEATURE_FLAGS_SPEC.md v1.0.0)
  features: () =>
    request<{ flags: Record<string, boolean>; degraded: boolean; updatedAt: string }>('/features'),
  adminFeatures: (adminToken: string) =>
    request<{ flags: FeatureFlagRow[]; audit: FeatureFlagAuditRow[]; tier1_paused?: boolean; updatedAt: string }>('/admin/features', {
      headers: { 'X-Admin-Token': adminToken },
    }),
  toggleAdminFeature: (adminToken: string, key: string, enabled: boolean, reason?: string) =>
    request<{ flag: FeatureFlagRow; audit: FeatureFlagAuditRow }>(`/admin/features/${encodeURIComponent(key)}`, {
      method: 'PATCH',
      headers: { 'X-Admin-Token': adminToken },
      body: JSON.stringify({ enabled, reason }),
    }),
  proposalTemplates: () =>
    request<{ templates: ProposalTemplate[] }>('/proposal-templates'),

}
