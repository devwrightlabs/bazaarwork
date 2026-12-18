import type { Category, Gig, GigReview, GigSort, Order, PublicUser, SessionUser, UserReview } from '../types'

const BASE = '/api'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
    ...options,
  })
  const text = await res.text()
  const data = text ? JSON.parse(text) : null
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status)
  }
  return data as T
}

export const api = {
  // auth
  me: () => request<{ user: SessionUser | null; piMode: 'mock' | 'live' }>('/auth/me'),
  login: (payload: Record<string, unknown>) =>
    request<{ user: SessionUser; piMode: 'mock' | 'live' }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ payload }),
    }),
  logout: () => request<{ ok: true }>('/auth/logout', { method: 'POST' }),
  updateProfile: (patch: Partial<Pick<SessionUser, 'displayName' | 'bio' | 'country' | 'avatar' | 'isClient'>>) =>
    request<{ user: SessionUser }>('/me', { method: 'PATCH', body: JSON.stringify(patch) }),

  // freelancer onboarding
  applyFreelancer: (data: { shopName: string; bio: string; skills: string[]; portfolio: { title: string; url: string }[] }) =>
    request<{ user: SessionUser }>('/freelancer/apply', { method: 'POST', body: JSON.stringify(data) }),
  runVetting: () => request<{ user: SessionUser; vetting: { status: string } }>('/freelancer/vet', { method: 'POST' }),

  // catalog
  categories: () => request<Category[]>('/categories'),
  gigs: (params: { category?: string; q?: string; minBudget?: number; maxBudget?: number; sort?: GigSort } = {}) => {
    const qs = new URLSearchParams()
    if (params.category) qs.set('category', params.category)
    if (params.q) qs.set('q', params.q)
    if (params.minBudget != null) qs.set('minBudget', String(params.minBudget))
    if (params.maxBudget != null) qs.set('maxBudget', String(params.maxBudget))
    if (params.sort) qs.set('sort', params.sort)
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return request<Gig[]>(`/gigs${suffix}`)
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

  // users
  user: (id: string) => request<{ user: PublicUser; gigs: Gig[]; reviews: UserReview[] }>(`/users/${id}`),

  // orders
  orders: () => request<{ asBuyer: Order[]; asSeller: Order[] }>('/orders'),
  order: (id: string) => request<{ order: Order }>(`/orders/${id}`),
  createOrder: (data: { gigId: string; packageTier: string; requirements: string }) =>
    request<{ order: Order; piMode: 'mock' | 'live' }>('/orders', { method: 'POST', body: JSON.stringify(data) }),
  approvePayment: (id: string, paymentId: string) =>
    request<{ ok: true }>(`/orders/${id}/approve-payment`, { method: 'POST', body: JSON.stringify({ paymentId }) }),
  fundOrder: (id: string, body: { paymentId?: string; txid?: string } = {}) =>
    request<{ order: Order }>(`/orders/${id}/fund`, { method: 'POST', body: JSON.stringify(body) }),
  deliverOrder: (id: string, deliveryNote: string) =>
    request<{ order: Order }>(`/orders/${id}/deliver`, { method: 'POST', body: JSON.stringify({ deliveryNote }) }),
  completeOrder: (id: string) => request<{ order: Order }>(`/orders/${id}/complete`, { method: 'POST' }),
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
}
