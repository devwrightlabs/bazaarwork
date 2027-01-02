import { api, ApiError } from './api'

export type SellerProfile = Awaited<ReturnType<typeof api.user>>

/** Returns null only when the seller does not exist. Network and server failures are rethrown so the page can offer Retry. */
export async function fetchSellerProfile(
  id: string,
  get?: (id: string, signal?: AbortSignal) => Promise<SellerProfile>,
  signal?: AbortSignal,
): Promise<SellerProfile | null> {
  try {
    if (get) return await get(id, signal)
    return await (signal ? api.user(id, signal) : api.user(id))
  } catch (err) {
    if (!signal?.aborted && err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

export interface SellerProfileState {
  id?: string
  user: SellerProfile['user'] | null
  gigs: SellerProfile['gigs']
  reviews: SellerProfile['reviews']
  loading: boolean
  loadError: boolean
}

export const initialSellerProfileState: SellerProfileState = {
  user: null,
  gigs: [],
  reviews: [],
  loading: true,
  loadError: false,
}

/** Aborts the previous request and ignores every update except those from the latest request. */
export function createSellerProfileLoader(
  onChange: (state: SellerProfileState) => void,
  get?: (id: string, signal?: AbortSignal) => Promise<SellerProfile>,
) {
  let requestId = 0
  let controller: AbortController | null = null

  const cancel = () => {
    requestId++
    controller?.abort()
    controller = null
  }

  const load = async (id: string): Promise<void> => {
    cancel()
    const current = requestId
    const active = new AbortController()
    controller = active
    onChange({ ...initialSellerProfileState, id })
    let next: SellerProfileState
    try {
      const res = await fetchSellerProfile(id, get, active.signal)
      next = res
        ? { id, user: res.user, gigs: res.gigs, reviews: res.reviews, loading: false, loadError: false }
        : { id, user: null, gigs: [], reviews: [], loading: false, loadError: false }
    } catch {
      next = { id, user: null, gigs: [], reviews: [], loading: false, loadError: true }
    }
    if (current !== requestId || active.signal.aborted) return
    controller = null
    onChange(next)
  }

  return { load, cancel }
}
