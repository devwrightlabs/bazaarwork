import { Link } from 'react-router-dom'

export default function Privacy() {
  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 48, maxWidth: 760 }}>
      <p style={{ marginBottom: 16 }}>
        <Link to="/" style={{ color: 'var(--text-muted)', fontSize: 13 }}>← Back to BazaarWork</Link>
      </p>
      <h1 style={{ fontSize: 26, marginBottom: 8 }}>Privacy Policy</h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 24 }}>
        Effective Date: December 18, 2026 · BazaarWork (DevWright Labs)
      </p>

      <section style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>1. Information We Collect</h2>
        <ul style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.8, paddingLeft: 20 }}>
          <li>Pi Network user ID (UID) and username from Pi authentication (never your passphrase or private keys).</li>
          <li>Profile, shop, portfolio, gig listings, orders, escrow metadata, dispute reasons, and reviews.</li>
          <li>Strictly necessary httpOnly session cookies to keep you signed in.</li>
        </ul>
      </section>

      <section style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>2. How We Use Information</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>
          We use your data to operate BazaarWork, process escrow and Buyer-Protection refunds, prevent fraud, and provide support. We do not sell personal data.
        </p>
      </section>

      <section style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>3. Storage &amp; Your Rights</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>
          Production data is stored on Cloudflare D1 over HTTPS/TLS (with PostgreSQL supported for self-hosted deployments). You may request access, correction, or deletion of your profile data by contacting us.
        </p>
      </section>

      <section>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>4. Contact</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>
          Contact DevWright Labs at <a href="mailto:devwrightlabs@gmail.com" style={{ color: 'var(--primary-light)', textDecoration: 'underline' }}>devwrightlabs@gmail.com</a>. See also our{' '}
          <Link to="/terms" style={{ color: 'var(--primary-light)', textDecoration: 'underline' }}>Terms of Service</Link>.
        </p>
      </section>
    </div>
  )
}
