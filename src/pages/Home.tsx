import { Link } from 'react-router-dom'
import { ArrowRight, Shield, Zap, Globe, TrendingUp, Star, ChevronRight } from 'lucide-react'
import GigCard from '../components/GigCard'
import { gigs, categories, reviews } from '../data/mock'

export default function Home() {
  const featuredGigs = gigs.filter(g => g.featured)

  return (
    <div>
      {/* Hero */}
      <section style={{
        padding: '80px 0 100px',
        background: 'linear-gradient(180deg, rgba(108,60,225,0.08) 0%, transparent 100%)',
        position: 'relative',
        overflow: 'hidden',
      }}>
        {/* Background orbs */}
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
          <div className="badge badge-primary" style={{ marginBottom: 24, display: 'inline-flex' }}>
            <span className="pi-symbol" style={{ marginRight: 4 }}>π</span> Built on Pi Network
          </div>

          <h1 style={{ fontSize: 'clamp(36px, 6vw, 64px)', fontWeight: 700, marginBottom: 20, lineHeight: 1.15 }}>
            Hire Top Talent,<br />
            <span style={{
              background: 'linear-gradient(135deg, #8B5CF6, #6C3CE1)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}>
              Pay in Pi
            </span>
          </h1>

          <p style={{ fontSize: 18, color: 'var(--text-secondary)', maxWidth: 560, margin: '0 auto 36px', lineHeight: 1.7 }}>
            The first freelance marketplace powered by Pi Network. Connect with skilled professionals and transact securely using Pi cryptocurrency.
          </p>

          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/browse" className="btn btn-primary" style={{ fontSize: 15, padding: '12px 28px' }}>
              Find Talent <ArrowRight size={16} />
            </Link>
            <Link to="/post-gig" className="btn btn-outline" style={{ fontSize: 15, padding: '12px 28px' }}>
              Start Selling
            </Link>
          </div>

          {/* Stats */}
          <div style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 48,
            marginTop: 64,
            flexWrap: 'wrap',
          }}>
            {[
              { value: '12,000+', label: 'Active Freelancers' },
              { value: '48,000+', label: 'Gigs Completed' },
              { value: 'π 2.4M+', label: 'Pi Transacted' },
              { value: '98%', label: 'Satisfaction Rate' },
            ].map((stat) => (
              <div key={stat.label} style={{ textAlign: 'center' }}>
                <p style={{ fontSize: 28, fontWeight: 700, color: 'var(--primary-light)', fontFamily: 'Space Grotesk' }}>
                  {stat.value}
                </p>
                <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{stat.label}</p>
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

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
            gap: 12,
          }}>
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
                <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{cat.gigCount.toLocaleString()} gigs</p>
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

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 20,
          }}>
            {featuredGigs.map((gig) => (
              <GigCard key={gig.id} gig={gig} />
            ))}
          </div>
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
              {
                step: '01',
                title: 'Connect Pi Wallet',
                desc: 'Sign in with your Pi Browser and connect your Pi wallet to access the marketplace.',
                icon: <span className="pi-symbol" style={{ fontSize: 28, color: 'var(--primary-light)' }}>π</span>,
              },
              {
                step: '02',
                title: 'Find & Hire',
                desc: 'Browse thousands of gigs, message sellers, and place your order with escrow protection.',
                icon: <Globe size={28} color="var(--primary-light)" />,
              },
              {
                step: '03',
                title: 'Pay in Pi',
                desc: 'Funds held in escrow, released automatically upon delivery. No chargebacks, no disputes.',
                icon: <Shield size={28} color="var(--primary-light)" />,
              },
            ].map((step) => (
              <div key={step.step} style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)',
                padding: '32px 28px',
                position: 'relative',
              }}>
                <span style={{
                  position: 'absolute',
                  top: 20,
                  right: 20,
                  fontSize: 36,
                  fontWeight: 800,
                  color: 'rgba(108,60,225,0.12)',
                  fontFamily: 'Space Grotesk',
                  lineHeight: 1,
                }}>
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
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 60, alignItems: 'center' }}>
            <div>
              <h2 className="section-title" style={{ marginBottom: 16 }}>Why Pay with Pi?</h2>
              <p style={{ color: 'var(--text-secondary)', marginBottom: 32, lineHeight: 1.7 }}>
                Pi Network's consensus-based cryptocurrency makes freelance payments faster, cheaper, and more secure than traditional methods.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                {[
                  { icon: <Zap size={18} />, title: 'Near-Instant Transactions', desc: 'Pi payments settle in seconds, not days. No waiting for bank transfers or payment processors.' },
                  { icon: <Shield size={18} />, title: 'Built-in Escrow', desc: 'Smart contract escrow protects both buyers and sellers. Funds released only on delivery confirmation.' },
                  { icon: <Globe size={18} />, title: 'Truly Global', desc: 'Pay anyone, anywhere, without currency conversion fees or international transfer restrictions.' },
                  { icon: <TrendingUp size={18} />, title: 'Low Fees', desc: 'Minimal network fees compared to credit cards or wire transfers. More Pi stays in your pocket.' },
                ].map((item) => (
                  <div key={item.title} style={{ display: 'flex', gap: 14 }}>
                    <div style={{
                      width: 36,
                      height: 36,
                      background: 'var(--primary-glow)',
                      border: '1px solid rgba(108,60,225,0.3)',
                      borderRadius: 10,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--primary-light)',
                      flexShrink: 0,
                    }}>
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
            <div style={{
              background: 'linear-gradient(135deg, rgba(108,60,225,0.15), rgba(139,92,246,0.05))',
              border: '1px solid rgba(108,60,225,0.2)',
              borderRadius: 'var(--radius-xl)',
              padding: 40,
              textAlign: 'center',
            }}>
              <div style={{
                width: 100,
                height: 100,
                background: 'linear-gradient(135deg, #6C3CE1, #8B5CF6)',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 24px',
                fontSize: 52,
                fontFamily: 'Georgia, serif',
                fontStyle: 'italic',
                color: 'white',
                fontWeight: 'bold',
                boxShadow: '0 0 60px rgba(108,60,225,0.4)',
              }}>π</div>
              <h3 style={{ fontSize: 22, marginBottom: 8 }}>Pi Network</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 24 }}>
                The world's most inclusive cryptocurrency, built for everyday people
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {[
                  { label: 'Network Members', value: '47M+' },
                  { label: 'Countries', value: '200+' },
                  { label: 'Years Active', value: '5+' },
                  { label: 'BazaarWork Gigs', value: '8,000+' },
                ].map((stat) => (
                  <div key={stat.label} style={{
                    background: 'rgba(0,0,0,0.2)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '14px 10px',
                  }}>
                    <p style={{ fontSize: 20, fontWeight: 700, color: 'var(--primary-light)' }}>{stat.value}</p>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{stat.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section style={{ padding: '80px 0' }}>
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <h2 className="section-title">What Pioneers Are Saying</h2>
            <p className="section-subtitle">Trusted by the Pi community worldwide</p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
            {reviews.map((review) => (
              <div key={review.id} style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)',
                padding: '24px',
              }}>
                <div style={{ display: 'flex', gap: 4, marginBottom: 14 }}>
                  {Array.from({ length: review.rating }).map((_, i) => (
                    <Star key={i} size={14} fill="var(--accent)" color="var(--accent)" />
                  ))}
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, marginBottom: 20, fontStyle: 'italic' }}>
                  "{review.comment}"
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <img src={review.avatar} alt={review.author} style={{ width: 36, height: 36, borderRadius: '50%' }} />
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 600 }}>{review.author}</p>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{review.date}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section style={{ padding: '80px 0' }}>
        <div className="container">
          <div style={{
            background: 'linear-gradient(135deg, rgba(108,60,225,0.2), rgba(139,92,246,0.1))',
            border: '1px solid rgba(108,60,225,0.3)',
            borderRadius: 'var(--radius-xl)',
            padding: '60px 40px',
            textAlign: 'center',
            position: 'relative',
            overflow: 'hidden',
          }}>
            <div style={{
              position: 'absolute', top: -80, left: '50%', transform: 'translateX(-50%)',
              width: 400, height: 400,
              background: 'radial-gradient(circle, rgba(108,60,225,0.15) 0%, transparent 70%)',
              pointerEvents: 'none',
            }} />
            <h2 style={{ fontSize: 36, marginBottom: 16, position: 'relative' }}>Ready to Start?</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 16, maxWidth: 500, margin: '0 auto 32px', position: 'relative' }}>
              Join thousands of Pi pioneers already earning and hiring on BazaarWork.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', position: 'relative', flexWrap: 'wrap' }}>
              <Link to="/browse" className="btn btn-primary" style={{ fontSize: 15, padding: '12px 32px' }}>
                Hire Talent
              </Link>
              <Link to="/post-gig" className="btn btn-outline" style={{ fontSize: 15, padding: '12px 32px' }}>
                Become a Seller
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
