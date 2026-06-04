import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Star, MapPin, Clock, CheckCircle, MessageCircle, Shield } from 'lucide-react'
import GigCard from '../components/GigCard'
import { api } from '../lib/api'
import type { Gig, PublicUser, UserReview } from '../types'

export default function Profile() {
  const { id } = useParams()
  const [user, setUser] = useState<PublicUser | null>(null)
  const [gigs, setGigs] = useState<Gig[]>([])
  const [reviews, setReviews] = useState<UserReview[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) return
    setLoading(true)
    api.user(id)
      .then((res) => {
        setUser(res.user)
        setGigs(res.gigs)
        setReviews(res.reviews)
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return <div className="container" style={{ padding: '64px 0', textAlign: 'center', color: 'var(--text-muted)' }}>Loading profile...</div>
  }
  if (!user) {
    return (
      <div className="container" style={{ padding: '64px 0', textAlign: 'center' }}>
        <p style={{ color: 'var(--text-muted)', marginBottom: 16 }}>Profile not found</p>
        <Link to="/browse" className="btn btn-outline">Browse Gigs</Link>
      </div>
    )
  }

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 32 }}>
      <div className="layout-profile">
        <aside>
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 28, textAlign: 'center' }} className="sticky-panel">
            <img src={user.avatar} alt={user.displayName} style={{ width: 88, height: 88, borderRadius: '50%', margin: '0 auto 12px', border: '3px solid var(--primary)', display: 'block' }} />
            <h2 style={{ fontSize: 20, marginBottom: 6 }}>{user.displayName}</h2>
            <span className="badge badge-gold" style={{ marginBottom: 12, display: 'inline-block' }}>{user.level}</span>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 20, color: 'var(--text-secondary)', fontSize: 13 }}>
              <MapPin size={14} />
              {user.country}
            </div>

            <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, marginBottom: 20 }}>{user.bio}</p>

            <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', marginBottom: 10 }}>
              <MessageCircle size={15} /> Contact Me
            </button>

            <div className="divider" style={{ margin: '20px 0' }} />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, textAlign: 'left' }}>
              {[
                { label: 'Orders Done', value: user.completedOrders },
                { label: 'Seller Rating', value: `${user.sellerRating.toFixed(1)} ★` },
                { label: 'Response', value: user.responseTime },
                { label: 'Client Rating', value: `${user.clientRating.toFixed(1)} ★` },
              ].map((item) => (
                <div key={item.label}>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 2 }}>{item.label}</p>
                  <p style={{ fontSize: 14, fontWeight: 600 }}>{item.value}</p>
                </div>
              ))}
            </div>

            {user.skills.length > 0 && (
              <>
                <div className="divider" style={{ margin: '20px 0' }} />
                <div style={{ textAlign: 'left' }}>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, fontWeight: 600 }}>SKILLS</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {user.skills.map((skill) => (
                      <span key={skill} className="badge badge-primary" style={{ fontSize: 12 }}>{skill}</span>
                    ))}
                  </div>
                </div>
              </>
            )}

            {user.freelancerStatus === 'approved' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 20, color: 'var(--success)', fontSize: 12, justifyContent: 'center' }}>
                <Shield size={13} color="var(--success)" />
                <span>Verified Pi Freelancer</span>
              </div>
            )}
          </div>
        </aside>

        <div>
          <div className="grid-stats-4" style={{ marginBottom: 32 }}>
            {[
              { label: 'Orders Completed', value: user.completedOrders, icon: <CheckCircle size={18} color="var(--success)" /> },
              { label: 'Seller Rating', value: `${user.sellerRating.toFixed(1)} / 5.0`, icon: <Star size={18} color="var(--accent)" fill="var(--accent)" /> },
              { label: 'Response Time', value: user.responseTime, icon: <Clock size={18} color="var(--primary-light)" /> },
              { label: 'Active Gigs', value: gigs.length, icon: <Shield size={18} color="var(--primary-light)" /> },
            ].map((stat) => (
              <div key={stat.label} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: '18px 16px' }}>
                <div style={{ marginBottom: 8 }}>{stat.icon}</div>
                <p style={{ fontSize: 20, fontWeight: 700, marginBottom: 2 }}>{stat.value}</p>
                <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{stat.label}</p>
              </div>
            ))}
          </div>

          <div style={{ marginBottom: 40 }}>
            <h2 style={{ fontSize: 20, marginBottom: 20 }}>Active Gigs</h2>
            {gigs.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>No active gigs yet.</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
                {gigs.map((gig) => (
                  <GigCard key={gig.id} gig={gig} />
                ))}
              </div>
            )}
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
              <h2 style={{ fontSize: 20 }}>Reviews</h2>
              <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>({reviews.length})</span>
            </div>
            {reviews.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>No reviews yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {reviews.map((review) => (
                  <div key={review.id} style={{ padding: '20px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
                      <img src={review.authorAvatar} alt={review.authorName} style={{ width: 36, height: 36, borderRadius: '50%' }} />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <p style={{ fontSize: 14, fontWeight: 600 }}>{review.authorName}</p>
                          <span className="badge" style={{ fontSize: 10, background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>
                            as {review.role}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                          <div style={{ display: 'flex', gap: 2 }}>
                            {Array.from({ length: review.rating }).map((_, i) => (
                              <Star key={i} size={12} fill="var(--accent)" color="var(--accent)" />
                            ))}
                          </div>
                          <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 4 }}>{new Date(review.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>{review.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
