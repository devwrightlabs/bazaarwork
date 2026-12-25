import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  Shield,
  Lock,
  KeyRound,
  RefreshCw,
  LogOut,
  History,
  Sliders,
  Coins,
  Scale,
  ArrowRight,
  CheckCircle2,
  XCircle,
} from 'lucide-react'
import { api, ApiError } from '../lib/api'
import { useFeatures } from '../context/FeaturesContext'
import { EmptyState, ErrorState, SuccessToast } from '../components/ScreenStates'
import type { FeatureFlagAuditRow, FeatureFlagRow } from '../../shared/featureFlags'

const SESSION_KEY = 'bw_feature_admin_token'

function readSessionToken(): string {
  try {
    return window.sessionStorage.getItem(SESSION_KEY) ?? ''
  } catch {
    return ''
  }
}

function writeSessionToken(token: string) {
  try {
    if (token) window.sessionStorage.setItem(SESSION_KEY, token)
    else window.sessionStorage.removeItem(SESSION_KEY)
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function formatAuditTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

function FlagsSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }} aria-busy="true" aria-label="Loading feature flags">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            padding: 16,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="skeleton" style={{ height: 16, width: '48%', marginBottom: 8 }} />
            <div className="skeleton" style={{ height: 12, width: '82%' }} />
          </div>
          <div className="skeleton" style={{ width: 52, height: 44, borderRadius: 12, flexShrink: 0 }} />
        </div>
      ))}
    </div>
  )
}

