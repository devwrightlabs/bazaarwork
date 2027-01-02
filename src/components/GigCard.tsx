import { Link } from 'react-router-dom'
import { Star, Clock, Bookmark, Award, ShieldCheck } from 'lucide-react'
import type { Gig } from '../types'

interface Props {
  gig: Gig
  /** Whether this gig is bookmarked by the current user. */
  isSaved?: boolean
  /** If provided, the bookmark button is active and calls this on click. */
  onToggleSave?: (gigId: string, newSaved: boolean) => void
  /** Render the Pi price before the title; preserve the desktop footer position with CSS. */
  priceFirst?: boolean
}

const SEEDED_DEMO_USERNAMES = new Set(['alexrivera', 'priyasharma', 'marcorossi', 'fatimaalrashid', 'jamesokonkwo'])

const levelColors: Record<string, string> = {
  New: 'var(--text-secondary)',
  Rising: '#10B981',
  'Top Rated': '#D9913B',
  Pro: '#2DD4BF',
}

export default function GigCard({ gig, isSaved = false, onToggleSave, priceFirst = false }: Props) {
  const fromPrice = gig.packages.basic.price
  const isSampleGig = SEEDED_DEMO_USERNAMES.has(gig.seller.username)

  const handleBookmark = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (onToggleSave) onToggleSave(gig.id, !isSaved)
  }

  const priceContent = (
  <div className="gig-card-price" style={{ textAlign: 'right' }}>
    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>From </span>
    <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--primary-light)' }}>
      
      {fromPrice} Pi
    </span>
    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>Powered by PegPay</div>
  </div>
  )

  return (
    <article className={priceFirst ? 'card price-first-card' : 'card'} style={{ position: 'relative', cursor: 'pointer' }}>
      <Link className="gig-card-link" to={`/gig/${gig.id}`} style={{ display: 'block', color: 'inherit', textDecoration: 'none' }}>
        {/* Image */}
        <div className="gig-card-image" style={{ position: 'relative', height: 180, overflow: 'hidden' }}>
          <img
            src={gig.image}
            alt={priceFirst ? '' : gig.title}
            style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.3s ease' }}
            onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.05)')}
            onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
          />
          <div style={{ position: 'absolute', top: 10, left: 10, display: 'flex', gap: 6, flexWrap: 'wrap', maxWidth: '75%' }}>
            {gig.isSponsored && (
              <span className="badge" style={{ background: 'rgba(13, 110, 110,0.9)', color: '#fff', border: '1px solid rgba(196,181,253,0.55)', fontSize: 12, fontWeight: 700 }}>
                Sponsored
              </span>
            )}
            {gig.featured && (
              <span className="badge badge-gold">Featured</span>
            )}
            {isSampleGig && (
              <span className="badge" style={{ background: 'rgba(18, 20, 18, 0.78)', color: 'var(--text-secondary)', border: '1px solid var(--border-light)', fontSize: 12 }}>
                Sample
              </span>
            )}
            {gig.seller.foundingFreelancer && (
              <span className="badge" style={{ background: 'rgba(18,20,18,0.82)', color: 'var(--accent)', border: '1px solid rgba(217,145,59,0.45)', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
                <Award size={11} /> Founding
              </span>
            )}
          </div>

        </div>

        {priceFirst && priceContent}

        {/* Seller info */}
        <div className="gig-card-seller" style={{ padding: '14px 14px 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <img
              src={gig.seller.avatar}
              alt={gig.seller.displayName}
              style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--bg-hover)' }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: 13, fontWeight: 500 }}>{gig.seller.displayName}</span>
              <span
                className="badge"
                style={{
                  marginLeft: 6,
                  fontSize: 12,
                  padding: '1px 6px',
                  color: levelColors[gig.seller.level] ?? 'var(--text-secondary)',
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                {gig.seller.level}
              </span>
              {(gig.seller.verifiedSkills?.length ?? 0) > 0 && (
                <span title={`Verified: ${gig.seller.verifiedSkills!.join(', ')}`} style={{ marginLeft: 5, display: 'inline-flex', verticalAlign: 'middle', color: 'var(--success)' }}>
                  <ShieldCheck size={13} />
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Title */}
        <div className="gig-card-title" style={{ padding: '10px 14px' }}>
          <p
            style={{
              fontSize: 14,
              lineHeight: 1.5,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              color: 'var(--text-primary)',
            }}
          >
            {gig.title}
          </p>
        </div>

        {/* Rating */}
        <div className="gig-card-rating" style={{ padding: '0 14px', display: 'flex', alignItems: 'center', gap: 4 }}>
          <Star size={13} fill="var(--accent)" color="var(--accent)" />
          {gig.reviewCount > 0 ? (
            <>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)' }}>{gig.rating.toFixed(1)}</span>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>({gig.reviewCount})</span>
            </>
          ) : (
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>New</span>
          )}
        </div>

        {/* Price & delivery */}
        <div
          className="gig-card-footer"
          style={{
            padding: '12px 14px',
            marginTop: 10,
            borderTop: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div className="gig-card-delivery" style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--text-muted)', fontSize: 12 }}>
            <Clock size={12} />
            <span>{gig.deliveryDays}d delivery</span>
          </div>
          {!priceFirst && priceContent}
        </div>
      </Link>
          {/* Bookmark button */}
          <button
            type="button"
            aria-label={isSaved ? 'Remove bookmark' : 'Bookmark this gig'}
            style={{
              position: 'absolute',
              top: 6,
              right: 6,
              zIndex: 2,
              background: isSaved ? 'rgba(224, 164, 88,0.85)' : 'rgba(0,0,0,0.5)',
              border: 'none',
              borderRadius: '50%',
              width: 44,
              height: 44,
              minWidth: 44,
              minHeight: 44,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: onToggleSave ? 'pointer' : 'default',
              backdropFilter: 'blur(4px)',
              transition: 'background 0.2s',
            }}
            onClick={handleBookmark}
            onMouseEnter={(e) => {
              if (!onToggleSave) return
              e.currentTarget.style.background = isSaved ? 'rgba(224, 164, 88,1)' : 'rgba(13, 110, 110,0.7)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = isSaved ? 'rgba(224, 164, 88,0.85)' : 'rgba(0,0,0,0.5)'
            }}
          >
            <Bookmark
              size={16}
              color={isSaved ? '#101210' : 'white'}
              fill={isSaved ? '#101210' : 'none'}
            />
          </button>
    </article>
  )
}
