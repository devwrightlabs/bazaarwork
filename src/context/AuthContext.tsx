import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import type { PiMode, SessionUser } from '../types'
import { api, clearTabSessionToken } from '../lib/api'
import { authenticateWithPi, isPiBrowserEnvironment } from '../lib/pi'
import { clearLegacySavedSearches, SAVED_SEARCHES_KEY } from '../lib/savedSearches'
import { invalidateAuthSession, publishAuthChange, subscribeAuthChanges } from '../lib/authSync'

interface AuthContextValue {
  user: SessionUser | null
  loading: boolean
  piMode: PiMode
  signIn: () => Promise<SessionUser>
  signOut: () => Promise<void>
  refresh: () => Promise<SessionUser | null>
  setUser: (user: SessionUser) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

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
    try {
      const res = await api.me()
      if (!isCurrent()) return userRef.current
      setUser(res.user)
      setPiMode(res.piMode)
      return res.user
    } catch {
      if (!isCurrent()) return userRef.current
      setUser(null)
      return null
    }
  }, [setUser])

  useEffect(() => {
    return subscribeAuthChanges((change) => {
      if (change.type === 'signout') {
        authVersion.current++
        clearTabSessionToken()
        invalidateAuthSession()
        flushSync(() => setUser(null))
        return
      }

      const current = userRef.current
      const sameUser = current !== null && current.id === change.userId && (!change.piUid || current.piUid === change.piUid)
      authVersion.current++
      if (!sameUser) {
        clearTabSessionToken()
        invalidateAuthSession()
        flushSync(() => setUser(null))
      }
      void refresh()
    })
  }, [refresh, setUser])

  const signIn = useCallback(async () => {
    const { accessToken } = await authenticateWithPi()
    const res = await api.loginPi(accessToken)
    authVersion.current++
    setUser(res.user)
    setPiMode(res.piMode)
    publishAuthChange({ type: 'signin', userId: res.user.id, piUid: res.user.piUid })
    return res.user
  }, [setUser])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const version = authVersion.current
      const existing = await refresh()
      // Auto-authenticate on load when running inside Pi Browser / PiNet if not already signed in.
      // Never blocks normal browser viewing if opened outside Pi Browser.
      if (!cancelled && !existing && version === authVersion.current && isPiBrowserEnvironment()) {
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
    clearLegacySavedSearches()
    authVersion.current++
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

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, piMode, signIn, signOut, refresh, setUser }),
    [user, loading, piMode, signIn, signOut, refresh, setUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
