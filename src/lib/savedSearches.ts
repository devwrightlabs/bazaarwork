// Saved searches for /browse (Idea Scout GS-BW-1).
// Buyers re-type the same category, price, delivery, rating, and sort filters on
// every visit. A saved search stores those filters on this device and can be
// re-applied with one tap. No account or database is needed.

export type SavedSearchSort = 'relevance' | 'rating' | 'budget_asc' | 'budget_desc' | 'newest'

export interface SearchFilters {
  category: string
  query: string
  minBudget: number
  maxBudget: number
  sort: SavedSearchSort
  minRating: number
  deliveryDays: number
}

export interface SavedSearch extends SearchFilters {
  id: string
  name: string
  savedAt: string
  // When the buyer last opened this search. Gigs listed after this time are "new".
  lastCheckedAt: string
}

export const SAVED_SEARCHES_KEY = 'bazaarwork_saved_searches_v1'
export const MAX_SAVED_SEARCHES = 10
export const DEFAULT_FILTERS: SearchFilters = {
  category: '',
  query: '',
  minBudget: 0,
  maxBudget: 500,
  sort: 'relevance',
  minRating: 0,
  deliveryDays: 30,
}

const SORTS: SavedSearchSort[] = ['relevance', 'rating', 'budget_asc', 'budget_desc', 'newest']
const RATINGS = [0, 3.5, 4, 4.5]
const DAYS = [3, 7, 14, 30]

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

function deviceStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.round(n)))
}

export function normalizeFilters(raw: Partial<Record<keyof SearchFilters, unknown>>): SearchFilters {
  const sort = SORTS.includes(raw.sort as SavedSearchSort) ? (raw.sort as SavedSearchSort) : 'relevance'
  const ratingRaw = Number(raw.minRating)
  const daysRaw = Number(raw.deliveryDays)
  const minBudget = clampNumber(raw.minBudget, 0, 490, 0)
  const maxBudget = clampNumber(raw.maxBudget, 10, 500, 500)
  return {
    category: typeof raw.category === 'string' ? raw.category.trim().slice(0, 80) : '',
    query: typeof raw.query === 'string' ? raw.query.trim().slice(0, 120) : '',
    minBudget: Math.min(minBudget, Math.max(0, maxBudget - 10)),
    maxBudget: Math.max(maxBudget, minBudget + 10),
    sort,
    minRating: RATINGS.includes(ratingRaw) ? ratingRaw : 0,
    deliveryDays: DAYS.includes(daysRaw) ? daysRaw : 30,
  }
}

export function filtersKey(f: SearchFilters): string {
  const n = normalizeFilters(f)
  return [n.category, n.query.toLowerCase(), n.minBudget, n.maxBudget, n.sort, n.minRating, n.deliveryDays].join('|')
}

export function hasActiveFilters(f: SearchFilters): boolean {
  const n = normalizeFilters(f)
  return Boolean(n.category || n.query) || n.minBudget > 0 || n.maxBudget < 500 || n.sort !== 'relevance' || n.minRating > 0 || n.deliveryDays !== 30
}

const SORT_LABEL: Record<SavedSearchSort, string> = {
  relevance: '',
  rating: 'Highest rated',
  budget_asc: 'Price: low to high',
  budget_desc: 'Price: high to low',
  newest: 'Newest first',
}

export function describeFilters(f: SearchFilters, categoryName?: string): string[] {
  const n = normalizeFilters(f)
  const parts: string[] = []
  if (n.query) parts.push('"' + n.query + '"')
  if (n.category) parts.push(categoryName || n.category)
  if (n.minBudget > 0 && n.maxBudget < 500) parts.push(n.minBudget + '-' + n.maxBudget + ' Pi')
  else if (n.minBudget > 0) parts.push('From ' + n.minBudget + ' Pi')
  else if (n.maxBudget < 500) parts.push('Up to ' + n.maxBudget + ' Pi')
  if (n.deliveryDays !== 30) parts.push('Up to ' + n.deliveryDays + ' days')
  if (n.minRating > 0) parts.push(n.minRating.toFixed(1) + '+ stars')
  if (SORT_LABEL[n.sort]) parts.push(SORT_LABEL[n.sort])
  return parts
}

export function defaultSearchName(f: SearchFilters, categoryName?: string): string {
  const parts = describeFilters(f, categoryName)
  return (parts.length ? parts.join(' · ') : 'All gigs').slice(0, 80)
}

export function savedSearchPath(f: SearchFilters): string {
  const n = normalizeFilters(f)
  const params = new URLSearchParams()
  if (n.query) params.set('q', n.query)
  if (n.minBudget > 0) params.set('min', String(n.minBudget))
  if (n.maxBudget < 500) params.set('max', String(n.maxBudget))
  if (n.sort !== 'relevance') params.set('sort', n.sort)
  if (n.minRating > 0) params.set('rating', String(n.minRating))
  if (n.deliveryDays !== 30) params.set('days', String(n.deliveryDays))
  params.set('ss', '1')
  const base = n.category ? '/browse/' + encodeURIComponent(n.category) : '/browse'
  return base + '?' + params.toString()
}

// Reads filters that a saved-search link put in the URL. Returns null when the
// URL is an ordinary browse URL.
export function filtersFromSearchParams(params: URLSearchParams, category: string | undefined): SearchFilters | null {
  if (params.get('ss') !== '1') return null
  return normalizeFilters({
    category: category ?? '',
    query: params.get('q') ?? '',
    minBudget: params.get('min') ?? 0,
    maxBudget: params.get('max') ?? 500,
    sort: params.get('sort') ?? 'relevance',
    minRating: params.get('rating') ?? 0,
    deliveryDays: params.get('days') ?? 30,
  })
}

