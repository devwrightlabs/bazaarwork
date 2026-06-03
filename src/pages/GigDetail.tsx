import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Star, Clock, RefreshCw, Shield, ChevronRight, MessageCircle, Heart, Share2, CheckCircle } from 'lucide-react'
import { gigs, reviews } from '../data/mock'

export default function GigDetail() {
  const { id } = useParams()
  const gig = gigs.find(g => g.id === id) || gigs[0]
  const [selectedPackage, setSelectedPackage] = useState('standard')

  const packages = {
    basic: { name: 'Basic', price: gig.price, delivery: gig.deliveryDays, revisions: 1, description: 'Core deliverables, perfect to get started.' },
    standard: { name: 'Standard', price: Math.round(gig.price * 1.8), delivery: Math.round(gig.deliveryDays * 0.8), revisions: 3, description: 'Most popular. Full scope with priority delivery.' },
    premium: { name: 'Premium', price: Math.round(gig.price * 3), delivery: Math.round(gig.deliveryDays * 0.5), revisions: 999, description: 'Everything included, unlimited revisions, dedicated support.' },
  }

  const pkg = packages[selectedPackage as keyof typeof packages]

  return (
    <div className="container" style={{ padding: '32px 24px' }}>
      {/* Breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 24, fontSize: 13, color: 'var(--text-muted)' }}>
        <Link to="/" style={{ color: 'var(--text-muted)' }}>Home</Link>
        <ChevronRight size={12} />
        <Link to="/browse" style={{ color: 'var(--text-muted)' }}>Browse</Link>
        <ChevronRight size={12} />
        <Link to={`/browse/${gig.category}`} style={{ color: 'var(--text-muted)' }}>{gig.category}</Link>
        <ChevronRight size={12} />
        <span style={{ color: 'var(--text-primary)' }}>{gig.title.slice(0, 40)}...</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 40 }}>
        {/* Left */}
        <div>
          <h1 style={{ fontSize: 26, lineHeight: 1.3, marginBottom: 16 }}>{gig.title}</h1>

          {/* Seller info */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
            <Link to={`/seller/${gig.seller.id}`}>
              <img src={gig.seller.avatar} alt={gig.seller.name} style={{ width: 44, height: 44, borderRadius: '50%' }} />
            </Link>
            <div>
              <Link to={`/seller/${gig.seller.id}`} style={{ fontWeight: 600, fontSize: 15 }}>{gig.seller.name}</Link>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                <span className="badge badge-gold" style={{ fontSize: 11 }}>{gig.seller.level}</span>
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{gig.seller.country}</span>
              </div>
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
              <button className="btn btn-ghost" style={{ padding: '8px' }}><Heart size={16} /></button>
              <button className="btn btn-ghost" style={{ padding: '8px' }}><Share2 size={16} /></button>
            </div>
          </div>

          {/* Rating bar */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            padding: '12px 16px',
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            marginBottom: 24,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Star size={16} fill="var(--accent)" color="var(--accent)" />
              <span style={{ fontWeight: 700, color: 'var(--accent)' }}>{gig.rating.toFixed(1)}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: 14 }}>({gig.reviewCount} reviews)</span>
            </div>
            <div className="divider" style={{ width: 1, height: 16 }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Clock size={14} color="var(--text-muted)" />
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{gig.deliveryDays} day delivery</span>
            </div>
            <div className="divider" style={{ width: 1, height: 16 }} />
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {gig.seller.completedOrders} orders completed
            </div>
          </div>

          {/* Main image */}
          <div style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden', marginBottom: 32, height: 380 }}>
            <img src={gig.image} alt={gig.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>

          {/* Description */}
          <div style={{ marginBottom: 32 }}>
            <h2 style={{ fontSize: 20, marginBottom: 16 }}>About This Gig</h2>
            <p style={{ color: 'var(--text-secondary)', lineHeight: 1.8, fontSize: 15 }}>
              {gig.description}
            </p>
            <p style={{ color: 'var(--text-secondary)', lineHeight: 1.8, fontSize: 15, marginTop: 16 }}>
              All deliverables are yours to keep with full commercial rights. I communicate throughout the project to ensure everything meets your expectations. Revisions are available within the scope of the agreed package.
            </p>
          </div>

          {/* Tags */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 32 }}>
            {gig.tags.map(tag => (
              <span key={tag} className="badge badge-primary">{tag}</span>
            ))}
          </div>

          {/* Seller details */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)',
            padding: 24,
            marginBottom: 32,
          }}>
            <h2 style={{ fontSize: 20, marginBottom: 20 }}>About the Seller</h2>
            <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
              <img src={gig.seller.avatar} alt={gig.seller.name} style={{ width: 64, height: 64, borderRadius: '50%' }} />
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <h3 style={{ fontSize: 17 }}>{gig.seller.name}</h3>
                  <span className="badge badge-gold" style={{ fontSize: 11 }}>{gig.seller.level}</span>
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 12 }}>{gig.seller.bio}</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                  {[
                    { label: 'Orders Completed', value: gig.seller.completedOrders },
                    { label: 'Response Time', value: gig.seller.responseTime },
                    { label: 'Rating', value: `${gig.seller.rating.toFixed(1)} ★` },
                    { label: 'Country', value: gig.seller.country },
                  ].map(item => (
                    <div key={item.label}>
                      <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 2 }}>{item.label}</p>
                      <p style={{ fontSize: 14, fontWeight: 600 }}>{item.value}</p>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {gig.seller.skills.map(skill => (
                    <span key={skill} className="badge" style={{ background: 'var(--bg-hover)', fontSize: 12 }}>{skill}</span>
                  ))}
                </div>
              </div>
            </div>
            <div style={{ marginTop: 20, display: 'flex', gap: 10 }}>
              <button className="btn btn-outline" style={{ flex: 1 }}>
                <MessageCircle size={15} /> Contact Seller
              </button>
              <Link to={`/seller/${gig.seller.id}`} className="btn btn-ghost" style={{ flex: 1 }}>
                View Profile
              </Link>
            </div>
          </div>

          {/* Reviews */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
              <h2 style={{ fontSize: 20 }}>Reviews</h2>
              <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>({gig.reviewCount})</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div style={{ display: 'flex', gap: 2 }}>
                          {Array.from({ length: review.rating }).map((_, i) => (
                            <Star key={i} size={12} fill="var(--accent)" color="var(--accent)" />
                          ))}
                        </div>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{review.date}</span>
                      </div>
                    </div>
                  </div>
                  <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>{review.comment}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Order card */}
        <div>
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)',
            overflow: 'hidden',
            position: 'sticky',
            top: 120,
          }}>
            {/* Package tabs */}
            <div style={{ display: 'flex', borderBottom: '1px solid var(--border)' }}>
              {(['basic', 'standard', 'premium'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setSelectedPackage(p)}
                  style={{
                    flex: 1,
                    padding: '14px 8px',
                    fontSize: 13,
                    fontWeight: 600,
                    background: selectedPackage === p ? 'var(--primary-glow)' : 'none',
                    color: selectedPackage === p ? 'var(--primary-light)' : 'var(--text-secondary)',
                    borderBottom: selectedPackage === p ? '2px solid var(--primary)' : '2px solid transparent',
                    transition: 'all 0.2s',
                    cursor: 'pointer',
                    textTransform: 'capitalize',
                  }}
                >
                  {p}
                </button>
              ))}
            </div>

            <div style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                <h3 style={{ fontSize: 17 }}>{pkg.name} Package</h3>
                <span style={{ fontSize: 22, fontWeight: 700, color: 'var(--primary-light)' }}>
                  <span className="pi-symbol">π</span> {pkg.price}
                </span>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 16 }}>{pkg.description}</p>

              <div style={{ display: 'flex', gap: 16, marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-secondary)' }}>
                  <Clock size={14} />
                  {pkg.delivery} day{pkg.delivery !== 1 ? 's' : ''} delivery
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-secondary)' }}>
                  <RefreshCw size={14} />
                  {pkg.revisions === 999 ? 'Unlimited' : pkg.revisions} revision{pkg.revisions !== 1 ? 's' : ''}
                </div>
              </div>

              <div style={{ marginBottom: 20 }}>
                {[
                  'Source files included',
                  selectedPackage !== 'basic' ? 'Commercial license' : null,
                  selectedPackage === 'premium' ? 'Priority support' : null,
                  selectedPackage === 'premium' ? '1-on-1 consultation' : null,
                ].filter(Boolean).map(item => (
                  <div key={item} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <CheckCircle size={14} color="var(--success)" />
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{item}</span>
                  </div>
                ))}
              </div>

              <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '14px', fontSize: 15 }}>
                <span className="pi-symbol">π</span> Order Now — {pkg.price} Pi
              </button>

              <button className="btn btn-outline" style={{ width: '100%', justifyContent: 'center', padding: '12px', marginTop: 8 }}>
                <MessageCircle size={15} /> Contact Seller
              </button>

              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 16 }}>
                <Shield size={13} color="var(--text-muted)" />
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Escrow protection · Safe Pi payment</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
