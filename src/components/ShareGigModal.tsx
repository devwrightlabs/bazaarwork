import { useEffect, useState } from 'react'
import { X, Copy, Check, Share2, Flame, Download } from 'lucide-react'
import type { Gig } from '../types'
import { canonicalGigUrl, renderGigCardPng } from '../lib/gigCardPng'
import { renderFreelancerCardPng } from '../lib/freelancerCardPng'

interface Props {
  gig: Gig
  onClose: () => void
}

export default function ShareGigModal({ gig, onClose }: Props) {
  const [copied, setCopied] = useState<'link' | 'fireside' | null>(null)
  const [cardUrl, setCardUrl] = useState<string | null>(null)
  const [cardState, setCardState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [toast, setToast] = useState<string | null>(null)
  const [freelancerUrl, setFreelancerUrl] = useState<string | null>(null)
  const [freelancerState, setFreelancerState] = useState<'loading' | 'ready' | 'error'>('loading')
  const shareUrl = canonicalGigUrl(gig.id)
  const basicPrice = gig.packages.basic?.price ?? 0
  const sellerName = gig.seller?.displayName ?? 'Pi Freelancer'

  const xText = `Hire ${sellerName} on BazaarWork: "${gig.title}" starting at ${basicPrice} Pi with milestone Pi escrow! #PiNetwork #BazaarWork`
  const xIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(xText)}&url=${encodeURIComponent(shareUrl)}`

  const firesidePost = [
    gig.title,
    `${sellerName}${gig.seller?.foundingFreelancer ? ' • Founding Freelancer' : ''}`,
    `Starting at ${basicPrice} Pi — Protected by BazaarWork Escrow`,
    shareUrl,
    '#PiNetwork #BazaarWork #PiFreelancers',
  ].join('\n')

  useEffect(() => {
    let active = true
    setCardState('loading')
    renderGigCardPng({
      id: gig.id,
      title: gig.title,
      category: gig.category,
      username: gig.seller?.username ?? 'freelancer',
      pricePi: basicPrice,
      deliveryDays: gig.packages.basic?.deliveryDays ?? gig.deliveryDays,
      founding: Boolean(gig.seller?.foundingFreelancer),
      verified: (gig.seller?.verifiedSkills?.length ?? 0) > 0,
    })
      .then((url) => {
        if (!active) return
        setCardUrl(url)
        setCardState('ready')
      })
      .catch(() => {
        if (!active) return
        setCardState('error')
      })
    return () => {
      active = false
    }
  }, [gig, basicPrice])

  useEffect(() => {
    let active = true
    setFreelancerState('loading')
    renderFreelancerCardPng({
      sellerId: gig.seller?.id ?? gig.sellerId,
      displayName: gig.seller?.displayName ?? 'Pi freelancer',
      username: gig.seller?.username ?? 'freelancer',
      gigTitle: gig.title,
      category: gig.category,
      pricePi: basicPrice,
      deliveryDays: gig.packages.basic?.deliveryDays ?? gig.deliveryDays,
      founding: Boolean(gig.seller?.foundingFreelancer),
      rating: gig.rating,
      reviewCount: gig.reviewCount,
    })
      .then((url) => {
        if (!active) return
        setFreelancerUrl(url)
        setFreelancerState('ready')
      })
      .catch(() => {
        if (!active) return
        setFreelancerState('error')
      })
    return () => {
      active = false
    }
  }, [gig, basicPrice])

  function downloadFreelancerCard() {
    if (!freelancerUrl) return
    const a = document.createElement('a')
    a.href = freelancerUrl
    a.download = 'bazaarwork-freelancer-card.png'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setToast('Freelancer card PNG downloaded')
  }

  const copyText = async (text: string, kind: 'link' | 'fireside') => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    setCopied(kind)
    setToast(kind === 'link' ? 'Gig link copied' : 'Fireside post copied')
    setTimeout(() => setCopied(null), 2600)
  }

  function downloadCard() {
    if (!cardUrl) return
    const a = document.createElement('a')
    a.href = cardUrl
    a.download = 'bazaarwork-gig-card.png'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setToast('Gig card PNG downloaded')
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(10, 12, 11, 0.78)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-gig-modal-title"
        style={{ width: '100%', maxWidth: 520, maxHeight: '92vh', overflowY: 'auto', padding: 24, border: '1px solid rgba(217, 145, 59, 0.35)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Share2 size={18} color="var(--accent)" />
            <h2 id="share-gig-modal-title" style={{ fontSize: 18, fontWeight: 700 }}>Share Gig Card</h2>
          </div>
          <button type="button" onClick={onClose} className="btn btn-outline" style={{ minWidth: 44, minHeight: 44, padding: '4px 8px' }} aria-label="Close share modal">
            <X size={16} />
          </button>
        </div>

        <div style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid var(--border)', marginBottom: 16, background: '#121412', minHeight: 140 }}>
          {cardState === 'loading' && (
            <div aria-busy="true" aria-label="Generating gig card" style={{ height: 180, background: 'linear-gradient(90deg, #1c1f1c, #2a2e2a, #1c1f1c)' }} />
          )}
          {cardState === 'error' && (
            <div role="alert" style={{ padding: 20, fontSize: 14, color: 'var(--text-secondary)' }}>
              Could not generate the gig card. You can still copy the gig link.
            </div>
          )}
          {cardState === 'ready' && cardUrl && (
            <img src={cardUrl} alt="BazaarWork gig card preview" data-testid="gig-card-preview" style={{ display: 'block', width: '100%', height: 'auto' }} />
          )}
        </div>

        <div style={{ display: 'grid', gap: 10 }}>
          <button
            type="button"
            className="btn btn-accent"
            data-testid="download-gig-card"
            disabled={cardState !== 'ready'}
            style={{ width: '100%', justifyContent: 'center', minHeight: 44, padding: '11px 16px' }}
            onClick={downloadCard}
          >
            <Download size={16} /> Download PNG Card
          </button>

          <button
            type="button"
            className="btn btn-outline"
            style={{ width: '100%', justifyContent: 'center', minHeight: 44, padding: '11px 16px' }}
            onClick={async () => {
              await copyText(firesidePost, 'fireside')
              window.open('https://fireside.pinet.com/', '_blank', 'noopener,noreferrer')
            }}
          >
            {copied === 'fireside' ? <Check size={16} /> : <Flame size={16} />}
            {copied === 'fireside' ? 'Fireside Post Copied — Opening Pi Fireside!' : 'Share to Pi Fireside'}
          </button>

          <a
            href={xIntentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
            style={{ width: '100%', justifyContent: 'center', minHeight: 44, padding: '11px 16px', textDecoration: 'none' }}
          >
            <Share2 size={16} /> Share on X (with Rich Preview Card)
          </a>

          <button
            type="button"
            className="btn btn-outline"
            style={{ width: '100%', justifyContent: 'center', minHeight: 44, padding: '10px 16px' }}
            onClick={() => copyText(shareUrl, 'link')}
          >
            {copied === 'link' ? <Check size={16} color="var(--success)" /> : <Copy size={16} />}
            {copied === 'link' ? 'Gig Link Copied!' : 'Copy Gig Link'}
          </button>
        </div>

        <section aria-labelledby="freelancer-card-title" data-freelancer-card style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
          <h3 id="freelancer-card-title" style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>Freelancer gig card</h3>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>
            Hard to stand out in a chat? Share a portrait card with your name, gig, Pi price, and a QR to your freelancer profile.
          </p>
          <div style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid var(--border)', background: '#FFFBF2', minHeight: 120, maxWidth: 260, margin: '0 auto 12px' }}>
            {freelancerState === 'loading' && <div aria-busy="true" aria-label="Generating freelancer card" style={{ height: 200 }} />}
            {freelancerState === 'error' && (
              <div role="alert" style={{ padding: 16, fontSize: 13, color: 'var(--text-secondary)' }}>
                Could not generate the freelancer card. You can still copy the gig link.
              </div>
            )}
            {freelancerState === 'ready' && freelancerUrl && (
              <img src={freelancerUrl} alt="BazaarWork freelancer gig card preview" data-testid="freelancer-card-preview" style={{ display: 'block', width: '100%', height: 'auto' }} />
            )}
          </div>
          <button
            type="button"
            className="btn btn-outline"
            data-testid="download-freelancer-card"
            disabled={freelancerState !== 'ready'}
            style={{ width: '100%', justifyContent: 'center', minHeight: 44, padding: '11px 16px' }}
            onClick={downloadFreelancerCard}
          >
            <Download size={16} /> Download Freelancer Card (PNG)
          </button>
        </section>

        {toast && (
          <p role="status" style={{ fontSize: 13, color: 'var(--success)', marginTop: 12, textAlign: 'center' }}>{toast}</p>
        )}
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 12, textAlign: 'center' }}>
          0% Freelancer Commission · Powered by PegPay
        </p>
      </div>
    </div>
  )
}
