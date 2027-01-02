import { useEffect, useRef, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { Star, MapPin, Clock, CheckCircle, MessageCircle, Shield, Award, ShieldCheck, ExternalLink, X, Briefcase } from 'lucide-react'
import GigCard from '../components/GigCard'
import MobileThumbCta from '../components/MobileThumbCta'
import { deliveryLabel, onTimeScore } from '../lib/deliveryLabel'
import InquiryChatDrawer from '../components/InquiryChatDrawer'
import { DetailPageSkeleton, EmptyState, ErrorState } from '../components/ScreenStates'
import { createSellerProfileLoader, initialSellerProfileState } from '../lib/sellerProfile'
import { useAuth } from '../context/AuthContext'
import type { PortfolioItem } from '../types'

export default function Profile() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user: currentUser } = useAuth()
  const [profile, setProfile] = useState(initialSellerProfileState)
  const loader = useRef<ReturnType<typeof createSellerProfileLoader> | null>(null)

  const [showInquiry, setShowInquiry] = useState(false)
  const [lightboxItem, setLightboxItem] = useState<PortfolioItem | null>(null)

  const loadProfile = () => {
    if (!id) return
    if (!loader.current) loader.current = createSellerProfileLoader(setProfile)
    void loader.current.load(id)
  }

  useEffect(() => {
    loadProfile()
    return () => loader.current?.cancel()
  }, [id])

  // Never render the previous seller during the render before the effect for a new id runs.
  const { user, gigs, reviews, loading, loadError } = profile.id === id ? profile : initialSellerProfileState

  if (loading) return <DetailPageSkeleton />
  if (loadError && !user) {
    return (
      <div className="container" style={{ paddingTop: 48, paddingBottom: 48 }}>
        <ErrorState
          title="Couldn't load freelancer profile"
          description="Check your connection and try again. Seller profiles and reviews are safe."
          onRetry={loadProfile}
          retryClassName="desktop-inline-order-cta"
        />
        <MobileThumbCta>
          <button type="button" className="btn btn-primary" onClick={loadProfile}>Retry Loading Profile</button>
        </MobileThumbCta>
      </div>
    )
  }
  if (!user) {
    return (
      <div className="container" style={{ paddingTop: 48, paddingBottom: 48 }}>
        <EmptyState
          title="Profile not found"
          description="This freelancer profile may have moved or is no longer active."
          action={<Link style={{ minHeight: 44, minWidth: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} to="/browse" className="btn btn-primary desktop-inline-order-cta">Browse Gigs</Link>}
        />
        <MobileThumbCta>
          <Link to="/browse" className="btn btn-primary">Browse Gigs</Link>
        </MobileThumbCta>
      </div>
    )
  }

  const isSelf = currentUser?.id === user.id
  const portfolio = user.portfolio ?? []
  const verifiedSkills = user.verifiedSkills ?? []

  const handleContact = () => {
    if (!currentUser) {
      navigate('/login', { state: { from: `/seller/${user.id}` } })
      return
    }
    setShowInquiry(true)
  }

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 32 }}>
      <div className="layout-profile">
        <aside>
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 28, textAlign: 'center' }} className="sticky-panel">
            <img src={user.avatar} alt={user.displayName} style={{ width: 88, height: 88, borderRadius: '50%', margin: '0 auto 12px', border: '3px solid var(--primary)', display: 'block' }} />
            <h2 style={{ fontSize: 20, marginBottom: 6 }}>{user.displayName}</h2>
            <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
              <span className="badge badge-gold">{user.level}</span>
              {user.foundingFreelancer && (
                <span className="badge founding-badge" style={{ background: 'rgba(245,166,35,0.18)', color: 'var(--accent)', border: '1px solid rgba(245,166,35,0.45)', display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap', flexShrink: 0 }}>
                  <Award size={12} /> Founding Freelancer
                </span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 16, color: 'var(--text-secondary)', fontSize: 13 }}>
              <MapPin size={14} />
              {user.country || 'Pi Network Global'}
            </div>

            <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, marginBottom: 20 }}>{user.bio}</p>

            {!isSelf && (
              <button className="btn btn-primary desktop-inline-order-cta" style={{ width: '100%', justifyContent: 'center', marginBottom: 10 }} onClick={handleContact}>
                <MessageCircle size={15} /> Contact {user.displayName.split(' ')[0]}
              </button>
            )}

            <div className="divider" style={{ margin: '20px 0' }} />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, textAlign: 'left' }}>
              {[
                { label: 'Orders Done', value: user.completedOrders },
                { label: 'On-Time Score', value: onTimeScore(user) !== null ? onTimeScore(user) + '%' : '—', highlight: onTimeScore(user) !== null },
                { label: 'Seller Rating', value: user.sellerReviewCount > 0 ? `${user.sellerRating.toFixed(1)} ★` : 'New' },
                { label: 'Response', value: user.responseTime },
                { label: 'Client Rating', value: user.clientReviewCount > 0 ? `${user.clientRating.toFixed(1)} ★` : 'No client reviews yet' },
                { label: 'Delivered', value: user.totalDeliveredOrders ?? user.completedOrders },
              ].map((item) => (
                <div key={item.label}>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 2 }}>{item.label}</p>
                  <p style={{ fontSize: 14, fontWeight: 600, color: item.highlight ? 'var(--success)' : undefined }}>{item.value}</p>
                </div>
              ))}
            </div>

            {verifiedSkills.length > 0 && (
              <>
                <div className="divider" style={{ margin: '20px 0' }} />
                <div style={{ textAlign: 'left' }}>
                  <p style={{ fontSize: 12, color: 'var(--success)', marginBottom: 10, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <ShieldCheck size={13} /> VERIFIED SKILLS
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {verifiedSkills.map((skill) => (
                      <span
                        key={skill}
                        className="badge"
                        style={{
                          background: 'rgba(34,197,94,0.12)',
                          color: 'var(--success)',
                          border: '1px solid rgba(34,197,94,0.3)',
                          fontSize: 12,
                        }}
                      >
                        ✓ {skill}
                      </span>
                    ))}
                  </div>
                </div>
              </>
            )}

            {user.skills.length > 0 && (
              <>
                <div className="divider" style={{ margin: '20px 0' }} />
                <div style={{ textAlign: 'left' }}>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, fontWeight: 600 }}>SKILLS</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {user.skills.map((skill) => (
                      <span key={skill} className="badge" style={{ background: 'var(--bg-hover)', fontSize: 12 }}>{skill}</span>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="divider" style={{ margin: '20px 0' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'left' }}>
              {[
                { icon: Shield, text: 'Pi Network Verified Pioneer' },
                { icon: onTimeScore(user) !== null ? CheckCircle : Clock, text: deliveryLabel(user) },
                { icon: Clock, text: `Responds within ${user.responseTime}` },
              ].map((item) => (
                <div key={item.text} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-secondary)' }}>
                  <item.icon size={13} color="var(--success)" />
                  {item.text}
                </div>
              ))}
            </div>
          </div>
        </aside>

        <div className="profile-main-col" style={{ display: 'flex', flexDirection: 'column', gap: 40 }}>
          {/* Portfolio Gallery */}
          {portfolio.length > 0 && (
            <section>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
                <h2 style={{ fontSize: 22, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Briefcase size={20} color="var(--accent)" /> Portfolio Gallery ({portfolio.length})
                </h2>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))', gap: 16 }}>
                {portfolio.map((item, idx) => (
                  <div
                    key={item.id ?? idx}
                    className="card"
                    style={{ overflow: 'hidden', cursor: 'pointer', display: 'flex', flexDirection: 'column' }}
                    onClick={() => setLightboxItem(item)}
                  >
                    {item.imageUrl ? (
                      <div style={{ height: 150, overflow: 'hidden', background: 'var(--bg-surface)' }}>
                        <img src={item.imageUrl} alt={item.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      </div>
                    ) : (
                      <div style={{ height: 110, background: 'linear-gradient(135deg, rgba(13, 110, 110,0.2), rgba(245,166,35,0.12))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Briefcase size={28} color="var(--primary-light)" />
                      </div>
                    )}
                    <div style={{ padding: 14, flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {item.category && (
                        <span className="badge badge-primary" style={{ alignSelf: 'flex-start', fontSize: 12 }}>{item.category}</span>
                      )}
                      <h3 style={{ fontSize: 15, fontWeight: 700 }}>{item.title}</h3>
                      {item.description && (
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{item.description}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Services */}
          <section>
            <h2 style={{ fontSize: 22, marginBottom: 20 }}>Services ({gigs.length})</h2>
            {gigs.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>No active services yet.</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 20 }}>
                {gigs.map((gig) => <GigCard key={gig.id} gig={gig} priceFirst />)}
              </div>
            )}
          </section>

          {/* Reviews */}
          <section>
            <h2 style={{ fontSize: 22, marginBottom: 20 }}>
              Reviews ({reviews.length})
            </h2>
            {reviews.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
                No on-platform reviews yet.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {reviews.map((review) => (
                  <div key={review.id} style={{ padding: 20, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ display: 'flex', gap: 12, marginBottom: 10, alignItems: 'center' }}>
                      <img src={review.authorAvatar} alt={review.authorName} style={{ width: 36, height: 36, borderRadius: '50%' }} />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <p style={{ fontSize: 14, fontWeight: 600 }}>{review.authorName}</p>
                          <span className="badge" style={{ fontSize: 12, background: 'var(--bg-hover)' }}>
                            {review.role === 'freelancer' ? 'As Seller' : 'As Client'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                          <div style={{ display: 'flex', gap: 2 }}>
                            {Array.from({ length: review.rating }).map((_, i) => (
                              <Star key={i} size={12} fill="var(--accent)" color="var(--accent)" />
                            ))}
                          </div>
                          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{new Date(review.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>{review.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <MobileThumbCta>
        {isSelf ? (
          <Link to="/dashboard" className="btn btn-primary">Open Dashboard</Link>
        ) : (
          <button type="button" className="btn btn-primary" onClick={handleContact}>
            <MessageCircle size={15} /> <span>Contact {user.displayName.split(' ')[0]}</span>
          </button>
        )}
      </MobileThumbCta>

      {/* Portfolio Lightbox */}
      {lightboxItem && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(10, 12, 11, 0.82)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
          onClick={() => setLightboxItem(null)}
        >
          <div className="card" style={{ maxWidth: 640, width: '100%', overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
            {lightboxItem.imageUrl && (
              <div style={{ maxHeight: 340, overflow: 'hidden' }}>
                <img src={lightboxItem.imageUrl} alt={lightboxItem.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
            )}
            <div style={{ padding: 22 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 10 }}>
                <div>
                  {lightboxItem.category && <span className="badge badge-primary" style={{ marginBottom: 6, display: 'inline-block' }}>{lightboxItem.category}</span>}
                  <h3 style={{ fontSize: 20 }}>{lightboxItem.title}</h3>
                </div>
                <button type="button" className="btn btn-outline" style={{ padding: '5px 8px' }} onClick={() => setLightboxItem(null)}>
                  <X size={16} />
                </button>
              </div>
              {lightboxItem.description && (
                <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, marginBottom: 16 }}>{lightboxItem.description}</p>
              )}
              {(lightboxItem.linkUrl || lightboxItem.url) && (
                <a
                  href={lightboxItem.linkUrl || lightboxItem.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-accent"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
                >
                  View Project <ExternalLink size={14} />
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {showInquiry && (
        <InquiryChatDrawer
          sellerId={user.id}
          sellerName={user.displayName}
          sellerAvatar={user.avatar}
          onClose={() => setShowInquiry(false)}
        />
      )}
    </div>
  )
}
