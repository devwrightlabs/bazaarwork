import { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom'
import { SlidersHorizontal, Grid, List, ChevronDown, Search, Bookmark, X, RotateCcw } from 'lucide-react'
import GigCard from '../components/GigCard'
import { api } from '../lib/api'
import { BROWSE_LOAD_ERROR } from '../../shared/loadErrors'
import { ErrorState } from '../components/ScreenStates'
import { useAuth } from '../context/AuthContext'
import type { Category, Gig, GigSort } from '../types'
import { browseCategoryCounts, filterBrowseGigs } from '../lib/browseCounts'
import { SavedSearchChips, SaveSearchButton, useSavedSearchUid } from '../components/SavedSearches'
import { filtersFromSearchParams, markSavedSearchChecked, findSavedSearchFor, loadSavedSearches, type SearchFilters } from '../lib/savedSearches'

const SORT_OPTIONS: { value: GigSort | 'relevance'; label: string }[] = [
  { value: 'relevance', label: 'Best Match' },
  { value: 'rating', label: 'Highest Rated' },
  { value: 'budget_asc', label: 'Price: Low to High' },
  { value: 'budget_desc', label: 'Price: High to Low' },
  { value: 'newest', label: 'Newest First' },
]

const EMPTY_GIGS: Gig[] = []

export default function Browse() {
  const { category } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('q') || ''
  const { user, loading: authLoading } = useAuth()
  const savedSearchUid = useSavedSearchUid()
  const navigate = useNavigate()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [searchDraft, setSearchDraft] = useState(query)
  const drawerRef = useRef<HTMLDivElement | null>(null)
  const filtersBtnRef = useRef<HTMLButtonElement | null>(null)

  const [gigs, setGigs] = useState<Gig[]>([])
  const [countData, setCountData] = useState<{ key: string; gigs: Gig[] } | null>(null)
  const countCache = useRef<{ key: string; gigs: Gig[] } | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set())

  // Server-side params
  const [sort, setSort] = useState<GigSort | 'relevance'>('relevance')
  const [maxBudget, setMaxBudget] = useState(500)
  const [minBudget, setMinBudget] = useState(0)

  // Client-side filters (applied after fetch)
  const [minRating, setMinRating] = useState(0)
  const [deliveryDays, setDeliveryDays] = useState(30)
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [reloadKey, setReloadKey] = useState(0)
  const [savedSearchVersion, setSavedSearchVersion] = useState(0)
  const [openedSavedSearch, setOpenedSavedSearch] = useState<{ name: string; uid: string } | null>(null)

  // A saved-search link carries its filters in the URL (?ss=1). Apply them once,
  // then drop the marker so later typing in the search box keeps working.
  useEffect(() => {
    if (authLoading) return
    const fromLink = filtersFromSearchParams(searchParams, category)
    if (!fromLink) return
    setMinBudget(fromLink.minBudget)
    setMaxBudget(fromLink.maxBudget)
    setSort(fromLink.sort)
    setMinRating(fromLink.minRating)
    setDeliveryDays(fromLink.deliveryDays)
    const match = findSavedSearchFor(fromLink, loadSavedSearches(savedSearchUid))
    if (match && savedSearchUid) {
      markSavedSearchChecked(savedSearchUid, match.id)
      setOpenedSavedSearch({ name: match.name, uid: savedSearchUid })
      setSavedSearchVersion((v) => v + 1)
    }
    const next = new URLSearchParams(searchParams)
    next.delete('ss')
    setSearchParams(next, { replace: true })
  }, [searchParams, category, setSearchParams, authLoading, savedSearchUid])

  useEffect(() => {
    setOpenedSavedSearch((prev) => (prev && prev.uid !== savedSearchUid ? null : prev))
  }, [savedSearchUid])

  useEffect(() => {
    api.categories().then(setCategories).catch(() => {})
  }, [])

  useEffect(() => { setSearchDraft(query) }, [query])

  // Debounced live search (~250ms); immediately clear ?q= and reset when emptied.
  // Only react to typing. When the URL query changes from outside the box (a
  // saved-search chip, back/forward), the draft is synced instead, so the
  // stale draft cannot wipe the incoming ?q=.
  const lastUrlQuery = useRef(query)
  useEffect(() => {
    const trimmed = searchDraft.trim()
    if (lastUrlQuery.current !== query) {
      lastUrlQuery.current = query
      if (searchDraft !== query) return
    }
    if (trimmed === query) return
    const base = category ? '/browse/' + category : '/browse'
    const kept = new URLSearchParams(searchParams)
    kept.delete('q')
    kept.delete('ss')
    const keptSuffix = kept.toString()
    if (trimmed === '') {
      navigate(keptSuffix ? base + '?' + keptSuffix : base, { replace: true })
      return
    }
    const timer = window.setTimeout(() => {
      navigate(base + '?q=' + encodeURIComponent(trimmed) + (keptSuffix ? '&' + keptSuffix : ''), { replace: true })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchDraft, query, category, navigate, searchParams])

  // Drawer: Escape closes, body scroll locked, focus moves into the sheet.
  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false)
        filtersBtnRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    drawerRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [drawerOpen])

  // Fetch saved gig IDs when user is logged in
  useEffect(() => {
    if (!user) { setSavedIds(new Set()); return }
    api.savedGigIds().then((ids) => setSavedIds(new Set(ids))).catch(() => {})
  }, [user])

  const countKey = JSON.stringify([query, minBudget, maxBudget, reloadKey])
  const countGigs = countData?.gigs ?? EMPTY_GIGS
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    const serverSort = sort === 'relevance' ? undefined : sort
    const filters = {
      q: query || undefined,
      minBudget: minBudget > 0 ? minBudget : undefined,
      maxBudget: maxBudget < 500 ? maxBudget : undefined,
    }
    // Without pagination parameters, /api/gigs returns every matching result.
    const results = api.gigs({ ...filters, category, sort: serverSort }, controller.signal)
    const cached = countCache.current?.key === countKey ? countCache.current.gigs : null
    const acrossCategories = category
      ? (cached ? Promise.resolve(cached) : api.gigs(filters, controller.signal))
      : results
    Promise.all([results, acrossCategories])
      .then(([result, all]) => {
        if (controller.signal.aborted) return
        const nextCounts = { key: countKey, gigs: all }
        countCache.current = nextCounts
        setGigs(result)
        setCountData(nextCounts)
        setLoading(false)
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setGigs([])
        setError(BROWSE_LOAD_ERROR)
        setLoading(false)
      })
    return () => controller.abort()
  }, [category, query, sort, minBudget, maxBudget, reloadKey, countKey])

  const handleToggleSave = useCallback(async (gigId: string, newSaved: boolean) => {
    if (!user) return
    // Optimistic update
    setSavedIds((prev) => {
      const next = new Set(prev)
      if (newSaved) next.add(gigId)
      else next.delete(gigId)
      return next
    })
    try {
      if (newSaved) await api.saveGig(gigId)
      else await api.unsaveGig(gigId)
    } catch {
      // Revert on failure
      setSavedIds((prev) => {
        const next = new Set(prev)
        if (newSaved) next.delete(gigId)
        else next.add(gigId)
        return next
      })
    }
  }, [user])

  // Client-side secondary filters
  const filtered = useMemo(
    () => filterBrowseGigs(gigs, minRating, deliveryDays),
    [gigs, minRating, deliveryDays],
  )
  const counts = useMemo(() => {
    if (!loading) return browseCategoryCounts(countGigs, gigs, category, minRating, deliveryDays)
    const categoryGigs = category ? countGigs.filter((g) => g.category === category) : countGigs
    return browseCategoryCounts(countGigs, categoryGigs, category, minRating, deliveryDays)
  }, [countGigs, gigs, category, minRating, deliveryDays, loading])
  const countsReady = !error && countData?.key === countKey
  const categoryCount = (slug: string) => (counts.byCategory.get(slug) ?? 0).toLocaleString()
  const categoryPath = (slug?: string) => {
    const path = slug ? '/browse/' + slug : '/browse'
    return query ? path + '?' + new URLSearchParams({ q: query }).toString() : path
  }
  const hasResultFilters = Boolean(
    category || query || minBudget > 0 || maxBudget < 500 || minRating > 0 || deliveryDays !== 30,
  )

  const categoryData = categories.find((c) => c.slug === category)

  const activeFilterCount =
    (category ? 1 : 0) +
    (query ? 1 : 0) +
    (minBudget > 0 ? 1 : 0) +
    (maxBudget < 500 ? 1 : 0) +
    (sort !== 'relevance' ? 1 : 0) +
    (deliveryDays !== 30 ? 1 : 0) +
    (minRating > 0 ? 1 : 0)

  const resetFilters = () => {
    setMinBudget(0)
    setMaxBudget(500)
    setSort('relevance')
    setDeliveryDays(30)
    setMinRating(0)
    setSearchDraft('')
    if (category || query) navigate('/browse')
  }

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const q = searchDraft.trim()
    const base = category ? '/browse/' + category : '/browse'
    navigate(q ? base + '?q=' + encodeURIComponent(q) : base)
  }

  const currentFilters: SearchFilters = {
    category: category ?? '',
    query,
    minBudget,
    maxBudget,
    sort,
    minRating,
    deliveryDays,
  }

  const closeDrawer = () => {
    setDrawerOpen(false)
    filtersBtnRef.current?.focus()
  }

  const gigWord = filtered.length === 1 ? 'Gig' : 'Gigs'

  return (
    <div className="container browse-page" style={{ paddingTop: 24, paddingBottom: 48 }}>
      <div className="browse-heading" style={{ marginBottom: 16 }}>
        {query ? (
          <h1 style={{ fontSize: 24, marginBottom: 6 }}>
            Results for "<span style={{ color: '#E0A458' }}>{query}</span>"
          </h1>
        ) : categoryData ? (
          <h1 style={{ fontSize: 24, marginBottom: 6 }}>
            {categoryData.icon} {categoryData.name}
          </h1>
        ) : (
          <h1 style={{ fontSize: 24, marginBottom: 6 }}>All Gigs</h1>
        )}
        {(!error || loading) && (
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
            {loading ? 'Loading…' : `${filtered.length} ${filtered.length === 1 ? 'service' : 'services'} available`}
          </p>
        )}
      </div>


      <SavedSearchChips current={currentFilters} refreshKey={savedSearchVersion} />
      {openedSavedSearch && openedSavedSearch.uid === savedSearchUid && (
        <p role="status" className="saved-search-opened">
          Showing your saved search "{openedSavedSearch.name}".
          <button type="button" className="saved-search-link-btn" onClick={() => setOpenedSavedSearch(null)} aria-label="Dismiss saved search notice">Dismiss</button>
        </p>
      )}
      <SaveSearchButton
        filters={currentFilters}
        categoryName={categoryData?.name}
        onChanged={() => setSavedSearchVersion((v) => v + 1)}
      />

      {/* Mobile-only: search + Filters trigger + category chip rail (drawer collapsed by default) */}
      <div className="browse-mobile-controls">
        <div className="browse-mobile-row">
          <form role="search" onSubmit={submitSearch} className="browse-mobile-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Search gigs"
              aria-label="Search gigs"
            />
          </form>
          <button
            ref={filtersBtnRef}
            type="button"
            className="browse-filters-btn"
            onClick={() => setDrawerOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={drawerOpen}
            aria-controls="browse-filter-drawer"
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            Filters
            {activeFilterCount > 0 && (
              <span className="browse-filter-badge" aria-label={activeFilterCount + ' active filters'}>{activeFilterCount}</span>
            )}
          </button>
          {activeFilterCount > 0 && (
            <button type="button" className="browse-reset-pill" onClick={resetFilters} aria-label="Reset all filters">
              <RotateCcw size={14} aria-hidden="true" /> Reset
            </button>
          )}
        </div>
        <div className="browse-chip-rail" role="list" aria-label="Categories">
          <Link style={{ minHeight: 44, minWidth: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} role="listitem" to={categoryPath()} className={'browse-chip' + (!category ? ' is-active' : '')} aria-current={!category ? 'page' : undefined}>
            All{countsReady ? ' (' + counts.total.toLocaleString() + ')' : ''}
          </Link>
          {categories.map((c) => (
            <Link style={{ minHeight: 44, minWidth: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
              role="listitem"
              key={c.id}
              to={categoryPath(c.slug)}
              className={'browse-chip' + (category === c.slug ? ' is-active' : '')}
              aria-current={category === c.slug ? 'page' : undefined}
            >
              {c.name}{countsReady ? ' (' + categoryCount(c.slug) + ')' : ''}
            </Link>
          ))}
        </div>
      </div>

      <div className="layout-browse">
        <aside className="browse-desktop-filters">
          <div
            style={{
              background: '#1C201D',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              padding: 20,
            }}
            className="sticky-panel"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
              <SlidersHorizontal size={16} color="#E0A458" />
              <h2 style={{ fontSize: 15, fontWeight: 600 }}>Filters</h2>
            </div>

            {/* Category */}
            <div style={{ marginBottom: 24 }}>
              <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: 'var(--text-secondary)' }}>CATEGORY</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Link
                  to={categoryPath()}
                  style={{ minHeight: 44, minWidth: 44, display: 'flex', alignItems: 'center', justifyContent: 'flex-start',
                    padding: '6px 10px',
                    borderRadius: 6,
                    fontSize: 13,
                    color: !category ? '#E0A458' : 'var(--text-secondary)',
                    background: !category ? 'rgba(224, 164, 88,0.12)' : 'none',
                  }}
                >
                  All Categories
                </Link>
                {categories.map((c) => (
                  <Link
                    key={c.id}
                    to={categoryPath(c.slug)}
                    style={{ minHeight: 44, minWidth: 44, alignItems: 'center',
                      padding: '6px 10px',
                      borderRadius: 6,
                      fontSize: 13,
                      color: category === c.slug ? '#E0A458' : 'var(--text-secondary)',
                      background: category === c.slug ? 'rgba(224, 164, 88,0.12)' : 'none',
                      display: 'flex',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span>{c.icon} {c.name}</span>
                    <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{countsReady ? categoryCount(c.slug) : ''}</span>
                  </Link>
                ))}
              </div>
            </div>

            <div className="divider" style={{ marginBottom: 20 }} />

            {/* Budget range (server-side) */}
            <div style={{ marginBottom: 24 }}>
              <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: 'var(--text-secondary)' }}>BUDGET RANGE</p>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Min</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#E0A458' }}>
                  {minBudget} Pi
                </span>
              </div>
              <input
                type="range"
                className="budget-range"
                aria-label="Minimum price in Pi"
                min={0}
                max={490}
                step={10}
                value={minBudget}
                onChange={(e) => setMinBudget(Math.min(+e.target.value, maxBudget - 10))}
                style={{ width: '100%', accentColor: '#E0A458', marginBottom: 10 }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Max</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#E0A458' }}>
                  {maxBudget === 500 ? '∞' : maxBudget} Pi
                </span>
              </div>
              <input
                type="range"
                className="budget-range"
                aria-label="Maximum price in Pi"
                min={10}
                max={500}
                step={10}
                value={maxBudget}
                onChange={(e) => setMaxBudget(Math.max(+e.target.value, minBudget + 10))}
                style={{ width: '100%', accentColor: '#E0A458' }}
              />
            </div>

            <div className="divider" style={{ marginBottom: 20 }} />

            {/* Delivery time (client-side) */}
            <div style={{ marginBottom: 24 }}>
              <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: 'var(--text-secondary)' }}>DELIVERY TIME</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {[3, 7, 14, 30].map((days) => (
                  <button
                    key={days}
                    onClick={() => setDeliveryDays(days)}
                    style={{
                      padding: '6px 10px',
                      borderRadius: 6,
                      fontSize: 13,
                      textAlign: 'left',
                      cursor: 'pointer',
                      background: deliveryDays === days ? 'rgba(224, 164, 88,0.12)' : 'none',
                      color: deliveryDays === days ? '#E0A458' : 'var(--text-secondary)',
                      border: 'none',
                    }}
                  >
                    Up to {days} day{days > 1 ? 's' : ''}
                  </button>
                ))}
              </div>
            </div>

            {/* Min rating (client-side) */}
            <div>
              <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: 'var(--text-secondary)' }}>MIN RATING</p>
              {[4.5, 4.0, 3.5, 0].map((r) => (
                <button
                  key={r}
                  onClick={() => setMinRating(r)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 10px',
                    borderRadius: 6,
                    fontSize: 13,
                    width: '100%',
                    textAlign: 'left',
                    cursor: 'pointer',
                    background: minRating === r ? 'rgba(224, 164, 88,0.12)' : 'none',
                    color: minRating === r ? '#E0A458' : 'var(--text-secondary)',
                    border: 'none',
                  }}
                >
                  <span style={{ color: 'var(--accent)' }}>★</span>
                  {r === 0 ? 'Any Rating' : `${r}+`}
                </button>
              ))}
            </div>
          </div>
        </aside>

        <div>
          {/* Sort + view controls */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              marginBottom: 24,
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, maxWidth: '100%', minWidth: 0 }}>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Sort by:</span>
              <div style={{ position: 'relative', maxWidth: '100%', minWidth: 0 }}>
                <select
                  aria-label="Sort gigs"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as GigSort | 'relevance')}
                  style={{
                    background: '#1C201D',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    color: 'var(--text-primary)',
                    padding: '8px 32px 8px 8px',
                    maxWidth: '100%',
                    fontSize: 13,
                    cursor: 'pointer',
                    outline: 'none',
                    appearance: 'none',
                    minHeight: 44,
                  }}
                >
                  {SORT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    pointerEvents: 'none',
                    color: 'var(--text-muted)',
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, maxWidth: '100%', minWidth: 0 }}>
              {user && (
                <Link
                  to="/saved"
                  className="btn btn-ghost"
                  style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', padding: '8px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 8, color: '#E0A458' }}
                >
                  <Bookmark size={14} /> Saved
                </Link>
              )}
              <button
                type="button"
                aria-label="Grid view"
                aria-pressed={view === 'grid'}
                onClick={() => setView('grid')}
                className="btn btn-ghost"
                style={{ padding: '8px', minWidth: 44, minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: view === 'grid' ? '#E0A458' : 'var(--text-muted)' }}
              >
                <Grid size={16} />
              </button>
              <button
                type="button"
                aria-label="List view"
                aria-pressed={view === 'list'}
                onClick={() => setView('list')}
                className="btn btn-ghost"
                style={{ padding: '8px', minWidth: 44, minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: view === 'list' ? '#E0A458' : 'var(--text-muted)' }}
              >
                <List size={16} />
              </button>
            </div>
          </div>

          {/* Error state */}
          {error && !loading && (
            <ErrorState
              title="Couldn't load gigs"
              description={BROWSE_LOAD_ERROR}
              onRetry={() => setReloadKey((k) => k + 1)}
            />
          )}

          {/* Loading skeleton */}
          {loading && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 16 }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  style={{
                    height: 300,
                    background: '#1C201D',
                    borderRadius: 'var(--radius-md)',
                    animation: 'pulse 1.5s ease-in-out infinite',
                    opacity: 0.6,
                  }}
                />
              ))}
            </div>
          )}

          {/* Empty state */}
          {!loading && !error && filtered.length === 0 && (
            <div style={{ textAlign: 'center', padding: '80px 16px', color: 'var(--text-muted)' }}>
              <Search size={48} style={{ marginBottom: 16, opacity: 0.3 }} />
              {hasResultFilters ? (
                <>
                  <h2 style={{ fontSize: 18, marginBottom: 8, color: 'var(--text-secondary)' }}>No gigs match your filters</h2>
                  <p style={{ marginBottom: 16 }}>Try changing your search or filters.</p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={resetFilters}
                    style={{ minHeight: 44, minWidth: 44, padding: '8px 24px', gap: 8 }}
                  >
                    Clear filters
                  </button>
                </>
              ) : (
                <>
                  <h2 style={{ fontSize: 18, marginBottom: 8, color: 'var(--text-secondary)' }}>No gigs found</h2>
                  <p>Check back later for new services.</p>
                </>
              )}
            </div>
          )}

          {/* Gig grid */}
          {!loading && !error && filtered.length > 0 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: view === 'grid' ? 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))' : '1fr',
                gap: 16,
              }}
            >
              {filtered.map((gig) => (
                <GigCard
                  key={gig.id}
                  gig={gig}
                  priceFirst
                  isSaved={savedIds.has(gig.id)}
                  onToggleSave={user ? handleToggleSave : undefined}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile filter bottom sheet */}
      {drawerOpen && (
        <div className="browse-drawer-root">
          <div className="browse-drawer-backdrop" onClick={closeDrawer} aria-hidden="true" />
          <div
            id="browse-filter-drawer"
            ref={drawerRef}
            className="browse-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="browse-filter-drawer-title"
            tabIndex={-1}
          >
            <div className="browse-drawer-handle" aria-hidden="true" />
            <div className="browse-drawer-head">
              <h2 id="browse-filter-drawer-title" style={{ fontSize: 18 }}>Filters</h2>
              <button type="button" className="browse-drawer-close" onClick={closeDrawer} aria-label="Close filters">
                <X size={20} />
              </button>
            </div>

            <div className="browse-drawer-body">
              <p className="browse-drawer-label">CATEGORY</p>
              <div className="browse-drawer-chips">
                <Link style={{ minHeight: 44, minWidth: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} to={categoryPath()} onClick={closeDrawer} className={'browse-chip' + (!category ? ' is-active' : '')}>All Categories</Link>
                {categories.map((c) => (
                  <Link style={{ minHeight: 44, minWidth: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} key={c.id} to={categoryPath(c.slug)} onClick={closeDrawer} className={'browse-chip' + (category === c.slug ? ' is-active' : '')}>
                    {c.name}
                  </Link>
                ))}
              </div>

              <label className="browse-drawer-label" htmlFor="browse-drawer-sort">SORT BY</label>
              <select
                id="browse-drawer-sort"
                className="browse-drawer-select"
                value={sort}
                onChange={(e) => setSort(e.target.value as GigSort | 'relevance')}
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>

              <p className="browse-drawer-label">PRICE (Pi)</p>
              <div className="browse-price-inputs">
                <label>
                  <span>Min Pi</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={490}
                    value={minBudget}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(490, Number(e.target.value) || 0))
                      setMinBudget(v)
                      if (v >= maxBudget) setMaxBudget(Math.min(500, v + 10))
                    }}
                    aria-label="Minimum price in Pi"
                  />
                </label>
                <label>
                  <span>Max Pi</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={10}
                    placeholder="Any"
                    value={maxBudget >= 500 ? '' : maxBudget}
                    onChange={(e) => {
                      const raw = e.target.value
                      if (raw === '') { setMaxBudget(500); return }
                      const v = Math.max(minBudget + 10, Math.min(500, Number(raw) || 500))
                      setMaxBudget(v)
                    }}
                    aria-label="Maximum price in Pi"
                  />
                </label>
              </div>

              <p className="browse-drawer-label">DELIVERY TIME</p>
              <div className="browse-drawer-chips">
                {[3, 7, 14, 30].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setDeliveryDays(days)}
                    className={'browse-chip' + (deliveryDays === days ? ' is-active' : '')}
                    aria-pressed={deliveryDays === days}
                  >
                    {days === 30 ? 'Any time' : 'Up to ' + days + ' days'}
                  </button>
                ))}
              </div>

              <p className="browse-drawer-label">MIN RATING</p>
              <div className="browse-drawer-chips">
                {[4.5, 4.0, 3.5, 0].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setMinRating(r)}
                    className={'browse-chip' + (minRating === r ? ' is-active' : '')}
                    aria-pressed={minRating === r}
                  >
                    {r === 0 ? 'Any rating' : r.toFixed(1) + '+ ★'}
                  </button>
                ))}
              </div>
            </div>

            <div className="browse-drawer-foot">
              <button type="button" className="browse-clear-btn" onClick={resetFilters}>Clear all</button>
              <button type="button" className="btn btn-primary browse-show-btn" onClick={closeDrawer}>
                {loading ? 'Updating…' : 'Show ' + filtered.length + ' ' + gigWord}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
