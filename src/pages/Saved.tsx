import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark, Search } from 'lucide-react'
import GigCard from '../components/GigCard'
import { api } from '../lib/api'
import { SAVED_LOAD_ERROR } from '../../shared/loadErrors'
import type { Gig } from '../types'
import { SavedSearchesSection } from '../components/SavedSearches'

export default function Saved() {
  const [gigs, setGigs] = useState<Gig[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    api
      .savedGigs()
      .then(setGigs)
      .catch(() => {
        setError(SAVED_LOAD_ERROR)
      })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])

  const handleToggleSave = useCallback(async (gigId: string, newSaved: boolean) => {
    if (newSaved) {
      // Re-save (shouldn't happen from this page, but be safe)
      try { await api.saveGig(gigId) } catch { /* ignore */ }
    } else {
      // Unsave: remove from list immediately (optimistic)
      setGigs((prev) => prev.filter((g) => g.id !== gigId))
      try {
        await api.unsaveGig(gigId)
      } catch {
        // Revert on failure
        load()
      }
    }
  }, [load])

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 32 }}>
      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <Bookmark size={22} color="#E0A458" fill="#E0A458" />
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>Saved Gigs</h1>
        </div>
        {!error && (
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
            {loading
              ? 'Loading…'
              : gigs.length === 0
                ? 'No bookmarks yet'
                : `${gigs.length} saved gig${gigs.length !== 1 ? 's' : ''}`}
          </p>
        )}
      </div>

      {/* Error */}
      {error && (
        <div
          style={{
            background: 'rgba(239,68,68,0.1)',
            border: '1px solid rgba(239,68,68,0.3)',
            borderRadius: 8,
            padding: '16px',
            marginBottom: 16,
            color: 'var(--error)',
            fontSize: 14,
          }}
        >
          {SAVED_LOAD_ERROR}
          <button
            onClick={load}
            style={{ marginLeft: 8, minHeight: 44, minWidth: 44, textDecoration: 'underline', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: 'inherit' }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
          {Array.from({ length: 4 }).map((_, i) => (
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
      {!loading && !error && gigs.length === 0 && (
        <div style={{ textAlign: 'center', padding: '80px 16px', color: 'var(--text-muted)' }}>
          <Search size={48} style={{ marginBottom: 16, opacity: 0.3 }} />
          <h3 style={{ fontSize: 18, marginBottom: 8, color: 'var(--text-secondary)' }}>No saved gigs yet</h3>
          <p style={{ marginBottom: 16 }}>
            Bookmark gigs you like so you can find them easily later.
          </p>
          <Link to="/browse" className="btn btn-primary" style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', display: 'inline-flex', gap: 8, padding: '8px 24px' }}>
            <Search size={15} /> Browse Gigs
          </Link>
        </div>
      )}

      <SavedSearchesSection />

      {/* Gig grid */}
      {!loading && !error && gigs.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
          {gigs.map((gig) => (
            <GigCard key={gig.id} gig={gig} isSaved onToggleSave={handleToggleSave} priceFirst />
          ))}
        </div>
      )}
    </div>
  )
}
