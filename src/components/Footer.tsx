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
        <div className="footer-grid">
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
            <div style={{ display: 'flex', gap: 8, marginTop: 20, flexWrap: 'wrap' }}>
              {[
                { Icon: Twitter, label: 'X (Twitter)', aria: 'BazaarWork on X (Twitter)', href: 'https://x.com/PiCoreTeam' },
                { Icon: Github, label: 'GitHub', aria: 'Pi Network platform docs on GitHub', href: 'https://github.com/pi-apps/pi-platform-docs' },
                { Icon: MessageCircle, label: 'Pi Community', aria: 'Pi Network community and Pi Browser', href: 'https://minepi.com/pi-browser' },
              ].map(({ Icon, label, aria, href }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={aria}
                  className="btn btn-ghost"
                  style={{ padding: '8px 10px', borderRadius: 8, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)' }}
                >
                  <Icon size={16} color="var(--text-secondary)" aria-hidden="true" />
                  <span>{label}</span>
                </a>
              ))}
            </div>
          </div>

          {/* Links — every link below points to a real route in this app. */}
          <div>
            <p style={{ fontWeight: 600, marginBottom: 16, fontSize: 14 }}>Marketplace</p>
            {[
              { label: 'Browse Gigs', to: '/browse' },
              { label: 'Post a Gig', to: '/post-gig' },
              { label: 'Become a Seller', to: '/onboarding' },
            ].map((item) => (
              <p key={item.label} style={{ marginBottom: 10 }}>
                <Link to={item.to} style={{ color: 'var(--text-secondary)', fontSize: 14, transition: 'color 0.15s' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >{item.label}</Link>
              </p>
            ))}
          </div>

          <div>
            <p style={{ fontWeight: 600, marginBottom: 16, fontSize: 14 }}>Pi Network</p>
            {[
              { label: 'Pi Browser', href: 'https://minepi.com/pi-browser' },
              { label: 'Developer Docs', href: 'https://github.com/pi-apps/pi-platform-docs' },
            ].map((item) => (
              <p key={item.label} style={{ marginBottom: 10 }}>
                <a href={item.href} target="_blank" rel="noopener noreferrer"
                  style={{ color: 'var(--text-secondary)', fontSize: 14, transition: 'color 0.15s' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >{item.label}</a>
              </p>
            ))}
          </div>

          <div>
            <p style={{ fontWeight: 600, marginBottom: 16, fontSize: 14 }}>Support &amp; Legal</p>
            {[
              { label: 'My Dashboard', to: '/dashboard' },
              { label: 'Buyer Protection', to: '/terms#buyer-protection' },
              { label: 'Terms of Service', to: '/terms' },
              { label: 'Privacy Policy', to: '/privacy' },
              { label: 'Refund Policy', to: '/refund' },
            ].map((item) => (
              <p key={item.label} style={{ marginBottom: 10 }}>
                <Link to={item.to} style={{ color: 'var(--text-secondary)', fontSize: 14, transition: 'color 0.15s' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >{item.label}</Link>
              </p>
            ))}
          </div>
        </div>

        <div className="divider" style={{ marginBottom: 24 }} />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            © 2026 BazaarWork · DevWright Labs. All rights reserved.
          </p>
          <div style={{ display: 'flex', gap: 16 }}>
            <Link to="/terms" style={{ color: 'var(--text-muted)', fontSize: 13 }}>Terms of Service</Link>
            <Link to="/privacy" style={{ color: 'var(--text-muted)', fontSize: 13 }}>Privacy Policy</Link>
            <Link to="/refund" style={{ color: 'var(--text-muted)', fontSize: 13 }}>Refund Policy</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
