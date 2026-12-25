import { Link, useLocation } from 'react-router-dom'
import { Github, Mail, MessageCircle } from 'lucide-react'
import BrandMark from './BrandMark'

const FOOTER_LINK_STYLE: React.CSSProperties = {
  color: 'var(--text-secondary)',
  fontSize: 14,
  transition: 'color 0.15s',
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 44,
  minWidth: 44,
  padding: '6px 0',
}

export default function Footer() {
  const { pathname } = useLocation()
  const hasStickyBar = pathname.startsWith('/gig/') || pathname.startsWith('/orders/')
  return (
    <footer style={{
      background: 'var(--bg-surface)',
      borderTop: '1px solid var(--border)',
      padding: hasStickyBar ? '48px 0 calc(116px + env(safe-area-inset-bottom))' : '48px 0 24px',
      marginTop: 80,
    }}>
      <div className="container">
        <div className="footer-grid">
          {/* Brand */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <BrandMark size={32} />
              <span style={{ fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 16 }}>
                Bazaar<span style={{ color: 'var(--primary-light)' }}>Work</span>
              </span>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, maxWidth: 280 }}>
              The first freelance marketplace built on Pi Network. Hire top talent and pay securely in Pi.
            </p>
            <div style={{ display: 'flex', gap: 8, marginTop: 20, flexWrap: 'wrap' }}>
              {[
                { Icon: Mail, label: 'Support Email', aria: 'Email DevWright Labs support', href: 'mailto:devwrightlabs@gmail.com' },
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
                  style={{
                    padding: '10px 12px',
                    minHeight: 44,
                    minWidth: 44,
                    borderRadius: 8,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Icon size={16} color="var(--text-secondary)" aria-hidden="true" />
                  <span>{label}</span>
                </a>
              ))}
            </div>
          </div>

          {/* Links — every link below points to a real route in this app. */}
          <div>
            <p style={{ fontWeight: 600, marginBottom: 8, fontSize: 14 }}>Marketplace</p>
            {[
              { label: 'Browse Gigs', to: '/browse' },
              { label: 'Post a Gig', to: '/post-gig' },
              { label: 'Become a Seller', to: '/onboarding' },
            ].map((item) => (
              <p key={item.label} style={{ margin: 0 }}>
                <Link to={item.to} style={FOOTER_LINK_STYLE}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >{item.label}</Link>
              </p>
            ))}
          </div>

          <div>
            <p style={{ fontWeight: 600, marginBottom: 8, fontSize: 14 }}>Pi Network</p>
            {[
              { label: 'Pi Browser', href: 'https://minepi.com/pi-browser' },
              { label: 'Developer Docs', href: 'https://github.com/pi-apps/pi-platform-docs' },
            ].map((item) => (
              <p key={item.label} style={{ margin: 0 }}>
                <a href={item.href} target="_blank" rel="noopener noreferrer"
                  style={FOOTER_LINK_STYLE}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >{item.label}</a>
              </p>
            ))}
          </div>

          <div>
            <p style={{ fontWeight: 600, marginBottom: 8, fontSize: 14 }}>Support &amp; Legal</p>
            {[
              { label: 'Support & Feedback', to: '/support' },
              { label: 'My Dashboard', to: '/dashboard' },
              { label: 'Buyer Protection', to: '/terms#buyer-protection' },
              { label: 'Terms of Service', to: '/terms' },
              { label: 'Privacy Policy', to: '/privacy' },
              { label: 'Refund Policy', to: '/refund' },
            ].map((item) => (
              <p key={item.label} style={{ margin: 0 }}>
                <Link to={item.to} style={FOOTER_LINK_STYLE}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >{item.label}</Link>
              </p>
            ))}
          </div>
        </div>

        <div className="divider" style={{ marginBottom: 16 }} />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            © 2026 BazaarWork · DevWright Labs. All rights reserved.
          </p>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <Link to="/terms" style={{ ...FOOTER_LINK_STYLE, color: 'var(--text-muted)', fontSize: 13 }}>Terms of Service</Link>
            <Link to="/privacy" style={{ ...FOOTER_LINK_STYLE, color: 'var(--text-muted)', fontSize: 13 }}>Privacy Policy</Link>
            <Link to="/refund" style={{ ...FOOTER_LINK_STYLE, color: 'var(--text-muted)', fontSize: 13 }}>Refund Policy</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
