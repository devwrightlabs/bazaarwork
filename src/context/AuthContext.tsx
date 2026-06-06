import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { PiMode, SessionUser } from '../types'
import { api } from '../lib/api'
import { getLoginPayload, PI_MODE } from '../lib/pi'

interface AuthContextValue {
  user: SessionUser | null
  loading: boolean
  piMode: PiMode
  signIn: (mockUsername?: string) => Promise<SessionUser>
  signOut: () => Promise<void>
  refresh: () => Promise<SessionUser | null>
  setUser: (user: SessionUser) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<SessionUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [piMode, setPiMode] = useState<PiMode>(PI_MODE)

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

  const signIn = useCallback(async (mockUsername?: string) => {
    const payload = await getLoginPayload(mockUsername)
    const res = await api.login(payload)
    setUserState(res.user)
    setPiMode(res.piMode)
    return res.user
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const existing = await refresh()
      // In live mode, automatically prompt Pi authentication on load when there is
      // no active session. Failures are swallowed so the user can retry with the
      // manual "Sign in with Pi" button.
      if (!cancelled && !existing && PI_MODE === 'live') {
        try {
          await signIn()
        } catch {
          /* user can trigger sign-in manually */
        }
      }
      if (!cancelled) setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [refresh, signIn])

  const signOut = useCallback(async () => {
    await api.logout()
    setUserState(null)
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
