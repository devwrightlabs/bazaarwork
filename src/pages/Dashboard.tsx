import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { TrendingUp, ShoppingBag, Star, Plus, Eye, ArrowRight, Briefcase, MessageSquare, Shield, RotateCcw, Share2, Trash2, CheckCircle } from 'lucide-react'
import BoostAnalytics, { fetchBoostAnalytics, type BoostAnalyticsStatus } from '../components/BoostAnalytics'
import ShareGigModal from '../components/ShareGigModal'
import InquiryChatDrawer from '../components/InquiryChatDrawer'
import { DashboardSkeleton, EmptyState, ErrorState, SuccessToast } from '../components/ScreenStates'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import { statusColors, statusLabels, formatDate } from '../lib/orderStatus'
import type { Gig, GigBoost, InquiryThread, JobBrief, Order, PlatformRevenueSummary, PortfolioItem, ProSubscription, Retainer, UserReview } from '../types'

type Tab = 'overview' | 'buying' | 'selling' | 'gigs' | 'retainers' | 'promote' | 'briefs' | 'revenue' | 'messages' | 'portfolio' | 'reviews'

function StarRow({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <div style={{ display: 'flex', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={size}
          fill={n <= rating ? 'var(--accent)' : 'none'}
          color={n <= rating ? 'var(--accent)' : 'var(--border)'}
        />
      ))}
    </div>
  )
}

