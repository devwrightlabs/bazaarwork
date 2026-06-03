import { useState, useMemo } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import { SlidersHorizontal, Grid, List, ChevronDown, Search } from 'lucide-react'
import GigCard from '../components/GigCard'
import { gigs, categories } from '../data/mock'

const SORT_OPTIONS = [
  { value: 'relevance', label: 'Best Match' },
  { value: 'rating', label: 'Highest Rated' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
  { value: 'newest', label: 'Newest First' },
]

export default function Browse() {
  const { category } = useParams()
  const [searchParams] = useSearchParams()
  const query = searchParams.get('q') || ''

  const [sort, setSort] = useState('relevance')
  const [maxPrice, setMaxPrice] = useState(500)
  const [minRating, setMinRating] = useState(0)
  const [deliveryDays, setDeliveryDays] = useState(30)
  const [view, setView] = useState<'grid' | 'list'>('grid')

  const filtered = useMemo(() => {
    let result = [...gigs]

    if (category) {
      result = result.filter(g => g.category === category.replace('-', ' ').toLowerCase() || g.tags.some(t => t.toLowerCase().includes(category)))
    }

    if (query) {
      const q = query.toLowerCase()
      result = result.filter(g =>
        g.title.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.tags.some(t => t.toLowerCase().includes(q)) ||
        g.category.toLowerCase().includes(q)
      )
    }

    result = result.filter(g => g.price <= maxPrice && g.rating >= minRating && g.deliveryDays <= deliveryDays)

    if (sort === 'rating') result.sort((a, b) => b.rating - a.rating)
    else if (sort === 'price-asc') result.sort((a, b) => a.price - b.price)
    else if (sort === 'price-desc') result.sort((a, b) => b.price - a.price)

    return result
  }, [category, query, sort, maxPrice, minRating, deliveryDays])

  const categoryData = categories.find(c => c.slug === category)

  return (
    <div className="container" style={{ padding: '32px 24px' }}>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        {query ? (
          <h1 style={{ fontSize: 24, marginBottom: 6 }}>
            Results for "<span style={{ color: 'var(--primary-light)' }}>{query}</span>"
          </h1>
        ) : categoryData ? (
          <h1 style={{ fontSize: 24, marginBottom: 6 }}>
            {categoryData.icon} {categoryData.name}
          </h1>
        ) : (
          <h1 style={{ fontSize: 24, marginBottom: 6 }}>All Gigs</h1>
        )}
        <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
          {filtered.length} services available
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 28 }}>
        {/* Sidebar Filters */}
        <aside>
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            padding: 20,
            position: 'sticky',
            top: 120,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
              <SlidersHorizontal size={16} color="var(--primary-light)" />
              <h3 style={{ fontSize: 15, fontWeight: 600 }}>Filters</h3>
            </div>

            {/* Categories */}
            <div style={{ marginBottom: 24 }}>
              <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: 'var(--text-secondary)' }}>CATEGORY</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Link
                  to="/browse"
                  style={{
                    padding: '6px 10px',
                    borderRadius: 6,
                    fontSize: 13,
                    color: !category ? 'var(--primary-light)' : 'var(--text-secondary)',
                    background: !category ? 'var(--primary-glow)' : 'none',
                  }}
                >
                  All Categories
                </Link>
                {categories.map(c => (
                  <Link
                    key={c.id}
                    to={`/browse/${c.slug}`}
                    style={{
                      padding: '6px 10px',
                      borderRadius: 6,
                      fontSize: 13,
                      color: category === c.slug ? 'var(--primary-light)' : 'var(--text-secondary)',
                      background: category === c.slug ? 'var(--primary-glow)' : 'none',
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

            {/* Budget */}
            <div style={{ marginBottom: 24 }}>
              <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: 'var(--text-secondary)' }}>MAX BUDGET</p>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Up to</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--primary-light)' }}>
                  <span className="pi-symbol">π</span> {maxPrice}
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={500}
                step={10}
                value={maxPrice}
                onChange={e => setMaxPrice(+e.target.value)}
                style={{ width: '100%', accentColor: 'var(--primary)' }}
              />
            </div>

            {/* Delivery */}
            <div style={{ marginBottom: 24 }}>
              <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: 'var(--text-secondary)' }}>DELIVERY TIME</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {[3, 7, 14, 30].map(days => (
                  <button
                    key={days}
                    onClick={() => setDeliveryDays(days)}
                    style={{
                      padding: '6px 10px',
                      borderRadius: 6,
                      fontSize: 13,
                      textAlign: 'left',
                      cursor: 'pointer',
                      background: deliveryDays === days ? 'var(--primary-glow)' : 'none',
                      color: deliveryDays === days ? 'var(--primary-light)' : 'var(--text-secondary)',
                      border: 'none',
                    }}
                  >
                    Up to {days} day{days > 1 ? 's' : ''}
                  </button>
                ))}
              </div>
            </div>

            {/* Rating */}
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
                    background: minRating === r ? 'var(--primary-glow)' : 'none',
                    color: minRating === r ? 'var(--primary-light)' : 'var(--text-secondary)',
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

        {/* Results */}
        <div>
          {/* Sort bar */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 20,
            gap: 12,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Sort by:</span>
              <div style={{ position: 'relative' }}>
                <select
                  value={sort}
                  onChange={e => setSort(e.target.value)}
                  style={{
                    background: 'var(--bg-card)',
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
                  {SORT_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                <ChevronDown size={14} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 4 }}>
              <button
                onClick={() => setView('grid')}
                className="btn btn-ghost"
                style={{ padding: '6px 8px', color: view === 'grid' ? 'var(--primary-light)' : 'var(--text-muted)' }}
              >
                <Grid size={16} />
              </button>
              <button
                onClick={() => setView('list')}
                className="btn btn-ghost"
                style={{ padding: '6px 8px', color: view === 'list' ? 'var(--primary-light)' : 'var(--text-muted)' }}
              >
                <List size={16} />
              </button>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '80px 20px', color: 'var(--text-muted)' }}>
              <Search size={48} style={{ marginBottom: 16, opacity: 0.3 }} />
              <h3 style={{ fontSize: 18, marginBottom: 8, color: 'var(--text-secondary)' }}>No gigs found</h3>
              <p>Try adjusting your filters or search terms</p>
            </div>
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: view === 'grid' ? 'repeat(auto-fill, minmax(260px, 1fr))' : '1fr',
              gap: 16,
            }}>
              {filtered.map(gig => (
                <GigCard key={gig.id} gig={gig} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
