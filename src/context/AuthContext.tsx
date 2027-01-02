import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import type { PiMode, SessionUser } from '../types'
import { api, ApiError, clearTabSessionToken, getStoredSessionToken } from '../lib/api'
import { authenticateWithPi, isPiBrowserEnvironment, logPiDetection } from '../lib/pi'
import { clearLegacySavedSearches, SAVED_SEARCHES_KEY } from '../lib/savedSearches'
import { invalidateAuthSession, publishAuthChange, subscribeAuthChanges, type AuthTransport } from '../lib/authSync'

interface AuthContextValue {
  user: SessionUser | null
  loading: boolean
  piMode: PiMode
  signIn: () => Promise<SessionUser>
  signOut: () => Promise<void>
  refresh: () => Promise<SessionUser | null>
  setUser: (user: SessionUser) => void
  authSyncPending: boolean
}

// Per-tab: sessionStorage survives a reload but is not shared with other tabs.
const SIGNED_OUT_KEY = 'bw_signed_out'

function setSignedOutFlag(signedOut: boolean): void {
  try {
    if (signedOut) sessionStorage.setItem(SIGNED_OUT_KEY, '1')
    else sessionStorage.removeItem(SIGNED_OUT_KEY)
  } catch {
    // Ignore unavailable storage in restricted WebViews.
  }
}

function hasSignedOutFlag(): boolean {
  try {
    return sessionStorage.getItem(SIGNED_OUT_KEY) === '1'
  } catch {
    return false
  }
}

const AuthContext = createContext<AuthContextValue | null>(null)

// Up to two seconds of waiting for credentials announced by another tab.
const SIGNIN_RETRY_DELAYS_MS = [100, 200, 400, 600, 700] as const
// Module state keeps this breadcrumb to once per page load, including remounts.
let signInRetryExhaustedLogged = false

