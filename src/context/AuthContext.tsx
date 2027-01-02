import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { PiMode, SessionUser } from '../types'
import { api } from '../lib/api'
import { authenticateWithPi, isPiBrowserEnvironment } from '../lib/pi'
import { clearLegacySavedSearches, SAVED_SEARCHES_KEY } from '../lib/savedSearches'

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

  const refresh = useCallback(async () => {
    try {
      const res = await api.me()
      setUserState(res.user)
      setPiMode(res.piMode)
      return res.user
    } catch {
      setUserState(null)
      return null
    }
  }, [])

  const signIn = useCallback(async () => {
    const { accessToken } = await authenticateWithPi()
    const res = await api.loginPi(accessToken)
    setUserState(res.user)
    setPiMode(res.piMode)
    return res.user
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const existing = await refresh()
      // Auto-authenticate on load when running inside Pi Browser / PiNet if not already signed in.
      // Never blocks normal browser viewing if opened outside Pi Browser.
      if (!cancelled && !existing && isPiBrowserEnvironment()) {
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
    try {
      await api.logout()
    } finally {
      setUserState(null)
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, piMode, signIn, signOut, refresh, setUser: setUserState }),
    [user, loading, piMode, signIn, signOut, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
