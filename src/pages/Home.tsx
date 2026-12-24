import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Shield, Zap, Globe, TrendingUp, ChevronRight } from 'lucide-react'
import GigCard from '../components/GigCard'
import { GigGridSkeleton, EmptyState, ErrorState } from '../components/ScreenStates'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import BrandMark from '../components/BrandMark'
import type { Category, Gig } from '../types'

// Honesty rule: BazaarWork does not fabricate reviews, ratings, or user
// counts. Testimonials appear here only once real, verified reviews exist
// (sourced from completed escrow transactions), never as placeholder copy.

export default function Home() {
  const { user } = useAuth()
  const [featuredGigs, setFeaturedGigs] = useState<Gig[]>([])
  const [liveGigCount, setLiveGigCount] = useState<number | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)

  const loadHome = () => {
    setLoading(true)
    setLoadError(false)
    Promise.all([
      api.gigs().then((gigs) => {
        const featured = gigs.filter((g) => g.featured || g.isSponsored)
        setFeaturedGigs((featured.length ? featured : gigs).slice(0, 8))
        setLiveGigCount(gigs.length)
      }),
      api.categories().then(setCategories).catch(() => {}),
    ])
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadHome()
  }, [])

  return (
    <div>
      {/* Hero */}
      <section style={{
        padding: '80px 0 100px',
        background: 'linear-gradient(180deg, rgba(108,60,225,0.08) 0%, transparent 100%)',
        position: 'relative',
        overflow: 'hidden',
      }}>
        <div style={{
          position: 'absolute', top: -100, left: '10%',
          width: 600, height: 600,
          background: 'radial-gradient(circle, rgba(108,60,225,0.12) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute', bottom: -100, right: '5%',
          width: 400, height: 400,
          background: 'radial-gradient(circle, rgba(139,92,246,0.08) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />

        <div className="container" style={{ textAlign: 'center', position: 'relative' }}>
          <div className="badge badge-gold" style={{ marginBottom: 20, display: 'inline-flex' }}>
            Escrow-Protected Freelance Marketplace · 0% Freelancer Fee
          </div>

          <h1 style={{ fontSize: 'clamp(28px, 5.2vw, 52px)', fontWeight: 700, marginBottom: 16, lineHeight: 1.15, maxWidth: 760, marginLeft: 'auto', marginRight: 'auto' }}>
            Hiring in Pi shouldn&apos;t mean{' '}
            <span style={{
              background: 'linear-gradient(135deg, #F59E0B, #8B5CF6)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}>
              trusting a stranger upfront
            </span>
          </h1>

          <p style={{ fontSize: 16, color: 'var(--text-secondary)', maxWidth: 580, margin: '0 auto 28px', lineHeight: 1.7 }}>
            BazaarWork holds every Pi milestone in escrow, previews deliverables behind a watermark until you approve, and takes 0% commission from freelancers.
          </p>

          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/browse" className="btn btn-primary" style={{ fontSize: 15, padding: '12px 24px' }}>
              Explore Gigs <ArrowRight size={16} />
            </Link>
            {user ? (
              <Link to="/dashboard" className="btn btn-outline" style={{ fontSize: 15, padding: '12px 24px' }}>
                Open Dashboard
              </Link>
            ) : (
              <Link to="/login" className="btn btn-outline" style={{ fontSize: 15, padding: '12px 24px' }}>
                Sign in with Pi
              </Link>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 24, flexWrap: 'wrap' }}>
            {[
              { label: 'Need a Pi app built?', to: '/browse/development' },
              { label: 'Need design or branding?', to: '/browse/design' },
              { label: 'How escrow protects you', to: '/refund' },
              { label: 'Request a feature', to: '/support' },
            ].map((chip) => (
              <Link
                key={chip.label}
                to={chip.to}
                style={{
                  padding: '8px 14px',
                  borderRadius: 999,
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-light)',
                  fontSize: 12.5,
                  color: 'var(--text-secondary)',
                }}
              >
                {chip.label} →
              </Link>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 56, flexWrap: 'wrap' }}>
            {[
              { icon: <Shield size={16} />, label: 'Escrow-protected payments' },
              { icon: <Zap size={16} />, label: 'Pi-native, no fiat' },
              { icon: <Globe size={16} />, label: 'Open to Pioneers worldwide' },
            ].map((item) => (
              <div
                key={item.label}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 16px',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: 999,
                  color: 'var(--text-secondary)',
                  fontSize: 13,
                }}
              >
                <span style={{ color: 'var(--primary-light)' }}>{item.icon}</span>
                {item.label}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Categories */}
      <section style={{ padding: '64px 0' }}>
        <div className="container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 32 }}>
            <div>
              <h2 className="section-title">Browse by Category</h2>
              <p className="section-subtitle">Find the perfect skill for your project</p>
            </div>
            <Link to="/browse" style={{ color: 'var(--primary-light)', fontSize: 14, display: 'flex', alignItems: 'center', gap: 4 }}>
              View all <ChevronRight size={14} />
            </Link>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12 }}>
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/browse/${cat.slug}`}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-md)',
                  padding: '20px 16px',
                  textAlign: 'center',
                  transition: 'all 0.2s',
                  display: 'block',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(108,60,225,0.4)'
                  e.currentTarget.style.background = 'var(--bg-hover)'
                  e.currentTarget.style.transform = 'translateY(-2px)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border)'
                  e.currentTarget.style.background = 'var(--bg-card)'
                  e.currentTarget.style.transform = 'none'
                }}
              >
                <div style={{ fontSize: 28, marginBottom: 8 }}>{cat.icon}</div>
                <p style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{cat.name}</p>
                <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{cat.gigCount.toLocaleString()} {cat.gigCount === 1 ? 'gig' : 'gigs'}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Gigs */}
      <section style={{ padding: '64px 0', background: 'rgba(17,18,36,0.5)' }}>
        <div className="container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 32 }}>
            <div>
              <h2 className="section-title">Featured Gigs</h2>
              <p className="section-subtitle">Handpicked top services from verified sellers</p>
            </div>
            <Link to="/browse" style={{ color: 'var(--primary-light)', fontSize: 14, display: 'flex', alignItems: 'center', gap: 4 }}>
              See all <ChevronRight size={14} />
            </Link>
          </div>

          {loading ? (
            <GigGridSkeleton count={4} />
          ) : loadError ? (
            <ErrorState
              title="Couldn't load featured services"
              description="Check your connection and try again. Marketplace listings are safe."
              onRetry={loadHome}
            />
          ) : featuredGigs.length === 0 ? (
            <EmptyState
              title="No services listed yet"
              description="Be the first verified Pioneer freelancer to publish a Pi service on BazaarWork."
              action={<Link to="/onboarding" className="btn btn-primary">Start Selling</Link>}
            />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 20 }}>
              {featuredGigs.map((gig) => (
                <GigCard key={gig.id} gig={gig} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* How it works */}
      <section style={{ padding: '80px 0' }}>
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <h2 className="section-title">How BazaarWork Works</h2>
            <p className="section-subtitle">Get your project done in 3 simple steps</p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 24 }}>
            {[
              { step: '01', title: 'Sign in with Pi', desc: 'Use your Pi identity to access the marketplace as both a buyer and a seller.', icon: <span className="pi-symbol" style={{ fontSize: 28, color: 'var(--primary-light)' }}>π</span> },
              { step: '02', title: 'Find & Hire', desc: 'Browse vetted gigs, message sellers, and place your order with escrow protection.', icon: <Globe size={28} color="var(--primary-light)" /> },
              { step: '03', title: 'Pay in Pi', desc: 'Funds held in escrow, released on delivery approval. Safe for both sides.', icon: <Shield size={28} color="var(--primary-light)" /> },
            ].map((step) => (
              <div key={step.step} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '32px 28px', position: 'relative' }}>
                <span style={{ position: 'absolute', top: 20, right: 20, fontSize: 36, fontWeight: 800, color: 'rgba(108,60,225,0.12)', fontFamily: 'Space Grotesk', lineHeight: 1 }}>
                  {step.step}
                </span>
                <div style={{ marginBottom: 16 }}>{step.icon}</div>
                <h3 style={{ fontSize: 18, marginBottom: 10 }}>{step.title}</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why Pi */}
      <section style={{ padding: '64px 0', background: 'rgba(17,18,36,0.5)' }}>
        <div className="container">
          <div className="grid-two">
            <div>
              <h2 className="section-title" style={{ marginBottom: 16 }}>Why Pay with Pi?</h2>
              <p style={{ color: 'var(--text-secondary)', marginBottom: 32, lineHeight: 1.7 }}>
                Pi Network's consensus-based cryptocurrency makes freelance payments faster, cheaper, and more secure than traditional methods.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                {[
                  { icon: <Zap size={18} />, title: 'Near-Instant Transactions', desc: 'Pi payments settle in seconds, not days. No waiting for bank transfers or payment processors.' },
                  { icon: <Shield size={18} />, title: 'Built-in Escrow', desc: 'Escrow protects both buyers and sellers. Funds released only on delivery confirmation.' },
                  { icon: <Globe size={18} />, title: 'Truly Global', desc: 'Pay anyone, anywhere, without currency conversion fees or international transfer restrictions.' },
                  { icon: <TrendingUp size={18} />, title: 'Low Fees', desc: 'Minimal network fees compared to credit cards or wire transfers. More Pi stays in your pocket.' },
                ].map((item) => (
                  <div key={item.title} style={{ display: 'flex', gap: 14 }}>
                    <div style={{ width: 36, height: 36, background: 'var(--primary-glow)', border: '1px solid rgba(108,60,225,0.3)', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary-light)', flexShrink: 0 }}>
                      {item.icon}
                    </div>
                    <div>
                      <p style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>{item.title}</p>
                      <p style={{ color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.6 }}>{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ background: 'linear-gradient(135deg, rgba(108,60,225,0.15), rgba(139,92,246,0.05))', border: '1px solid rgba(108,60,225,0.2)', borderRadius: 'var(--radius-xl)', padding: 40, textAlign: 'center' }}>
              <div style={{ display: 'flex', justifyContent: 'center', margin: '0 auto 24px' }}><BrandMark size={72} /></div>
              <h3 style={{ fontSize: 22, marginBottom: 8 }}>Pi Network</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 24 }}>
                The world's most inclusive cryptocurrency, built for everyday people
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {[
                  { label: 'Categories', value: categories.length ? String(categories.length) : '—' },
                  { label: liveGigCount === 1 ? 'Live Gig' : 'Live Gigs', value: liveGigCount === null ? '—' : String(liveGigCount) },
                  { label: 'Currency', value: 'Pi only' },
                  { label: 'Escrow', value: 'Built-in' },
                ].map((stat) => (
                  <div key={stat.label} style={{ background: 'rgba(0,0,0,0.2)', borderRadius: 'var(--radius-sm)', padding: '14px 10px' }}>
                    <p style={{ fontSize: 20, fontWeight: 700, color: 'var(--primary-light)' }}>{stat.value}</p>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{stat.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section style={{ padding: '80px 0' }}>
        <div className="container">
          <div style={{ background: 'linear-gradient(135deg, rgba(108,60,225,0.2), rgba(139,92,246,0.1))', border: '1px solid rgba(108,60,225,0.3)', borderRadius: 'var(--radius-xl)', padding: '60px 40px', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: -80, left: '50%', transform: 'translateX(-50%)', width: 400, height: 400, background: 'radial-gradient(circle, rgba(108,60,225,0.15) 0%, transparent 70%)', pointerEvents: 'none' }} />
            <h2 style={{ fontSize: 36, marginBottom: 16, position: 'relative' }}>Ready to Start?</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 16, maxWidth: 500, margin: '0 auto 32px', position: 'relative' }}>
              Join Pi pioneers earning and hiring on BazaarWork — escrow-protected, paid entirely in Pi.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', position: 'relative', flexWrap: 'wrap' }}>
              <Link to="/browse" className="btn btn-primary" style={{ fontSize: 15, padding: '12px 32px' }}>
                Hire Talent
              </Link>
              <Link to="/onboarding" className="btn btn-outline" style={{ fontSize: 15, padding: '12px 32px' }}>
                Become a Seller
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
