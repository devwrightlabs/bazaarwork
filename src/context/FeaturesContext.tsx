import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from '../lib/api'

interface FeaturesContextValue {
  flags: Record<string, boolean>
  loading: boolean
  degraded: boolean
  isEnabled: (key: string) => boolean
  refresh: () => Promise<void>
}

const FeaturesContext = createContext<FeaturesContextValue>({
  flags: {},
  loading: true,
  degraded: false,
  isEnabled: () => false,
  refresh: async () => {},
})

/**
 * Layer 2 fail-closed feature flag provider (FEATURE_FLAGS_SPEC.md §4.2).
 * - Fetches GET /api/features on mount and window focus.
 * - While loading or on any network/JSON error, every flag resolves to false.
 * - Zero URL query param, cookie, or localStorage bypasses.
 */
export function FeaturesProvider({ children }: { children: ReactNode }) {
  const [flags, setFlags] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(true)
  const [degraded, setDegraded] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const data = await api.features()
      if (data && typeof data.flags === 'object' && data.flags !== null) {
        const clean: Record<string, boolean> = {}
        for (const [k, v] of Object.entries(data.flags)) {
          clean[k] = v === true
        }
        setFlags(clean)
        setDegraded(Boolean(data.degraded))
      } else {
        setFlags({})
        setDegraded(true)
      }
    } catch {
      setFlags({})
      setDegraded(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const onFocus = () => { void refresh() }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refresh])

  const isEnabled = useCallback((key: string): boolean => {
    return flags[key] === true
  }, [flags])

  return (
    <FeaturesContext.Provider value={{ flags, loading, degraded, isEnabled, refresh }}>
      {children}
    </FeaturesContext.Provider>
  )
}

export function useFeatures() {
  return useContext(FeaturesContext)
}

export function FeatureGate({
  flag,
  fallback = null,
  children,
}: {
  flag: string
  fallback?: ReactNode
  children: ReactNode
}) {
  const { isEnabled } = useFeatures()
  if (!isEnabled(flag)) return <>{fallback}</>
  return <>{children}</>
}
