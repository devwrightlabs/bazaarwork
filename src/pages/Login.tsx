import { useEffect, useState } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import MobileThumbCta from '../components/MobileThumbCta'
import { isPiBrowserEnvironment } from '../lib/pi'

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { signIn, user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const inPiEnv = isPiBrowserEnvironment()

  const from = (location.state as { from?: string } | null)?.from || '/dashboard'

  useEffect(() => {
    if (user) navigate(from, { replace: true })
  }, [user, navigate, from])

  const handleSignIn = async () => {
    setBusy(true)
    setError('')
    // Immediate visible feedback the instant the button is tapped (never a silent/dead button).
    setStatus(
      inPiEnv
        ? 'Connecting to Pi Browser…'
        : "Connecting to Pi Browser... If you're in a regular browser, open BazaarWork in the Pi Browser to continue.",
    )
    try {
      await signIn()
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pi sign-in failed. Please try again.')
    } finally {
      setBusy(false)
      setStatus('')
    }
  }

  return (
    <div className="container" style={{ paddingTop: 64, paddingBottom: 64, maxWidth: 440 }}>
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-lg)',
        padding: 32,
      }}>
        <h1 style={{ fontSize: 24, marginBottom: 8, textAlign: 'center' }}>Sign in with Pi</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, textAlign: 'center', marginBottom: 24 }}>
          BazaarWork uses Pi Network authentication only.
        </p>

        {!inPiEnv && (
          <div style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            padding: '12px 14px',
            fontSize: 13,
            color: 'var(--text-secondary)',
            lineHeight: 1.6,
            marginBottom: 16,
          }}>
            BazaarWork signs in with Pi Network. Open this app inside the <strong>Pi Browser</strong> or <strong>PiNet</strong> to authenticate with your Pi account.
          </div>
        )}

        {error && (
          <div role="alert" style={{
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

        {/* One button: inline on desktop, fixed in the thumb zone on mobile. */}
        <MobileThumbCta className="login-thumb-cta">
        <button
          className="btn btn-primary"
          style={{ width: '100%', justifyContent: 'center', padding: '14px', fontSize: 15, fontWeight: 600 }}
          onClick={handleSignIn}
          disabled={busy}
        >
                    {busy ? 'Connecting to Pi Browser…' : 'Sign in with Pi'}
        </button>
        </MobileThumbCta>

        {busy && status && (
          <div
            role="status"
            aria-live="polite"
            data-testid="pi-signin-status"
            style={{
              marginTop: 12,
              background: 'var(--bg-surface)',
              border: '1px solid rgba(13, 110, 110, 0.35)',
              borderRadius: 'var(--radius-sm)',
              padding: '10px 14px',
              fontSize: 13,
              color: 'var(--text-secondary)',
              lineHeight: 1.6,
            }}
          >
            {status}
          </div>
        )}

        <p style={{ textAlign: 'center', marginTop: 20, fontSize: 12, color: 'var(--text-muted)' }}>
          By signing in, you agree to our{' '}
          <Link to="/terms" style={{ color: 'var(--primary-light)', textDecoration: 'underline' }}>Terms of Service</Link>
          {' '}and{' '}
          <Link to="/privacy" style={{ color: 'var(--primary-light)', textDecoration: 'underline' }}>Privacy Policy</Link>.
        </p>
      </div>
    </div>
  )
}
