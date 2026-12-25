import { Link } from 'react-router-dom'

export default function Terms() {
  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 48, maxWidth: 760 }}>
      <p style={{ marginBottom: 16 }}>
        <Link to="/" style={{ color: 'var(--text-muted)', fontSize: 13 }}>← Back to BazaarWork</Link>
      </p>
      <h1 style={{ fontSize: 26, marginBottom: 8 }}>Terms of Service</h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 24 }}>
        Effective Date: December 18, 2026 · BazaarWork (DevWright Labs)
      </p>

      <section style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>1. Overview</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>
          BazaarWork is a Pi Network freelance marketplace operated by DevWright Labs. By using BazaarWork, you agree to these Terms of Service and our{' '}
          <Link to="/privacy" style={{ color: 'var(--primary-light)', textDecoration: 'underline' }}>Privacy Policy</Link>.
        </p>
      </section>

      <section style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>2. Accounts &amp; Escrow</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>
          Users authenticate with Pi Network. Funded orders are held in escrow until completed or refunded. Sellers must deliver work matching the listing scope within the stated delivery timeframe.
        </p>
      </section>

      <section id="buyer-protection" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>3. Buyer Protection &amp; Refund Policy</h2>
        <ul style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.8, paddingLeft: 20 }}>
          <li><strong>Cancel Before Funding:</strong> Buyers may cancel unfunded orders (status: created) at any time.</li>
          <li><strong>Overdue Non-Delivery Guarantee:</strong> If a funded order passes its delivery deadline without delivery, the buyer may claim a 100% escrow refund directly from the order page.</li>
          <li><strong>Dispute &amp; 48-Hour Review Window:</strong> Either party may open a dispute on an active or delivered order. Undelivered disputed orders qualify for direct Buyer-Protection refund; delivered orders under dispute are subject to a 48-hour seller-response and review window before buyer self-refund unlocks (sellers may still refund immediately).</li>
          <li><strong>Seller Voluntary Refunds:</strong> Sellers may refund held escrow at any time before completion.</li>
          <li><strong>Finality:</strong> Once the buyer approves delivery and releases escrow (completed), payment is final.</li>
        </ul>
      </section>

      <section style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>4. Prohibited Conduct</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>
          Unlawful services, fraud, intellectual property infringement, and escrow circumvention are prohibited.
        </p>
      </section>

      <section>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>5. Contact</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>
          Questions or support requests: <a href="mailto:devwrightlabs@gmail.com" style={{ color: 'var(--primary-light)', textDecoration: 'underline' }}>devwrightlabs@gmail.com</a>.
        </p>
      </section>
    </div>
  )
}
