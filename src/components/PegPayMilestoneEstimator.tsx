import { useEffect, useState } from 'react'
import { buyerServiceFeePi, formatPiAmount, splitMilestonePi } from '../../shared/pegpay'

type PriceState = {
  piUsdRate: number
  source: string
  degraded: boolean
  fetchedAt: string
  attribution: string
}

function rateLabel(price: PriceState | null, loading: boolean): string {
  if (loading && !price) return 'Checking PegPay rate'
  if (!price) return 'Fallback estimate'
  if (price.source === 'fallback' || price.degraded) return price.source === 'cache' ? 'Cached rate' : 'Fallback estimate'
  if (price.source === 'cache') return 'Cached rate'
  return 'Live PegPay rate · updated just now'
}

export default function PegPayMilestoneEstimator({ amountPi }: { amountPi: number }) {
  const [count, setCount] = useState<2 | 3 | 4>(2)
  const [price, setPrice] = useState<PriceState | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  async function load(refresh = false) {
    setLoading(true)
    setError(false)
    try {
      const res = await fetch('/api/pegpay/price' + (refresh ? '?refresh=1' : ''))
      const data = await res.json()
      if (!res.ok || !data || typeof data.piUsdRate !== 'number') throw new Error('rate')
      setPrice(data)
    } catch {
      setError(true)
      setPrice({
        piUsdRate: 0.0526,
        source: 'fallback',
        degraded: true,
        fetchedAt: new Date().toISOString(),
        attribution: 'Powered by PegPay',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load(false)
  }, [])

  const parts = splitMilestonePi(amountPi, count)
  const fee = buyerServiceFeePi(amountPi)
  const total = Math.round((amountPi + fee) * 1_000_000) / 1_000_000
  const splits = count === 2 ? '50 / 50' : count === 3 ? '30 / 40 / 30' : '25 / 25 / 25 / 25'

  return (
    <section
      aria-labelledby="pegpay-milestone-estimator-title"
      style={{
        marginTop: 16,
        padding: 16,
        borderRadius: 'var(--radius-md)',
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
      }}
    >
      <h2 id="pegpay-milestone-estimator-title" style={{ fontSize: 16, marginBottom: 10 }}>Pi milestone estimator</h2>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <span
          data-testid="pegpay-rate-badge"
          style={{ fontSize: 12, color: 'var(--text-secondary)', minHeight: 24, display: 'inline-flex', alignItems: 'center' }}
        >
          {error ? 'Fallback estimate' : rateLabel(price, loading)}
        </span>
        <button
          type="button"
          onClick={() => void load(true)}
          aria-label="Refresh PegPay rate"
          style={{
            minWidth: 44,
            minHeight: 44,
            padding: '8px 14px',
            borderRadius: 8,
            border: '1px solid var(--border)',
            background: 'var(--bg-surface)',
            color: 'var(--text-primary)',
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          Refresh
        </button>
      </div>
      <div role="group" aria-label="Milestone split" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        {([2, 3, 4] as const).map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={count === n}
            onClick={() => setCount(n)}
            style={{
              minWidth: 44,
              minHeight: 44,
              padding: '8px 12px',
              borderRadius: 8,
              border: count === n ? '1.5px solid var(--primary)' : '1px solid var(--border)',
              background: count === n ? 'var(--primary-glow)' : 'var(--bg-surface)',
              color: 'var(--text-primary)',
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            {n} milestones
          </button>
        ))}
      </div>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>Split {splits} of {formatPiAmount(amountPi)}</p>
      <ul style={{ listStyle: 'none', display: 'grid', gap: 6, marginBottom: 10 }}>
        {parts.map((part, i) => (
          <li key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--text-primary)' }}>
            <span>Milestone {i + 1}</span>
            <span>{formatPiAmount(part)}</span>
          </li>
        ))}
      </ul>
      <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
          <span>Buyer service fee (5%)</span>
          <span>{formatPiAmount(fee)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--success)' }}>
          <span>Freelancer commission</span>
          <span>0%</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
          <span>Total</span>
          <span>{formatPiAmount(total)}</span>
        </div>
      </div>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 10 }}>Powered by PegPay</p>
    </section>
  )
}