export default function AdminFeatures() {
  const { refresh: refreshPublicFlags } = useFeatures()
  const [token, setToken] = useState<string>(() => readSessionToken())
  const [tokenInput, setTokenInput] = useState('')
  const [unlocked, setUnlocked] = useState<boolean>(() => Boolean(readSessionToken()))

  const [flags, setFlags] = useState<FeatureFlagRow[]>([])
  const [audit, setAudit] = useState<FeatureFlagAuditRow[]>([])
  const [tier1Paused, setTier1Paused] = useState<boolean>(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<{ title: string; description: string } | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const loadAdminFlags = useCallback(async (activeToken: string) => {
    if (!activeToken.trim()) {
      setUnlocked(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const data = await api.adminFeatures(activeToken.trim())
      setFlags(data.flags ?? [])
      setAudit(data.audit ?? [])
      setTier1Paused(data.tier1_paused ?? true)
      setUnlocked(true)
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        setError({
          title: 'Admin controls not configured',
          description: 'FEATURE_ADMIN_TOKEN is not set on this server. Existing feature states remain safely fail-closed.',
        })
      } else if (err instanceof ApiError && err.status === 401) {
        writeSessionToken('')
        setToken('')
        setUnlocked(false)
        setError({
          title: 'Invalid admin token',
          description: 'The token was rejected by the server. No flags were changed; enter a valid token to continue.',
        })
      } else {
        setError({
          title: 'Could not load feature flags',
          description: 'Check your connection and retry. All feature flags remain safely in their saved state.',
        })
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (token) {
      void loadAdminFlags(token)
    }
  }, [token, loadAdminFlags])

  const handleUnlock = (e: FormEvent) => {
    e.preventDefault()
    const clean = tokenInput.trim()
    if (!clean) return
    writeSessionToken(clean)
    setToken(clean)
    setTokenInput('')
  }

  const handleLock = () => {
    writeSessionToken('')
    setToken('')
    setTokenInput('')
    setUnlocked(false)
    setFlags([])
    setAudit([])
    setError(null)
    setToast('Admin session locked')
  }

  const handleToggle = async (flag: FeatureFlagRow) => {
    if (!token || busyKey) return
    const nextEnabled = !flag.enabled
    setBusyKey(flag.key)
    setError(null)
    try {
      const res = await api.toggleAdminFeature(token, flag.key, nextEnabled)
      setFlags((prev) => prev.map((f) => (f.key === flag.key ? res.flag : f)))
      setAudit((prev) => [res.audit, ...prev].slice(0, 25))
      setToast(`${nextEnabled ? 'Enabled' : 'Disabled'} ${flag.key}`)
      void refreshPublicFlags()
    } catch (err) {
      if (err instanceof ApiError && err.status === 403 && flag.complianceTier === 1) {
        setError({
          title: 'Tier 1 monetization paused',
          description: `${flag.key} cannot be enabled while Tier 1 monetization is paused. No change was saved.`,
        })
      } else if (err instanceof ApiError && err.status === 403) {
        setError({
          title: 'Compliance lock active',
          description: `${flag.key} is a Tier 2 regulated flag and requires legal_signoff_ref plus server unlock. No change was saved.`,
        })
      } else if (err instanceof ApiError && err.status === 401) {
        writeSessionToken('')
        setToken('')
        setUnlocked(false)
        setError({
          title: 'Session expired or unauthorized',
          description: 'Enter a valid admin token to toggle flags. Your previous flag states are unchanged.',
        })
      } else {
        setError({
          title: `Could not update ${flag.key}`,
          description: 'The server did not confirm the change. All saved flag states remain safe — retry when ready.',
        })
      }
    } finally {
      setBusyKey(null)
    }
  }

  const tier0 = flags.filter((f) => f.complianceTier === 0)
  const tier1 = flags.filter((f) => f.complianceTier === 1)
  const tier2 = flags.filter((f) => f.complianceTier === 2)

  const renderFlagCard = (flag: FeatureFlagRow) => {
    const isTier2Locked = (flag.complianceTier === 2 || flag.requiresLegalSignoff) && !flag.legalSignoffRef
    const isBusy = busyKey === flag.key
    // Tier 1 stays paused unless the server reports tier1_paused === false.
    // If a Tier 1 flag is already ON, keep the switch usable so the kill switch can turn it OFF.
    const isTier1Paused = flag.complianceTier === 1 && (tier1Paused ?? true) && !flag.enabled
    const disabled = isTier2Locked || isTier1Paused || isBusy

    return (
      <div
        key={flag.key}
        data-flag-key={flag.key}
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-light)',
          borderRadius: 'var(--radius-md)',
          padding: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
            <code style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', wordBreak: 'break-word' }}>
              {flag.key}
            </code>
            <span
              className="badge"
              style={{
                fontSize: 11,
                padding: '2px 8px',
                background: flag.enabled ? 'rgba(16, 185, 129, 0.16)' : 'rgba(255, 255, 255, 0.06)',
                color: flag.enabled ? 'var(--success)' : 'var(--text-secondary)',
                border: flag.enabled ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid var(--border)',
              }}
            >
              {flag.enabled ? 'ON' : 'OFF'}
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              {flag.stage}
            </span>
            {isTier2Locked && (
              <span
                className="badge"
                style={{
                  fontSize: 11,
                  padding: '2px 8px',
                  background: 'rgba(217, 145, 59, 0.16)',
                  color: 'var(--accent-light)',
                  border: '1px solid rgba(217, 145, 59, 0.38)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Lock size={11} /> Legal-Locked
              </span>
            )}
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            {flag.description || 'No description provided.'}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={flag.enabled}
          aria-label={`Toggle ${flag.key} (${flag.enabled ? 'currently on' : 'currently off'})`}
          disabled={disabled}
          onClick={() => void handleToggle(flag)}
          className="feature-toggle-btn"
          style={{
            minWidth: 56,
            minHeight: 44,
            padding: '0 6px',
            borderRadius: 12,
            border: flag.enabled ? '1px solid var(--primary-light)' : '1px solid var(--border-light)',
            background: flag.enabled ? 'var(--primary)' : 'var(--bg-surface)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: flag.enabled ? 'flex-end' : 'flex-start',
            opacity: disabled ? 0.45 : 1,
            cursor: disabled ? 'not-allowed' : 'pointer',
            flexShrink: 0,
            transition: 'background 0.18s ease, border-color 0.18s ease',
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 24,
              height: 24,
              borderRadius: '50%',
              background: flag.enabled ? '#FFFFFF' : 'var(--text-muted)',
              display: 'block',
            }}
          />
        </button>
      </div>
    )
  }

  return (
    <div className="container" style={{ maxWidth: 680, paddingTop: 24, paddingBottom: 64 }}>
      <Link
        to="/"
        className="btn btn-ghost"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, padding: '8px 14px', marginBottom: 16, fontSize: 14 }}
      >
        <ArrowLeft size={16} /> Back to Home
      </Link>

      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 24, flexWrap: 'wrap' }}>
        <div>
          <div className="badge badge-gold" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
            <Shield size={13} /> Fail-Closed Owner Controls
          </div>
          <h1 style={{ fontSize: 26, marginBottom: 6 }}>Feature Flags</h1>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            All flags default OFF. Tier 1 monetization stays paused until explicitly unpaused; Tier 2 regulated flags stay server-locked.
          </p>
        </div>

        {unlocked && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-outline"
              style={{ minHeight: 44, minWidth: 44, padding: '8px 12px', fontSize: 13 }}
              onClick={() => void loadAdminFlags(token)}
              disabled={loading}
              aria-label="Refresh feature flags"
            >
              <RefreshCw size={15} /> Refresh
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ minHeight: 44, minWidth: 44, padding: '8px 12px', fontSize: 13 }}
              onClick={handleLock}
              aria-label="Lock admin panel"
            >
              <LogOut size={15} /> Lock
            </button>
          </div>
        )}
      </div>

      {error && (
        <div style={{ marginBottom: 20 }}>
          <ErrorState
            title={error.title}
            description={error.description}
            onRetry={token ? () => void loadAdminFlags(token) : undefined}
          />
        </div>
      )}

      {!unlocked ? (
        <form
          onSubmit={handleUnlock}
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-light)',
            borderRadius: 'var(--radius-lg)',
            padding: 24,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <div style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: 'var(--primary-glow)',
              border: '1px solid rgba(45, 212, 191, 0.25)',
              display: 'grid',
              placeItems: 'center',
              color: 'var(--primary-light)',
              flexShrink: 0,
            }}>
              <KeyRound size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: 18 }}>Admin Token Required</h2>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Stored in session memory only — never written to localStorage or URLs.
              </p>
            </div>
          </div>

          <label
            htmlFor="feature-admin-token"
            style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, letterSpacing: '0.04em' }}
          >
            FEATURE ADMIN TOKEN
          </label>
          <input
            id="feature-admin-token"
            type="password"
            autoComplete="off"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="Enter admin token (16+ chars)"
            className="input"
            style={{ width: '100%', minHeight: 48, marginBottom: 16 }}
          />
          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', minHeight: 48, justifyContent: 'center', fontSize: 15, fontWeight: 600 }}
            disabled={!tokenInput.trim() || loading}
          >
            {loading ? 'Verifying token…' : 'Unlock Feature Controls'}
          </button>
        </form>
      ) : loading ? (
        <FlagsSkeleton />
      ) : flags.length === 0 ? (
        <EmptyState
          title="No feature flags seeded"
          description="This environment has no feature flag rows yet. Refresh after running the Wave 1 schema migration."
          action={
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 44 }}
              onClick={() => void loadAdminFlags(token)}
            >
              Reload Flags
            </button>
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Tier 0 */}
          <section aria-labelledby="tier0-heading">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Sliders size={16} color="var(--primary-light)" />
              <h2 id="tier0-heading" style={{ fontSize: 16 }}>Tier 0 — Utility &amp; Craft</h2>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {tier0.length > 0 ? tier0.map(renderFlagCard) : (
                <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No Tier 0 flags configured.</p>
              )}
            </div>
          </section>

          {/* Tier 1 */}
          <section aria-labelledby="tier1-heading">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Coins size={16} color="var(--accent-light)" />
              <h2 id="tier1-heading" style={{ fontSize: 16 }}>Tier 1 — Monetization (Paused)</h2>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {tier1.length > 0 ? tier1.map(renderFlagCard) : (
                <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No Tier 1 flags configured.</p>
              )}
            </div>
          </section>

          {/* Tier 2 */}
          <section aria-labelledby="tier2-heading">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Scale size={16} color="var(--text-secondary)" />
              <h2 id="tier2-heading" style={{ fontSize: 16 }}>Tier 2 — Regulated / Legal-Locked</h2>
            </div>
            {tier2.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {tier2.map(renderFlagCard)}
              </div>
            ) : (
              <div style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                padding: 16,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 13,
                color: 'var(--text-secondary)',
              }}>
                <Lock size={16} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                <span>Zero Tier 2 regulated flags are seeded in Wave 1. Any future Tier 2 flag requires legal sign-off and server unlock.</span>
              </div>
            )}
          </section>

          {/* Audit Trail (last 10 flips) */}
          <section aria-labelledby="audit-heading">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <History size={16} color="var(--primary-light)" />
              <h2 id="audit-heading" style={{ fontSize: 16 }}>Recent Audit Trail</h2>
            </div>
            {audit.length === 0 ? (
              <div style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                padding: 16,
                fontSize: 13,
                color: 'var(--text-muted)',
              }}>
                No flag flips recorded yet. Every toggle writes an append-only audit entry.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {audit.slice(0, 10).map((entry) => (
                  <div
                    key={entry.id}
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '12px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      flexWrap: 'wrap',
                      fontSize: 13,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      {entry.newEnabled ? (
                        <CheckCircle2 size={15} color="var(--success)" style={{ flexShrink: 0 }} />
                      ) : (
                        <XCircle size={15} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                      )}
                      <code style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{entry.flagKey}</code>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text-secondary)', fontSize: 12 }}>
                        {entry.previousEnabled ? 'ON' : 'OFF'} <ArrowRight size={12} /> {entry.newEnabled ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {entry.actor} · {formatAuditTime(entry.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <SuccessToast message={toast} onClose={() => setToast(null)} />
    </div>
  )
}
