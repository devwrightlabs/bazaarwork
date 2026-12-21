import { Link } from 'react-router-dom'

export default function Refund() {
  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 48, maxWidth: 760 }}>
      <p style={{ marginBottom: 16 }}>
        <Link to="/" className="btn btn-ghost" style={{ fontSize: 13, padding: '8px 12px' }}>← Back to Home</Link>
      </p>
      <h1 style={{ fontSize: 26, marginBottom: 8 }}>Refund &amp; Dispute Policy</h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 24 }}>
        Effective Date: December 21, 2026 · BazaarWork (DevWright Labs)
      </p>

      <section style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>1. Pi Escrow Hold</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>
          When a buyer funds an order, the Pi payment (gig price plus the 5% buyer service fee) is held securely in BazaarWork escrow.
          Funds are released to the freelancer only when the buyer approves delivery, or all milestones are approved. Freelancers keep
          100% of the gig price (0% freelancer commission).
        </p>
      </section>

      <section style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>2. Cancellation &amp; Non-Delivery</h2>
        <ul style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.8, paddingLeft: 20 }}>
          <li><strong>Before funding:</strong> buyers may cancel an unfunded order at any time at no cost.</li>
          <li><strong>Overdue non-delivery:</strong> if a funded order passes its delivery deadline without a delivery, the buyer may claim a 100% escrow refund directly from the order page.</li>
          <li><strong>Seller voluntary refunds:</strong> sellers may refund held escrow at any time before completion.</li>
        </ul>
      </section>

      <section style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>3. Revision Requests</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>
          After delivery, a buyer may request a revision (within the revisions included in the selected package) with a note describing
          the changes. The order moves to <em>revision requested</em>, escrow stays locked, and the seller redelivers. Every revision
          request is logged on the order's dispute evidence timeline.
        </p>
      </section>

      <section style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>4. Disputes &amp; the 48-Hour Seller Review Window</h2>
        <ul style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.8, paddingLeft: 20 }}>
          <li>Either party may open a dispute on an active or delivered order, with a written reason.</li>
          <li>Disputed orders that were never delivered qualify for a direct Buyer-Protection refund.</li>
          <li>For delivered orders under dispute, the seller has a 48-hour review and response window. During this window the buyer cannot self-refund, while the seller may still refund immediately.</li>
          <li>Both parties can submit timestamped evidence, screenshots, and responses to the dispute evidence timeline.</li>
        </ul>
      </section>

      <section style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>5. Full Buyer Refund Eligibility</h2>
        <ul style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.8, paddingLeft: 20 }}>
          <li>The seller does not deliver by the deadline.</li>
          <li>The seller issues a voluntary refund.</li>
          <li>A disputed, undelivered order qualifies for Buyer Protection.</li>
          <li>A delivered order remains disputed after the 48-hour seller review window.</li>
        </ul>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, marginTop: 8 }}>
          Eligible refunds return the escrowed Pi to the buyer through the order page. Once the buyer approves delivery and escrow is
          released (order completed), payment is final.
        </p>
      </section>

      <section>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>6. Contact</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>
          Refund questions: <a href="mailto:devwrightlabs@gmail.com" style={{ color: 'var(--primary-light)', textDecoration: 'underline' }}>devwrightlabs@gmail.com</a>. See also our{' '}
          <Link to="/terms#buyer-protection" style={{ color: 'var(--primary-light)', textDecoration: 'underline' }}>Terms of Service</Link> and{' '}
          <Link to="/privacy" style={{ color: 'var(--primary-light)', textDecoration: 'underline' }}>Privacy Policy</Link>.
        </p>
      </section>
    </div>
  )
}
