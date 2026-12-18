import { useEffect, useState } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { Shield, Zap } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { PI_MODE } from '../lib/pi'

const DEMO_ACCOUNTS = ['demo_buyer', 'pioneer_demo', 'sandbox_user']

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { signIn, user } = useAuth()
  const [username, setUsername] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const from = (location.state as { from?: string } | null)?.from || '/dashboard'

  useEffect(() => {
    if (user) navigate(from, { replace: true })
  }, [user, navigate, from])

  // In live mode, auto-attempt Pi auth as soon as this page loads.
  // AuthContext already auto-triggers on app boot, but this handles the case
  // where the user lands on /login directly after signing out.
  useEffect(() => {
    if (PI_MODE !== 'live') return
    let cancelled = false
    setBusy(true)
    setError('')
    signIn()
      .then(() => { if (!cancelled) navigate(from, { replace: true }) })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Sign in failed. Tap the button to try again.')
      })
      .finally(() => { if (!cancelled) setBusy(false) })
    return () => { cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // run once on mount in live mode

  /**
   * Trigger the Pi authenticate popup (dev mock or real Pi Browser SDK) and sign in.
   * `mockUsername` is the typed username forwarded to the dev mock so it displays
   * and resolves the right identity. On Deny the promise rejects and we show an error.
   */
  const handleSignIn = async (mockUsername?: string) => {
    setBusy(true)
    setError('')
    try {
      // Pass the dev username so the Pi dev mock can show it in the popup.
      const nameForMock = PI_MODE === 'mock' ? (mockUsername ?? username).trim() : undefined
      await signIn(nameForMock)
      navigate(from, { replace: true })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign in failed'
      // Denial is graceful — clear busy, show message, do NOT navigate.
      setError(msg)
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
        {/* Pi logo */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{
            width: 72,
            height: 72,
            background: 'linear-gradient(135deg, #6C3CE1, #8B5CF6)',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
            fontSize: 36,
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

        {/* Error */}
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
          /* ───── Live Pi Browser flow ───── */
          <>
            {busy ? (
              /* Waiting for Pi permission dialog */
              <div style={{ textAlign: 'center', padding: '20px 0' }}>
                <div style={{
                  width: 48,
                  height: 48,
                  border: '3px solid rgba(108,60,225,0.3)',
                  borderTop: '3px solid var(--primary)',
                  borderRadius: '50%',
                  margin: '0 auto 16px',
                  animation: 'spin 0.9s linear infinite',
                }} />
                <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 4 }}>Waiting for Pi permission...</p>
                <p style={{ color: 'var(--text-muted)', fontSize: 12 }}>Approve the request in the Pi Browser dialog.</p>
              </div>
            ) : (
              /* Manual trigger button */
              <button
                className="btn btn-primary"
                style={{ width: '100%', justifyContent: 'center', padding: '16px', fontSize: 16, fontWeight: 600 }}
                onClick={() => handleSignIn()}
                disabled={busy}
              >
                <span className="pi-symbol" style={{ fontSize: 20 }}>π</span> Sign in with Pi
              </button>
            )}

            {/* What happens explainer */}
            <div style={{ marginTop: 24, padding: '14px', background: 'rgba(108,60,225,0.07)', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(108,60,225,0.15)' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
                <Zap size={14} color="var(--primary-light)" style={{ flexShrink: 0, marginTop: 2 }} />
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  The Pi Browser will ask for permission to share your username. Tap <strong style={{ color: 'var(--text-primary)' }}>Allow</strong> to continue.
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <Shield size={14} color="var(--success)" style={{ flexShrink: 0, marginTop: 2 }} />
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Only your username is shared. Your wallet details stay private.
                </p>
              </div>
            </div>
          </>
        ) : (
          /* ───── Mock / dev flow: username input + Pi Allow/Deny popup ───── */
          <>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 8 }}>
              Pi Username
            </label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !busy && handleSignIn()}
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
              style={{ width: '100%', justifyContent: 'center', padding: '14px', fontSize: 15, opacity: !busy ? 1 : 0.5 }}
              onClick={() => handleSignIn()}
              disabled={busy}
            >
              <span className="pi-symbol">π</span>{' '}
              {busy ? 'Waiting for Pi…' : 'Sign in with Pi'}
            </button>

            <div style={{ marginTop: 24 }}>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, textAlign: 'center' }}>
                Or try a demo sandbox account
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
            {PI_MODE === 'live' ? 'Secured by Pi Network' : 'Demo mode — Pi Allow/Deny popup active'}
          </span>
        </div>
      </div>

      <p style={{ textAlign: 'center', marginTop: 16, fontSize: 12, color: 'var(--text-muted)' }}>
        By signing in, you agree to our{' '}
        <Link to="/terms" style={{ color: 'var(--primary-light)', textDecoration: 'underline' }}>Terms of Service</Link>
        {' '}and{' '}
        <Link to="/privacy" style={{ color: 'var(--primary-light)', textDecoration: 'underline' }}>Privacy Policy</Link>.
      </p>

      <p style={{ textAlign: 'center', marginTop: 12, fontSize: 13, color: 'var(--text-muted)' }}>
        New to selling? <Link to="/onboarding" style={{ color: 'var(--primary-light)' }}>Become a freelancer</Link>
      </p>
    </div>
  )
}
