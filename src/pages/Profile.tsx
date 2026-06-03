import { useParams, Link } from 'react-router-dom'
import { Star, MapPin, Clock, CheckCircle, MessageCircle, Shield } from 'lucide-react'
import GigCard from '../components/GigCard'
import { sellers, gigs, reviews } from '../data/mock'

export default function Profile() {
  const { id } = useParams()
  const seller = sellers.find(s => s.id === id) || sellers[0]
  const sellerGigs = gigs.filter(g => g.seller.id === seller.id)

  return (
    <div className="container" style={{ padding: '32px 24px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 32 }}>
        {/* Sidebar */}
        <aside>
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)',
            padding: 28,
            textAlign: 'center',
            position: 'sticky',
            top: 120,
          }}>
            <img
              src={seller.avatar}
              alt={seller.name}
              style={{ width: 88, height: 88, borderRadius: '50%', margin: '0 auto 12px', border: '3px solid var(--primary)', display: 'block' }}
            />
            <h2 style={{ fontSize: 20, marginBottom: 6 }}>{seller.name}</h2>
            <span className="badge badge-gold" style={{ marginBottom: 12, display: 'inline-block' }}>{seller.level}</span>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 20, color: 'var(--text-secondary)', fontSize: 13 }}>
              <MapPin size={14} />
              {seller.country}
            </div>

            <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, marginBottom: 20 }}>
              {seller.bio}
            </p>

            <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', marginBottom: 10 }}>
              <MessageCircle size={15} /> Contact Me
            </button>
            <button className="btn btn-outline" style={{ width: '100%', justifyContent: 'center' }}>
              View Portfolio
            </button>

            <div className="divider" style={{ margin: '20px 0' }} />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, textAlign: 'left' }}>
              {[
                { label: 'Orders Done', value: seller.completedOrders },
                { label: 'Rating', value: `${seller.rating.toFixed(1)} ★` },
                { label: 'Response', value: seller.responseTime },
                { label: 'Country', value: seller.country },
              ].map(item => (
                <div key={item.label}>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 2 }}>{item.label}</p>
                  <p style={{ fontSize: 14, fontWeight: 600 }}>{item.value}</p>
                </div>
              ))}
            </div>

            <div className="divider" style={{ margin: '20px 0' }} />

            <div style={{ textAlign: 'left' }}>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, fontWeight: 600 }}>SKILLS</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {seller.skills.map(skill => (
                  <span key={skill} className="badge badge-primary" style={{ fontSize: 12 }}>{skill}</span>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 20, color: 'var(--text-muted)', fontSize: 12, justifyContent: 'center' }}>
              <Shield size={13} color="var(--success)" />
              <span style={{ color: 'var(--success)' }}>Verified Pi Pioneer</span>
            </div>
          </div>
        </aside>

        {/* Main content */}
        <div>
          {/* Stats row */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 12,
            marginBottom: 32,
          }}>
            {[
              { label: 'Orders Completed', value: seller.completedOrders, icon: <CheckCircle size={18} color="var(--success)" /> },
              { label: 'Average Rating', value: `${seller.rating.toFixed(1)} / 5.0`, icon: <Star size={18} color="var(--accent)" fill="var(--accent)" /> },
              { label: 'Response Time', value: seller.responseTime, icon: <Clock size={18} color="var(--primary-light)" /> },
              { label: 'Active Gigs', value: sellerGigs.length || gigs.length, icon: <Shield size={18} color="var(--primary-light)" /> },
            ].map(stat => (
              <div key={stat.label} style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                padding: '18px 16px',
              }}>
                <div style={{ marginBottom: 8 }}>{stat.icon}</div>
                <p style={{ fontSize: 20, fontWeight: 700, marginBottom: 2 }}>{stat.value}</p>
                <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{stat.label}</p>
              </div>
            ))}
          </div>

          {/* Gigs */}
          <div style={{ marginBottom: 40 }}>
            <h2 style={{ fontSize: 20, marginBottom: 20 }}>Active Gigs</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
              {(sellerGigs.length > 0 ? sellerGigs : gigs.slice(0, 3)).map(gig => (
                <GigCard key={gig.id} gig={gig} />
              ))}
            </div>
          </div>

          {/* Reviews */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
              <h2 style={{ fontSize: 20 }}>Reviews</h2>
              <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>({seller.completedOrders}+ verified)</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {reviews.map(review => (
                <div key={review.id} style={{
                  padding: '20px',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-md)',
                }}>
                  <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
                    <img src={review.avatar} alt={review.author} style={{ width: 36, height: 36, borderRadius: '50%' }} />
                    <div>
                      <p style={{ fontSize: 14, fontWeight: 600 }}>{review.author}</p>
                      <div style={{ display: 'flex', align: 'center', gap: 6 }}>
                        <div style={{ display: 'flex', gap: 2 }}>
                          {Array.from({ length: review.rating }).map((_, i) => (
                            <Star key={i} size={12} fill="var(--accent)" color="var(--accent)" />
                          ))}
                        </div>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 4 }}>{review.date}</span>
                      </div>
                    </div>
                  </div>
                  <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>{review.comment}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
