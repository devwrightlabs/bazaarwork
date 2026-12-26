import { useMemo, useState, type CSSProperties } from 'react'
import {
  computeExtraRequestTotals,
  formatExtraRequestProposal,
  type ExtraRequestLine,
} from '../../shared/orderTrust'

const field: CSSProperties = {
  minHeight: 44,
  width: '100%',
  borderRadius: 8,
  border: '1px solid var(--border)',
  background: 'var(--bg-surface)',
  color: 'var(--text-primary)',
  padding: '8px 12px',
  fontSize: 14,
}

const button: CSSProperties = {
  minHeight: 44,
  minWidth: 44,
  padding: '8px 12px',
  borderRadius: 8,
  border: '1px solid var(--border)',
  background: 'var(--bg-surface)',
  color: 'var(--text-primary)',
  fontSize: 13,
  cursor: 'pointer',
}

export default function ExtraRequestCard({
  originalPi,
  onSend,
  onToast,
}: {
  originalPi: number
  onSend: (proposal: string) => Promise<void>
  onToast: (message: string) => void
}) {
  const [lines, setLines] = useState<ExtraRequestLine[]>([
    { id: 'line-1', label: '', extraPi: '', extraDays: 0 },
  ])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const totals = useMemo(() => computeExtraRequestTotals(originalPi, lines), [originalPi, lines])
  const proposal = useMemo(() => formatExtraRequestProposal(originalPi, lines), [originalPi, lines])
  const empty = lines.every((line) => !line.label.trim() && !line.extraPi.trim())

  function update(id: string, patch: Partial<ExtraRequestLine>) {
    setLines((prev) => prev.map((line) => (line.id === id ? { ...line, ...patch } : line)))
  }

  async function sendProposal() {
    setSending(true)
    setError('')
    try {
      await onSend(proposal)
      onToast('Scope-change proposal sent')
    } catch {
      setError("Couldn't send this proposal. Nothing changed on the order.")
    } finally {
      setSending(false)
    }
  }

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(proposal)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = proposal
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    onToast('Scope-change summary copied')
  }

  return (
    <section aria-labelledby="extra-request-title" className="card" style={{ padding: 16, marginTop: 20 }}>
      <h2 id="extra-request-title" style={{ fontSize: 16, marginBottom: 6 }}>Propose extra work</h2>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
        Price a scope change in Pi. Original order terms stay unchanged until the buyer accepts.
      </p>
      {empty && (
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>
          Add what was added, the extra price in Pi, and any extra days.
        </p>
      )}
      <div style={{ display: 'grid', gap: 10 }}>
        {lines.map((line, index) => (
          <div key={line.id} style={{ display: 'grid', gap: 8, padding: 10, border: '1px solid var(--border)', borderRadius: 12 }}>
            <label style={{ fontSize: 13 }}>
              What was added
              <input
                aria-label={'What was added ' + (index + 1)}
                value={line.label}
                placeholder="Extra revision round"
                onChange={(e) => update(line.id, { label: e.target.value })}
                style={{ ...field, marginTop: 4 }}
              />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label style={{ fontSize: 13 }}>
                Extra price (Pi)
                <input
                  aria-label={'Extra price in Pi ' + (index + 1)}
                  inputMode="decimal"
                  value={line.extraPi}
                  placeholder="40"
                  onChange={(e) => update(line.id, { extraPi: e.target.value })}
                  style={{ ...field, marginTop: 4 }}
                />
              </label>
              <label style={{ fontSize: 13 }}>
                Extra days
                <input
                  aria-label={'Extra days ' + (index + 1)}
                  inputMode="numeric"
                  value={String(line.extraDays || '')}
                  placeholder="2"
                  onChange={(e) => update(line.id, { extraDays: Number.parseInt(e.target.value || '0', 10) || 0 })}
                  style={{ ...field, marginTop: 4 }}
                />
              </label>
            </div>
            {lines.length > 1 && (
              <button type="button" style={button} onClick={() => setLines((prev) => prev.filter((item) => item.id !== line.id))}>
                Remove line
              </button>
            )}
          </div>
        ))}
      </div>
      <button
        type="button"
        style={{ ...button, marginTop: 10 }}
        onClick={() => setLines((prev) => [...prev, { id: 'line-' + (prev.length + 1) + '-' + Date.now(), label: '', extraPi: '', extraDays: 0 }])}
      >
        Add line
      </button>

      <div style={{ display: 'grid', gap: 6, marginTop: 14, fontSize: 13 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>Original order</span><span>{totals.originalPi} Pi</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>Extra</span><span>+{totals.extraPi} Pi</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>5% buyer fee on extra</span><span>+{totals.buyerFeePi} Pi</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>Freelancer commission</span><span>0 Pi</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontWeight: 700 }}><span>New total</span><span>{totals.newTotalPi} Pi</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>Added delivery days</span><span>{totals.addedDays}</span></div>
      </div>

      {sending && (
        <div aria-hidden="true" className="skeleton-shimmer" style={{ height: 44, borderRadius: 8, marginTop: 12 }} />
      )}
      {error && (
        <div role="alert" style={{ marginTop: 10, fontSize: 13 }}>
          <p>{error}</p>
          <button type="button" style={button} onClick={() => void sendProposal()}>Try again</button>
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        <button type="button" className="btn btn-primary" style={{ minHeight: 48, minWidth: 44 }} onClick={() => void sendProposal()} disabled={sending}>
          Send Scope-Change Proposal
        </button>
        <button type="button" style={button} onClick={() => void copySummary()}>Copy Summary</button>
      </div>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 10 }}>Powered by PegPay</p>
    </section>
  )
}
