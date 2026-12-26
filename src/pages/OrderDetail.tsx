import { useEffect, useState, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { Clock, CheckCircle, Star, AlertTriangle, ArrowLeft, Lock, RotateCcw, Layers, RefreshCw, Send, Upload, Download, Eye, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, ApiError } from '../lib/api'
import { fundEscrowPayment } from '../lib/pi'
import { statusColors, statusLabels, formatDate } from '../lib/orderStatus'
import { DetailPageSkeleton, ErrorState, SuccessToast } from '../components/ScreenStates'
import ExtraRequestCard from '../components/ExtraRequestCard'
import GoneQuietStrip from '../components/GoneQuietStrip'
import ChatSafetyBanner from '../components/ChatSafetyBanner'
import { looksLikeNewRequest } from '../../shared/orderTrust'
import { getBuyerProtectionStatus } from '../../shared/buyerProtection'
import type { Order, OrderDeliverable , DisputeEvent, OrderMessage} from '../types'

const TIMELINE: { key: string; label: string }[] = [
  { key: 'created', label: 'Created' },
  { key: 'funded', label: 'Escrow Funded' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'completed', label: 'Completed' },
]

const stageIndex: Record<string, number> = {
  created: 0,
  funded: 1,
  in_progress: 2,
  delivered: 3,
  revision_requested: 3,
  disputed: 3,
  completed: 4,
  refunded: 2,
  cancelled: 0,
}

export default function OrderDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deliveryNote, setDeliveryNote] = useState('')
  const [revisionNote, setRevisionNote] = useState('')
  const [revisionError, setRevisionError] = useState('')
  const [disputeReason, setDisputeReason] = useState('')
  const [disputeError, setDisputeError] = useState('')
  const [milestoneNotes, setMilestoneNotes] = useState<Record<string, string>>({})
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewed, setReviewed] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [deliverables, setDeliverables] = useState<OrderDeliverable[]>([])
  const [disputeEvents, setDisputeEvents] = useState<DisputeEvent[]>([])
  const [evidenceSummary, setEvidenceSummary] = useState('')
  const [evidenceUrl, setEvidenceUrl] = useState('')
  const [orderMessages, setOrderMessages] = useState<OrderMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [chatRedactedNotice, setChatRedactedNotice] = useState(false)
  const [safetyDismissed, setSafetyDismissed] = useState(false)
  const [delivFileName, setDelivFileName] = useState('')
  const [delivMime, setDelivMime] = useState('text/plain')
  const [delivData, setDelivData] = useState('')
  const [delivMsg, setDelivMsg] = useState('')

  const load = useCallback(async () => {
    if (!id) return
    try {
      setLoadError(false)
      const [res, delRes, msgRes] = await Promise.all([
        api.order(id),
        api.deliverables(id).catch(() => ({ locked: true, deliverables: [] as OrderDeliverable[] })),
        api.orderMessages(id).catch(() => ({ messages: [] as OrderMessage[] })),
      ])
      setOrder(res.order)
      setDeliverables(delRes.deliverables)
      setOrderMessages(msgRes.messages)
    } catch (err) {
      setLoadError(true)
      setError(err instanceof ApiError ? err.message : 'Could not load order')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  if (loading) return <DetailPageSkeleton />
  if (loadError || !order || !user) {
    return (
      <div className="container" style={{ paddingTop: 48, paddingBottom: 48 }}>
        <ErrorState
          title="Couldn't load this order"
          description="Check your connection and try again. Your escrow funds and order history are safe."
          onRetry={load}
        />
      </div>
    )
  }

  const isBuyer = order.buyerId === user.id
  const isSeller = order.sellerId === user.id
  const counterparty = isBuyer ? order.seller : order.buyer
  const stage = stageIndex[order.status] ?? 0
  const milestones = order.milestones ?? []
  const releasedPi = milestones.filter((m) => m.status === 'released').reduce((acc, m) => acc + m.amountPi, 0)
  const revisionCount = order.revisionCount ?? 0
  const maxRevisions = order.maxRevisions ?? 2
  const revisionsLeft = Math.max(0, maxRevisions - revisionCount)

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
  const handleDeliver = () => run(async () => { await api.deliverOrder(order.id, deliveryNote.trim()); setDeliveryNote(''); setToast('Delivery submitted') })
  const handleComplete = () => run(async () => { await api.completeOrder(order.id); setToast('Order completed') })

  const handleRequestRevision = async () => {
    const note = revisionNote.trim()
    if (note.length < 4) {
      setRevisionError('Please describe the changes needed (minimum 4 characters).')
      return
    }
    setRevisionError('')
    setBusy(true)
    setError('')
    try {
      await api.requestRevision(order.id, note)
      setRevisionNote('')
      setToast('Revision requested')
      await load()
    } catch (err) {
      setRevisionError(err instanceof Error ? err.message : 'Could not request revision.')
    } finally {
      setBusy(false)
    }
  }

  const handleRebook = async () => {
    setBusy(true)
    setError('')
    try {
      const res = await api.rebookOrder(order.id)
      navigate(`/order/${res.order.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rebook order')
    } finally {
      setBusy(false)
    }
  }

  const handleSubmitMilestone = (msId: string) => {
    const note = (milestoneNotes[msId] ?? '').trim()
    if (note.length < 2) {
      setError('Add a short deliverable note before submitting the milestone.')
      return
    }
    return run(async () => {
      await api.submitMilestone(order.id, msId, note)
      setMilestoneNotes((prev) => ({ ...prev, [msId]: '' }))
    })
  }

  const handleApproveMilestone = (msId: string) => run(() => api.approveMilestone(order.id, msId))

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

  const handleUploadDeliverable = async () => {
    if (!delivFileName.trim() || !delivData.trim()) return
    await run(async () => {
      await api.uploadDeliverable(order.id, { filename: delivFileName.trim(), mimeType: delivMime, data: delivData })
      setDelivFileName('')
      setDelivData('')
      setDelivMsg('Deliverable added to Watermarked Locker!')
      setToast('Deliverable uploaded')
    })
  }
  const handleDownloadDeliverable = async (d: OrderDeliverable) => {
    try {
      const res = await api.downloadDeliverable(order.id, d.id)
      const blob = new Blob([res.originalFileData], { type: res.mimeType || 'application/octet-stream' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = res.filename
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download is locked until escrow release.')
    }
  }
  const handleRefund = () => run(() => api.refundOrder(order.id, disputeReason.trim() || undefined))
  const protection = order.buyerProtection ?? getBuyerProtectionStatus(order)
  const handleReview = () =>
    run(async () => {
      await api.reviewOrder(order.id, reviewRating, reviewComment.trim())
      setReviewed(true)
      setToast('Review submitted')
    })

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 48, maxWidth: 880 }}>
      <Link to="/dashboard" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: 13, marginBottom: 20 }}>
        <ArrowLeft size={14} /> Back to Dashboard
      </Link>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 22, marginBottom: 8, lineHeight: 1.3 }}>{order.title}</h1>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, fontSize: 13, color: 'var(--text-muted)' }}>
            <span style={{ textTransform: 'capitalize' }}>{order.packageTier} package</span>
            <span>·</span>
            <span>Ordered {formatDate(order.createdAt)}</span>
            <span>·</span>
            <span>Revisions: {revisionCount}/{maxRevisions} used</span>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{
            fontSize: 13, padding: '6px 14px', borderRadius: 999,
            color: statusColors[order.status], background: `${statusColors[order.status]}18`, fontWeight: 600,
          }}>
            {statusLabels[order.status]}
          </span>
          {isBuyer && order.status === 'completed' && (
            <button className="btn btn-accent" style={{ padding: '7px 14px', fontSize: 13 }} onClick={handleRebook} disabled={busy}>
              <RotateCcw size={14} /> Rebook Freelancer
            </button>
          )}
        </div>
      </div>

      {/* Order Status Timeline & Workflow Tracker */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '20px 24px', marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', position: 'relative', gap: 8 }}>
          {TIMELINE.map((t, i) => {
            const done = i <= stage && order.status !== 'cancelled' && order.status !== 'refunded'
            return (
              <div key={t.key} style={{ flex: 1, textAlign: 'center', position: 'relative' }}>
                <div style={{
                  width: 28, height: 28, borderRadius: '50%', margin: '0 auto 8px',
                  background: done ? 'var(--primary)' : 'var(--bg-surface)',
                  border: done ? '2px solid var(--primary-light)' : '1px solid var(--border)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 12, fontWeight: 700, color: done ? '#fff' : 'var(--text-muted)',
                }}>
                  {done ? <CheckCircle size={14} /> : i + 1}
                </div>
                <div style={{ fontSize: 12, color: done ? 'var(--text-primary)' : 'var(--text-muted)', fontWeight: done ? 600 : 400 }}>{t.label}</div>
              </div>
            )
          })}
        </div>

        {order.status === 'revision_requested' && (
          <div style={{ marginTop: 14, padding: '10px 14px', borderRadius: 'var(--radius-sm)', background: 'rgba(217, 145, 59,0.12)', border: '1px solid rgba(217, 145, 59,0.35)', fontSize: 13, color: 'var(--warning)' }}>
            <strong>Revision #{revisionCount} Requested:</strong> {order.revisionNote}
          </div>
        )}

        {order.status === 'disputed' && (
          <div style={{ marginTop: 14, padding: '10px 14px', borderRadius: 'var(--radius-sm)', background: 'rgba(217, 145, 59,0.12)', border: '1px solid rgba(217, 145, 59,0.35)', fontSize: 13, color: 'var(--warning)' }}>
            <strong>Dispute Active (48h Seller-Response Window):</strong> {order.disputeReason}
            {protection.reviewWindowEndsAt && (
              <div style={{ fontSize: 12, marginTop: 4, color: 'var(--text-secondary)' }}>
                48-hour seller response window ends: {new Date(protection.reviewWindowEndsAt).toLocaleString()}
              </div>
            )}
          </div>
        )}
      </div>

      {error && (
        <div style={{ padding: '12px 16px', marginBottom: 20, borderRadius: 'var(--radius-sm)', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: 'var(--error)', fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Milestone Escrow Tracker */}
      {milestones.length > 0 && (
        <div style={{ background: 'var(--bg-card)', border: '1px solid rgba(217, 145, 59,0.35)', borderRadius: 'var(--radius-lg)', padding: 24, marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Layers size={18} color="var(--accent)" />
              <h2 style={{ fontSize: 17 }}>Milestone Pi Escrow Tracker</h2>
            </div>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--success)' }}>
              {releasedPi} / {order.amountPi} Pi released
            </span>
          </div>
          {/* Progress bar */}
          <div style={{ height: 8, borderRadius: 999, background: 'var(--bg-surface)', overflow: 'hidden', marginBottom: 18 }}>
            <div
              style={{
                height: '100%',
                width: `${Math.min(100, Math.round((releasedPi / Math.max(order.amountPi, 0.01)) * 100))}%`,
                background: 'linear-gradient(90deg, var(--primary), var(--success))',
                transition: 'width 0.3s ease',
              }}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {milestones.map((m) => (
              <div key={m.id} style={{ padding: 16, borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{m.position}. {m.title}</div>
                    {m.description && <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>{m.description}</div>}
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>Due in {m.dueDays} day{m.dueDays !== 1 ? 's' : ''}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--accent)' }}>{m.amountPi} Pi</div>
                    <span className="badge" style={{ fontSize: 12, textTransform: 'capitalize', background: m.status === 'released' ? 'rgba(34,197,94,0.16)' : 'rgba(13, 110, 110,0.18)', color: m.status === 'released' ? 'var(--success)' : 'var(--primary-light)' }}>
                      {m.status}
                    </span>
                  </div>
                </div>
                {m.deliverableNote && (
                  <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 8, background: 'var(--bg-card)', fontSize: 13, color: 'var(--text-secondary)' }}>
                    <strong>Deliverable:</strong> {m.deliverableNote}
                  </div>
                )}
                {isSeller && m.status === 'funded' && (
                  <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
                    <input
                      className="input"
                      placeholder="Milestone deliverable link or summary..."
                      value={milestoneNotes[m.id] ?? ''}
                      onChange={(e) => setMilestoneNotes((prev) => ({ ...prev, [m.id]: e.target.value }))}
                      style={{ flex: 1, fontSize: 13 }}
                    />
                    <button className="btn btn-primary" style={{ padding: '8px 14px', fontSize: 13 }} onClick={() => handleSubmitMilestone(m.id)} disabled={busy}>
                      <Send size={13} /> Submit
                    </button>
                  </div>
                )}
                {isBuyer && m.status === 'submitted' && (
                  <div style={{ marginTop: 10 }}>
                    <button className="btn btn-accent" style={{ padding: '8px 16px', fontSize: 13 }} onClick={() => handleApproveMilestone(m.id)} disabled={busy}>
                      <CheckCircle size={14} /> Approve &amp; Release {m.amountPi} Pi
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Feature 2: Watermarked Preview Deliverable Locker */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 20, marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={17} color="var(--accent)" />
            <h2 style={{ fontSize: 16 }}>Watermarked Preview Deliverable Locker</h2>
          </div>
          <span className="badge" style={{ fontSize: 12, background: order.status === 'completed' ? 'rgba(34,197,94,0.15)' : 'rgba(217, 145, 59,0.15)', color: order.status === 'completed' ? 'var(--success)' : 'var(--accent)' }}>
            {order.status === 'completed' ? 'Originals Unlocked' : 'Originals Locked Until Escrow Release'}
          </span>
        </div>
        {isSeller && !['cancelled', 'refunded'].includes(order.status) && (
          <div style={{ display: 'grid', gap: 8, marginBottom: 14, padding: 12, borderRadius: 10, background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 160px', gap: 8 }}>
              <input className="input" placeholder="Filename (e.g. wallet-design.png or report.md)" value={delivFileName} onChange={(e) => setDelivFileName(e.target.value)} />
              <select className="input" value={delivMime} onChange={(e) => setDelivMime(e.target.value)}>
                <option value="text/plain">Text / Code</option>
                <option value="image/png">Image (PNG)</option>
                <option value="application/pdf">Document (PDF)</option>
              </select>
            </div>
            <textarea rows={2} style={textareaStyle} placeholder="Paste file content or base64 data URL..." value={delivData} onChange={(e) => setDelivData(e.target.value)} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button type="button" className="btn btn-primary" style={{ padding: '7px 14px', fontSize: 13 }} onClick={handleUploadDeliverable} disabled={busy || !delivFileName.trim() || !delivData.trim()}>
                <Upload size={13} /> Upload to Watermarked Locker
              </button>
              {delivMsg && <span style={{ fontSize: 12, color: 'var(--success)' }}>{delivMsg}</span>}
            </div>
          </div>
        )}
        {deliverables.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No deliverable files uploaded to the locker yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {deliverables.map((d) => (
              <div key={d.id} style={{ padding: 12, borderRadius: 10, background: 'var(--bg-surface)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{d.filename}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{d.mimeType} · {Math.max(1, Math.round(d.sizeBytes / 1024))} KB · {d.locked ? 'Watermarked Preview Only' : 'Original Unlocked'}</div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <a href={d.previewWatermarkedUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline" style={{ padding: '6px 10px', fontSize: 12, textDecoration: 'none' }}>
                    <Eye size={13} /> Watermarked Preview
                  </a>
                  <button
                    type="button"
                    className="btn btn-accent"
                    style={{ padding: '6px 10px', fontSize: 12, opacity: d.canDownloadOriginal ? 1 : 0.5 }}
                    onClick={() => handleDownloadDeliverable(d)}
                    disabled={!d.canDownloadOriginal}
                    title={d.canDownloadOriginal ? 'Download unwatermarked original' : 'Unlocks once order is completed'}
                  >
                    <Download size={13} /> {d.canDownloadOriginal ? 'Download Original' : 'Locked'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 20 }}>
        {/* Left column: details & escrow */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {counterparty && (
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 20 }}>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, fontWeight: 600 }}>
                {isBuyer ? 'FREELANCER' : 'CLIENT'}
              </p>
              <Link to={`/seller/${counterparty.id}`} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <img src={counterparty.avatar} alt={counterparty.displayName} style={{ width: 44, height: 44, borderRadius: '50%' }} />
                <div>
                  <p style={{ fontWeight: 600, fontSize: 15 }}>{counterparty.displayName}</p>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>@{counterparty.username}</p>
                </div>
              </Link>
            </div>
          )}

          {order.requirements && (
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 20 }}>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8, fontWeight: 600 }}>REQUIREMENTS</p>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{order.requirements}</p>
            </div>
          )}

          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <Lock size={15} color="var(--primary-light)" />
              <h3 style={{ fontSize: 15 }}>Pi Escrow Summary</h3>
            </div>
            <div style={{ display: 'grid', gap: 6, marginBottom: 12, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Gig Subtotal</span>
                <span>{order.subtotalPi ?? order.amountPi} Pi</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Platform Service Fee ({((order.feeBps ?? 500) / 100).toFixed(1)}%)</span>
                <span>+{order.platformFeePi ?? 0} Pi</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--success)' }}>
                <span>Freelancer Payout (0% fee)</span>
                <span>{order.subtotalPi ?? order.amountPi} Pi</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 6, borderTop: '1px solid var(--border)', fontWeight: 700 }}>
                <span>Total Escrow Due{Boolean(order.lockedPiUsdRate) ? ' · PegPay USD-Locked Settlement' : ''}</span>
                <span style={{ fontSize: 17, color: 'var(--primary-light)' }}>{order.totalPi ?? order.amountPi} Pi</span>
              </div>
              {order.subtotalUsd && order.lockedPiUsdRate && (
                <div style={{ fontSize: 12, color: 'var(--accent)', marginTop: 2 }}>
                  USD-pegged · locked at {order.lockedPiUsdRate.toFixed(4)} USD per Pi · Powered by PegPay
                </div>
              )}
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
              <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>Delivery Target</span>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{order.deliveryDays} day{order.deliveryDays !== 1 ? 's' : ''}</span>
            </div>
            <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                <strong style={{ color: 'var(--text-primary)' }}>Buyer Protection:</strong> {protection.summary}{' '}
                <Link to="/terms#buyer-protection" style={{ color: 'var(--primary-light)', textDecoration: 'underline' }}>Policy</Link>
              </p>
            </div>
          </div>
        </div>

        {/* Right column: action panels */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {isBuyer && order.status === 'created' && (
            <ActionCard title="Confirm & Pay in Pi" desc={`You're sending ${order.totalPi ?? order.amountPi} Pi to @${order.seller?.username ?? 'freelancer'} via BazaarWork escrow. You'll confirm it in your Pi Wallet.`}>
              <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '13px', fontSize: 15, fontWeight: 700 }} onClick={handleFund} disabled={busy}>
                {busy ? 'Opening Pi Wallet...' : `Pay ${order.totalPi ?? order.amountPi} Pi`}
              </button>
              <button
                type="button"
                style={{ width: '100%', textAlign: 'center', padding: '10px 0 2px', marginTop: 6, color: 'var(--text-muted)', fontSize: 13, textDecoration: 'underline' }}
                onClick={handleCancel}
                disabled={busy}
              >
                Cancel order
              </button>
            </ActionCard>
          )}

          {isSeller && (order.status === 'funded' || order.status === 'in_progress' || order.status === 'revision_requested') && (
            <ActionCard
              title={order.status === 'revision_requested' ? 'Submit Revised Delivery' : 'Deliver your work'}
              desc={order.status === 'revision_requested' ? 'Address the buyer revision notes and submit your updated deliverable.' : 'Share a delivery note and any links. The buyer will review and release escrow.'}
            >
              <textarea
                value={deliveryNote}
                onChange={(e) => setDeliveryNote(e.target.value)}
                placeholder="Describe what you delivered, include links to files..."
                rows={4}
                style={textareaStyle}
              />
              <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '12px', marginTop: 12, opacity: deliveryNote.trim() ? 1 : 0.5 }} onClick={handleDeliver} disabled={busy || !deliveryNote.trim()}>
                {busy ? 'Submitting...' : order.status === 'revision_requested' ? 'Submit Redelivery' : 'Submit Delivery'}
              </button>
            </ActionCard>
          )}

          {order.deliveryNote && ['delivered', 'revision_requested', 'completed'].includes(order.status) && (
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 20 }}>
              <h3 style={{ fontSize: 15, marginBottom: 8 }}>Latest Delivery Note</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{order.deliveryNote}</p>
            </div>
          )}

          {isBuyer && order.status === 'delivered' && (
            <>
              <ActionCard title="Review the delivery" desc="Approve to release Pi escrow to the freelancer, or request a revision below.">
                <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '12px' }} onClick={handleComplete} disabled={busy}>
                  <CheckCircle size={15} /> {busy ? 'Releasing...' : `Approve & Release ${order.amountPi} Pi`}
                </button>
              </ActionCard>

              <ActionCard
                title={`Request a Revision (${revisionsLeft} left)`}
                desc={revisionsLeft > 0 ? 'Send clear feedback so the freelancer can update and redeliver.' : 'All included revisions have been used. Open a dispute below if deliverables do not match the agreed scope.'}
              >
                {revisionsLeft > 0 && (
                  <>
                    <textarea
                      value={revisionNote}
                      onChange={(e) => { setRevisionNote(e.target.value); if (revisionError) setRevisionError('') }}
                      placeholder="Describe the exact adjustments you need (min 4 characters)..."
                      rows={3}
                      style={textareaStyle}
                    />
                    {revisionError && <p role="alert" style={{ color: 'var(--error)', fontSize: 12, marginTop: 6 }}>{revisionError}</p>}
                    <button className="btn btn-outline" style={{ width: '100%', justifyContent: 'center', padding: '10px', marginTop: 10 }} onClick={handleRequestRevision} disabled={busy}>
                      <RefreshCw size={14} /> Request Revision
                    </button>
                  </>
                )}
              </ActionCard>
            </>
          )}

          {isBuyer && ['funded', 'in_progress', 'delivered', 'revision_requested'].includes(order.status) && (
            <ActionCard
              title={protection.isOverdue ? 'Delivery overdue' : '48-Hour Dispute Protection'}
              desc={
                protection.isOverdue
                  ? 'Delivery deadline passed. Claim a 100% escrow refund under Buyer Protection.'
                  : 'Need help? Open a dispute to trigger the 48-hour seller response window and refund protection.'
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
                  <button className="btn btn-outline" style={{ width: '100%', justifyContent: 'center', padding: '10px', marginTop: 8, color: 'var(--warning)', borderColor: 'rgba(217, 145, 59,0.4)' }} onClick={handleDispute} disabled={busy}>
                    <AlertTriangle size={15} /> Open Dispute
                  </button>
                </>
              )}
            </ActionCard>
          )}

          {order.status === 'disputed' && (
            <ActionCard
              title="Dispute Resolution"
              desc={
                isSeller
                  ? 'You can issue a full refund to the buyer immediately to resolve this dispute.'
                  : protection.eligibleForBuyerRefund
                    ? 'The 48-hour seller response window has elapsed. You can now claim your full escrow refund.'
                    : 'The seller has 48 hours to respond or issue a refund before self-service refund unlocks.'
              }
            >
              {(isSeller || protection.eligibleForBuyerRefund) && (
                <button className="btn btn-outline" style={{ width: '100%', justifyContent: 'center', padding: '10px', color: 'var(--error)', borderColor: 'rgba(239,68,68,0.4)' }} onClick={handleRefund} disabled={busy}>
                  {busy ? 'Refunding...' : isSeller ? 'Issue Full Refund to Buyer' : 'Claim Buyer-Protection Refund'}
                </button>
              )}
            </ActionCard>
          )}

          {order.status === 'completed' && !reviewed && (
            <ActionCard
              title={isBuyer ? 'Rate the Freelancer' : 'Rate the Client'}
              desc={
                isBuyer
                  ? `Share feedback on ${order.seller?.displayName ?? 'your freelancer'}'s delivery quality and communication.`
                  : `Rate ${order.buyer?.displayName ?? 'the client'} on clarity of requirements and responsiveness.`
              }
            >
              <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setReviewRating(n)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}
                    aria-label={`Rate ${n} stars`}
                  >
                    <Star size={22} fill={n <= reviewRating ? 'var(--accent)' : 'none'} color={n <= reviewRating ? 'var(--accent)' : 'var(--text-muted)'} />
                  </button>
                ))}
              </div>
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Write a helpful review..."
                rows={3}
                style={textareaStyle}
              />
              <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '11px', marginTop: 10 }} onClick={handleReview} disabled={busy}>
                {busy ? 'Submitting...' : 'Submit Review'}
              </button>
            </ActionCard>
          )}

          {reviewed && (
            <div style={{ padding: 18, borderRadius: 'var(--radius-md)', background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.35)', color: 'var(--success)', fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle size={16} /> Thanks! Your review has been published.
            </div>
          )}

          {order.status === 'funded' || order.status === 'in_progress' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-muted)', padding: '0 4px' }}>
              <Clock size={13} /> Escrow held safely until delivery approval.
            </div>
          ) : null}
        </div>

        <GoneQuietStrip
          input={{
            status: order.status,
            createdAt: order.createdAt,
            fundedAt: order.fundedAt,
            deliveredAt: order.deliveredAt,
            deliveryDays: order.deliveryDays,
            lastMessageAt: orderMessages.length ? orderMessages[orderMessages.length - 1].createdAt : null,
          }}
          onToast={(message) => setToast(message)}
          onSend={async (body) => {
            const res = await api.sendOrderMessage(order.id, body)
            setOrderMessages((prev) => [...prev, res.message])
          }}
        />
        <ExtraRequestCard
          originalPi={order.subtotalPi ?? order.amountPi}
          onToast={(message) => setToast(message)}
          onSend={async (proposal) => {
            const res = await api.sendOrderMessage(order.id, proposal)
            setOrderMessages((prev) => [...prev, res.message])
          }}
        />
        {isSeller && orderMessages.some((m) => m.senderId === order.buyerId && looksLikeNewRequest(m.body)) && (
          <p style={{ marginTop: 10, fontSize: 13, color: 'var(--text-secondary)' }}>Looks like a new request — propose it as extra work</p>
        )}

        {/* In-App Order Chat (Contact Redaction active until order completed) */}
        <div className="card" style={{ padding: 20, marginTop: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h3 style={{ fontSize: 16 }}>In-App Order Chat</h3>
            <span className="badge badge-primary" style={{ fontSize: 12 }}>
              {order.status === 'completed' ? 'Unlocked (Order Completed)' : 'Contact Redaction Active'}
            </span>
          </div>
          <ChatSafetyBanner
            text={chatInput}
            incoming={orderMessages.map((m) => m.body)}
            dismissed={safetyDismissed}
            onDismiss={() => setSafetyDismissed(true)}
          />
          {chatRedactedNotice && (
            <div style={{ padding: '8px 12px', borderRadius: 8, background: 'rgba(217, 145, 59, 0.12)', color: 'var(--accent)', fontSize: 12, marginBottom: 10 }}>
              External contact info was automatically redacted — keep chat in BazaarWork until order completion.
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 220, overflowY: 'auto', marginBottom: 12 }}>
            {orderMessages.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No messages yet. Coordinate deliverables safely here.</p>
            ) : (
              orderMessages.map((m) => (
                <div key={m.id} style={{ padding: '8px 12px', borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border)', fontSize: 13 }}>
                  <p style={{ color: 'var(--text-primary)' }}>{m.body}</p>
                  {m.contactRedacted && <span style={{ fontSize: 12, color: 'var(--accent)' }}>Contact info redacted</span>}
                </div>
              ))
            )}
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!chatInput.trim()) return
              const res = await api.sendOrderMessage(order.id, chatInput.trim())
              setOrderMessages((prev) => [...prev, res.message])
              if (res.contactRedacted) setChatRedactedNotice(true)
              setChatInput('')
            }}
            style={{ display: 'flex', gap: 8 }}
          >
            <input
              value={chatInput}
              onChange={(e) => { setChatInput(e.target.value); setSafetyDismissed(false) }}
              placeholder="Send an order update…"
              style={{ flex: 1, padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 13 }}
            />
            <button type="submit" className="btn btn-primary" style={{ padding: '8px 14px', fontSize: 13 }}>Send</button>
          </form>
        </div>

        {/* Dispute Evidence Timeline */}
        {(order.status === 'disputed' || order.status === 'revision_requested' || disputeEvents.length > 0) && (
          <div className="card" style={{ padding: 20, marginTop: 20 }}>
            <h3 style={{ fontSize: 16, marginBottom: 12 }}>Dispute Evidence Timeline</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
              {disputeEvents.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No timeline events logged yet.</p>
              ) : (
                disputeEvents.map((ev) => (
                  <div key={ev.id} style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--bg-surface)', borderLeft: '3px solid var(--primary)', fontSize: 13 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>
                      <strong>{ev.actorRole.toUpperCase()} · {ev.eventType.replace('_', ' ')}</strong>
                      <span>{formatDate(ev.createdAt)}</span>
                    </div>
                    <p style={{ color: 'var(--text-primary)' }}>{ev.summary}</p>
                    {ev.evidenceUrl && (
                      <a href={ev.evidenceUrl} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: 'var(--primary-light)', display: 'inline-block', marginTop: 4 }}>
                        Evidence Attachment
                      </a>
                    )}
                  </div>
                ))
              )}
            </div>
            {['disputed', 'revision_requested', 'delivered'].includes(order.status) && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (evidenceSummary.trim().length < 4) return
                  const res = await api.submitDisputeEvidence(order.id, {
                    summary: evidenceSummary.trim(),
                    evidenceUrl: evidenceUrl.trim() || undefined,
                  })
                  setDisputeEvents((prev) => [...prev, res.event])
                  setEvidenceSummary('')
                  setEvidenceUrl('')
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
              >
                <textarea
                  value={evidenceSummary}
                  onChange={(e) => setEvidenceSummary(e.target.value)}
                  placeholder="Submit timestamped dispute evidence or response…"
                  rows={2}
                  style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 13 }}
                />
                <input
                  value={evidenceUrl}
                  onChange={(e) => setEvidenceUrl(e.target.value)}
                  placeholder="Optional screenshot / file URL or SHA-256 hash"
                  style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 13 }}
                />
                <button type="submit" className="btn btn-outline" style={{ alignSelf: 'flex-start', fontSize: 13 }}>
                  Append Evidence to Timeline
                </button>
              </form>
            )}
          </div>
        )}

      </div>
      <SuccessToast message={toast} onClose={() => setToast(null)} />
    </div>
  )
}

function ActionCard({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 20 }}>
      <h3 style={{ fontSize: 16, marginBottom: 6 }}>{title}</h3>
      <p style={{ color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.6, marginBottom: 14 }}>{desc}</p>
      {children}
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
  fontSize: 13,
  outline: 'none',
  resize: 'vertical',
}
