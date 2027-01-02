import { deliveryLabel, onTimeScore } from '../lib/deliveryLabel'
import { useEffect, useState } from 'react'
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Star, Clock, RefreshCw, Shield, ChevronRight, MessageCircle, Heart, Share2, CheckCircle, X, Award, ShieldCheck, Layers } from 'lucide-react'
import ShareGigModal from '../components/ShareGigModal'
import { canonicalGigUrl } from '../lib/gigCardPng'
import { buildPreOrderQuestions, estimatedDeliveryDate, formatDeliveryDate } from '../lib/preOrderQuestions'
import { ASK_PARAM, draftForContactSeller, draftForQuestion, gigReturnPath, restoredQuestionMessage } from '../lib/inquiryDraft'
import PegPayMilestoneEstimator from '../components/PegPayMilestoneEstimator'
import ScopedBriefBuilder from '../components/ScopedBriefBuilder'
import InquiryChatDrawer from '../components/InquiryChatDrawer'
import { DetailPageSkeleton, EmptyState, ErrorState, SuccessToast } from '../components/ScreenStates'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import type { Gig, GigReview, PiUsdRateQuote } from '../types'
import { calculateBuyerFee } from '../../shared/fees'
import { usdToLockedPi } from '../../shared/piPrice'

type Tier = 'basic' | 'standard' | 'pro'
type MilestonePreset = 'single' | 'two' | 'three'

/** Crisp initials monogram circle (no emoji / remote avatar art). */
function SellerMonogram({ name, size }: { name: string; size: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'BW'
  return (
    <span
      role="img"
      aria-label={name}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        display: 'inline-grid',
        placeItems: 'center',
        flexShrink: 0,
        background: 'var(--accent-soft)',
        border: '1px solid rgba(217, 145, 59, 0.45)',
        color: 'var(--accent-light)',
        fontFamily: 'Space Grotesk, system-ui, sans-serif',
        fontWeight: 700,
        fontSize: Math.round(size * 0.36),
        letterSpacing: 0.5,
      }}
    >
      {initials}
    </span>
  )
}

