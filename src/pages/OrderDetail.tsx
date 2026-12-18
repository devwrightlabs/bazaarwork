import { useEffect, useState, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Clock, CheckCircle, Star, AlertTriangle, ArrowLeft, Lock } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, ApiError } from '../lib/api'
import { fundEscrowPayment } from '../lib/pi'
import { statusColors, statusLabels, formatDate } from '../lib/orderStatus'
import { getBuyerProtectionStatus } from '../../shared/buyerProtection'
import type { Order } from '../types'

const TIMELINE: { key: string; label: string }[] = [
  { key: 'created', label: 'Created' },
  { key: 'funded', label: 'Escrow Funded' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'completed', label: 'Completed' },
]

const stageIndex: Record<string, number> = {
  created: 0,
  funded: 1,
  in_progress: 1,
  delivered: 2,
  completed: 3,
  disputed: 2,
  refunded: 1,
  cancelled: 0,
}

export default function OrderDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deliveryNote, setDeliveryNote] = useState('')
  const [disputeReason, setDisputeReason] = useState('')
  const [disputeError, setDisputeError] = useState('')
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewed, setReviewed] = useState(false)

  const load = useCallback(async () => {
    if (!id) return
    try {
      const res = await api.order(id)
      setOrder(res.order)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load order')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  if (loading) {
    return <div className="container" style={{ padding: '64px 0', textAlign: 'center', color: 'var(--text-muted)' }}>Loading order...</div>
  }
  if (!order || !user) {
    return (
      <div className="container" style={{ padding: '64px 0', textAlign: 'center' }}>
        <p style={{ color: 'var(--text-muted)', marginBottom: 16 }}>{error || 'Order not found'}</p>
        <Link to="/dashboard" className="btn btn-outline">Back to Dashboard</Link>
      </div>
    )
  }

  const isBuyer = order.buyerId === user.id
  const isSeller = order.sellerId === user.id
  const counterparty = isBuyer ? order.seller : order.buyer
  const stage = stageIndex[order.status] ?? 0

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setBusy(false)
    }
  }

  const handleFund = () =>
    run(async () => {
      await fundEscrowPayment({
        orderId: order.id,
        amountPi: order.amountPi,
        title: order.title,
        approve: async (paymentId) => { await api.approvePayment(order.id, paymentId) },
        complete: async (paymentId, txid) => { await api.fundOrder(order.id, { paymentId, txid }) },
      })
    })

  const handleCancel = () => run(() => api.cancelOrder(order.id))
  const handleDeliver = () => run(() => api.deliverOrder(order.id, deliveryNote.trim()))
  const handleComplete = () => run(() => api.completeOrder(order.id))
  const handleDispute = async () => {
    const reason = disputeReason.trim()
    if (reason.length < 4) {
      setDisputeError('A dispute reason is required (minimum 4 characters).')
      return
    }
    setDisputeError('')
    setBusy(true)
    setError('')
    try {
      await api.disputeOrder(order.id, reason)
      await load()
    } catch (err) {
      setDisputeError(err instanceof Error ? err.message : 'Could not open the dispute. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  const handleRefund = () => run(() => api.refundOrder(order.id, disputeReason.trim() || undefined))
  const protection = order.buyerProtection ?? getBuyerProtectionStatus(order)
  const handleReview = () =>
    run(async () => {
      await api.reviewOrder(order.id, reviewRating, reviewComment.trim())
      setReviewed(true)
    })

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 48, maxWidth: 820 }}>
      <Link to="/dashboard" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: 13, marginBottom: 20 }}>
        <ArrowLeft size={14} /> Back to Dashboard
      </Link>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 22, marginBottom: 8, lineHeight: 1.3 }}>{order.title}</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--text-muted)' }}>
            <span style={{ textTransform: 'capitalize' }}>{order.packageTier} package</span>
            <span>·</span>
            <span>Ordered {formatDate(order.createdAt)}</span>
          </div>
        </div>
        <span style={{
          fontSize: 13, padding: '6px 14px', borderRadius: 999,
          color: statusColors[order.status], background: `${statusColors[order.status]}18`, fontWeight: 600,
        }}>
          {statusLabels[order.status]}
        </span>
      </div>

      {error && (
        <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: 'var(--error)', borderRadius: 'var(--radius-sm)', padding: '10px 14px', fontSize: 13, marginBottom: 20 }}>
          {error}
        </div>
      )}

      {/* Timeline */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 24, marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', position: 'relative' }}>
          {TIMELINE.map((t, i) => {
            const done = stage >= i
            return (
              <div key={t.key} style={{ flex: 1, textAlign: 'center', position: 'relative', zIndex: 1 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: '50%', margin: '0 auto 8px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: done ? 'var(--primary)' : 'var(--bg-surface)',
                  border: done ? '2px solid var(--primary-light)' : '2px solid var(--border)',
                  color: done ? 'white' : 'var(--text-muted)',
                }}>
                  {done ? <CheckCircle size={16} /> : i + 1}
                </div>
                <p style={{ fontSize: 12, color: done ? 'var(--text-primary)' : 'var(--text-muted)' }}>{t.label}</p>
              </div>
            )
          })}
          <div style={{ position: 'absolute', top: 16, left: '12%', right: '12%', height: 2, background: 'var(--border)', zIndex: 0 }}>
            <div style={{ height: '100%', width: `${(stage / (TIMELINE.length - 1)) * 100}%`, background: 'var(--primary)', transition: 'width 0.3s' }} />
          </div>
        </div>
      </div>

      <div className="grid-two" style={{ alignItems: 'start' }}>
        {/* Left: details + actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Escrow card */}
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <Lock size={16} color="var(--primary-light)" />
              <h3 style={{ fontSize: 16 }}>Escrow</h3>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>Amount</span>
              <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--primary-light)' }}>
                <span className="pi-symbol">π</span> {order.amountPi}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>Status</span>
              <span style={{ fontSize: 13, fontWeight: 600, textTransform: 'capitalize' }}>
                {order.status === 'cancelled'
                  ? 'Cancelled — No Escrow Held'
                  : (order.escrow?.status?.replace('_', ' ') ?? 'awaiting funding')}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>Provider</span>
              <span style={{ fontSize: 13, fontWeight: 600, textTransform: 'capitalize' }}>{order.escrow?.provider ?? 'pi'}</span>
            </div>
            <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                <strong style={{ color: 'var(--text-primary)' }}>Buyer Protection:</strong> {protection.summary}{' '}
                <Link to="/terms#buyer-protection" style={{ color: 'var(--primary-light)', textDecoration: 'underline' }}>Policy</Link>
              </p>
            </div>
          </div>

          {/* Action panels */}
          {isBuyer && order.status === 'created' && (
            <ActionCard title="Fund the escrow" desc="Lock your Pi in escrow so the freelancer can begin. Funds are only released when you approve the delivery.">
              <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '12px' }} onClick={handleFund} disabled={busy}>
                <span className="pi-symbol">π</span> {busy ? 'Processing...' : `Fund ${order.amountPi} Pi`}
              </button>
              <button className="btn btn-ghost" style={{ width: '100%', justifyContent: 'center', padding: '10px', marginTop: 8, color: 'var(--text-muted)' }} onClick={handleCancel} disabled={busy}>
                Cancel Order
              </button>
            </ActionCard>
          )}

          {isBuyer && (order.status === 'funded' || order.status === 'in_progress') && (
            <ActionCard
              title={protection.isOverdue ? 'Delivery overdue' : 'Buyer Protection'}
              desc={
                protection.isOverdue
                  ? 'Delivery deadline passed. Claim a 100% escrow refund under Buyer Protection.'
                  : 'Need help? Open a dispute to activate Buyer-Protection refund eligibility.'
              }
            >
              {protection.isOverdue ? (
                <button className="btn btn-outline" style={{ width: '100%', justifyContent: 'center', padding: '10px', color: 'var(--error)', borderColor: 'rgba(239,68,68,0.4)' }} onClick={handleRefund} disabled={busy}>
                  {busy ? 'Refunding...' : 'Claim Buyer-Protection Refund'}
                </button>
              ) : (
                <>
                  <textarea
                    value={disputeReason}
                    onChange={(e) => { setDisputeReason(e.target.value); if (disputeError) setDisputeError('') }}
                    placeholder="Reason for dispute (required, min 4 characters)..."
                    rows={2}
                    required
                    minLength={4}
                    aria-invalid={disputeError ? true : undefined}
                    style={textareaStyle}
                  />
                  {disputeError && (
                    <p role="alert" style={{ color: 'var(--error)', fontSize: 12, marginTop: 6 }}>{disputeError}</p>
                  )}
                  <button className="btn btn-outline" style={{ width: '100%', justifyContent: 'center', padding: '10px', marginTop: 8, color: 'var(--warning)', borderColor: 'rgba(245,158,11,0.4)' }} onClick={handleDispute} disabled={busy}>
                    <AlertTriangle size={15} /> Open Dispute
                  </button>
                </>
              )}
            </ActionCard>
          )}

          {isSeller && (order.status === 'funded' || order.status === 'in_progress') && (
            <ActionCard title="Deliver your work" desc="Share a delivery note and any links. The buyer will review and release escrow.">
              <textarea
                value={deliveryNote}
                onChange={(e) => setDeliveryNote(e.target.value)}
                placeholder="Describe what you delivered, include links to files..."
                rows={4}
                style={textareaStyle}
              />
              <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '12px', marginTop: 12, opacity: deliveryNote.trim() ? 1 : 0.5 }} onClick={handleDeliver} disabled={busy || !deliveryNote.trim()}>
                {busy ? 'Submitting...' : 'Submit Delivery'}
              </button>
            </ActionCard>
          )}

          {order.status === 'delivered' && order.deliveryNote && (
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 24 }}>
              <h3 style={{ fontSize: 16, marginBottom: 12 }}>Delivery</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{order.deliveryNote}</p>
            </div>
          )}

          {isBuyer && order.status === 'delivered' && (
            <ActionCard title="Review the delivery" desc="Approve to release escrow to the seller, or open a dispute if something's wrong.">
              <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '12px', marginBottom: 12 }} onClick={handleComplete} disabled={busy}>
                <CheckCircle size={15} /> Approve & Release Escrow
              </button>
              <textarea
                value={disputeReason}
                onChange={(e) => { setDisputeReason(e.target.value); if (disputeError) setDisputeError('') }}
                placeholder="Reason for dispute (required, min 4 characters)..."
                rows={2}
                required
                minLength={4}
                aria-invalid={disputeError ? true : undefined}
                style={textareaStyle}
              />
              {disputeError && (
                <p role="alert" style={{ color: 'var(--error)', fontSize: 12, marginTop: 6 }}>{disputeError}</p>
              )}
              <button className="btn btn-outline" style={{ width: '100%', justifyContent: 'center', padding: '10px', marginTop: 8, color: 'var(--warning)', borderColor: 'rgba(245,158,11,0.4)' }} onClick={handleDispute} disabled={busy}>
                <AlertTriangle size={15} /> Open Dispute
              </button>
            </ActionCard>
          )}

          {order.status === 'disputed' && (
            <ActionCard title="Order disputed" desc={order.disputeReason || 'This order is under dispute.'}>
              {isBuyer && protection.inReviewWindow && (
                <p style={{ fontSize: 13, color: 'var(--warning)', lineHeight: 1.6, marginBottom: 8 }}>
                  48-hour seller-response and review window active. Buyer-Protection self-refund unlocks at{' '}
                  {protection.reviewWindowEndsAt ? formatDate(protection.reviewWindowEndsAt) : 'the end of the review window'} unless the seller resolves or refunds sooner.
                </p>
              )}
              {isBuyer && protection.eligibleForBuyerRefund && (
                <button className="btn btn-outline" style={{ width: '100%', justifyContent: 'center', padding: '10px', color: 'var(--error)', borderColor: 'rgba(239,68,68,0.4)' }} onClick={handleRefund} disabled={busy}>
                  {busy ? 'Refunding...' : 'Claim Buyer-Protection Refund'}
                </button>
              )}
              {isSeller && (
                <button className="btn btn-outline" style={{ width: '100%', justifyContent: 'center', padding: '10px', color: 'var(--error)', borderColor: 'rgba(239,68,68,0.4)' }} onClick={handleRefund} disabled={busy}>
                  Refund Buyer
                </button>
              )}
            </ActionCard>
          )}

          {/* Reviews */}
          {order.status === 'completed' && (
            <ActionCard
              title={`Review your ${isBuyer ? 'freelancer' : 'client'}`}
              desc="Double-sided reviews keep the marketplace trustworthy."
            >
              {reviewed ? (
                <p style={{ color: 'var(--success)', fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle size={15} /> Review submitted
                </p>
              ) : (
                <>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} onClick={() => setReviewRating(n)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}>
                        <Star size={22} fill={n <= reviewRating ? 'var(--accent)' : 'none'} color="var(--accent)" />
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder={`How was working with this ${isBuyer ? 'freelancer' : 'client'}?`}
                    rows={3}
                    style={textareaStyle}
                  />
                  <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '12px', marginTop: 12, opacity: reviewComment.trim() ? 1 : 0.5 }} onClick={handleReview} disabled={busy || !reviewComment.trim()}>
                    {busy ? 'Submitting...' : 'Submit Review'}
                  </button>
                </>
              )}
            </ActionCard>
          )}
        </div>

        {/* Right: order info */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 24 }} className="sticky-panel">
          <h3 style={{ fontSize: 16, marginBottom: 16 }}>{isBuyer ? 'Freelancer' : 'Client'}</h3>
          {counterparty && (
            <Link to={`/seller/${counterparty.id}`} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
              <img src={counterparty.avatar} alt={counterparty.displayName} style={{ width: 44, height: 44, borderRadius: '50%' }} />
              <div>
                <p style={{ fontSize: 14, fontWeight: 600 }}>{counterparty.displayName}</p>
                <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{counterparty.country}</p>
              </div>
            </Link>
          )}
          <div className="divider" style={{ marginBottom: 16 }} />
          <DetailRow label="Delivery time" value={`${order.deliveryDays} days`} icon={<Clock size={13} />} />
          {order.gig && <DetailRow label="Gig" value={order.gig.title.slice(0, 28) + (order.gig.title.length > 28 ? '...' : '')} />}
          {order.requirements && (
            <div style={{ marginTop: 16 }}>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>Requirements</p>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{order.requirements}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function ActionCard({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 24 }}>
      <h3 style={{ fontSize: 16, marginBottom: 6 }}>{title}</h3>
      <p style={{ color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.6, marginBottom: 16 }}>{desc}</p>
      {children}
    </div>
  )
}

function DetailRow({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: 13 }}>{icon}{label}</span>
      <span style={{ fontSize: 13, fontWeight: 500 }}>{value}</span>
    </div>
  )
}

const textareaStyle: React.CSSProperties = {
  width: '100%',
  background: 'var(--bg-surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--text-primary)',
  padding: '10px 12px',
  fontSize: 14,
  outline: 'none',
  resize: 'vertical',
  lineHeight: 1.6,
}