export function AuthProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    clearLegacySavedSearches()
    try {
      if (sessionStorage.getItem(SAVED_SEARCHES_KEY) !== null) sessionStorage.removeItem(SAVED_SEARCHES_KEY)
    } catch {
      // Ignore unavailable storage in restricted WebViews.
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === SAVED_SEARCHES_KEY && e.newValue !== null) {
        try { clearLegacySavedSearches(e.storageArea) } catch { /* ignore unavailable storage */ }
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  const [user, setUserState] = useState<SessionUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [piMode, setPiMode] = useState<PiMode>('live')
  const userRef = useRef<SessionUser | null>(null)
  const authVersion = useRef(0)
  const refreshSequence = useRef(0)
  const [authSyncPending, setAuthSyncPending] = useState(false)
  const remoteSignInPending = useRef(false)
  const cancelRetryWait = useRef<(() => void) | null>(null)
  const remoteAuthTransport = useRef<AuthTransport | null>(null)
  const confirmedToken = useRef<string | null>(null)
  const confirmedSessionVersion = useRef<string | null>(null)
  const previousSession = useRef<{ user: SessionUser; token: string | null; sessionVersion: string | null } | null>(null)

  const setUser = useCallback((next: SessionUser | null) => {
    if ((userRef.current?.id ?? null) !== (next?.id ?? null) || (userRef.current?.piUid ?? null) !== (next?.piUid ?? null)) {
      invalidateAuthSession()
    }
    userRef.current = next
    setUserState(next)
  }, [])

  const refresh = useCallback(async () => {
    const version = authVersion.current
    const sequence = ++refreshSequence.current
    const isCurrent = () => version === authVersion.current && sequence === refreshSequence.current
    cancelRetryWait.current?.()
    try {
      let res: Awaited<ReturnType<typeof api.me>>
      let attempt = 0
      for (;;) {
        const tokenBefore = getStoredSessionToken()
        let result: Awaited<ReturnType<typeof api.me>> | undefined
        let failure: unknown
        try {
          // api.me() reads the current token and also sends the HttpOnly session cookie.
          result = await api.me()
        } catch (error) {
          if (!(remoteSignInPending.current && error instanceof ApiError && error.status === 401)) throw error
          failure = error
        }
        if (!isCurrent()) return userRef.current

        const tokenNow = getStoredSessionToken()
        const tokenChanged = tokenNow !== null && tokenNow !== tokenBefore
        // A 401 from the API clears its own rejected token; other changes make
        // the response stale, including removal of the credential it used.
        const upgradedLegacy = !!result?.sessionToken && tokenNow === result.sessionToken
        const staleCredential = result !== undefined ? (tokenNow !== tokenBefore && !upgradedLegacy) : tokenChanged
        const previous = previousSession.current
        // During a direct account switch the previous token or cookie may still
        // be visible. Don't restore that account until a different token or user
        // is confirmed. Tokens are stable for a given user, so the same user can
        // be restored only by the final check after the full retry window.
        const sameUser = remoteSignInPending.current && previous !== null && !!result?.user &&
          (previous.user.id === result.user.id || previous.user.piUid === result.user.piUid)
        const resultVersion = result?.sessionVersion ?? null
        // A new per-session version means this is a real re-sign-in, even for the same user.
        const newSession = !!resultVersion && !!previous?.sessionVersion && resultVersion !== previous.sessionVersion
        const previousUserUnconfirmed = !!sameUser && !newSession && (
          (resultVersion && previous?.sessionVersion)
            ? resultVersion === previous.sessionVersion
            : (tokenBefore === null || tokenBefore === previous?.token)
        )
        // Both Express and the Worker return 200 with user: null when no session is found.
        const retryable = staleCredential || (remoteSignInPending.current && (!result || !result.user || previousUserUnconfirmed))
        if (!retryable || attempt >= SIGNIN_RETRY_DELAYS_MS.length) {
          const signedOut = !result || !result.user || staleCredential
          if (remoteSignInPending.current && retryable && signedOut && !signInRetryExhaustedLogged) {
            signInRetryExhaustedLogged = true
            console.warn('[authsync] signin-retry-exhausted', {
              ...(remoteAuthTransport.current ? { transport: remoteAuthTransport.current } : {}),
              attempts: attempt + 1,
            })
          }
          if (!result) throw failure
          if (staleCredential) throw new Error('Session credentials changed during authentication check')
          // A same-user response whose session version did not change is the previous session.
          if (previousUserUnconfirmed && result.user) {
            remoteSignInPending.current = false
            previousSession.current = null
            confirmedToken.current = null
            confirmedSessionVersion.current = null
            setAuthSyncPending(false)
            setUser(null)
            return null
          }
          res = result
          confirmedToken.current = res.user ? getStoredSessionToken() : null
          confirmedSessionVersion.current = res.user ? (res.sessionVersion ?? null) : null
          break
        }

        const delay = SIGNIN_RETRY_DELAYS_MS[attempt++]
        if (!tokenChanged) {
          await new Promise<void>((resolve) => {
            const finish = () => {
              clearTimeout(timer)
              window.removeEventListener('storage', onStorage)
              if (cancelRetryWait.current === finish) cancelRetryWait.current = null
              resolve()
            }
            const onStorage = (event: StorageEvent) => {
              try {
                if (event.storageArea && event.storageArea !== window.localStorage) return
              } catch {
                return
              }
              if (event.key === 'bw_session_token' && event.newValue !== null) finish()
            }
            const timer = setTimeout(finish, delay)
            cancelRetryWait.current = finish
            window.addEventListener('storage', onStorage)
          })
          if (!isCurrent()) return userRef.current
        }
      }
      if (remoteSignInPending.current && (
        userRef.current?.id !== res.user?.id || userRef.current?.piUid !== res.user?.piUid
      )) {
        clearTabSessionToken()
      }
      remoteSignInPending.current = false
      previousSession.current = null
      setAuthSyncPending(false)
      setUser(res.user)
      setPiMode(res.piMode)
      return res.user
    } catch {
      if (!isCurrent()) return userRef.current
      remoteSignInPending.current = false
      previousSession.current = null
      confirmedToken.current = null
      confirmedSessionVersion.current = null
      setAuthSyncPending(false)
      setUser(null)
      return null
    }
  }, [setUser])

  useEffect(() => {
    const unsubscribe = subscribeAuthChanges((change, transport) => {
      authVersion.current++
      cancelRetryWait.current?.()
      if (change.type === 'signout') {
        setSignedOutFlag(true)
        remoteSignInPending.current = false
        previousSession.current = null
        confirmedToken.current = null
        confirmedSessionVersion.current = null
        setAuthSyncPending(false)
        clearTabSessionToken()
        invalidateAuthSession()
        flushSync(() => setUser(null))
        return
      }

      // The notification contains no identity. Hide private saved searches and
      // stop their queries until /auth/me tells this tab which account is active.
      if (!remoteSignInPending.current) {
        previousSession.current = userRef.current
          ? { user: userRef.current, token: confirmedToken.current, sessionVersion: confirmedSessionVersion.current }
          : null
      }
      remoteSignInPending.current = true
      remoteAuthTransport.current = transport
      // Don't fall back to this tab's previous session while the shared
      // credential from the other tab is not yet visible.
      clearTabSessionToken()
      invalidateAuthSession()
      flushSync(() => setAuthSyncPending(true))
      void refresh()
    })
    return () => {
      unsubscribe()
      if (cancelRetryWait.current) {
        authVersion.current++
        cancelRetryWait.current()
      }
    }
  }, [refresh, setUser])

  const signIn = useCallback(async () => {
    const { accessToken } = await authenticateWithPi()
    // loginPi completes the server login (including its session cookie) and
    // persists any returned token before this tab notifies the other tabs.
    const res = await api.loginPi(accessToken)
    setSignedOutFlag(false)
    authVersion.current++
    cancelRetryWait.current?.()
    remoteSignInPending.current = false
    previousSession.current = null
    confirmedToken.current = getStoredSessionToken()
    confirmedSessionVersion.current = res.sessionVersion ?? null
    setAuthSyncPending(false)
    setUser(res.user)
    setPiMode(res.piMode)
    publishAuthChange({ type: 'signin' })
    return res.user
  }, [setUser])

  useEffect(() => {
    // Log on every page load, including signed-in and deliberately signed-out loads.
    logPiDetection()
    let cancelled = false
    ;(async () => {
      const version = authVersion.current
      const existing = await refresh()
      // Auto-authenticate on load when running inside Pi Browser / PiNet if not already signed in.
      // Never blocks normal browser viewing if opened outside Pi Browser.
      if (!cancelled && !existing && version === authVersion.current && !hasSignedOutFlag() && isPiBrowserEnvironment()) {
        try {
          await signIn()
        } catch {
          /* user can tap Sign in with Pi manually */
        }
      }
      if (!cancelled) setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [refresh, signIn])

  const signOut = useCallback(async () => {
    setSignedOutFlag(true)
    clearLegacySavedSearches()
    authVersion.current++
    cancelRetryWait.current?.()
    remoteSignInPending.current = false
    previousSession.current = null
    confirmedToken.current = null
    confirmedSessionVersion.current = null
    setAuthSyncPending(false)
    const version = authVersion.current
    invalidateAuthSession()
    setUser(null)
    publishAuthChange({ type: 'signout' })
    try {
      await api.logout()
    } finally {
      // Don't overwrite a newer session established while the logout request was pending.
      if (version === authVersion.current) setUser(null)
    }
  }, [setUser])

  // Hide saved searches whenever the displayed user no longer matches the
  // credential currently stored in this browser.
  const savedSearchesPending = authSyncPending ||
    (user !== null && confirmedToken.current !== null && getStoredSessionToken() !== confirmedToken.current)

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, piMode, signIn, signOut, refresh, setUser, authSyncPending: savedSearchesPending }),
    [user, loading, piMode, signIn, signOut, refresh, setUser, savedSearchesPending],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