export default function GigDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user } = useAuth()
  const tierParam = searchParams.get('tier')
  const initialTier: Tier =
    tierParam === 'basic' || tierParam === 'standard' || tierParam === 'pro'
      ? tierParam
      : tierParam === 'premium'
        ? 'pro'
        : 'standard'
  const [retainerLoading, setRetainerLoading] = useState(false)
  const [piPegQuoteId, setPiPegQuoteId] = useState<string | null>(null)
  const [gig, setGig] = useState<(Gig & { reviews: GigReview[] }) | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [notFound, setNotFound] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [selectedPackage, setSelectedPackage] = useState<Tier>(initialTier)
  const [showOrder, setShowOrder] = useState(false)
  const [requirements, setRequirements] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [saveBusy, setSaveBusy] = useState(false)
  const [showShareModal, setShowShareModal] = useState(false)
  const [showInquiryDrawer, setShowInquiryDrawer] = useState(false)
  const [inquiryPrefill, setInquiryPrefill] = useState('')
  const [milestonePreset, setMilestonePreset] = useState<MilestonePreset>('single')
  const [rateQuote, setRateQuote] = useState<PiUsdRateQuote | null>(null)

  useEffect(() => {
    if (tierParam === 'basic' || tierParam === 'standard' || tierParam === 'pro') {
      setSelectedPackage(tierParam)
    } else if (tierParam === 'premium') {
      setSelectedPackage('pro')
    }
  }, [tierParam])

  const loadGig = () => {
    if (!id) return
    setLoading(true)
    setLoadError(false)
    setNotFound(false)
    api.gig(id)
      .then(setGig)
      .catch((err) => {
        setGig(null)
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true)
        } else {
          setLoadError(true)
        }
      })
      .finally(() => setLoading(false))
    api.piUsdRate().then(setRateQuote).catch(() => {})
  }

  useEffect(() => {
    loadGig()
  }, [id])

  useEffect(() => {
    if (!user || !id) {
      setSaved(false)
      return
    }
    api.savedGigIds().then((ids) => setSaved(ids.includes(id))).catch(() => {})
  }, [user, id])

  useEffect(() => {
    const robots = document.querySelector('meta[name="robots"]')
    const canonical = document.querySelector('link[rel="canonical"]')
    if (notFound) {
      document.title = 'Service Not Found — BazaarWork'
      let meta = robots as HTMLMetaElement | null
      if (!meta) {
        meta = document.createElement('meta')
        meta.setAttribute('name', 'robots')
        document.head.appendChild(meta)
      }
      meta.setAttribute('content', 'noindex, nofollow')
      canonical?.remove()
      return
    }
    if (gig?.title) {
      document.title = `${gig.title} — BazaarWork`
    } else {
      document.title = 'Service — BazaarWork'
    }
    if (gig && id) {
      if (robots && (robots.getAttribute('content') || '').includes('noindex')) robots.remove()
      const href = canonicalGigUrl(id)
      let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null
      if (!link) {
        link = document.createElement('link')
        link.setAttribute('rel', 'canonical')
        document.head.appendChild(link)
      }
      link.setAttribute('href', href)
    }
  }, [gig, notFound, id])

  // Restore a question tapped before sign-in, once the buyer is back and the gig is loaded.
  const askParam = searchParams.get(ASK_PARAM)
  useEffect(() => {
    if (!askParam || !user || !gig || gig.seller.id === user.id) return
    const pkgForAsk = gig.packages[selectedPackage] ?? gig.packages.premium ?? gig.packages.basic
    if (!pkgForAsk) return
    const questions = buildPreOrderQuestions({
      gigTitle: gig.title,
      packageName: pkgForAsk.name,
      deliveryDays: pkgForAsk.deliveryDays,
      revisions: pkgForAsk.revisions,
    })
    const message = restoredQuestionMessage(askParam, questions)
    const next = new URLSearchParams(searchParams)
    next.delete(ASK_PARAM)
    setSearchParams(next, { replace: true })
    if (message) {
      const draft = draftForQuestion(message)
      setInquiryPrefill(draft.prefill)
      setShowInquiryDrawer(draft.open)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askParam, user, gig])

  if (loading) return <DetailPageSkeleton />
  if (notFound) {
    return (
      <div className="container" style={{ paddingTop: 48, paddingBottom: 48 }}>
        <EmptyState
          headingLevel={1}
          title="Service not found"
          description="This service may have been removed or the link may be incorrect. Browse active Pi freelancers instead."
          action={<Link to="/browse" className="btn btn-primary" style={{ minWidth: 44, justifyContent: 'center', minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>Browse Gigs</Link>}
        />
      </div>
    )
  }
  if (loadError || !gig) {
    return (
      <div className="container" style={{ paddingTop: 48, paddingBottom: 48 }}>
        <ErrorState
          title="Couldn't load this service"
          description="Check your connection and try again, or browse other verified Pi freelancers."
          onRetry={loadGig}
        />
      </div>
    )
  }

  const pkg = gig.packages[selectedPackage] ?? gig.packages.premium ?? gig.packages.basic
  const isUsdPegged = gig.pricingMode === 'usd_pegged' && typeof pkg.priceUsd === 'number' && pkg.priceUsd > 0
  const effectiveSubtotalPi = isUsdPegged && rateQuote ? usdToLockedPi(pkg.priceUsd!, rateQuote.piUsdRate) : pkg.price
  const feeBreakdown = calculateBuyerFee(effectiveSubtotalPi)
  const isOwnGig = user?.id === gig.sellerId

  const selectTier = (tier: Tier) => {
    setSelectedPackage(tier)
    setSearchParams({ tier }, { replace: true })
  }

  const startOrder = () => {
    if (!user) {
      navigate('/login', { state: { from: `/gig/${gig.id}?tier=${selectedPackage}` } })
      return
    }
    setShowOrder(true)
  }

  const toggleSave = async () => {
    if (!user) {
      navigate('/login', { state: { from: `/gig/${gig.id}?tier=${selectedPackage}` } })
      return
    }
    setSaveBusy(true)
    try {
      if (saved) {
        await api.unsaveGig(gig.id)
        setSaved(false)
        setToast('Removed from saved')
      } else {
        await api.saveGig(gig.id)
        setSaved(true)
        setToast('Gig saved')
      }
    } finally {
      setSaveBusy(false)
    }
  }

  const buildMilestones = (price: number, days: number, preset: MilestonePreset) => {
    if (preset === 'single') return undefined
    if (preset === 'two') {
      const first = Math.round(price * 0.5 * 100) / 100
      const second = Math.round((price - first) * 100) / 100
      return [
        { title: 'Milestone 1: Architecture & Initial Draft', description: 'Kickoff plan and first reviewable deliverable', amountPi: first, dueDays: Math.max(1, Math.ceil(days / 2)) },
        { title: 'Milestone 2: Final Delivery & Handoff', description: 'Polished final files, testing, and handoff', amountPi: second, dueDays: Math.max(1, days) },
      ]
    }
    const m1 = Math.round(price * 0.3 * 100) / 100
    const m2 = Math.round(price * 0.4 * 100) / 100
    const m3 = Math.round((price - m1 - m2) * 100) / 100
    return [
      { title: 'Milestone 1: Discovery & Spec', description: 'Scope alignment and initial blueprint', amountPi: m1, dueDays: Math.max(1, Math.ceil(days * 0.3)) },
      { title: 'Milestone 2: Core Build', description: 'Main implementation and mid-point review', amountPi: m2, dueDays: Math.max(1, Math.ceil(days * 0.7)) },
      { title: 'Milestone 3: Final Polish & Handoff', description: 'QA, revisions, and production delivery', amountPi: m3, dueDays: Math.max(1, days) },
    ]
  }

  const openContactSeller = () => {
    if (!gig) return
    if (!user) {
      navigate('/login', { state: { from: gigReturnPath(gig.id, selectedPackage) } })
      return
    }
    // Contact Seller starts a blank draft, even if a question was tapped earlier.
    const draft = draftForContactSeller()
    setInquiryPrefill(draft.prefill)
    setShowInquiryDrawer(draft.open)
  }

  const openPreOrderQuestion = (question: { id: string; message: string }) => {
    if (!gig) return
    if (!user) {
      navigate('/login', { state: { from: gigReturnPath(gig.id, selectedPackage, question.id) } })
      return
    }
    const draft = draftForQuestion(question.message)
    setInquiryPrefill(draft.prefill)
    setShowInquiryDrawer(draft.open)
  }

  const placeOrder = async () => {
    setBusy(true)
    setError('')
    try {
      const milestones = buildMilestones(pkg.price, pkg.deliveryDays, milestonePreset)
      const res = await api.createOrder({
        gigId: gig.id,
        packageTier: selectedPackage,
        requirements: requirements.trim(),
        milestones,
      })
      navigate(`/order/${res.order.id}`)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not place order')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container" style={{ paddingTop: 24, paddingBottom: 'calc(116px + env(safe-area-inset-bottom, 0px))' }}>
      <Link
        to="/browse"
        aria-label="Back to Gigs"
        className="btn btn-ghost"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600, padding: '9px 14px', marginBottom: 12, borderRadius: 10 }}
      >
        ← Back to Gigs
      </Link>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 24, fontSize: 13, color: 'var(--text-muted)' }}>
        <Link to="/" style={{ color: 'var(--text-muted)', minHeight: 44, minWidth: 44, display: 'inline-flex', alignItems: 'center' }}>Home</Link>
        <ChevronRight size={12} />
        <Link to="/browse" style={{ color: 'var(--text-muted)', minHeight: 44, minWidth: 44, display: 'inline-flex', alignItems: 'center' }}>Browse</Link>
        <ChevronRight size={12} />
        <span className="gig-breadcrumb-title" style={{ color: 'var(--text-primary)', minWidth: 0, overflowWrap: 'anywhere' }}>{gig.title}</span>
      </div>

      <h1 style={{ fontSize: 26, lineHeight: 1.3, marginBottom: 16 }}>{gig.title}</h1>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <Link to={`/seller/${gig.seller.id}`}>
          <SellerMonogram name={gig.seller.displayName} size={44} />
        </Link>
        <div>
          <Link to={`/seller/${gig.seller.id}`} style={{ fontWeight: 600, fontSize: 15, minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>{gig.seller.displayName}</Link>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 3 }}>
            <span className="badge badge-gold" style={{ fontSize: 12 }}>{gig.seller.level}</span>
            {gig.seller.foundingFreelancer && (
              <span className="badge founding-badge" style={{ fontSize: 12, background: 'rgba(245,166,35,0.16)', color: 'var(--accent)', border: '1px solid rgba(245,166,35,0.38)', display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap', flexShrink: 0 }}>
                <Award size={11} /> Founding Freelancer
              </span>
            )}
            {(gig.seller.verifiedSkills?.length ?? 0) > 0 && (
              <span className="badge" style={{ fontSize: 12, background: 'rgba(34,197,94,0.14)', color: 'var(--success)', border: '1px solid rgba(34,197,94,0.35)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <ShieldCheck size={11} /> Verified Skills
              </span>
            )}
            <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{gig.seller.country}</span>
          </div>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: '100%' }}>
          <button
            className="btn btn-ghost"
            style={{ padding: '8px', minWidth: 44, minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: saved ? 'var(--error)' : undefined }}
            onClick={toggleSave}
            disabled={saveBusy}
            aria-label={saved ? 'Remove from saved gigs' : 'Save gig'}
            title={saved ? 'Saved' : 'Save gig'}
          >
            <Heart size={16} fill={saved ? 'currentColor' : 'none'} />
          </button>
          <button
            className="btn btn-outline"
            style={{ padding: '7px 12px', fontSize: 12, gap: 6, whiteSpace: 'nowrap', flexShrink: 0, minHeight: 44, minWidth: 44 }}
            onClick={() => setShowShareModal(true)}
            aria-label="Share gig"
            title="Share to Pi Fireside, X, or copy link"
          >
            <Share2 size={14} /> Share Gig
          </button>
        </div>
      </div>


      <div className="layout-gig">
        <div className="gig-main-col">
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 16, padding: '12px 16px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Star size={16} fill="var(--accent)" color="var(--accent)" />
              {gig.reviewCount > 0 ? (
                <>
                  <span style={{ fontWeight: 700, color: 'var(--accent)' }}>{gig.rating.toFixed(1)}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: 14 }}>({gig.reviewCount} {gig.reviewCount === 1 ? 'review' : 'reviews'})</span>
                </>
              ) : (
                <span style={{ fontWeight: 600, color: 'var(--text-secondary)', fontSize: 14 }}>New · No reviews yet</span>
              )}
            </div>
            <div className="divider" style={{ width: 1, height: 16 }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Clock size={14} color="var(--text-muted)" />
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{gig.deliveryDays} day delivery</span>
            </div>
            <div className="divider" style={{ width: 1, height: 16 }} />
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {gig.seller.completedOrders} {gig.seller.completedOrders === 1 ? 'order' : 'orders'} completed
            </div>
            {(gig.seller.onTimeDeliveryScore != null || gig.seller.totalDeliveredOrders != null) && (
              <>
                <div className="divider" style={{ width: 1, height: 16 }} />
                <div style={{ fontSize: 13, color: onTimeScore(gig.seller) !== null ? 'var(--success)' : 'var(--text-secondary)', fontWeight: 600 }}>
                  {onTimeScore(gig.seller) !== null ? gig.seller.onTimeDeliveryScore + '% On-Time Delivery' : deliveryLabel(gig.seller)}
                </div>
              </>
            )}
          </div>

          <div style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden', marginBottom: 32, height: 380 }}>
            <img src={gig.image} alt={gig.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>

          <div style={{ marginBottom: 32 }}>
            <h2 style={{ fontSize: 20, marginBottom: 16 }}>About This Gig</h2>
            <p style={{ color: 'var(--text-secondary)', lineHeight: 1.8, fontSize: 15, whiteSpace: 'pre-wrap' }}>{gig.description}</p>
          </div>

          {/* Update: milestone tools live after the gig description, so buyers read the gig first.
              The scoped brief is collapsed into an accordion to avoid stacked calculators. */}
          <section className="gig-milestone-tools" aria-labelledby="gig-milestone-tools-title" style={{ marginBottom: 32 }}>
            <h2 id="gig-milestone-tools-title" style={{ fontSize: 20, marginBottom: 4 }}>Plan Your Milestones in Pi</h2>
            <PegPayMilestoneEstimator amountPi={feeBreakdown.subtotalPi} />
            <details className="gig-brief-accordion" style={{ marginTop: 12, borderRadius: 'var(--radius-md)', background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 16px', cursor: 'pointer', fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
                Customize milestone brief
              </summary>
              <div style={{ padding: '0 12px 12px' }}>
                <ScopedBriefBuilder
                embedded
                gigId={gig.id}
                freelancerName={gig.seller?.displayName}
                gigTitle={gig.title}
                category={gig.category}
                deliveryDays={gig.packages.basic?.deliveryDays ?? gig.deliveryDays}
                amountPi={feeBreakdown.subtotalPi}
                onToast={(message) => setToast(message)}
                onSendInquiry={(briefText) => {
                  if (!user) {
                    navigate('/login', { state: { from: `/gig/${gig.id}?tier=${selectedPackage}` } })
                    return
                  }
                  setInquiryPrefill(briefText)
                  setShowInquiryDrawer(true)
                }}
                />
              </div>
            </details>
          </section>

          {/* Side-by-side Package Comparison */}
          <div style={{ marginBottom: 32 }}>
            <h2 style={{ fontSize: 20, marginBottom: 14 }}>Compare Service Packages</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
              {(['basic', 'standard', 'pro'] as const).map((tier) => {
                const p = gig.packages[tier] ?? gig.packages.premium ?? gig.packages.basic
                const active = selectedPackage === tier
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => selectTier(tier)}
                    style={{
                      textAlign: 'left',
                      padding: 16,
                      borderRadius: 'var(--radius-md)',
                      background: active ? 'rgba(13, 110, 110, 0.14)' : 'var(--bg-card)',
                      border: active ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                      cursor: 'pointer',
                      color: 'inherit',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: active ? 'var(--primary-light)' : 'var(--text-muted)' }}>
                        {tier}
                      </span>
                      <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent)' }}>{p.price} Pi</span>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{p.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{p.description}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 'auto', paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                      {p.deliveryDays}d delivery · {p.revisions >= 999 ? 'Unlimited' : p.revisions} rev
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 32 }}>
            {gig.tags.map((tag) => (
              <span key={tag} className="badge badge-primary">{tag}</span>
            ))}
          </div>

          {!isOwnGig && (() => {
            const questions = buildPreOrderQuestions({
              gigTitle: gig.title,
              packageName: pkg.name,
              deliveryDays: pkg.deliveryDays,
              revisions: pkg.revisions,
            })
            const eta = estimatedDeliveryDate(pkg.deliveryDays)
            return (
              <section aria-labelledby="ask-before-order-title" data-ask-before-order style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 20, marginBottom: 32 }}>
                <h2 id="ask-before-order-title" style={{ fontSize: 20, marginBottom: 6 }}>Not sure this covers what you need?</h2>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 12 }}>
                  Ask {gig.seller.displayName} before you pay. Tap a question to open a message you can edit. Nothing is sent until you press send.
                  {eta ? ' If you order the ' + pkg.name + ' package today, delivery is estimated by ' + formatDeliveryDate(eta) + '.' : ''}
                </p>
                <div style={{ display: 'grid', gap: 8 }}>
                  {questions.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      className="btn btn-outline"
                      data-pre-order-question={q.id}
                      style={{ width: '100%', justifyContent: 'flex-start', textAlign: 'left', minHeight: 44, padding: '10px 14px', whiteSpace: 'normal' }}
                      onClick={() => openPreOrderQuestion(q)}
                    >
                      <MessageCircle size={15} aria-hidden="true" /> {q.label}
                    </button>
                  ))}
                </div>
              </section>
            )
          })()}

          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 24, marginBottom: 32 }}>
            <h2 style={{ fontSize: 20, marginBottom: 20 }}>About the Seller</h2>
            <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
              <SellerMonogram name={gig.seller.displayName} size={64} />
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <h3 style={{ fontSize: 17 }}>{gig.seller.displayName}</h3>
                  <span className="badge badge-gold" style={{ fontSize: 12 }}>{gig.seller.level}</span>
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 12 }}>{gig.seller.bio}</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                  {[
                    { label: 'Orders Completed', value: gig.seller.completedOrders },
                    { label: 'Response Time', value: gig.seller.responseTime },
                    { label: 'Rating', value: gig.seller.sellerReviewCount > 0 ? `${gig.seller.sellerRating.toFixed(1)} ★` : 'New' },
                    { label: 'Country', value: gig.seller.country },
                  ].map((item) => (
                    <div key={item.label}>
                      <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 2 }}>{item.label}</p>
                      <p style={{ fontSize: 14, fontWeight: 600 }}>{item.value}</p>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {gig.seller.skills.map((skill) => (
                    <span key={skill} className="badge" style={{ background: 'var(--bg-hover)', fontSize: 12 }}>{skill}</span>
                  ))}
                </div>
              </div>
            </div>
            <div style={{ marginTop: 20, display: 'flex', gap: 10 }}>
              {!isOwnGig && (
                <button className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }} onClick={openContactSeller}>
                  <MessageCircle size={15} /> Contact Seller
                </button>
              )}
              <Link to={`/seller/${gig.seller.id}`} className="btn btn-ghost" style={{ flex: 1, justifyContent: 'center' }}>
                View Profile &amp; Portfolio
              </Link>
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
              <h2 style={{ fontSize: 20 }}>Reviews</h2>
              <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>({gig.reviews.length})</span>
            </div>
            {gig.reviews.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
                No on-platform reviews yet. Be the first to order and review.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                {gig.reviews.map((review) => (
                  <div key={review.id} style={{ padding: '20px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
                      <img src={review.authorAvatar} alt={review.authorName} style={{ width: 36, height: 36, borderRadius: '50%' }} />
                      <div>
                        <p style={{ fontSize: 14, fontWeight: 600 }}>{review.authorName}</p>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ display: 'flex', gap: 2 }}>
                            {Array.from({ length: review.rating }).map((_, i) => (
                              <Star key={i} size={12} fill="var(--accent)" color="var(--accent)" />
                            ))}
                          </div>
                          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{new Date(review.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7 }}>{review.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Order card */}
        <div className="gig-order-col">
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }} className="sticky-panel">
            <div style={{ display: 'flex', borderBottom: '1px solid var(--border)' }}>
              {(['basic', 'standard', 'pro'] as const).map((p) => (
                <button key={p} onClick={() => selectTier(p)} style={{ flex: 1, padding: '14px 8px', fontSize: 13, fontWeight: 600, background: selectedPackage === p ? 'var(--primary-glow)' : 'none', color: selectedPackage === p ? 'var(--primary-light)' : 'var(--text-secondary)', borderBottom: selectedPackage === p ? '2px solid var(--primary)' : '2px solid transparent', transition: 'all 0.2s', cursor: 'pointer', textTransform: 'capitalize' }}>
                  {p}
                </button>
              ))}
            </div>

            <div style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                <h3 style={{ fontSize: 17 }}>{pkg.name}</h3>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: 22, fontWeight: 700, color: 'var(--primary-light)' }}>
                    {feeBreakdown.subtotalPi} Pi
                  </span>
                  {isUsdPegged && pkg.priceUsd && (
                    <div style={{ fontSize: 12, color: 'var(--accent)', marginTop: 2 }}>
                      USD-pegged · Rate locked 15m · Powered by PegPay
                    </div>
                  )}
                </div>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 16 }}>{pkg.description}</p>

              <div style={{ display: 'flex', gap: 16, marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-secondary)' }}>
                  <Clock size={14} />
                  {pkg.deliveryDays} day{pkg.deliveryDays !== 1 ? 's' : ''} delivery
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-secondary)' }}>
                  <RefreshCw size={14} />
                  {pkg.revisions >= 999 ? 'Unlimited' : pkg.revisions} revision{pkg.revisions !== 1 ? 's' : ''}
                </div>
              </div>

              <div style={{ marginBottom: 20 }}>
                {pkg.features.filter((item) => !/^(\d+|unlimited)\s+revisions?$/i.test(item.trim())).map((item) => (
                  <div key={item} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <CheckCircle size={14} color="var(--success)" />
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{item}</span>
                  </div>
                ))}
              </div>

              {isOwnGig ? (
                <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-muted)', padding: '12px' }}>This is your gig</p>
              ) : (
                <button className="btn btn-primary desktop-inline-order-cta" style={{ width: '100%', justifyContent: 'center', padding: '14px', fontSize: 15 }} onClick={startOrder}>
                  Order Now — {feeBreakdown.totalPi} Pi (incl. 5% fee)
                </button>
              )}

              <div style={{ marginTop: 14, padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-surface)', border: '1px solid var(--border)', fontSize: 12, display: 'grid', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                  <span>Gig Subtotal</span><span>{feeBreakdown.subtotalPi} Pi</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                  <span>Platform Service Fee (5%{feeBreakdown.feeFloorApplied ? ` · min ${feeBreakdown.minFeePi} Pi floor applied` : ''})</span><span>+{feeBreakdown.feePi} Pi</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--success)' }}>
                  <span>Freelancer Receives (0% commission)</span><span>{feeBreakdown.freelancerPayoutPi} Pi</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, borderTop: '1px solid var(--border)', paddingTop: 4, marginTop: 2 }}>
                  <span>Total Due</span><span style={{ color: 'var(--accent)' }}>{feeBreakdown.totalPi} Pi</span>
                </div>
              </div>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', textAlign: 'center', lineHeight: 1.5, marginTop: 12 }}>
                You're sending <strong>{feeBreakdown.totalPi} Pi</strong> to <strong>@{gig.seller.username}</strong> via BazaarWork escrow. You'll confirm it in your Pi Wallet.
              </p>
              {gig.pricingMode === 'usd_pegged' && (
                <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 8, background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.2)', fontSize: 12, color: 'var(--success)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span>PegPay USD-Locked Settlement{piPegQuoteId ? ` · ${piPegQuoteId}` : ''}</span>
                  {!piPegQuoteId && user && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await api.piPegQuote({ subtotalUsd: Math.max(10, Math.round(feeBreakdown.subtotalPi * 0.0526)) })
                          setPiPegQuoteId(res.quote.quoteId)
                        } catch {}
                      }}
                      style={{ color: 'var(--accent)', fontWeight: 600, fontSize: 12 }}
                    >
                      Lock PegPay Quote
                    </button>
                  )}
                </div>
              )}
              {!isOwnGig && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ width: '100%', justifyContent: 'center', marginTop: 8, fontSize: 13, minHeight: 44 }}
                  disabled={retainerLoading}
                  onClick={async () => {
                    if (!user) {
                      navigate('/auth?next=' + encodeURIComponent(`/gig/${gig.id}`))
                      return
                    }
                    setRetainerLoading(true)
                    try {
                      await api.createRetainer({ gigId: gig.id, monthlySubtotalPi: feeBreakdown.subtotalPi, billingCycleDays: 30 })
                      navigate('/dashboard')
                    } finally {
                      setRetainerLoading(false)
                    }
                  }}
                >
                  {retainerLoading ? 'Starting Monthly Retainer…' : `Start Monthly Retainer (${feeBreakdown.totalPi} Pi/mo)`}
                </button>
              )}
              {!isOwnGig && (
                <button
                  type="button"
                  onClick={openContactSeller}
                  style={{ width: '100%', textAlign: 'center', marginTop: 8, fontSize: 13, color: 'var(--text-secondary)', textDecoration: 'underline', padding: '6px 0', minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  Message @{gig.seller.username} first
                </button>
              )}
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 10 }}>
                <Shield size={13} color="var(--text-muted)" />
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  <Link to="/terms#buyer-protection" style={{ color: 'var(--text-secondary)', textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>Buyer Protection</Link> · Escrow &amp; refund guarantee
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Order modal */}
      {showOrder && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 20 }} onClick={() => setShowOrder(false)}>
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 28, maxWidth: 460, width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <h2 style={{ fontSize: 20 }}>Confirm your order</h2>
              <button onClick={() => setShowOrder(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={20} /></button>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 20 }}>
              {pkg.name} · {pkg.price} Pi · {pkg.deliveryDays} day delivery
            </p>

            {error && <p style={{ color: 'var(--error)', fontSize: 13, marginBottom: 14 }}>{error}</p>}

            <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 8 }}>Requirements for the seller</label>
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 500, marginBottom: 8 }}>
                <Layers size={14} color="var(--primary-light)" /> Pi Escrow Release Structure
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {([
                  { key: 'single', label: 'Single Release', sub: '100% on completion' },
                  { key: 'two', label: '2 Milestones', sub: '50% / 50% split' },
                  { key: 'three', label: '3 Milestones', sub: '30% / 40% / 30%' },
                ] as const).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setMilestonePreset(opt.key)}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-sm)',
                      border: milestonePreset === opt.key ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                      background: milestonePreset === opt.key ? 'var(--primary-glow)' : 'var(--bg-surface)',
                      color: 'inherit',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{opt.label}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{opt.sub}</div>
                  </button>
                ))}
              </div>
            </div>
            <textarea
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              placeholder="Describe what you need, share any references or brand assets..."
              rows={4}
              style={{ width: '100%', background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)', padding: '12px 14px', fontSize: 14, outline: 'none', resize: 'vertical', lineHeight: 1.6, marginBottom: 16 }}
            />

            <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '13px', fontSize: 15, opacity: requirements.trim() ? 1 : 0.6 }} onClick={placeOrder} disabled={busy || !requirements.trim()}>
              {busy ? 'Placing order...' : 'Place Order'}
            </button>
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 14 }}>
              <Shield size={13} color="var(--text-muted)" />
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Protected by <Link to="/terms#buyer-protection" style={{ color: 'var(--primary-light)', textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>Buyer Protection</Link> ·{' '}
                <Link to="/terms" style={{ color: 'var(--text-secondary)', textDecoration: 'underline' }}>Terms</Link> &amp;{' '}
                <Link to="/privacy" style={{ color: 'var(--text-secondary)', textDecoration: 'underline' }}>Privacy</Link>
              </span>
            </div>
          </div>
        </div>
      )}
      {!isOwnGig && (
        <div className="mobile-thumb-cta">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Total incl. 5% fee</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent)' }}>{feeBreakdown.totalPi} Pi</div>
          </div>
          <button type="button" className="btn btn-primary" style={{ padding: '12px 20px', fontSize: 14, fontWeight: 700, flexShrink: 0, minHeight: 44 }} onClick={startOrder}>
            Order for {feeBreakdown.totalPi} Pi
          </button>
        </div>
      )}
      <SuccessToast message={toast} onClose={() => setToast(null)} />
      {showShareModal && <ShareGigModal gig={gig} onClose={() => setShowShareModal(false)} />}
      {showInquiryDrawer && (
        <InquiryChatDrawer
          sellerId={gig.seller.id}
          sellerName={gig.seller.displayName}
          sellerAvatar={gig.seller.avatar}
          gigId={gig.id}
          gigTitle={gig.title}
          initialMessage={inquiryPrefill}
          onClose={() => {
            setShowInquiryDrawer(false)
            setInquiryPrefill('')
          }}
        />
      )}
    </div>
  )
}
