import { Link } from 'react-router-dom'
import { Github, Twitter, MessageCircle } from 'lucide-react'

export default function Footer() {
  return (
    <footer style={{
      background: 'var(--bg-surface)',
      borderTop: '1px solid var(--border)',
      padding: '48px 0 24px',
      marginTop: 80,
    }}>
      <div className="container">
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: 40, marginBottom: 48 }}>
          {/* Brand */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <div style={{
                width: 32,
                height: 32,
                background: 'linear-gradient(135deg, #6C3CE1, #8B5CF6)',
                borderRadius: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 16,
                fontFamily: 'Georgia, serif',
                fontStyle: 'italic',
                color: 'white',
                fontWeight: 'bold',
              }}>π</div>
              <span style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 16 }}>
                Bazaar<span style={{ color: 'var(--primary-light)' }}>Work</span>
              </span>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, maxWidth: 280 }}>
              The first freelance marketplace built on Pi Network. Hire top talent and pay securely in Pi.
            </p>
            <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
              {[Twitter, Github, MessageCircle].map((Icon, i) => (
                <button key={i} className="btn btn-ghost" style={{ padding: '8px', borderRadius: 8 }}>
                  <Icon size={16} color="var(--text-secondary)" />
                </button>
              ))}
            </div>
          </div>

          {/* Links */}
          <div>
            <p style={{ fontWeight: 600, marginBottom: 16, fontSize: 14 }}>Marketplace</p>
            {['Browse Gigs', 'Post a Gig', 'How It Works', 'Pricing'].map((item) => (
              <p key={item} style={{ marginBottom: 10 }}>
                <Link to="#" style={{ color: 'var(--text-secondary)', fontSize: 14, transition: 'color 0.15s' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >{item}</Link>
              </p>
            ))}
          </div>

          <div>
            <p style={{ fontWeight: 600, marginBottom: 16, fontSize: 14 }}>Pi Network</p>
            {['Pi Browser', 'Pi SDK', 'Developer Docs', 'Pi Community'].map((item) => (
              <p key={item} style={{ marginBottom: 10 }}>
                <Link to="#" style={{ color: 'var(--text-secondary)', fontSize: 14, transition: 'color 0.15s' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >{item}</Link>
              </p>
            ))}
          </div>

          <div>
            <p style={{ fontWeight: 600, marginBottom: 16, fontSize: 14 }}>Support</p>
            {['Help Center', 'Dispute Resolution', 'Trust & Safety', 'Contact Us'].map((item) => (
              <p key={item} style={{ marginBottom: 10 }}>
                <Link to="#" style={{ color: 'var(--text-secondary)', fontSize: 14, transition: 'color 0.15s' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >{item}</Link>
              </p>
            ))}
          </div>
        </div>

        <div className="divider" style={{ marginBottom: 24 }} />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            © 2024 BazaarWork. All rights reserved.
          </p>
          <div style={{ display: 'flex', gap: 20 }}>
            {['Privacy', 'Terms', 'Cookies'].map((item) => (
              <Link key={item} to="#" style={{ color: 'var(--text-muted)', fontSize: 13 }}>{item}</Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  )
}
