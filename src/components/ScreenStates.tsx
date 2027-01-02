import { useEffect, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Inbox, RefreshCw } from 'lucide-react'

/** Shimmering skeleton block matching BazaarWork dark card aesthetic. */
export function SkeletonBox({
  height = 16,
  width = '100%',
  radius = 8,
  style,
}: {
  height?: number | string
  width?: number | string
  radius?: number
  style?: React.CSSProperties
}) {
  return (
    <div
      className="skeleton-shimmer"
      style={{
        height,
        width,
        borderRadius: radius,
        ...style,
      }}
      aria-hidden="true"
    />
  )
}

/** Grid of gig card skeletons matching GigCard layout. */
export function GigGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
        gap: 20,
      }}
      aria-label="Loading services"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="card"
          style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
        >
          <SkeletonBox height={176} radius={0} />
          <div style={{ padding: 16, display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <SkeletonBox height={28} width={28} radius={999} />
              <SkeletonBox height={14} width="55%" />
            </div>
            <SkeletonBox height={18} width="92%" />
            <SkeletonBox height={14} width="70%" />
            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid var(--border)' }}>
              <SkeletonBox height={16} width={72} />
              <SkeletonBox height={18} width={64} />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

/** Detail page skeleton matching GigDetail / OrderDetail / Profile layouts. */
export function DetailPageSkeleton() {
  return (
    <div className="container" style={{ paddingTop: 24, paddingBottom: 48, maxWidth: 960 }} aria-label="Loading details">
      <SkeletonBox height={16} width={140} style={{ marginBottom: 16 }} />
      <SkeletonBox height={32} width="75%" style={{ marginBottom: 20 }} />
      <div style={{ display: 'grid', gap: 20 }}>
        <SkeletonBox height={240} radius={16} />
        <div className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
          <SkeletonBox height={20} width="45%" />
          <SkeletonBox height={14} width="100%" />
          <SkeletonBox height={14} width="90%" />
          <SkeletonBox height={14} width="68%" />
        </div>
      </div>
    </div>
  )
}

/** Dashboard table/card skeleton matching Dashboard layout. */
export function DashboardSkeleton() {
  return (
    <div style={{ display: 'grid', gap: 16 }} aria-label="Loading dashboard">
      <div className="card" style={{ padding: 16, display: 'grid', gap: 12 }}>
        <SkeletonBox height={18} width={180} />
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderTop: '1px solid var(--border)' }}>
            <SkeletonBox height={16} width="48%" />
            <SkeletonBox height={16} width="20%" />
            <SkeletonBox height={16} width="18%" />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Centered Empty State: soft circular icon, bold title, concise guidance, ONE primary CTA. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  headingLevel = 3,
}: {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
  headingLevel?: 1 | 2 | 3
}) {
  return (
    <div
      style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-lg)',
        padding: '32px 24px',
        textAlign: 'center',
        maxWidth: 480,
        margin: '0 auto',
        width: '100%',
      }}
    >
      <div
        style={{
          width: 56,
          height: 56,
          borderRadius: '50%',
          background: 'var(--primary-glow)',
          border: '1px solid rgba(13, 110, 110, 0.3)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 16px',
          color: 'var(--primary-light)',
        }}
      >
        {icon ?? <Inbox size={24} />}
      </div>
      {headingLevel === 1 ? (
        <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>{title}</h1>
      ) : headingLevel === 2 ? (
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>{title}</h2>
      ) : (
        <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>{title}</h3>
      )}
      <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.6, marginBottom: action ? 16 : 0 }}>
        {description}
      </p>
      {action && <div style={{ display: 'flex', justifyContent: 'center' }}>{action}</div>}
    </div>
  )
}

/** Centered Error State: soft red exclamation circle, plain heading, reassuring subtext, ONE Try Again CTA. */
export function ErrorState({
  title = "Couldn't load this page",
  description = 'Check your connection and try again. Your orders, listings, and Pi escrow data are safe.',
  onRetry,
  retryClassName = '',
}: {
  title?: string
  description?: string
  onRetry?: () => void
  retryClassName?: string
}) {
  return (
    <div
      role="alert"
      style={{
        background: 'var(--bg-card)',
        border: '1px solid rgba(239, 68, 68, 0.28)',
        borderRadius: 'var(--radius-lg)',
        padding: '32px 24px',
        textAlign: 'center',
        maxWidth: 480,
        margin: '0 auto',
        width: '100%',
      }}
    >
      <div
        style={{
          width: 56,
          height: 56,
          borderRadius: '50%',
          background: 'rgba(239, 68, 68, 0.14)',
          border: '1px solid rgba(239, 68, 68, 0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 16px',
          color: 'var(--error)',
        }}
      >
        <AlertCircle size={26} />
      </div>
      <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>{title}</h3>
      <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.6, marginBottom: onRetry ? 16 : 0 }}>
        {description}
      </p>
      {onRetry && (
        <button type="button" className={('btn btn-primary ' + retryClassName).trim()} onClick={onRetry} style={{ padding: '8px 24px', gap: 8, minHeight: 44, minWidth: 44 }}>
          <RefreshCw size={15} /> Try again
        </button>
      )}
    </div>
  )
}

/** Bottom-centered dark pill Success Toast with green checkmark and iPhone safe-area offset. */
export function SuccessToast({
  message,
  onClose,
  durationMs = 3000,
}: {
  message: string | null
  onClose: () => void
  durationMs?: number
}) {
  useEffect(() => {
    if (!message) return
    const t = setTimeout(onClose, durationMs)
    return () => clearTimeout(t)
  }, [message, onClose, durationMs])

  if (!message) return null
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        left: '50%',
        transform: 'translateX(-50%)',
        bottom: 'calc(20px + env(safe-area-inset-bottom, 0px))',
        zIndex: 1200,
        background: '#1B1F1C',
        color: '#F8FAFC',
        border: '1px solid rgba(16, 185, 129, 0.45)',
        boxShadow: '0 10px 30px rgba(0, 0, 0, 0.55)',
        borderRadius: 999,
        padding: '10px 18px',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        fontSize: 14,
        fontWeight: 600,
        maxWidth: 'calc(100vw - 32px)',
        whiteSpace: 'nowrap',
      }}
    >
      <CheckCircle2 size={16} color="var(--success)" style={{ flexShrink: 0 }} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{message}</span>
    </div>
  )
}
