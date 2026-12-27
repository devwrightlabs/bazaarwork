import { useMemo, useState, type CSSProperties } from 'react'
import {
  BRIEF_PRESETS,
  addDeliverable,
  briefFeeSummary,
  buildPresetBrief,
  defaultPresetForGig,
  formatBriefPi,
  formatScopedBrief,
  removeDeliverable,
  toggleDeliverable,
  type BriefPresetId,
  type ScopedBrief,
} from '../../shared/scopedBrief'
import { buildProposalPdf, proposalFilename } from '../lib/proposalPdf'

const btn: CSSProperties = {
  minWidth: 44,
  minHeight: 44,
  padding: '8px 12px',
  borderRadius: 8,
  border: '1px solid var(--border)',
  background: 'var(--bg-surface)',
  color: 'var(--text-primary)',
  fontSize: 13,
  cursor: 'pointer',
}

export default function ScopedBriefBuilder({
  gigTitle,
  category,
  deliveryDays,
  amountPi,
  onSendInquiry,
  onToast,
  embedded = false,
  gigId,
  freelancerName,
}: {
  gigTitle: string
  category: string
  deliveryDays: number
  amountPi: number
  onSendInquiry: (briefText: string) => void
  onToast: (message: string) => void
  /** When true, drop the outer card chrome so the builder sits inside the gig accordion. */
  embedded?: boolean
  /** Gig id used for the proposal's Accept & Pay QR link. */
  gigId?: string
  freelancerName?: string
}) {
  const initial = defaultPresetForGig(deliveryDays)
  const [brief, setBrief] = useState<ScopedBrief>(() => buildPresetBrief(category, deliveryDays, initial))
  const [custom, setCustom] = useState('')
  const [clientName, setClientName] = useState('')
  const [pdfState, setPdfState] = useState<'idle' | 'working' | 'done' | 'error'>('idle')
  const fees = useMemo(() => briefFeeSummary(amountPi), [amountPi])
  const text = useMemo(() => formatScopedBrief(brief, gigTitle, amountPi), [brief, gigTitle, amountPi])

  function applyPreset(id: BriefPresetId) {
    setBrief(buildPresetBrief(category, deliveryDays, id))
  }

  async function copyBrief() {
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
    onToast('Scoped brief copied')
  }

  function downloadBrief() {
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'bazaarwork-scoped-brief.md'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    onToast('Scoped brief downloaded')
  }

  function downloadProposalPdf() {
    setPdfState('working')
    try {
      const bytes = buildProposalPdf({
        gigId: gigId ?? '',
        gigTitle,
        freelancerName: freelancerName ?? 'Freelancer',
        clientName,
        brief,
        amountPi,
      })
      const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = proposalFilename(gigTitle)
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 2000)
      setPdfState('done')
      onToast('Proposal PDF downloaded')
    } catch {
      setPdfState('error')
    }
  }

  return (
    <section
      aria-labelledby="scoped-brief-builder-title"
      data-embedded={embedded ? 'true' : undefined}
      style={
        embedded
          ? { marginTop: 0, padding: '4px 4px 0', border: 'none', background: 'transparent' }
          : { marginTop: 16, padding: 16, borderRadius: 'var(--radius-md)', background: 'var(--bg-card)', border: '1px solid var(--border)' }
      }
    >
      <h2 id="scoped-brief-builder-title" style={{ fontSize: 16, marginBottom: 10 }}>Scoped milestone brief</h2>
      <div role="group" aria-label="Scope presets" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {BRIEF_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            aria-pressed={brief.preset === preset.id}
            onClick={() => applyPreset(preset.id)}
            style={{ ...btn, border: brief.preset === preset.id ? '1.5px solid var(--primary)' : btn.border, background: brief.preset === preset.id ? 'var(--primary-glow)' : 'var(--bg-surface)' }}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <ul style={{ listStyle: 'none', display: 'grid', gap: 8, marginBottom: 12 }}>
        {brief.deliverables.map((item) => (
          <li key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minHeight: 44, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={item.done}
                onChange={() => setBrief((prev) => toggleDeliverable(prev, item.id))}
                style={{ width: 20, height: 20 }}
              />
              <span>{item.text}</span>
              <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>M{item.milestone} · day {item.targetDay}</span>
            </label>
            <button type="button" aria-label={'Remove ' + item.text} onClick={() => setBrief((prev) => removeDeliverable(prev, item.id))} style={btn}>
              Remove
            </button>
          </li>
        ))}
      </ul>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          aria-label="Custom deliverable"
          placeholder="Add a deliverable"
          style={{ flex: 1, minHeight: 44, minWidth: 0, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', padding: '8px 12px', fontSize: 14 }}
        />
        <button
          type="button"
          style={btn}
          onClick={() => {
            setBrief((prev) => addDeliverable(prev, custom))
            setCustom('')
          }}
        >
          Add
        </button>
      </div>

      <div style={{ display: 'grid', gap: 6, fontSize: 13, marginBottom: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Subtotal</span><span>{formatBriefPi(fees.subtotalPi)}</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Buyer service fee (5%)</span><span>{formatBriefPi(fees.buyerFeePi)}</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--success)' }}><span>Freelancer commission</span><span>0 Pi</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}><span>Total</span><span>{formatBriefPi(fees.totalPi)}</span></div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button type="button" style={btn} onClick={() => void copyBrief()}>Copy Scoped Brief</button>
        <button type="button" style={btn} onClick={() => onSendInquiry(text)}>Send Brief in Inquiry</button>
        <button type="button" style={btn} onClick={downloadBrief}>Download Brief</button>
      </div>
      <div
        data-proposal-export
        style={{ marginTop: 14, padding: 12, borderRadius: 10, border: '1px dashed var(--border)', display: 'grid', gap: 8 }}
      >
        <p style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Need to send this scope to a client?</p>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
          Download a one-page proposal PDF with the milestones, the Pi fee summary, an "Accept &amp; Pay via BazaarWork" QR, and a short checklist the client can tick before accepting.
        </p>
        <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
          Client name (optional)
          <input
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            maxLength={60}
            placeholder="e.g. Asha's Bakery"
            style={{ minHeight: 44, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', padding: '8px 12px', fontSize: 14 }}
          />
        </label>
        <button
          type="button"
          data-download-proposal-pdf
          onClick={downloadProposalPdf}
          disabled={pdfState === 'working' || !gigId}
          style={{ ...btn, background: 'var(--primary)', color: '#fff', fontWeight: 700, width: '100%' }}
        >
          {pdfState === 'working' ? 'Preparing proposal PDF...' : 'Download proposal PDF'}
        </button>
        {pdfState === 'done' && (
          <p role="status" data-proposal-status="done" style={{ fontSize: 13, color: 'var(--success)', margin: 0 }}>
            Proposal PDF downloaded. Send it to your client; they scan the QR to accept and pay in Pi.
          </p>
        )}
        {pdfState === 'error' && (
          <p role="alert" data-proposal-status="error" style={{ fontSize: 13, color: 'var(--danger, #B91C1C)', margin: 0 }}>
            Could not build the proposal PDF. Try again, or use Download Brief instead.
          </p>
        )}
      </div>

      <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 10 }}>Powered by PegPay</p>
    </section>
  )
}
