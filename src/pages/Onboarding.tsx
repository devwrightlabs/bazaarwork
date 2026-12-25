import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, X, CheckCircle, ShieldCheck, Loader } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, ApiError } from '../lib/api'

export default function Onboarding() {
  const navigate = useNavigate()
  const { user, setUser } = useAuth()
  const [shopName, setShopName] = useState(user?.shopName ?? '')
  const [bio, setBio] = useState(user?.bio ?? '')
  const [skills, setSkills] = useState<string[]>(user?.skills ?? [])
  const [skillInput, setSkillInput] = useState('')
  const [portfolio, setPortfolio] = useState<{ title: string; url: string }[]>((user?.portfolio ?? []).map((p) => ({ title: p.title, url: p.url ?? p.linkUrl ?? '' })))
  const [pfTitle, setPfTitle] = useState('')
  const [pfUrl, setPfUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [vetting, setVetting] = useState(false)

  const status = user?.freelancerStatus ?? 'none'

  const addSkill = () => {
    const v = skillInput.trim()
    if (v && skills.length < 10 && !skills.includes(v)) {
      setSkills([...skills, v])
      setSkillInput('')
    }
  }

  const addPortfolio = () => {
    if (pfTitle.trim() && pfUrl.trim()) {
      setPortfolio([...portfolio, { title: pfTitle.trim(), url: pfUrl.trim() }])
      setPfTitle('')
      setPfUrl('')
    }
  }

  const canSubmit = shopName.trim().length >= 3 && bio.trim().length >= 30 && skills.length >= 1

  const handleApply = async () => {
    setBusy(true)
    setError('')
    try {
      const res = await api.applyFreelancer({ shopName: shopName.trim(), bio: bio.trim(), skills, portfolio })
      setUser(res.user)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not submit application')
    } finally {
      setBusy(false)
    }
  }

  const handleVet = async () => {
    setVetting(true)
    setError('')
    try {
      const res = await api.runVetting()
      setUser(res.user)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Vetting failed')
    } finally {
      setVetting(false)
    }
  }

  if (status === 'approved') {
    return (
      <div className="container" style={{ paddingTop: 64, paddingBottom: 64, maxWidth: 520, textAlign: 'center' }}>
        <div style={{
          width: 72, height: 72, borderRadius: '50%',
          background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px',
        }}>
          <CheckCircle size={36} color="var(--success)" />
        </div>
        <h1 style={{ fontSize: 26, marginBottom: 10 }}>You're a verified freelancer</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 28, lineHeight: 1.7 }}>
          Your application passed vetting. You can now create gigs and start earning Pi.
        </p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
          <Link to="/post-gig" className="btn btn-primary" style={{ padding: '12px 24px' }}>Create Your First Gig</Link>
          <Link to="/dashboard" className="btn btn-outline" style={{ padding: '12px 24px' }}>Go to Dashboard</Link>
        </div>
      </div>
    )
  }

  if (status === 'pending') {
    return (
      <div className="container" style={{ paddingTop: 64, paddingBottom: 64, maxWidth: 520, textAlign: 'center' }}>
        <div style={{
          width: 72, height: 72, borderRadius: '50%',
          background: 'var(--primary-glow)', border: '1px solid rgba(13, 110, 110,0.3)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px',
        }}>
          <ShieldCheck size={36} color="var(--primary-light)" />
        </div>
        <h1 style={{ fontSize: 26, marginBottom: 10 }}>Application received</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 28, lineHeight: 1.7 }}>
          Run the automated vetting check to verify your profile. This reviews your shop name, bio, and skills against our quality bar.
        </p>
        {error && <p style={{ color: 'var(--error)', fontSize: 13, marginBottom: 16 }}>{error}</p>}
        <button className="btn btn-primary" style={{ padding: '12px 28px' }} onClick={handleVet} disabled={vetting}>
          {vetting ? <><Loader size={16} /> Running vetting...</> : 'Run Vetting Check'}
        </button>
      </div>
    )
  }

  if (status === 'rejected') {
    return (
      <div className="container" style={{ paddingTop: 64, paddingBottom: 64, maxWidth: 520, textAlign: 'center' }}>
        <h1 style={{ fontSize: 26, marginBottom: 10 }}>Application not approved</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 28, lineHeight: 1.7 }}>
          Your profile didn't meet the vetting bar. Strengthen your bio and skills, then reapply.
        </p>
        <button className="btn btn-outline" onClick={() => navigate(0)}>Edit & Reapply</button>
      </div>
    )
  }

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 48, maxWidth: 640 }}>
      <h1 style={{ fontSize: 26, marginBottom: 8 }}>Become a Freelancer</h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: 32, fontSize: 14, lineHeight: 1.7 }}>
        Set up your seller profile. You must complete this and pass vetting before you can publish gigs.
      </p>

      {error && (
        <div style={{
          background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
          color: 'var(--error)', borderRadius: 'var(--radius-sm)', padding: '10px 14px', fontSize: 13, marginBottom: 20,
        }}>{error}</div>
      )}

      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 28 }}>
        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 8 }}>
            Shop Name <span style={{ color: 'var(--error)' }}>*</span>
          </label>
          <input
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            placeholder="e.g. Pixel Pioneer Studio"
            style={inputStyle}
          />
        </div>

        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 8 }}>
            Professional Bio <span style={{ color: 'var(--error)' }}>*</span>
          </label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Describe your experience, specialties, and what makes you a great freelancer (min 30 characters)..."
            rows={5}
            style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.7 }}
          />
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6, textAlign: 'right' }}>{bio.length} characters</p>
        </div>

        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 8 }}>
            Skills <span style={{ color: 'var(--error)' }}>*</span>
          </label>
          <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
            <input
              value={skillInput}
              onChange={(e) => setSkillInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSkill())}
              placeholder="Add a skill..."
              style={{ ...inputStyle, flex: 1 }}
            />
            <button onClick={addSkill} className="btn btn-ghost" style={{ padding: '10px 14px' }}><Plus size={16} /></button>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {skills.map((s) => (
              <span key={s} style={tagStyle}>
                {s}
                <button onClick={() => setSkills(skills.filter((x) => x !== s))} style={tagBtnStyle}>
                  <X size={12} color="var(--primary-light)" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 8 }}>
            Portfolio <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span>
          </label>
          <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <input value={pfTitle} onChange={(e) => setPfTitle(e.target.value)} placeholder="Project title" style={{ ...inputStyle, flex: 1, minWidth: 140 }} />
            <input value={pfUrl} onChange={(e) => setPfUrl(e.target.value)} placeholder="https://..." style={{ ...inputStyle, flex: 1, minWidth: 140 }} />
            <button onClick={addPortfolio} className="btn btn-ghost" style={{ padding: '10px 14px' }}><Plus size={16} /></button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {portfolio.map((p, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--bg-surface)', borderRadius: 6, fontSize: 13 }}>
                <span>{p.title} <span style={{ color: 'var(--text-muted)' }}>· {p.url}</span></span>
                <button onClick={() => setPortfolio(portfolio.filter((_, idx) => idx !== i))} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex' }}>
                  <X size={14} color="var(--text-muted)" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <button
          className="btn btn-primary"
          style={{ width: '100%', justifyContent: 'center', padding: '14px', fontSize: 15, marginTop: 28, opacity: canSubmit && !busy ? 1 : 0.5 }}
          onClick={handleApply}
          disabled={!canSubmit || busy}
        >
          {busy ? 'Submitting...' : 'Submit Application'}
        </button>
      </div>
    </div>
  )
}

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
  border: '1px solid rgba(13, 110, 110,0.3)',
  borderRadius: 999,
  fontSize: 13,
  color: 'var(--primary-light)',
}

const tagBtnStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  cursor: 'pointer',
  display: 'flex',
}
