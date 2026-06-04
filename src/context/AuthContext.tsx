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
  refresh: () => Promise<void>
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
    } catch {
      setUserState(null)
    }
  }, [])

  useEffect(() => {
    refresh().finally(() => setLoading(false))
  }, [refresh])

  const signIn = useCallback(async (mockUsername?: string) => {
    const payload = await getLoginPayload(mockUsername)
    const res = await api.login(payload)
    setUserState(res.user)
    setPiMode(res.piMode)
    return res.user
  }, [])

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
