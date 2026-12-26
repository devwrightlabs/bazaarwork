import { useState, type CSSProperties } from 'react'
import { NUDGE_TEMPLATES, evaluateGoneQuiet, type QuietCheckInput } from '../../shared/orderTrust'

const button: CSSProperties = {
  minHeight: 44,
  minWidth: 44,
  padding: '8px 12px',
  borderRadius: 8,
  border: '1px solid #D97706',
  background: 'transparent',
  color: '#92400E',
  fontSize: 13,
  cursor: 'pointer',
}

export default function GoneQuietStrip({
  input,
  onSend,
  onToast,
}: {
  input: QuietCheckInput
  onSend: (body: string) => Promise<void>
  onToast: (message: string) => void
}) {
  const result = evaluateGoneQuiet(input)
  const [preview, setPreview] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const visible = result.showStrip || preview

  if (!result.active && !preview) return null

  return (
    <section aria-labelledby="gone-quiet-title" style={{ marginTop: 16 }}>
      {!result.showStrip && result.active && (
        <button type="button" onClick={() => setPreview(true)} style={{ ...button, border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
          Preview delivery check-in
        </button>
      )}
      {visible && (
        <div style={{ marginTop: 8, padding: 14, borderRadius: 12, background: '#FFF7ED', border: '1px solid #D97706', color: '#92400E' }}>
          <h2 id="gone-quiet-title" style={{ fontSize: 16, color: '#92400E' }}>{result.showStrip ? result.headline : 'Delivery check-in preview'}</h2>
          <p style={{ fontSize: 13, marginTop: 6 }}>{result.showStrip ? result.detail : 'This order is active. Use a check-in only if you want to follow up.'}</p>
          <ol style={{ display: 'flex', gap: 8, flexWrap: 'wrap', listStyle: 'none', marginTop: 10, fontSize: 12 }}>
            <li>In progress</li>
            <li aria-hidden="true">→</li>
            <li>Delivered</li>
            <li aria-hidden="true">→</li>
            <li>Accepted</li>
          </ol>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            {NUDGE_TEMPLATES.map((template) => (
              <button key={template.id} type="button" style={button} onClick={() => setDraft(template.body)}>
                {template.label}
              </button>
            ))}
          </div>
          <label style={{ display: 'block', marginTop: 10, fontSize: 13 }}>
            Edit check-in
            <textarea
              aria-label="Edit check-in"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              style={{ display: 'block', width: '100%', marginTop: 4, minHeight: 88, borderRadius: 8, border: '1px solid #D97706', padding: 10, fontSize: 14, color: '#14181F', background: '#fff' }}
            />
          </label>
          {error && (
            <div role="alert" style={{ marginTop: 8, fontSize: 13 }}>
              <p>{error}</p>
              <button type="button" style={button} onClick={() => void send()}>Retry</button>
            </div>
          )}
          <button
            type="button"
            style={{ ...button, marginTop: 10, background: '#92400E', color: '#FFF7ED', minHeight: 48 }}
            disabled={!draft.trim()}
            onClick={() => void send()}
          >
            Send check-in
          </button>
        </div>
      )}
    </section>
  )

  async function send() {
    if (!draft.trim()) return
    setError('')
    try {
      await onSend(draft.trim())
      setDraft('')
      onToast('Check-in sent')
    } catch {
      setError("Couldn't send this check-in. Nothing changed on the order.")
    }
  }
}
