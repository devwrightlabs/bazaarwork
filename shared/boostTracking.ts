export const BOOST_DEDUPE_MS = 30 * 60 * 1000
export type BoostMetric = 'impression' | 'click'

// Module state lasts for the lifetime of one Worker isolate or Express process.
let warnedUnsaltedHash = false

/** Build a deduplication key without retaining the client's raw IP address.
 * Requests with no IP all share the 'unknown' bucket. This only undercounts events, which is acceptable.
 */
export async function boostDedupeKey(ip: string, boostId: string, type: BoostMetric, secret?: string): Promise<string> {
  const salt = secret?.trim() ?? ''
  if (!salt && !warnedUnsaltedHash) {
    warnedUnsaltedHash = true
    console.warn('[boost tracking] SESSION_SECRET is not set; IP addresses are hashed without a salt.')
  }
  const input = JSON.stringify(['bazaarwork-boost-tracking', salt, ip])
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  const hashedIp = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  return hashedIp + '/' + encodeURIComponent(boostId) + '/' + type
}

export class MemoryBoostDedupe {
  private entries = new Map<string, number>()
  constructor(private readonly maxEntries = 10000) {}

  has(key: string): boolean {
    const expires = this.entries.get(key)
    if (expires === undefined) return false
    if (expires <= Date.now()) {
      this.entries.delete(key)
      return false
    }
    return true
  }

  set(key: string, expires = Date.now() + BOOST_DEDUPE_MS): number {
    this.entries.delete(key)
    if (this.entries.size >= this.maxEntries) {
      const now = Date.now()
      for (const [k, value] of this.entries) {
        if (value <= now) this.entries.delete(k)
      }
      while (this.entries.size >= this.maxEntries) {
        const oldest = this.entries.keys().next().value
        if (oldest === undefined) break
        this.entries.delete(oldest)
      }
    }
    this.entries.set(key, expires)
    return expires
  }

  delete(key: string): void {
    this.entries.delete(key)
  }
}

interface TrackingCache {
  match(request: Request): Promise<Response | undefined>
  put(request: Request, response: Response): Promise<void>
  delete(request: Request): Promise<boolean>
}

/** Returns true if the caller should count the event, false if it is a duplicate. */
export async function countOnceInMemory(
  store: MemoryBoostDedupe,
  key: string,
  increment: () => Promise<boolean>,
): Promise<'counted' | 'duplicate' | 'missing'> {
  if (store.has(key)) return 'duplicate'
  // Reserve before awaiting so concurrent requests in this process count only once.
  store.set(key)
  try {
    if (await increment()) return 'counted'
  } catch (err) {
    store.delete(key)
    throw err
  }
  store.delete(key)
  return 'missing'
}

// The Cache API may not persist on *.pages.dev or *.workers.dev hosts.
// There, the in-memory map in each isolate is the real deduplication guarantee;
// deduplication across locations is best-effort.
const workerMemory = new MemoryBoostDedupe()

export async function countOnceInWorker(
  origin: string,
  key: string,
  increment: () => Promise<boolean>,
): Promise<'counted' | 'duplicate' | 'missing'> {
  if (workerMemory.has(key)) return 'duplicate'
  // The local reservation also covers concurrent requests within the same isolate.
  workerMemory.set(key)
  const cache = (globalThis as unknown as { caches?: { default?: TrackingCache } }).caches?.default
  const cacheRequest = new Request(origin + '/__boost-tracking-dedupe/' + key, { method: 'GET' })

  try {
    if (cache) {
      try {
        const hit = await cache.match(cacheRequest)
        if (hit) {
          const expires = Number(await hit.text())
          if (Number.isFinite(expires) && expires > Date.now()) {
            workerMemory.set(key, expires)
            return 'duplicate'
          }
        }
      } catch {
        // Continue with the local fallback if the Cache API is unavailable.
      }
    }

    if (!(await increment())) {
      workerMemory.delete(key)
      return 'missing'
    }
  } catch (err) {
    workerMemory.delete(key)
    throw err
  }

  if (cache) {
    try {
      await cache.put(cacheRequest, new Response(String(Date.now() + BOOST_DEDUPE_MS), {
        headers: {
          'Content-Type': 'text/plain',
          'Cache-Control': 'public, max-age=' + String(BOOST_DEDUPE_MS / 1000),
        },
      }))
    } catch {
      // The event was counted; the local reservation still suppresses duplicates in this isolate.
    }
  }
  return 'counted'
}
