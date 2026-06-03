import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Upload, Plus, X, ChevronRight } from 'lucide-react'

const CATEGORIES = ['Development', 'Design', 'Writing', 'Marketing', 'Video & Audio', 'Translation', 'Business', 'Consulting']

const STEPS = ['Overview', 'Pricing', 'Description', 'Publish']

export default function PostGig() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [form, setForm] = useState({
    title: '',
    category: '',
    tags: [] as string[],
    tagInput: '',
    basicPrice: '',
    basicDays: '',
    standardPrice: '',
    standardDays: '',
    premiumPrice: '',
    premiumDays: '',
    description: '',
    requirements: '',
  })

  const update = (field: string, value: unknown) => setForm(f => ({ ...f, [field]: value }))

  const addTag = () => {
    if (form.tagInput.trim() && form.tags.length < 5) {
      update('tags', [...form.tags, form.tagInput.trim()])
      update('tagInput', '')
    }
  }

  const canProceed = () => {
    if (step === 0) return form.title.length > 10 && form.category
    if (step === 1) return form.basicPrice && form.basicDays
    if (step === 2) return form.description.length > 50
    return true
  }

  const handleSubmit = () => {
    navigate('/dashboard')
  }

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 32, maxWidth: 760 }}>
      <h1 style={{ fontSize: 26, marginBottom: 8 }}>Create a New Gig</h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: 32, fontSize: 14 }}>
        Offer your skills to the Pi Network community
      </p>

      {/* Steps */}
      <div className="scroll-row" style={{ marginBottom: 40 }}>
        <div style={{ display: 'flex', gap: 0, minWidth: 520 }}>
        {STEPS.map((s, i) => (
          <div key={s} style={{ display: 'flex', alignItems: 'center', flex: i < STEPS.length - 1 ? 1 : undefined }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 14,
                fontWeight: 600,
                background: i <= step ? 'var(--primary)' : 'var(--bg-card)',
                color: i <= step ? 'white' : 'var(--text-muted)',
                border: i === step ? '2px solid var(--primary-light)' : '2px solid var(--border)',
                flexShrink: 0,
              }}>
                {i + 1}
              </div>
              <span style={{
                fontSize: 13,
                fontWeight: i === step ? 600 : 400,
                color: i === step ? 'var(--primary-light)' : i < step ? 'var(--text-secondary)' : 'var(--text-muted)',
              }}>
                {s}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div style={{ flex: 1, height: 1, background: i < step ? 'var(--primary)' : 'var(--border)', margin: '0 12px' }} />
            )}
          </div>
        ))}
        </div>
      </div>

      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-lg)',
        padding: 32,
      }}>
        {/* Step 1: Overview */}
        {step === 0 && (
          <div>
            <h2 style={{ fontSize: 20, marginBottom: 24 }}>Gig Overview</h2>

            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 8 }}>
                Gig Title <span style={{ color: 'var(--error)' }}>*</span>
              </label>
              <input
                value={form.title}
                onChange={e => update('title', e.target.value)}
                placeholder="I will build a Pi Network dApp..."
                maxLength={80}
                style={{
                  width: '100%',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--text-primary)',
                  padding: '12px 14px',
                  fontSize: 14,
                  outline: 'none',
                }}
                onFocus={e => (e.target.style.borderColor = 'var(--primary)')}
                onBlur={e => (e.target.style.borderColor = 'var(--border)')}
              />
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6, textAlign: 'right' }}>
                {form.title.length}/80
              </p>
            </div>

            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 8 }}>
                Category <span style={{ color: 'var(--error)' }}>*</span>
              </label>
              <select
                value={form.category}
                onChange={e => update('category', e.target.value)}
                style={{
                  width: '100%',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-sm)',
                  color: form.category ? 'var(--text-primary)' : 'var(--text-muted)',
                  padding: '12px 14px',
                  fontSize: 14,
                  outline: 'none',
                  cursor: 'pointer',
                }}
              >
                <option value="">Select a category...</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 8 }}>
                Tags (up to 5)
              </label>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <input
                  value={form.tagInput}
                  onChange={e => update('tagInput', e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addTag()}
                  placeholder="Add a tag..."
                  style={{
                    flex: 1,
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-sm)',
                    color: 'var(--text-primary)',
                    padding: '10px 14px',
                    fontSize: 14,
                    outline: 'none',
                  }}
                />
                <button onClick={addTag} className="btn btn-ghost" style={{ padding: '10px 14px' }}>
                  <Plus size={16} />
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {form.tags.map(tag => (
                  <span key={tag} style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    background: 'var(--primary-glow)',
                    border: '1px solid rgba(108,60,225,0.3)',
                    borderRadius: 999,
                    fontSize: 13,
                    color: 'var(--primary-light)',
                  }}>
                    {tag}
                    <button onClick={() => update('tags', form.tags.filter(t => t !== tag))} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex' }}>
                      <X size={12} color="var(--primary-light)" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: 0 }}>
              <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 8 }}>
                Gig Image
              </label>
              <div style={{
                border: '2px dashed var(--border)',
                borderRadius: 'var(--radius-md)',
                padding: 32,
                textAlign: 'center',
                cursor: 'pointer',
                transition: 'border-color 0.2s',
              }}
              onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--primary)')}
              onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--border)')}
              >
                <Upload size={28} color="var(--text-muted)" style={{ margin: '0 auto 10px' }} />
                <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 4 }}>Drag & drop or click to upload</p>
                <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>PNG, JPG up to 10MB</p>
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Pricing */}
        {step === 1 && (
          <div>
            <h2 style={{ fontSize: 20, marginBottom: 8 }}>Set Your Pricing</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 24 }}>
              All prices are in Pi (π). Offer up to three packages.
            </p>
            <div className="grid-price-3">
              {[
                { key: 'basic', label: 'Basic', color: 'var(--text-secondary)' },
                { key: 'standard', label: 'Standard', color: 'var(--primary-light)' },
                { key: 'premium', label: 'Premium', color: 'var(--accent)' },
              ].map(pkg => (
                <div key={pkg.key} style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-md)',
                  padding: 20,
                }}>
                  <p style={{ fontSize: 14, fontWeight: 700, marginBottom: 16, color: pkg.color }}>{pkg.label}</p>
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6, display: 'block' }}>Price (π)</label>
                    <input
                      type="number"
                      value={(form as Record<string, string>)[`${pkg.key}Price`]}
                      onChange={e => update(`${pkg.key}Price`, e.target.value)}
                      placeholder="0"
                      min="1"
                      style={{
                        width: '100%',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border)',
                        borderRadius: 6,
                        color: 'var(--text-primary)',
                        padding: '10px 12px',
                        fontSize: 16,
                        fontWeight: 700,
                        outline: 'none',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6, display: 'block' }}>Delivery (days)</label>
                    <input
                      type="number"
                      value={(form as Record<string, string>)[`${pkg.key}Days`]}
                      onChange={e => update(`${pkg.key}Days`, e.target.value)}
                      placeholder="7"
                      min="1"
                      style={{
                        width: '100%',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border)',
                        borderRadius: 6,
                        color: 'var(--text-primary)',
                        padding: '10px 12px',
                        fontSize: 14,
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Step 3: Description */}
        {step === 2 && (
          <div>
            <h2 style={{ fontSize: 20, marginBottom: 24 }}>Describe Your Gig</h2>
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 8 }}>
                Gig Description <span style={{ color: 'var(--error)' }}>*</span>
              </label>
              <textarea
                value={form.description}
                onChange={e => update('description', e.target.value)}
                placeholder="Describe what you will deliver, your experience, and why clients should choose you..."
                rows={8}
                maxLength={1200}
                style={{
                  width: '100%',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--text-primary)',
                  padding: '12px 14px',
                  fontSize: 14,
                  outline: 'none',
                  resize: 'vertical',
                  lineHeight: 1.7,
                }}
                onFocus={e => (e.target.style.borderColor = 'var(--primary)')}
                onBlur={e => (e.target.style.borderColor = 'var(--border)')}
              />
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6, textAlign: 'right' }}>
                {form.description.length}/1200
              </p>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 8 }}>
                Requirements from Buyers
              </label>
              <textarea
                value={form.requirements}
                onChange={e => update('requirements', e.target.value)}
                placeholder="What do you need from the buyer to get started? (e.g. project brief, login credentials, brand assets)"
                rows={4}
                style={{
                  width: '100%',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--text-primary)',
                  padding: '12px 14px',
                  fontSize: 14,
                  outline: 'none',
                  resize: 'vertical',
                  lineHeight: 1.7,
                }}
              />
            </div>
          </div>
        )}

        {/* Step 4: Publish */}
        {step === 3 && (
          <div style={{ textAlign: 'center', padding: '20px 0' }}>
            <div style={{
              width: 72,
              height: 72,
              background: 'linear-gradient(135deg, #6C3CE1, #8B5CF6)',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 20px',
              fontSize: 36,
              fontFamily: 'Georgia, serif',
              fontStyle: 'italic',
              color: 'white',
              boxShadow: '0 0 40px rgba(108,60,225,0.4)',
            }}>π</div>
            <h2 style={{ fontSize: 24, marginBottom: 10 }}>Ready to Publish?</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: 32, maxWidth: 400, margin: '0 auto 32px', lineHeight: 1.7 }}>
              Your gig will be reviewed and go live to the Pi Network community. You'll start receiving orders once approved.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
              <button onClick={() => setStep(2)} className="btn btn-outline">
                Back to Edit
              </button>
              <button onClick={handleSubmit} className="btn btn-primary" style={{ fontSize: 15, padding: '12px 28px' }}>
                <span className="pi-symbol">π</span> Publish Gig
              </button>
            </div>
          </div>
        )}

        {/* Navigation */}
        {step < 3 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 32, paddingTop: 24, borderTop: '1px solid var(--border)' }}>
            <button
              onClick={() => setStep(s => Math.max(0, s - 1))}
              className="btn btn-ghost"
              disabled={step === 0}
              style={{ opacity: step === 0 ? 0.4 : 1 }}
            >
              Back
            </button>
            <button
              onClick={() => setStep(s => s + 1)}
              className="btn btn-primary"
              disabled={!canProceed()}
              style={{ opacity: canProceed() ? 1 : 0.5 }}
            >
              Continue <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
