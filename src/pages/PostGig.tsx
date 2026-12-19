import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, X, ChevronRight, ChevronLeft, Check, ShieldAlert } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, ApiError } from '../lib/api'
import type { Category } from '../types'

type Tier = 'basic' | 'standard' | 'pro'
type PackageForm = {
  name: string
  description: string
  price: string
  priceUsd: string
  deliveryDays: string
  revisions: string
  features: string[]
}

const emptyPackage = (name: string): PackageForm => ({
  name,
  description: '',
  price: '',
  priceUsd: '',
  deliveryDays: '',
  revisions: '',
  features: [],
})

const STEPS = ['Overview', 'Packages', 'Description', 'Review']

export default function PostGig() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [categories, setCategories] = useState<Category[]>([])
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('')
  const [image, setImage] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [tagInput, setTagInput] = useState('')
  const [description, setDescription] = useState('')
  const [pricingMode, setPricingMode] = useState<'pi_fixed' | 'usd_pegged'>('pi_fixed')
  const [packages, setPackages] = useState<Record<Tier, PackageForm>>({
    basic: emptyPackage('Basic'),
    standard: emptyPackage('Standard'),
    pro: emptyPackage('Pro'),
  })
  const [activeTier, setActiveTier] = useState<Tier>('basic')
  const [featureInput, setFeatureInput] = useState('')

  useEffect(() => {
    api.categories().then(setCategories).catch(() => {})
  }, [])

  if (user && user.freelancerStatus !== 'approved') {
    return (
      <div className="container" style={{ paddingTop: 64, paddingBottom: 64, maxWidth: 520, textAlign: 'center' }}>
        <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'var(--primary-glow)', border: '1px solid rgba(108,60,225,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
          <ShieldAlert size={34} color="var(--primary-light)" />
        </div>
        <h1 style={{ fontSize: 24, marginBottom: 10 }}>Get verified to post gigs</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 28, lineHeight: 1.7 }}>
          You need to complete your freelancer profile and pass vetting before you can publish gigs.
        </p>
        <Link to="/onboarding" className="btn btn-primary" style={{ padding: '12px 28px' }}>Become a Freelancer</Link>
      </div>
    )
  }

  const updatePkg = (tier: Tier, patch: Partial<PackageForm>) =>
    setPackages((prev) => ({ ...prev, [tier]: { ...prev[tier], ...patch } }))

  const addTag = () => {
    const v = tagInput.trim()
    if (v && tags.length < 8 && !tags.includes(v)) {
      setTags([...tags, v])
      setTagInput('')
    }
  }

  const addFeature = () => {
    const v = featureInput.trim()
    if (v) {
      updatePkg(activeTier, { features: [...packages[activeTier].features, v] })
      setFeatureInput('')
    }
  }

  const step0Valid = title.trim().length >= 10 && category && image.trim()
  const step1Valid = (['basic', 'standard', 'pro'] as Tier[]).every(
    (t) => packages[t].name.trim() && +packages[t].price > 0 && +packages[t].deliveryDays > 0,
  )
  const step2Valid = description.trim().length >= 50

  const handleSubmit = async () => {
    setBusy(true)
    setError('')
    try {
      const buildPkg = (p: PackageForm) => ({
        name: p.name.trim(),
        description: p.description.trim(),
        price: Number(p.price),
        ...(pricingMode === 'usd_pegged' && Number(p.priceUsd) > 0 ? { priceUsd: Number(p.priceUsd) } : {}),
        deliveryDays: Number(p.deliveryDays),
        revisions: Number(p.revisions) || 0,
        features: p.features,
      })
      const res = await api.createGig({
        title: title.trim(),
        description: description.trim(),
        category,
        pricingMode,
        image: image.trim(),
        tags,
        deliveryDays: Number(packages.basic.deliveryDays),
        packages: {
          basic: buildPkg(packages.basic),
          standard: buildPkg(packages.standard),
          pro: buildPkg(packages.pro),
        },
      })
      navigate(`/gig/${res.gig.id}`)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create gig')
    } finally {
      setBusy(false)
    }
  }

  const canAdvance = step === 0 ? step0Valid : step === 1 ? step1Valid : step === 2 ? step2Valid : true

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 48, maxWidth: 720 }}>
      <h1 style={{ fontSize: 26, marginBottom: 6 }}>Create a New Gig</h1>
      <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 28 }}>Publish a service and start earning Pi</p>

      {/* Stepper */}
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 32 }}>
        {STEPS.map((label, i) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', flex: i < STEPS.length - 1 ? 1 : 'none' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 600, background: i <= step ? 'var(--primary)' : 'var(--bg-surface)', border: i <= step ? 'none' : '1px solid var(--border)', color: i <= step ? 'white' : 'var(--text-muted)' }}>
                {i < step ? <Check size={14} /> : i + 1}
              </div>
              <span style={{ fontSize: 13, color: i <= step ? 'var(--text-primary)' : 'var(--text-muted)' }} className="hide-mobile">{label}</span>
            </div>
            {i < STEPS.length - 1 && <div style={{ flex: 1, height: 1, background: i < step ? 'var(--primary)' : 'var(--border)', margin: '0 12px' }} />}
          </div>
        ))}
      </div>

      {error && (
        <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: 'var(--error)', borderRadius: 'var(--radius-sm)', padding: '10px 14px', fontSize: 13, marginBottom: 20 }}>
          {error}
        </div>
      )}

      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 28 }}>
        {step === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
              <label style={labelStyle}>Gig Title <span style={{ color: 'var(--error)' }}>*</span></label>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="I will build a full-stack Pi Network dApp..." style={inputStyle} />
              <p style={hintStyle}>Start with "I will" — minimum 10 characters</p>
            </div>
            <div>
              <label style={labelStyle}>Category <span style={{ color: 'var(--error)' }}>*</span></label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} style={{ ...inputStyle, appearance: 'none', cursor: 'pointer' }}>
                <option value="">Select a category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>{c.icon} {c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={labelStyle}>Cover Image URL <span style={{ color: 'var(--error)' }}>*</span></label>
              <input value={image} onChange={(e) => setImage(e.target.value)} placeholder="https://images.unsplash.com/..." style={inputStyle} />
              {image && <img src={image} alt="preview" style={{ width: '100%', height: 160, objectFit: 'cover', borderRadius: 'var(--radius-sm)', marginTop: 12 }} onError={(e) => { (e.currentTarget.style.display = 'none') }} />}
            </div>
            <div>
              <label style={labelStyle}>Tags</label>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <input value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())} placeholder="Add a tag..." style={{ ...inputStyle, flex: 1 }} />
                <button onClick={addTag} className="btn btn-ghost" style={{ padding: '10px 14px' }}><Plus size={16} /></button>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {tags.map((t) => (
                  <span key={t} style={tagStyle}>{t}<button onClick={() => setTags(tags.filter((x) => x !== t))} style={tagBtnStyle}><X size={12} color="var(--primary-light)" /></button></span>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>Pricing Mode:</span>
              {(['pi_fixed', 'usd_pegged'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPricingMode(m)}
                  className={pricingMode === m ? 'btn btn-primary' : 'btn btn-outline'}
                  style={{ padding: '6px 12px', fontSize: 12 }}
                >
                  {m === 'pi_fixed' ? 'Fixed Pi (π)' : 'USD-Pegged (Live Pi Lock)'}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', marginBottom: 20 }}>
              {(['basic', 'standard', 'pro'] as Tier[]).map((t) => (
                <button key={t} onClick={() => setActiveTier(t)} style={{ flex: 1, padding: '12px', fontSize: 13, fontWeight: 600, textTransform: 'capitalize', background: activeTier === t ? 'var(--primary-glow)' : 'none', color: activeTier === t ? 'var(--primary-light)' : 'var(--text-secondary)', borderBottom: activeTier === t ? '2px solid var(--primary)' : '2px solid transparent', cursor: 'pointer' }}>
                  {t}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label style={labelStyle}>Package Name <span style={{ color: 'var(--error)' }}>*</span></label>
                <input value={packages[activeTier].name} onChange={(e) => updatePkg(activeTier, { name: e.target.value })} placeholder="e.g. Starter" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Description</label>
                <textarea value={packages[activeTier].description} onChange={(e) => updatePkg(activeTier, { description: e.target.value })} placeholder="What's included in this package..." rows={2} style={{ ...inputStyle, resize: 'vertical' }} />
              </div>
              <div className="grid-price-3">
                <div>
                  <label style={labelStyle}>Price (π) <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input type="number" min="1" value={packages[activeTier].price} onChange={(e) => updatePkg(activeTier, { price: e.target.value })} placeholder="50" style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Delivery (days) <span style={{ color: 'var(--error)' }}>*</span></label>
                  <input type="number" min="1" value={packages[activeTier].deliveryDays} onChange={(e) => updatePkg(activeTier, { deliveryDays: e.target.value })} placeholder="7" style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Revisions</label>
                  <input type="number" min="0" value={packages[activeTier].revisions} onChange={(e) => updatePkg(activeTier, { revisions: e.target.value })} placeholder="2" style={inputStyle} />
                </div>
              </div>
              <div>
                <label style={labelStyle}>Features</label>
                <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                  <input value={featureInput} onChange={(e) => setFeatureInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addFeature())} placeholder="Add a feature..." style={{ ...inputStyle, flex: 1 }} />
                  <button onClick={addFeature} className="btn btn-ghost" style={{ padding: '10px 14px' }}><Plus size={16} /></button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {packages[activeTier].features.map((f, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--bg-surface)', borderRadius: 6, fontSize: 13 }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Check size={13} color="var(--success)" /> {f}</span>
                      <button onClick={() => updatePkg(activeTier, { features: packages[activeTier].features.filter((_, idx) => idx !== i) })} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex' }}><X size={14} color="var(--text-muted)" /></button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <label style={labelStyle}>Gig Description <span style={{ color: 'var(--error)' }}>*</span></label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe your service in detail. What will you deliver? What makes you the right freelancer? (min 50 characters)" rows={10} style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.7 }} />
            <p style={hintStyle}>{description.length} characters</p>
          </div>
        )}

        {step === 3 && (
          <div>
            <h3 style={{ fontSize: 17, marginBottom: 16 }}>Review your gig</h3>
            {image && <img src={image} alt={title} style={{ width: '100%', height: 180, objectFit: 'cover', borderRadius: 'var(--radius-sm)', marginBottom: 16 }} />}
            <p style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>{title}</p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
              {tags.map((t) => <span key={t} className="badge badge-primary">{t}</span>)}
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, marginBottom: 20, whiteSpace: 'pre-wrap' }}>{description}</p>
            <div className="grid-price-3">
              {(['basic', 'standard', 'pro'] as Tier[]).map((t) => (
                <div key={t} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: 14 }}>{packages[t].name}</span>
                    <span style={{ color: 'var(--primary-light)', fontWeight: 700 }}><span className="pi-symbol">π</span> {packages[t].price}</span>
                  </div>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{packages[t].deliveryDays} day delivery · {packages[t].revisions || 0} revisions</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Nav buttons */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 28, paddingTop: 20, borderTop: '1px solid var(--border)' }}>
          <button className="btn btn-ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} style={{ opacity: step === 0 ? 0.4 : 1 }}>
            <ChevronLeft size={16} /> Back
          </button>
          {step < STEPS.length - 1 ? (
            <button className="btn btn-primary" onClick={() => setStep((s) => s + 1)} disabled={!canAdvance} style={{ opacity: canAdvance ? 1 : 0.5 }}>
              Continue <ChevronRight size={16} />
            </button>
          ) : (
            <button className="btn btn-primary" onClick={handleSubmit} disabled={busy}>
              {busy ? 'Publishing...' : 'Publish Gig'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

const labelStyle: React.CSSProperties = { display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 8 }
const hintStyle: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }
const inputStyle: React.CSSProperties = {
  width: '100%',
  background: 'var(--bg-surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--text-primary)',
  padding: '12px 14px',
  fontSize: 14,
  outline: 'none',
}
const tagStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '4px 10px',
  background: 'var(--primary-glow)',
  border: '1px solid rgba(108,60,225,0.3)',
  borderRadius: 999,
  fontSize: 13,
  color: 'var(--primary-light)',
}
const tagBtnStyle: React.CSSProperties = { background: 'none', border: 'none', cursor: 'pointer', display: 'flex' }