function isIsoDate(v: unknown): v is string {
  return typeof v === 'string' && !Number.isNaN(new Date(v).getTime())
}

function parseSaved(raw: unknown): SavedSearch | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== 'string' || !r.id) return null
  const filters = normalizeFilters(r as Partial<Record<keyof SearchFilters, unknown>>)
  const savedAt = isIsoDate(r.savedAt) ? r.savedAt : new Date(0).toISOString()
  const name = typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 80) : defaultSearchName(filters)
  return {
    ...filters,
    id: r.id.slice(0, 64),
    name,
    savedAt,
    lastCheckedAt: isIsoDate(r.lastCheckedAt) ? r.lastCheckedAt : savedAt,
  }
}

export function loadSavedSearches(storage: StorageLike | null = deviceStorage()): SavedSearch[] {
  if (!storage) return []
  try {
    const text = storage.getItem(SAVED_SEARCHES_KEY)
    if (!text) return []
    const parsed: unknown = JSON.parse(text)
    if (!Array.isArray(parsed)) return []
    const out: SavedSearch[] = []
    const seen = new Set<string>()
    for (const item of parsed) {
      const s = parseSaved(item)
      if (!s || seen.has(s.id)) continue
      seen.add(s.id)
      out.push(s)
      if (out.length >= MAX_SAVED_SEARCHES) break
    }
    return out
  } catch {
    return []
  }
}

export function writeSavedSearches(list: SavedSearch[], storage: StorageLike | null = deviceStorage()): boolean {
  if (!storage) return false
  try {
    storage.setItem(SAVED_SEARCHES_KEY, JSON.stringify(list.slice(0, MAX_SAVED_SEARCHES)))
    return true
  } catch {
    return false
  }
}

function newId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  } catch {
    // fall through
  }
  return 'ss_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10)
}

export type SaveResult =
  | { ok: true; search: SavedSearch; list: SavedSearch[]; duplicate: boolean }
  | { ok: false; reason: 'limit' | 'storage' | 'empty'; list: SavedSearch[] }

export function saveSearch(
  filters: SearchFilters,
  opts: { name?: string; categoryName?: string; now?: Date; storage?: StorageLike | null } = {},
): SaveResult {
  const storage = opts.storage === undefined ? deviceStorage() : opts.storage
  const list = loadSavedSearches(storage)
  const f = normalizeFilters(filters)
  if (!hasActiveFilters(f)) return { ok: false, reason: 'empty', list }
  const key = filtersKey(f)
  const existing = list.find((s) => filtersKey(s) === key)
  if (existing) return { ok: true, search: existing, list, duplicate: true }
  if (list.length >= MAX_SAVED_SEARCHES) return { ok: false, reason: 'limit', list }
  const now = (opts.now ?? new Date()).toISOString()
  const name = opts.name?.trim().slice(0, 80) || defaultSearchName(f, opts.categoryName)
  const search: SavedSearch = { ...f, id: newId(), name, savedAt: now, lastCheckedAt: now }
  const next = [search, ...list]
  if (!writeSavedSearches(next, storage)) return { ok: false, reason: 'storage', list }
  return { ok: true, search, list: next, duplicate: false }
}

export function removeSavedSearch(id: string, storage: StorageLike | null = deviceStorage()): SavedSearch[] {
  const next = loadSavedSearches(storage).filter((s) => s.id !== id)
  writeSavedSearches(next, storage)
  return next
}

export function renameSavedSearch(id: string, name: string, storage: StorageLike | null = deviceStorage()): SavedSearch[] {
  const trimmed = name.trim().slice(0, 80)
  const next = loadSavedSearches(storage).map((s) => (s.id === id && trimmed ? { ...s, name: trimmed } : s))
  writeSavedSearches(next, storage)
  return next
}

export function markSavedSearchChecked(id: string, now: Date = new Date(), storage: StorageLike | null = deviceStorage()): SavedSearch[] {
  const next = loadSavedSearches(storage).map((s) => (s.id === id ? { ...s, lastCheckedAt: now.toISOString() } : s))
  writeSavedSearches(next, storage)
  return next
}

export interface MatchableGig {
  id: string
  title: string
  description?: string
  tags?: string[]
  category: string
  rating: number
  deliveryDays: number
  createdAt: string
  active?: boolean
}

// Applies the filters that /browse applies in the browser (rating and delivery),
// on top of the list the server returned for category, query, price, and sort.
export function applyClientFilters<T extends MatchableGig>(gigs: T[], f: SearchFilters): T[] {
  const n = normalizeFilters(f)
  return gigs.filter((g) => g.active !== false && g.rating >= n.minRating && g.deliveryDays <= n.deliveryDays)
}

export function newMatchesSince<T extends MatchableGig>(gigs: T[], f: SearchFilters, sinceIso: string): T[] {
  const since = new Date(sinceIso).getTime()
  if (Number.isNaN(since)) return []
  return applyClientFilters(gigs, f).filter((g) => {
    const created = new Date(g.createdAt).getTime()
    return !Number.isNaN(created) && created > since
  })
}

export function findSavedSearchFor(filters: SearchFilters, list: SavedSearch[]): SavedSearch | undefined {
  const key = filtersKey(filters)
  return list.find((s) => filtersKey(s) === key)
}
