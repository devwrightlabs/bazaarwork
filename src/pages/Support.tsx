import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUp, Bug, Lightbulb, Lock, Mail, MessageSquarePlus, ShieldCheck } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { DetailPageSkeleton, EmptyState, ErrorState, SuccessToast } from '../components/ScreenStates'
import type { SupportItem } from '../types'

type SupportTab = 'public' | 'submit' | 'tickets'
type PublicFilter = 'all' | 'feature' | 'bug'

const statusBadgeStyle: Record<SupportItem['status'], { bg: string; color: string; label: string }> = {
  open: { bg: 'rgba(217, 145, 59, 0.14)', color: '#F2C98A', label: 'Open' },
  triaged: { bg: 'rgba(45, 212, 191, 0.16)', color: '#99F6E4', label: 'Triaged' },
  in_progress: { bg: 'rgba(59, 130, 246, 0.16)', color: '#93C5FD', label: 'In Progress' },
  resolved: { bg: 'rgba(16, 185, 129, 0.15)', color: '#34D399', label: 'Resolved' },
  closed: { bg: 'rgba(156, 163, 175, 0.15)', color: '#9CA3AF', label: 'Closed' },
}

export default function Support() {
  const { user } = useAuth()
  const [items, setItems] = useState<SupportItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [tab, setTab] = useState<SupportTab>('public')
  const [filter, setFilter] = useState<PublicFilter>('all')
  const [toast, setToast] = useState<string | null>(null)
  const [votedIds, setVotedIds] = useState<Record<string, boolean>>({})

  // Form state
  const [kind, setKind] = useState<'feature' | 'bug' | 'ticket'>('feature')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('marketplace')
  const [contactEmail, setContactEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const loadItems = () => {
    setLoading(true)
    setLoadError(false)
    api.supportItems()
      .then((res) => setItems(res.items))
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadItems()
  }, [user?.id])

  const publicItems = items
    .filter((i) => i.visibility === 'public')
    .filter((i) => (filter === 'all' ? true : i.kind === filter))
  const privateTickets = items.filter((i) => i.visibility === 'private')

  const handleUpvote = async (id: string) => {
    try {
      const res = await api.upvoteSupportItem(id)
      setItems((prev) => prev.map((it) => (it.id === id ? res.item : it)))
      setVotedIds((prev) => ({ ...prev, [id]: true }))
      setToast(res.alreadyVoted ? 'Already voted' : 'Vote recorded')
    } catch (err) {
      setToast(err instanceof ApiError ? err.message : 'Could not record vote')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    if (kind === 'ticket' && !user) {
      setFormError('Sign in with Pi first to open a private support ticket.')
      return
    }
    if (title.trim().length < 4) {
      setFormError('Please enter a short summary (at least 4 characters).')
      return
    }
    if (description.trim().length < 8) {
      setFormError('Please describe the issue or idea (at least 8 characters).')
      return
    }
    setSubmitting(true)
    try {
      const res = await api.createSupportItem({
        kind,
        visibility: kind === 'ticket' ? 'private' : 'public',
        title: title.trim(),
        description: description.trim(),
        category,
        contactEmail: contactEmail.trim() || undefined,
      })
      setItems((prev) => [res.item, ...prev])
      setTitle('')
      setDescription('')
      setContactEmail('')
      setToast(kind === 'ticket' ? 'Ticket submitted' : 'Report submitted')
      setTab(kind === 'ticket' ? 'tickets' : 'public')
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not submit report. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <DetailPageSkeleton />

  return (
    <div className="container" style={{ paddingTop: 24, paddingBottom: 96, maxWidth: 820 }}>
      <div style={{ marginBottom: 16 }}>
        <Link to="/" className="btn btn-ghost" style={{ fontSize: 13, padding: '8px 12px' }}>
          ← Back to Home
        </Link>
      </div>

      <div style={{ marginBottom: 24 }}>
        <div className="badge badge-gold" style={{ marginBottom: 12 }}>
          <ShieldCheck size={13} style={{ marginRight: 4 }} /> Support &amp; Feedback Hub
        </div>
        <h1 style={{ fontSize: 28, marginBottom: 8 }}>Help shape BazaarWork</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.65 }}>
          Vote on public feature requests and bug fixes, or open a private ticket for escrow or account help.
          Direct support:{' '}
          <a href="mailto:devwrightlabs@gmail.com" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
            devwrightlabs@gmail.com
          </a>
        </p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 24 }}>
        {[
          { id: 'public' as const, label: `Feature Requests & Bugs (${items.filter((i) => i.visibility === 'public').length})` },
          { id: 'submit' as const, label: 'Submit Report / Ticket' },
          { id: 'tickets' as const, label: `My Private Tickets (${privateTickets.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={tab === t.id ? 'btn btn-primary' : 'btn btn-outline'}
            style={{ fontSize: 13, padding: '9px 14px' }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loadError ? (
        <ErrorState
          title="Couldn't load support items"
          description="Check your connection and retry. You can also email devwrightlabs@gmail.com."
          onRetry={loadItems}
        />
      ) : tab === 'public' ? (
        <div style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 8 }}>
              {([
                { id: 'all', label: 'All' },
                { id: 'feature', label: 'Feature Requests' },
                { id: 'bug', label: 'Bug Reports' },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={filter === f.id ? 'btn btn-primary' : 'btn btn-ghost'}
                  style={{ fontSize: 12, padding: '6px 12px' }}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-outline" style={{ fontSize: 12, padding: '6px 12px' }} onClick={() => setTab('submit')}>
              <MessageSquarePlus size={14} /> New Report
            </button>
          </div>

          {publicItems.length === 0 ? (
            <EmptyState
              headingLevel={2}
              title="No public reports yet"
              description="Be the first Pioneer to request a feature or report a bug on BazaarWork."
              action={
                <button type="button" className="btn btn-primary" onClick={() => setTab('submit')}>
                  Submit first report
                </button>
              }
            />
          ) : (
            publicItems.map((item) => {
              const st = statusBadgeStyle[item.status] ?? statusBadgeStyle.open
              return (
                <div
                  key={item.id}
                  className="card"
                  style={{ padding: 16, display: 'flex', gap: 14, alignItems: 'flex-start' }}
                >
                  <button
                    type="button"
                    onClick={() => handleUpvote(item.id)}
                    aria-label={`Upvote ${item.title}`}
                    style={{
                      minWidth: 52,
                      padding: '8px 6px',
                      borderRadius: 10,
                      border: votedIds[item.id] ? '1.5px solid var(--accent)' : '1px solid var(--border-light)',
                      background: votedIds[item.id] ? 'rgba(217, 145, 59, 0.14)' : 'var(--bg-surface)',
                      color: votedIds[item.id] ? 'var(--accent)' : 'var(--text-primary)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 2,
                      flexShrink: 0,
                    }}
                  >
                    <ArrowUp size={15} />
                    <span style={{ fontSize: 13, fontWeight: 700 }}>{item.upvoteCount}</span>
                  </button>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
                      <span className="badge" style={{ background: item.kind === 'bug' ? 'rgba(239,68,68,0.14)' : 'rgba(13, 110, 110,0.16)', color: item.kind === 'bug' ? '#FCA5A5' : '#99F6E4', gap: 4 }}>
                        {item.kind === 'bug' ? <Bug size={11} /> : <Lightbulb size={11} />}
                        {item.kind === 'bug' ? 'Bug' : 'Feature'}
                      </span>
                      <span className="badge" style={{ background: st.bg, color: st.color }}>{st.label}</span>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{item.authorUsername}</span>
                    </div>
                    <h3 style={{ fontSize: 16, marginBottom: 4 }}>{item.title}</h3>
                    <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{item.description}</p>
                    {item.adminNote && (
                      <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 8, background: 'var(--bg-surface)', borderLeft: '3px solid var(--accent)', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        <strong>DevWright Team:</strong> {item.adminNote}
                      </div>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      ) : tab === 'submit' ? (
        <form onSubmit={handleSubmit} className="card" style={{ padding: 20, display: 'grid', gap: 16 }}>
          <div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 8 }}>What are you submitting?</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
              {([
                { id: 'feature', label: 'Feature Request', sub: 'Public · Votable' },
                { id: 'bug', label: 'Bug Report', sub: 'Public · Trackable' },
                { id: 'ticket', label: 'Private Ticket', sub: 'Private · Account/Escrow' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setKind(opt.id)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    textAlign: 'left',
                    border: kind === opt.id ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                    background: kind === opt.id ? 'rgba(217, 145, 59, 0.1)' : 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{opt.label}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{opt.sub}</div>
                </button>
              ))}
            </div>
          </div>

          {kind === 'ticket' && !user && (
            <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(217, 145, 59, 0.12)', color: '#F2C98A', fontSize: 13 }}>
              Private tickets require Pi sign-in so only you can read your ticket.{' '}
              <Link to="/login" style={{ textDecoration: 'underline', fontWeight: 600 }}>Sign in with Pi</Link>
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Summary</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={kind === 'bug' ? 'What broke and where?' : kind === 'ticket' ? 'Order ID or account issue summary' : 'What should BazaarWork build next?'}
              style={{ width: '100%', minHeight: 44, boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 14 }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Details</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              placeholder="Include steps, gig/order reference, or expected behavior…"
              style={{ width: '100%', minHeight: 44, boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 14, resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                style={{ width: '100%', minHeight: 44, boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 14 }}
              >
                <option value="marketplace">Marketplace &amp; Gigs</option>
                <option value="escrow">Escrow &amp; Pi Payments</option>
                <option value="disputes">Disputes &amp; Revisions</option>
                <option value="mobile">Mobile UX</option>
                <option value="account">Account &amp; Pi Auth</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Optional contact email</label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="you@example.com"
                style={{ width: '100%', minHeight: 44, boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 14 }}
              />
            </div>
          </div>

          {formError && (
            <div role="alert" style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(239,68,68,0.12)', color: '#FCA5A5', fontSize: 13 }}>
              {formError}
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={submitting} style={{ justifyContent: 'center', padding: '12px 18px', fontSize: 14, fontWeight: 600 }}>
            {submitting ? 'Submitting…' : kind === 'ticket' ? 'Submit Private Ticket' : 'Submit Public Report'}
          </button>
        </form>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          {!user ? (
            <EmptyState
              title="Sign in to view your private tickets"
              description="Private support tickets are strictly scoped to your Pi account."
              action={<Link style={{ minHeight: 44, minWidth: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} to="/login" className="btn btn-primary">Sign in with Pi</Link>}
            />
          ) : privateTickets.length === 0 ? (
            <EmptyState
              title="No private tickets yet"
              description="Need help with an escrow order, refund, or seller verification? Open a private ticket."
              action={
                <button type="button" className="btn btn-primary" onClick={() => { setKind('ticket'); setTab('submit') }}>
                  Open Private Ticket
                </button>
              }
            />
          ) : (
            privateTickets.map((t) => {
              const st = statusBadgeStyle[t.status] ?? statusBadgeStyle.open
              return (
                <div key={t.id} className="card" style={{ padding: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span className="badge badge-gold" style={{ gap: 4 }}>
                      <Lock size={11} /> Private Ticket
                    </span>
                    <span className="badge" style={{ background: st.bg, color: st.color }}>{st.label}</span>
                  </div>
                  <h3 style={{ fontSize: 16, marginBottom: 4 }}>{t.title}</h3>
                  <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{t.description}</p>
                  {t.adminNote && (
                    <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 8, background: 'var(--bg-surface)', borderLeft: '3px solid var(--accent)', fontSize: 12.5 }}>
                      <strong>Support Update:</strong> {t.adminNote}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}

      <div style={{ marginTop: 32, padding: 16, borderRadius: 12, background: 'var(--bg-surface)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--text-secondary)' }}>
        <Mail size={16} color="var(--accent)" />
        <span>
          Urgent escrow or safety report? Email{' '}
          <a href="mailto:devwrightlabs@gmail.com" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
            devwrightlabs@gmail.com
          </a>
        </span>
      </div>

      <SuccessToast message={toast} onClose={() => setToast(null)} />
    </div>
  )
}
