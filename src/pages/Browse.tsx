import { useState, useMemo, useEffect, useCallback } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import { SlidersHorizontal, Grid, List, ChevronDown, Search, Bookmark } from 'lucide-react'
import GigCard from '../components/GigCard'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import type { Category, Gig, GigSort } from '../types'

const SORT_OPTIONS: { value: GigSort | 'relevance'; label: string }[] = [
  { value: 'relevance', label: 'Best Match' },
  { value: 'rating', label: 'Highest Rated' },
  { value: 'budget_asc', label: 'Price: Low to High' },
  { value: 'budget_desc', label: 'Price: High to Low' },
  { value: 'newest', label: 'Newest First' },
]

export default function Browse() {
  const { category } = useParams()
  const [searchParams] = useSearchParams()
  const query = searchParams.get('q') || ''
  const { user } = useAuth()

  const [gigs, setGigs] = useState<Gig[]>([])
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

  useEffect(() => {
    api.categories().then(setCategories).catch(() => {})
  }, [])

  // Fetch saved gig IDs when user is logged in
  useEffect(() => {
    if (!user) { setSavedIds(new Set()); return }
    api.savedGigIds().then((ids) => setSavedIds(new Set(ids))).catch(() => {})
  }, [user])

  useEffect(() => {
    setLoading(true)
    setError(null)
    const serverSort = sort === 'relevance' ? undefined : sort
    api.gigs({
      category,
      q: query || undefined,
      minBudget: minBudget > 0 ? minBudget : undefined,
      maxBudget: maxBudget < 500 ? maxBudget : undefined,
      sort: serverSort,
    })
      .then(setGigs)
      .catch((err: unknown) => {
        setGigs([])
        setError(err instanceof Error ? err.message : 'Failed to load gigs')
      })
      .finally(() => setLoading(false))
  }, [category, query, sort, minBudget, maxBudget])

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
  const filtered = useMemo(() => {
    return gigs.filter(
      (g) => g.rating >= minRating && g.deliveryDays <= deliveryDays,
    )
  }, [gigs, minRating, deliveryDays])

  const categoryData = categories.find((c) => c.slug === category)

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 32 }}>
      <div style={{ marginBottom: 24 }}>
        {query ? (
          <h1 style={{ fontSize: 24, marginBottom: 6 }}>
            Results for "<span style={{ color: '#F0C040' }}>{query}</span>"
          </h1>
        ) : categoryData ? (
          <h1 style={{ fontSize: 24, marginBottom: 6 }}>
            {categoryData.icon} {categoryData.name}
          </h1>
        ) : (
          <h1 style={{ fontSize: 24, marginBottom: 6 }}>All Gigs</h1>
        )}
        <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
          {loading ? 'Loading…' : `${filtered.length} ${filtered.length === 1 ? 'service' : 'services'} available`}
        </p>
      </div>

      <div className="layout-browse">
        <aside>
          <div
            style={{
              background: '#1A1A24',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              padding: 20,
            }}
            className="sticky-panel"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
              <SlidersHorizontal size={16} color="#F0C040" />
              <h3 style={{ fontSize: 15, fontWeight: 600 }}>Filters</h3>
            </div>

            {/* Category */}
            <div style={{ marginBottom: 24 }}>
              <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: 'var(--text-secondary)' }}>CATEGORY</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Link
                  to="/browse"
                  style={{
                    padding: '6px 10px',
                    borderRadius: 6,
                    fontSize: 13,
                    color: !category ? '#F0C040' : 'var(--text-secondary)',
                    background: !category ? 'rgba(240,192,64,0.12)' : 'none',
                  }}
                >
                  All Categories
                </Link>
                {categories.map((c) => (
                  <Link
                    key={c.id}
                    to={`/browse/${c.slug}`}
                    style={{
                      padding: '6px 10px',
                      borderRadius: 6,
                      fontSize: 13,
                      color: category === c.slug ? '#F0C040' : 'var(--text-secondary)',
                      background: category === c.slug ? 'rgba(240,192,64,0.12)' : 'none',
                      display: 'flex',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span>{c.icon} {c.name}</span>
                    <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{c.gigCount.toLocaleString()}</span>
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
                <span style={{ fontSize: 13, fontWeight: 600, color: '#F0C040' }}>
                  <span className="pi-symbol">π</span> {minBudget}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={490}
                step={10}
                value={minBudget}
                onChange={(e) => setMinBudget(Math.min(+e.target.value, maxBudget - 10))}
                style={{ width: '100%', accentColor: '#F0C040', marginBottom: 10 }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Max</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#F0C040' }}>
                  <span className="pi-symbol">π</span> {maxBudget === 500 ? '∞' : maxBudget}
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={500}
                step={10}
                value={maxBudget}
                onChange={(e) => setMaxBudget(Math.max(+e.target.value, minBudget + 10))}
                style={{ width: '100%', accentColor: '#F0C040' }}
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
                      background: deliveryDays === days ? 'rgba(240,192,64,0.12)' : 'none',
                      color: deliveryDays === days ? '#F0C040' : 'var(--text-secondary)',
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
                    background: minRating === r ? 'rgba(240,192,64,0.12)' : 'none',
                    color: minRating === r ? '#F0C040' : 'var(--text-secondary)',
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
              marginBottom: 20,
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Sort by:</span>
              <div style={{ position: 'relative' }}>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as GigSort | 'relevance')}
                  style={{
                    background: '#1A1A24',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    color: 'var(--text-primary)',
                    padding: '6px 32px 6px 12px',
                    fontSize: 13,
                    cursor: 'pointer',
                    outline: 'none',
                    appearance: 'none',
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

            <div style={{ display: 'flex', gap: 4 }}>
              {user && (
                <Link
                  to="/saved"
                  className="btn btn-ghost"
                  style={{ padding: '6px 10px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 4, color: '#F0C040' }}
                >
                  <Bookmark size={14} /> Saved
                </Link>
              )}
              <button
                onClick={() => setView('grid')}
                className="btn btn-ghost"
                style={{ padding: '6px 8px', color: view === 'grid' ? '#F0C040' : 'var(--text-muted)' }}
              >
                <Grid size={16} />
              </button>
              <button
                onClick={() => setView('list')}
                className="btn btn-ghost"
                style={{ padding: '6px 8px', color: view === 'list' ? '#F0C040' : 'var(--text-muted)' }}
              >
                <List size={16} />
              </button>
            </div>
          </div>

          {/* Error state */}
          {error && (
            <div
              style={{
                background: 'rgba(239,68,68,0.1)',
                border: '1px solid rgba(239,68,68,0.3)',
                borderRadius: 8,
                padding: '16px 20px',
                marginBottom: 20,
                color: 'var(--error)',
                fontSize: 14,
              }}
            >
              {error}
            </div>
          )}

          {/* Loading skeleton */}
          {loading && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 16 }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  style={{
                    height: 300,
                    background: '#1A1A24',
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
            <div style={{ textAlign: 'center', padding: '80px 20px', color: 'var(--text-muted)' }}>
              <Search size={48} style={{ marginBottom: 16, opacity: 0.3 }} />
              <h3 style={{ fontSize: 18, marginBottom: 8, color: 'var(--text-secondary)' }}>No gigs found</h3>
              <p>Try adjusting your filters or search terms</p>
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
                  isSaved={savedIds.has(gig.id)}
                  onToggleSave={user ? handleToggleSave : undefined}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
