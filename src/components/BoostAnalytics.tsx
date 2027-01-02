import { EmptyState, ErrorState, SkeletonBox } from './ScreenStates'
import type { GigBoost } from '../types'

export type BoostAnalyticsStatus = 'loading' | 'error' | 'success'

export async function fetchBoostAnalytics(
  fetchBoosts: () => Promise<{ boosts: GigBoost[] }>,
): Promise<{ status: 'success'; boosts: GigBoost[] } | { status: 'error' }> {
  try {
    const result = await fetchBoosts()
    if (!Array.isArray(result?.boosts)) return { status: 'error' }
    return { status: 'success', boosts: result.boosts }
  } catch {
    return { status: 'error' }
  }
}

function boostTypeLabel(placement: string): string {
  const text = String(placement ?? '').split('_').join(' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export default function BoostAnalytics({
  status,
  boosts,
  onRetry,
}: {
  status: BoostAnalyticsStatus
  boosts: GigBoost[]
  onRetry: () => void
}) {
  return (
    <section data-testid="boost-analytics" aria-label="Boost analytics" aria-busy={status === 'loading'} style={{ marginTop: 16, minWidth: 0 }}>
      <h4 style={{ fontSize: 14, marginBottom: 8 }}>Active &amp; Past Boost Analytics</h4>
      {status === 'loading' ? (
        <div role="status" aria-label="Loading boost analytics" style={{ display: 'grid', gap: 8 }}>
          {[0, 1].map((i) => (
            <div key={i} style={{ display: 'grid', gap: 8, padding: 8, borderRadius: 8, background: 'var(--bg-surface)' }}>
              <SkeletonBox height={16} width="70%" />
              <SkeletonBox height={16} width="45%" />
            </div>
          ))}
        </div>
      ) : status === 'error' ? (
        <ErrorState
          title="Couldn't load boost analytics"
          description="Check your connection and try again."
          onRetry={onRetry}
        />
      ) : boosts.length === 0 ? (
        <EmptyState
          title="No boost analytics yet"
          description="When you boost a gig, its impressions and clicks will appear here."
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8 }}>
          {boosts.map((b) => {
            const label = boostTypeLabel(b.placement) + ' · ' + b.pricePi + ' Pi'
            return (
              <div key={b.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8, fontSize: 13, padding: 8, borderRadius: 8, background: 'var(--bg-surface)', minWidth: 0 }}>
                <span data-boost-label title={label} style={{ display: 'block', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
                <span style={{ color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>{b.impressions?.toLocaleString('en-US')} impressions · {b.clicks?.toLocaleString('en-US')} clicks</span>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
