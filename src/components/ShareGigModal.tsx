import { useState } from 'react'
import { X, Copy, Check, Share2, Flame, ShieldCheck, Award, Clock } from 'lucide-react'
import type { Gig } from '../types'

interface Props {
  gig: Gig
  onClose: () => void
}

export default function ShareGigModal({ gig, onClose }: Props) {
  const [copied, setCopied] = useState<'link' | 'fireside' | null>(null)
  const shareUrl = `${window.location.origin}/gig/${gig.id}`
  const basicPrice = gig.packages.basic?.price ?? 0
  const sellerName = gig.seller?.displayName ?? 'Pi Freelancer'
  const onTime = gig.seller?.onTimeDeliveryScore ?? 98

  const xText = `Hire ${sellerName} on BazaarWork: "${gig.title}" starting at ${basicPrice} Pi with milestone Pi escrow! 🚀 #PiNetwork #BazaarWork`
  const xIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(xText)}&url=${encodeURIComponent(shareUrl)}`

  const firesidePost = [
    `🔥 ${gig.title}`,
    `👤 ${sellerName}${gig.seller?.foundingFreelancer ? ' • Founding Freelancer' : ''} (${onTime}% On-Time)`,
    `Starting at ${basicPrice} Pi — Protected by BazaarWork Escrow`,
    `👉 ${shareUrl}`,
    `#PiNetwork #BazaarWork #PiFreelancers`,
  ].join('\n')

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
    setTimeout(() => setCopied(null), 2600)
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
        style={{ width: '100%', maxWidth: 500, padding: 24, border: '1px solid rgba(217, 145, 59, 0.35)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Share2 size={18} color="var(--accent)" />
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>Share Gig Card</h2>
          </div>
          <button type="button" onClick={onClose} className="btn btn-outline" style={{ padding: '4px 8px' }} aria-label="Close share modal">
            <X size={16} />
          </button>
        </div>

        {/* Visual Share Card Preview */}
        <div
          style={{
            borderRadius: 14,
            overflow: 'hidden',
            border: '1px solid var(--border)',
            background: 'linear-gradient(145deg, rgba(13, 110, 110,0.18), rgba(20,16,36,0.95))',
            marginBottom: 18,
          }}
        >
          <div style={{ position: 'relative', height: 150, overflow: 'hidden' }}>
            <img src={gig.image} alt={gig.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(to top, rgba(18,20,18,0.92), transparent 60%)',
              }}
            />
            <div style={{ position: 'absolute', top: 10, left: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {gig.seller?.foundingFreelancer && (
                <span className="badge" style={{ background: 'rgba(245,166,35,0.22)', color: 'var(--accent)', border: '1px solid rgba(245,166,35,0.45)', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, whiteSpace: 'nowrap', flexShrink: 0 }}>
                  <Award size={11} /> Founding Freelancer
                </span>
              )}
              {(gig.seller?.verifiedSkills?.length ?? 0) > 0 && (
                <span className="badge" style={{ background: 'rgba(34,197,94,0.18)', color: 'var(--success)', border: '1px solid rgba(34,197,94,0.4)', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
                  <ShieldCheck size={11} /> Verified Skills
                </span>
              )}
            </div>
            <div style={{ position: 'absolute', bottom: 10, left: 12, right: 12 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#fff', lineHeight: 1.3 }}>{gig.title}</div>
            </div>
          </div>
          <div style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {gig.seller?.avatar && (
                <img src={gig.seller.avatar} alt={sellerName} style={{ width: 30, height: 30, borderRadius: '50%' }} />
              )}
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{sellerName}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={11} color="var(--success)" /> {onTime}% On-Time • ★ {gig.rating > 0 ? gig.rating.toFixed(1) : 'New'}
                </div>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', textTransform: 'uppercase' }}>From</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent)' }}>{basicPrice} Pi</div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'grid', gap: 10 }}>
          <button
            type="button"
            className="btn btn-accent"
            style={{ width: '100%', justifyContent: 'center', padding: '11px 16px' }}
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
            style={{ width: '100%', justifyContent: 'center', padding: '11px 16px', textDecoration: 'none' }}
          >
            <Share2 size={16} /> Share on X (with Rich Preview Card)
          </a>

          <button
            type="button"
            className="btn btn-outline"
            style={{ width: '100%', justifyContent: 'center', padding: '10px 16px' }}
            onClick={() => copyText(shareUrl, 'link')}
          >
            {copied === 'link' ? <Check size={16} color="var(--success)" /> : <Copy size={16} />}
            {copied === 'link' ? 'Gig Link Copied!' : 'Copy Gig Link'}
          </button>
        </div>

        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 12, textAlign: 'center' }}>
          Links include dynamic Open Graph &amp; Twitter Card metadata for clean previews on X and Pi Fireside.
        </p>
      </div>
    </div>
  )
}
