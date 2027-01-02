import { api, ApiError } from './api'

export type SellerProfile = Awaited<ReturnType<typeof api.user>>

/** Returns null only when the seller does not exist. Network and server failures are rethrown so the page can offer Retry. */
export async function fetchSellerProfile(id: string, get: (id: string) => Promise<SellerProfile> = api.user): Promise<SellerProfile | null> {
  try {
    return await get(id)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}