export default function Dashboard() {
  const { user, refresh } = useAuth()
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('overview')
  const [asBuyer, setAsBuyer] = useState<Order[]>([])
  const [asSeller, setAsSeller] = useState<Order[]>([])
  const [myGigs, setMyGigs] = useState<Gig[]>([])
  const [reviews, setReviews] = useState<UserReview[]>([])
  const [inquiries, setInquiries] = useState<InquiryThread[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [reviewsLoading, setReviewsLoading] = useState(false)
  const [rebookingId, setRebookingId] = useState<string | null>(null)
  const [shareGig, setShareGig] = useState<Gig | null>(null)
  const [activeInquiry, setActiveInquiry] = useState<InquiryThread | null>(null)
  const [portfolioItems, setPortfolioItems] = useState<PortfolioItem[]>(user?.portfolio ?? [])
  const [verifiedSkillsInput, setVerifiedSkillsInput] = useState((user?.verifiedSkills ?? []).join(', '))
  const [newItemTitle, setNewItemTitle] = useState('')
  const [newItemDesc, setNewItemDesc] = useState('')
  const [newItemCat, setNewItemCat] = useState('Development')
  const [newItemImg, setNewItemImg] = useState('')
  const [newItemLink, setNewItemLink] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileSaved, setProfileSaved] = useState(false)
  const [myBoosts, setMyBoosts] = useState<GigBoost[]>([])
  const [boostStatus, setBoostStatus] = useState<BoostAnalyticsStatus>('loading')
  const boostRequest = useRef(0)

  const loadBoosts = async () => {
    const request = ++boostRequest.current
    setBoostStatus('loading')
    const result = await fetchBoostAnalytics(() => api.myBoosts())
    if (request !== boostRequest.current) return
    if (result.status === 'success') {
      setMyBoosts(result.boosts)
      setBoostStatus('success')
    } else {
      setBoostStatus('error')
    }
  }

  const addPurchasedBoost = (boost: GigBoost) => {
    if (boostStatus === 'success') {
      setMyBoosts((prev) => [boost, ...prev])
    } else {
      void loadBoosts()
    }
  }
  const [proSub, setProSub] = useState<ProSubscription | null>(null)
  const [briefs, setBriefs] = useState<JobBrief[]>([])
  const [retainers, setRetainers] = useState<Retainer[]>([])
  const [paidUpgradesAvailable, setPaidUpgradesAvailable] = useState<boolean>(false)
  useEffect(() => { if (user) { api.myRetainers().then((r) => setRetainers(r.retainers)).catch(() => {}); api.billingStatus().then((b) => setPaidUpgradesAvailable(b.paidUpgradesAvailable)).catch(() => {}) } }, [user])
  const [revenue, setRevenue] = useState<PlatformRevenueSummary | null>(null)
  const [briefTitle, setBriefTitle] = useState('')
  const [briefDesc, setBriefDesc] = useState('')
  const [briefBudgetPi, setBriefBudgetPi] = useState('50')
  const [promoMsg, setPromoMsg] = useState('')

  const isApprovedSeller = user?.freelancerStatus === 'approved'

  const loadDashboard = () => {
    setLoading(true)
    setLoadError(false)
    Promise.all([
      api.orders().then((res) => { setAsBuyer(res.asBuyer); setAsSeller(res.asSeller) }),
      isApprovedSeller ? api.myGigs().then(setMyGigs).catch(() => {}) : Promise.resolve(),
      api.inquiries().then((res) => setInquiries(res.inquiries)).catch(() => {}),
      loadBoosts(),
      api.proSubscription().then((res) => setProSub(res.subscription)).catch(() => {}),
      api.briefs().then((res) => setBriefs(res.briefs)).catch(() => {}),
      api.platformRevenue().then(setRevenue).catch(() => {}),
    ])
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadDashboard()
  }, [isApprovedSeller])

  // Fetch reviews when tab selected
  useEffect(() => {
    if (tab !== 'reviews' || !user) return
    setReviewsLoading(true)
    api.user(user.id)
      .then((res) => setReviews(res.reviews))
      .catch(() => {})
      .finally(() => setReviewsLoading(false))
  }, [tab, user])

  const totalEarned = useMemo(
    () => asSeller.filter((o) => o.status === 'completed').reduce((sum, o) => sum + o.amountPi, 0),
    [asSeller],
  )
  const activeOrders = useMemo(
    () => asSeller.filter((o) => ['funded', 'in_progress', 'delivered'].includes(o.status)).length,
    [asSeller],
  )
  useEffect(() => {
    if (user) {
      setPortfolioItems(user.portfolio ?? [])
      setVerifiedSkillsInput((user.verifiedSkills ?? []).join(', '))
    }
  }, [user])

  const handleRebook = async (orderId: string) => {
    setRebookingId(orderId)
    try {
      const res = await api.rebookOrder(orderId)
      navigate(`/order/${res.order.id}`)
    } finally {
      setRebookingId(null)
    }
  }

  const handleAddPortfolioItem = () => {
    if (!newItemTitle.trim()) return
    const item: PortfolioItem = {
      id: `pf_${Date.now()}`,
      title: newItemTitle.trim(),
      description: newItemDesc.trim() || undefined,
      category: newItemCat.trim() || undefined,
      imageUrl: newItemImg.trim() || undefined,
      linkUrl: newItemLink.trim() || undefined,
    }
    setPortfolioItems((prev) => [...prev, item])
    setNewItemTitle('')
    setNewItemDesc('')
    setNewItemImg('')
    setNewItemLink('')
  }

  const handleSavePortfolioProfile = async () => {
    setSavingProfile(true)
    setProfileSaved(false)
    try {
      const verifiedSkills = verifiedSkillsInput.split(',').map((s) => s.trim()).filter(Boolean)
      await api.updateProfile({ portfolio: portfolioItems, verifiedSkills })
      await refresh()
      setProfileSaved(true); setToast('Profile updated')
      setTimeout(() => setProfileSaved(false), 3000)
    } finally {
      setSavingProfile(false)
    }
  }

  const sellerReviews = reviews.filter((r) => r.role === 'freelancer')
  const clientReviews = reviews.filter((r) => r.role === 'client')

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 32 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32, gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 26, marginBottom: 4 }}>My Dashboard</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Welcome back, {user?.displayName}</p>
        </div>
        {isApprovedSeller ? (
          <Link to="/post-gig" className="btn btn-primary">
            <Plus size={16} /> Create New Gig
          </Link>
        ) : (
          <Link to="/onboarding" className="btn btn-primary">
            <Briefcase size={16} /> Become a Seller
          </Link>
        )}
      </div>

      {/* Seller upsell banner */}
      {!isApprovedSeller && (
        <div style={{ background: 'linear-gradient(135deg, rgba(13, 110, 110,0.15), rgba(45, 212, 191,0.05))', border: '1px solid rgba(13, 110, 110,0.3)', borderRadius: 'var(--radius-lg)', padding: 20, marginBottom: 28, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <p style={{ fontWeight: 600, marginBottom: 4 }}>Start earning Pi as a freelancer</p>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Complete your seller profile and pass vetting to publish gigs.</p>
          </div>
          <Link to="/onboarding" className="btn btn-outline" style={{ whiteSpace: 'nowrap' }}>
            Get Verified <ArrowRight size={15} />
          </Link>
        </div>
      )}

      {/* Proactive Next Recommended Step */}
      {!loading && (() => {
        const deliveredToReview = asBuyer.find((o) => o.status === 'delivered')
        if (deliveredToReview) {
          return (
            <div style={{ marginBottom: 20, padding: '14px 16px', borderRadius: 12, background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 13.5 }}>
                <strong style={{ color: 'var(--success)' }}>Next step:</strong> You have a delivered order ready to inspect and release from escrow.
              </div>
              <Link to={`/order/${deliveredToReview.id}`} className="btn btn-primary" style={{ fontSize: 12.5, padding: '8px 14px' }}>
                Review &amp; release milestone <ArrowRight size={14} />
              </Link>
            </div>
          )
        }
        if (isApprovedSeller && myGigs.length === 0) {
          return (
            <div style={{ marginBottom: 20, padding: '14px 16px', borderRadius: 12, background: 'rgba(217, 145, 59, 0.1)', border: '1px solid rgba(217, 145, 59, 0.3)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 13.5 }}>
                <strong style={{ color: 'var(--accent)' }}>Next step:</strong> Publish your first service listing — freelancers keep 100% (0% seller fee).
              </div>
              <Link to="/post-gig" className="btn btn-primary" style={{ fontSize: 12.5, padding: '8px 14px' }}>
                Post your first gig <ArrowRight size={14} />
              </Link>
            </div>
          )
        }
        return null
      })()}

      {/* Stats */}
      <div className="grid-stats-4" style={{ marginBottom: 32 }}>
        {[
          { label: 'Total Earned', value: `${totalEarned} Pi`, icon: <TrendingUp size={20} color="var(--success)" /> },
          { label: 'Active Orders', value: activeOrders, icon: <ShoppingBag size={20} color="var(--primary-light)" /> },
          { label: 'Seller Rating', value: user ? (user.sellerReviewCount > 0 ? `${user.sellerRating.toFixed(1)} ★` : 'New') : '—', icon: <Star size={20} color="var(--accent)" fill="var(--accent)" /> },
          { label: 'Reviews', value: user?.sellerReviewCount ?? 0, icon: <MessageSquare size={20} color="var(--warning)" /> },
        ].map((stat) => (
          <div key={stat.label} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <div style={{ width: 40, height: 40, background: 'rgba(255,255,255,0.05)', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {stat.icon}
              </div>
            </div>
            <p style={{ fontSize: 24, fontWeight: 700, marginBottom: 4, fontFamily: 'Space Grotesk' }}>{stat.value}</p>
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="scroll-row" style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border)', marginBottom: 28 }}>
        {([
          ['overview', 'Overview'],
          ['buying', 'My Purchases'],
          ['selling', 'Sales'],
          ['gigs', 'My Gigs'],
          ['retainers', `Retainers (${retainers.length})`],
              ['promote', 'Promote & Pro'],
          ['briefs', 'Job Briefs'],
          ['revenue', 'Platform Revenue'],
          ['messages', `Messages (${inquiries.length})`],
          ['portfolio', 'Portfolio & Skills'],
          ['reviews', 'Reviews'],
        ] as [Tab, string][]).map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)} style={{ padding: '10px 20px', fontSize: 14, fontWeight: 500, background: 'none', border: 'none', borderBottom: tab === t ? '2px solid var(--primary)' : '2px solid transparent', color: tab === t ? 'var(--primary-light)' : 'var(--text-secondary)', cursor: 'pointer', transition: 'all 0.2s', whiteSpace: 'nowrap', flexShrink: 0 }}>
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <DashboardSkeleton />
      ) : loadError ? (
        <ErrorState
          title="Couldn't load your dashboard"
          description="Check your connection and try again. Your orders, gigs, and Pi escrow records are safe."
          onRetry={loadDashboard}
        />
      ) : (
        <>
          {(tab === 'overview' || tab === 'buying') && (
            <OrderTable title="Orders You Placed" orders={asBuyer} counterpartyLabel="Seller" counterpartyKey="seller" emptyText="You haven't placed any orders yet." onRebook={handleRebook} rebookingId={rebookingId} />
          )}
          {(tab === 'overview' || tab === 'selling') && (
            <div style={{ marginTop: tab === 'overview' ? 32 : 0 }}>
              <OrderTable title="Orders You Received" orders={asSeller} counterpartyLabel="Buyer" counterpartyKey="buyer" emptyText="No sales yet. Create a gig to start earning." />
            </div>
          )}

          {tab === 'gigs' && (
            <div>
              <h2 style={{ fontSize: 18, marginBottom: 16 }}>My Gigs</h2>
              {myGigs.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px 20px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
                  <p style={{ color: 'var(--text-secondary)', marginBottom: 16 }}>
                    {isApprovedSeller ? "You haven't created any gigs yet." : 'Become a verified seller to create gigs.'}
                  </p>
                  <Link to={isApprovedSeller ? '/post-gig' : '/onboarding'} className="btn btn-primary">
                    {isApprovedSeller ? 'Create a Gig' : 'Get Verified'}
                  </Link>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 16 }}>
                  {myGigs.map((gig) => (
                    <div key={gig.id} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                      <img src={gig.image} alt={gig.title} style={{ width: '100%', height: 140, objectFit: 'cover' }} />
                      <div style={{ padding: '14px' }}>
                        <p style={{ fontSize: 14, fontWeight: 500, marginBottom: 8, lineHeight: 1.4 }}>{gig.title}</p>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: 'var(--accent)' }}>
                            <Star size={12} fill="var(--accent)" />
                            {gig.reviewCount > 0 ? gig.rating.toFixed(1) : 'New'}
                            {gig.reviewCount > 0 && <span style={{ color: 'var(--text-muted)' }}>({gig.reviewCount})</span>}
                          </div>
                          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--primary-light)' }}>
                            {gig.packages.basic.price} Pi
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                          <Link to={`/gig/${gig.id}`} className="btn btn-ghost" style={{ flex: 1, justifyContent: 'center', padding: '7px', fontSize: 13 }}>
                            <Eye size={13} /> View
                          </Link>
                          <button type="button" className="btn btn-outline" style={{ flex: 1, justifyContent: 'center', padding: '7px', fontSize: 13 }} onClick={() => setShareGig(gig)}>
                            <Share2 size={13} /> Share Card
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'messages' && (
            <div>
              <h2 style={{ fontSize: 18, marginBottom: 16 }}>Pre-Booking Messages &amp; Briefs</h2>
              {inquiries.length === 0 ? (
                <div style={{ padding: '32px 20px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text-muted)', fontSize: 14 }}>
                  No pre-booking conversations yet. Use "Contact Seller" on any gig to ask questions or share a project brief.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {inquiries.map((inq) => {
                    const other = inq.buyerId === user?.id ? inq.seller : inq.buyer
                    return (
                      <div key={inq.id} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                          {other?.avatar && <img src={other.avatar} alt={other.displayName} style={{ width: 40, height: 40, borderRadius: '50%' }} />}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: 14 }}>{other?.displayName ?? 'Pioneer'}</div>
                            {inq.gig && <div style={{ fontSize: 12, color: 'var(--primary-light)' }}>{inq.gig.title}</div>}
                            {inq.lastMessage && (
                              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 420 }}>
                                {inq.lastMessage.body}
                              </div>
                            )}
                          </div>
                        </div>
                        <button type="button" className="btn btn-primary" style={{ padding: '7px 14px', fontSize: 13 }} onClick={() => setActiveInquiry(inq)}>
                          <MessageSquare size={14} /> Open Chat
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'portfolio' && (
            <div style={{ display: 'grid', gap: 20 }}>
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: 20 }}>
                <h2 style={{ fontSize: 18, marginBottom: 6 }}>Portfolio Gallery &amp; Verified Skills</h2>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
                  Showcase past work and highlight verified skills on your public profile and gig cards.
                </p>
                <div style={{ marginBottom: 16 }}>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Verified Skills (comma-separated)</label>
                  <input
                    className="input"
                    value={verifiedSkillsInput}
                    onChange={(e) => setVerifiedSkillsInput(e.target.value)}
                    placeholder="e.g. Pi SDK Auth, React & TypeScript, Smart Contract Audits"
                    style={{ width: '100%' }}
                  />
                </div>

                <div style={{ marginBottom: 16 }}>
                  <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>Current Portfolio Items ({portfolioItems.length})</h3>
                  {portfolioItems.length === 0 ? (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No portfolio items added yet.</p>
                  ) : (
                    <div style={{ display: 'grid', gap: 10 }}>
                      {portfolioItems.map((item, idx) => (
                        <div key={item.id ?? idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: 12, borderRadius: 10, background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 14 }}>{item.title} {item.category ? <span className="badge badge-primary" style={{ marginLeft: 6, fontSize: 12 }}>{item.category}</span> : null}</div>
                            {item.description && <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{item.description}</div>}
                          </div>
                          <button type="button" className="btn btn-ghost" style={{ color: 'var(--error)', padding: '6px 8px' }} onClick={() => setPortfolioItems((prev) => prev.filter((_, i) => i !== idx))}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ padding: 14, borderRadius: 10, background: 'var(--bg-surface)', border: '1px solid var(--border)', marginBottom: 16 }}>
                  <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>Add Portfolio Project</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 10, marginBottom: 10 }}>
                    <input className="input" placeholder="Project title *" value={newItemTitle} onChange={(e) => setNewItemTitle(e.target.value)} />
                    <input className="input" placeholder="Category (e.g. Development, Design)" value={newItemCat} onChange={(e) => setNewItemCat(e.target.value)} />
                    <input className="input" placeholder="Cover image URL (https://...)" value={newItemImg} onChange={(e) => setNewItemImg(e.target.value)} />
                    <input className="input" placeholder="Live demo or case study URL" value={newItemLink} onChange={(e) => setNewItemLink(e.target.value)} />
                  </div>
                  <input className="input" placeholder="Short description of impact & deliverables" value={newItemDesc} onChange={(e) => setNewItemDesc(e.target.value)} style={{ width: '100%', marginBottom: 10 }} />
                  <button type="button" className="btn btn-outline" onClick={handleAddPortfolioItem} disabled={!newItemTitle.trim()}>
                    <Plus size={14} /> Add to Gallery
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <button type="button" className="btn btn-primary" onClick={handleSavePortfolioProfile} disabled={savingProfile}>
                    {savingProfile ? 'Saving...' : 'Save Portfolio & Skills'}
                  </button>
                  {profileSaved && (
                    <span style={{ fontSize: 13, color: 'var(--success)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <CheckCircle size={14} /> Profile updated!
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          
          {tab === 'retainers' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h2 style={{ fontSize: 20 }}>Monthly Recurring Retainers</h2>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Automated 30-day cycles with 0% freelancer commission and transparent buyer escrow.</p>
                </div>
                <Link to="/browse" className="btn btn-primary" style={{ fontSize: 13 }}>Browse Gigs for Retainer</Link>
              </div>
              {retainers.length === 0 ? (
                <EmptyState
                  title="No active monthly retainers yet"
                  description="Start a monthly retainer directly from any gig page for ongoing design, development, or content work."
                  action={<button className="btn btn-primary" onClick={() => navigate('/browse')}>Explore Marketplace</button>}
                />
              ) : (
                retainers.map((r) => (
                  <div key={r.id} className="card" style={{ padding: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <strong style={{ fontSize: 15 }}>{r.title}</strong>
                        <span className="badge badge-primary" style={{ textTransform: 'capitalize' }}>{r.status}</span>
                      </div>
                      <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                        {r.monthlySubtotalPi} Pi/mo + {r.platformFeePi} Pi buyer fee = <strong>{r.totalMonthlyPi} Pi</strong> · Cycle #{r.cyclesCompleted} · Next billing {formatDate(r.nextBillingAt)}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {r.status === 'active' && r.buyerId === user?.id && (
                        <button
                          className="btn btn-primary"
                          style={{ padding: '6px 12px', fontSize: 12 }}
                          onClick={async () => {
                            const res = await api.renewRetainer(r.id)
                            setRetainers((prev) => prev.map((x) => (x.id === r.id ? res.retainer : x)))
                          }}
                        >
                          Renew Next Cycle
                        </button>
                      )}
                      {r.status === 'active' && (
                        <button
                          className="btn btn-outline"
                          style={{ padding: '6px 12px', fontSize: 12 }}
                          onClick={async () => {
                            const res = await api.pauseRetainer(r.id)
                            setRetainers((prev) => prev.map((x) => (x.id === r.id ? res.retainer : x)))
                          }}
                        >
                          Pause
                        </button>
                      )}
                      {r.status === 'paused' && (
                        <button
                          className="btn btn-outline"
                          style={{ padding: '6px 12px', fontSize: 12 }}
                          onClick={async () => {
                            const res = await api.resumeRetainer(r.id)
                            setRetainers((prev) => prev.map((x) => (x.id === r.id ? res.retainer : x)))
                          }}
                        >
                          Resume
                        </button>
                      )}
                      {r.status !== 'cancelled' && (
                        <button
                          className="btn btn-ghost"
                          style={{ padding: '6px 12px', fontSize: 12, color: 'var(--error)' }}
                          onClick={async () => {
                            const res = await api.cancelRetainer(r.id)
                            setRetainers((prev) => prev.map((x) => (x.id === r.id ? res.retainer : x)))
                          }}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'promote' && (
            <div style={{ display: 'grid', gap: 20 }}>
              {!paidUpgradesAvailable && (
                <div style={{ padding: '12px 16px', borderRadius: 10, background: 'rgba(217, 145, 59, 0.12)', border: '1px solid rgba(217, 145, 59, 0.35)', fontSize: 13, color: '#F2C98A', lineHeight: 1.6 }}>
                  <strong>Live Pi billing coming online:</strong> Paid upgrades (Gig Boosts, Verified Pioneer Pro, and Featured Bid Boosts) activate once live Pi payment verification is enabled. Active Pro boost credits can still be redeemed anytime.
                </div>
              )}
              <div style={{ background: 'var(--bg-card)', border: '1px solid rgba(217, 145, 59,0.35)', borderRadius: 'var(--radius-md)', padding: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <h2 style={{ fontSize: 18, marginBottom: 4 }}>Verified Pioneer Pro (190 Pi / month)</h2>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      0% freelancer commission always · Includes Verified Pro badge, priority search visibility, unlimited gigs, and 2 included Boost credits/month.
                    </p>
                  </div>
                  {proSub ? (
                    <span className="badge" style={{ background: 'rgba(34,197,94,0.16)', color: 'var(--success)', padding: '6px 12px' }}>
                      Active Pro · {proSub.boostCreditsRemaining} boost credits left
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-accent"
                      onClick={async () => {
                        const res = await api.subscribePro()
                        setProSub(res.subscription)
                        setPromoMsg('Verified Pioneer Pro activated with 2 boost credits!'); setToast('Pro plan activated')
                        api.platformRevenue().then(setRevenue).catch(() => {})
                      }}
                    >
                      Upgrade to Pro — 190 Pi
                    </button>
                  )}
                </div>
                {promoMsg && <p style={{ fontSize: 13, color: 'var(--success)', marginTop: 10 }}>{promoMsg}</p>}
              </div>

              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: 20, minWidth: 0 }}>
                <h3 style={{ fontSize: 16, marginBottom: 12 }}>Boost Your Gigs (7-Day Sponsored Placement)</h3>
                {myGigs.length === 0 ? (
                  <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Create an active gig first to purchase a 38 Pi Category Top Pin or 95 Pi Homepage Spotlight.</p>
                ) : (
                  <div style={{ display: 'grid', gap: 10 }}>
                    {myGigs.map((g) => (
                      <div key={g.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: 12, borderRadius: 10, background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>{g.title}</div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button type="button" className="btn btn-outline" style={{ fontSize: 12, padding: '6px 10px' }} onClick={async () => {
                            const r = await api.boostGig({ gigId: g.id, placement: 'category_pin' })
                            addPurchasedBoost(r.boost)
                            setPromoMsg(`Boosted "${g.title}" with 7-day Category Top Pin (38 Pi)!`); setToast('Boost activated')
                          }}>Category Pin (38 Pi)</button>
                          <button type="button" className="btn btn-primary" style={{ fontSize: 12, padding: '6px 10px' }} onClick={async () => {
                            const r = await api.boostGig({ gigId: g.id, placement: 'homepage_spotlight' })
                            addPurchasedBoost(r.boost)
                            setPromoMsg(`Boosted "${g.title}" with 7-day Homepage Spotlight (95 Pi)!`); setToast('Boost activated')
                          }}>Homepage Spotlight (95 Pi)</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <BoostAnalytics status={boostStatus} boosts={myBoosts} onRetry={() => { void loadBoosts() }} />
              </div>
            </div>
          )}

          {tab === 'briefs' && (
            <div style={{ display: 'grid', gap: 20 }}>
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: 20 }}>
                <h2 style={{ fontSize: 18, marginBottom: 10 }}>Post a Job Brief</h2>
                <div style={{ display: 'grid', gap: 10 }}>
                  <input className="input" placeholder="Brief title (e.g. Build Pi Wallet Dashboard)" value={briefTitle} onChange={(e) => setBriefTitle(e.target.value)} />
                  <textarea className="input" rows={3} placeholder="Describe scope, deliverables, and timeline..." value={briefDesc} onChange={(e) => setBriefDesc(e.target.value)} />
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <input className="input" type="number" style={{ maxWidth: 160 }} value={briefBudgetPi} onChange={(e) => setBriefBudgetPi(e.target.value)} placeholder="Budget (Pi)" />
                    <button type="button" className="btn btn-primary" disabled={briefTitle.trim().length < 5 || briefDesc.trim().length < 10} onClick={async () => {
                      const res = await api.createBrief({ title: briefTitle.trim(), description: briefDesc.trim(), category: 'development', budgetPi: Number(briefBudgetPi) || 50 })
                      setBriefs((prev) => [res.brief, ...prev])
                      setBriefTitle('')
                      setBriefDesc('')
                      setToast('Brief posted')
                    }}>Post Brief</button>
                  </div>
                </div>
              </div>
              <div style={{ display: 'grid', gap: 12 }}>
                {briefs.map((b) => (
                  <div key={b.id} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <h3 style={{ fontSize: 16 }}>{b.title}</h3>
                      <span style={{ fontWeight: 700, color: 'var(--accent)' }}>{b.budgetPi} Pi</span>
                    </div>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>{b.description}</p>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{b.proposalCount ?? 0} {(b.proposalCount ?? 0) === 1 ? 'proposal' : 'proposals'} · Featured Bid Boost available (15 Pi)</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'revenue' && revenue && (
            <div style={{ display: 'grid', gap: 20 }}>
              <div className="grid-stats-4">
                {[
                  { label: 'Collected Platform Revenue', value: `${revenue.totalPlatformRevenuePi} Pi` },
                  { label: 'Pending Escrow Fees', value: `${revenue.pendingRevenuePi} Pi` },
                  { label: 'Total GMV', value: `${revenue.totalGmvPi} Pi` },
                  { label: 'Freelancer Commission', value: '0%' },
                ].map((c) => (
                  <div key={c.label} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: 18 }}>
                    <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--accent)' }}>{c.value}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{c.label}</div>
                  </div>
                ))}
              </div>
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: 20 }}>
                <h3 style={{ fontSize: 16, marginBottom: 12 }}>Revenue Breakdown by Source</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: 12 }}>
                  {Object.entries(revenue.bySource).map(([src, s]) => (
                    <div key={src} style={{ padding: 12, borderRadius: 10, background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', textTransform: 'capitalize' }}>{src.replace(/_/g, ' ')}</div>
                      <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--primary-light)', marginTop: 4 }}>{s.revenuePi} Pi</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{s.count} collected tx</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'reviews' && (
            <ReviewsSection
              sellerReviews={sellerReviews}
              clientReviews={clientReviews}
              loading={reviewsLoading}
              user={user}
            />
          )}
        </>
      )}
      <SuccessToast message={toast} onClose={() => setToast(null)} />
      {shareGig && <ShareGigModal gig={shareGig} onClose={() => setShareGig(null)} />}
      {activeInquiry && (
        <InquiryChatDrawer
          sellerId={activeInquiry.sellerId}
          sellerName={(activeInquiry.buyerId === user?.id ? activeInquiry.seller?.displayName : activeInquiry.buyer?.displayName) ?? 'Pioneer'}
          sellerAvatar={activeInquiry.buyerId === user?.id ? activeInquiry.seller?.avatar : activeInquiry.buyer?.avatar}
          gigId={activeInquiry.gigId ?? undefined}
          gigTitle={activeInquiry.gig?.title}
          existingInquiryId={activeInquiry.id}
          onClose={() => setActiveInquiry(null)}
        />
      )}
    </div>
  )
}

function ReviewsSection({
  sellerReviews,
  clientReviews,
  loading,
  user,
}: {
  sellerReviews: UserReview[]
  clientReviews: UserReview[]
  loading: boolean
  user: { sellerRating: number; sellerReviewCount: number; clientRating: number; clientReviewCount: number; displayName: string } | null
}) {
  if (loading) {
    return <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '40px 0' }}>Loading reviews...</p>
  }

  const allReviews = [...sellerReviews, ...clientReviews]

  return (
    <div>
      {/* Summary bar */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 28, flexWrap: 'wrap' }}>
        {[
          { label: 'As Freelancer', rating: user?.sellerRating ?? 0, count: user?.sellerReviewCount ?? 0, color: 'var(--primary-light)' },
          { label: 'As Client', rating: user?.clientRating ?? 0, count: user?.clientReviewCount ?? 0, color: 'var(--success)' },
        ].map((s) => (
          <div key={s.label} style={{ flex: 1, minWidth: 180, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{s.label}</p>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ fontSize: 28, fontWeight: 700, color: s.color, fontFamily: 'Space Grotesk' }}>
                  {s.rating > 0 ? s.rating.toFixed(1) : '—'}
                </span>
                {s.count > 0 && <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>({s.count} reviews)</span>}
              </div>
              {s.count > 0 && <StarRow rating={Math.round(s.rating)} size={13} />}
            </div>
            <Shield size={28} color={s.color} style={{ opacity: 0.4 }} />
          </div>
        ))}
      </div>

      {allReviews.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '56px 20px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
          <MessageSquare size={36} color="var(--text-muted)" style={{ marginBottom: 12, opacity: 0.5 }} />
          <p style={{ color: 'var(--text-secondary)', marginBottom: 6 }}>No reviews yet</p>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Complete orders to start receiving testimonials from clients.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {allReviews.map((r) => (
            <TestimonialCard key={r.id} review={r} />
          ))}
        </div>
      )}
    </div>
  )
}

function TestimonialCard({ review }: { review: UserReview }) {
  const isFreelancerRole = review.role === 'freelancer'
  return (
    <div style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius-md)',
      padding: '20px 24px',
      position: 'relative',
    }}>
      {/* Role badge */}
      <span style={{
        position: 'absolute',
        top: 16,
        right: 16,
        fontSize: 12,
        padding: '3px 10px',
        borderRadius: 999,
        background: isFreelancerRole ? 'rgba(13, 110, 110,0.15)' : 'rgba(16,185,129,0.12)',
        color: isFreelancerRole ? 'var(--primary-light)' : 'var(--success)',
        border: `1px solid ${isFreelancerRole ? 'rgba(13, 110, 110,0.3)' : 'rgba(16,185,129,0.25)'}`,
        fontWeight: 500,
      }}>
        {isFreelancerRole ? 'As Freelancer' : 'As Client'}
      </span>

      {/* Stars */}
      <div style={{ marginBottom: 12 }}>
        <StarRow rating={review.rating} size={15} />
      </div>

      {/* Quote */}
      <p style={{
        fontSize: 14,
        lineHeight: 1.65,
        color: 'var(--text-primary)',
        marginBottom: 16,
        fontStyle: 'italic',
        paddingLeft: 12,
        borderLeft: '3px solid rgba(13, 110, 110,0.4)',
      }}>
        "{review.comment}"
      </p>

      {/* Reviewer */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <img
          src={review.authorAvatar}
          alt={review.authorName}
          style={{ width: 32, height: 32, borderRadius: '50%', border: '1px solid var(--border)' }}
        />
        <div>
          <p style={{ fontSize: 13, fontWeight: 500 }}>{review.authorName}</p>
          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{formatDate(review.createdAt)}</p>
        </div>
      </div>
    </div>
  )
}

function OrderTable({ title, orders, counterpartyLabel, counterpartyKey, emptyText, onRebook, rebookingId }: {
  title: string
  orders: Order[]
  counterpartyLabel: string
  counterpartyKey: 'buyer' | 'seller'
  emptyText: string
  onRebook?: (orderId: string) => void
  rebookingId?: string | null
}) {
  return (
    <div>
      <h2 style={{ fontSize: 18, marginBottom: 16 }}>{title}</h2>
      {orders.length === 0 ? (
        <EmptyState
          title={title}
          description={emptyText}
          action={<Link style={{ minHeight: 44, minWidth: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} to="/browse" className="btn btn-primary">Explore Gigs</Link>}
        />
      ) : (
        <div className="table-wrap" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
          <table className="data-table">
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)' }}>
                {['Order', counterpartyLabel, 'Status', 'Amount', 'Date', ''].map((h) => (
                  <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => {
                const cp = order[counterpartyKey]
                return (
                  <tr key={order.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td style={{ padding: '14px 16px' }}>
                      <span style={{ fontSize: 13, display: 'block', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{order.title}</span>
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: 13, color: 'var(--text-secondary)' }}>{cp?.displayName ?? '—'}</td>
                    <td style={{ padding: '14px 16px' }}>
                      <span style={{ fontSize: 12, padding: '3px 10px', borderRadius: 999, color: statusColors[order.status], background: `${statusColors[order.status]}18` }}>
                        {statusLabels[order.status]}
                      </span>
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: 14, fontWeight: 600, color: 'var(--primary-light)' }}>
                      {order.amountPi} Pi
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: 13, color: 'var(--text-muted)' }}>{formatDate(order.createdAt)}</td>
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <Link to={`/order/${order.id}`} className="btn btn-ghost" style={{ padding: '6px 12px', fontSize: 13 }}>
                          Open
                        </Link>
                        {onRebook && order.status === 'completed' && (
                          <button
                            type="button"
                            className="btn btn-accent"
                            style={{ padding: '5px 10px', fontSize: 12 }}
                            onClick={() => onRebook(order.id)}
                            disabled={rebookingId === order.id}
                          >
                            <RotateCcw size={12} /> {rebookingId === order.id ? '...' : 'Rebook'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
