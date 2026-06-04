import { useState } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { Shield } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { PI_MODE } from '../lib/pi'

const DEMO_ACCOUNTS = ['fatimaalrashid', 'alexrivera', 'priyasharma']

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { signIn, user } = useAuth()
  const [username, setUsername] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const from = (location.state as { from?: string } | null)?.from || '/dashboard'

  if (user) {
    navigate(from, { replace: true })
  }

  const handleSignIn = async (mockUsername?: string) => {
    setBusy(true)
    setError('')
    try {
      await signIn(PI_MODE === 'mock' ? (mockUsername ?? username).trim() : undefined)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container" style={{ paddingTop: 64, paddingBottom: 64, maxWidth: 440 }}>
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-lg)',
        padding: 36,
      }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{
            width: 64,
            height: 64,
            background: 'linear-gradient(135deg, #6C3CE1, #8B5CF6)',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
            fontSize: 32,
            fontFamily: 'Georgia, serif',
            fontStyle: 'italic',
            color: 'white',
            boxShadow: '0 0 40px rgba(108,60,225,0.4)',
          }}>π</div>
          <h1 style={{ fontSize: 24, marginBottom: 8 }}>Sign in to BazaarWork</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
            One Pi identity for hiring and selling
          </p>
        </div>

        {error && (
          <div style={{
            background: 'rgba(239,68,68,0.1)',
            border: '1px solid rgba(239,68,68,0.3)',
            color: 'var(--error)',
            borderRadius: 'var(--radius-sm)',
            padding: '10px 14px',
            fontSize: 13,
            marginBottom: 16,
          }}>
            {error}
          </div>
        )}

        {PI_MODE === 'live' ? (
          <button
            className="btn btn-primary"
            style={{ width: '100%', justifyContent: 'center', padding: '14px', fontSize: 15 }}
            onClick={() => handleSignIn()}
            disabled={busy}
          >
            <span className="pi-symbol">π</span> {busy ? 'Connecting...' : 'Sign in with Pi'}
          </button>
        ) : (
          <>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 8 }}>
              Pi Username
            </label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && username.trim() && handleSignIn()}
              placeholder="Enter any username to continue"
              style={{
                width: '100%',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-sm)',
                color: 'var(--text-primary)',
                padding: '12px 14px',
                fontSize: 14,
                outline: 'none',
                marginBottom: 16,
              }}
            />
            <button
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center', padding: '14px', fontSize: 15, opacity: username.trim() && !busy ? 1 : 0.5 }}
              onClick={() => handleSignIn()}
              disabled={busy || !username.trim()}
            >
              <span className="pi-symbol">π</span> {busy ? 'Signing in...' : 'Continue'}
            </button>

            <div style={{ marginTop: 24 }}>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, textAlign: 'center' }}>
                Or try a demo seller account
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                {DEMO_ACCOUNTS.map((acct) => (
                  <button
                    key={acct}
                    onClick={() => handleSignIn(acct)}
                    disabled={busy}
                    className="badge"
                    style={{
                      background: 'var(--bg-hover)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-secondary)',
                      fontSize: 12,
                      padding: '6px 12px',
                      cursor: 'pointer',
                    }}
                  >
                    {acct}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 24 }}>
          <Shield size={13} color="var(--text-muted)" />
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {PI_MODE === 'live' ? 'Secured by Pi Network' : 'Demo mode — no real Pi required'}
          </span>
        </div>
      </div>

      <p style={{ textAlign: 'center', marginTop: 20, fontSize: 13, color: 'var(--text-muted)' }}>
        New to selling? <Link to="/onboarding" style={{ color: 'var(--primary-light)' }}>Become a freelancer</Link>
      </p>
    </div>
  )
}
