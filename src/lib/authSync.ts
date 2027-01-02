// Cross-tab authentication notifications. Messages never contain session tokens.
export const AUTH_SYNC_KEY = 'bw_auth_sync'
export const AUTH_SYNC_CHANNEL = 'bazaarwork_auth'
const SESSION_TOKEN_KEY = 'bw_session_token'

export type AuthChange =
  | { type: 'signout' }
  | { type: 'signin' }

type Message = AuthChange & { id: string }
export type AuthTransport = 'broadcast' | 'storage'

let counter = 0
const sessionListeners = new Set<() => void>()
const activeChannels = new Set<BroadcastChannel>()

// Synchronously stop work belonging to the previous session in this tab.
export function invalidateAuthSession(): void {
  for (const listener of [...sessionListeners]) listener()
}

export function onAuthSessionInvalidated(listener: () => void): () => void {
  sessionListeners.add(listener)
  return () => { sessionListeners.delete(listener) }
}

function parseMessage(value: unknown): Message | null {
  if (!value || typeof value !== 'object') return null
  const m = value as Record<string, unknown>
  if (typeof m.id !== 'string') return null
  if (m.type === 'signout') return { type: 'signout', id: m.id }
  if (m.type === 'signin') return { type: 'signin', id: m.id }
  return null
}

export function publishAuthChange(change: AuthChange): void {
  counter++
  const message: Message = {
    type: change.type,
    id: Date.now().toString(36) + '-' + counter.toString(36) + '-' + Math.random().toString(36).slice(2),
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const active = activeChannels.values().next().value as BroadcastChannel | undefined
      if (active) {
        // Reuse the listener's channel so closing a short-lived channel cannot
        // interrupt delivery to other tabs.
        active.postMessage(message)
      } else {
        const channel = new BroadcastChannel(AUTH_SYNC_CHANNEL)
        channel.postMessage(message)
        // Keep the channel open briefly to allow asynchronous delivery.
        setTimeout(() => channel.close(), 1000)
      }
    }
  } catch {
    // Fall back to the storage event below.
  }
  try {
    window.localStorage.setItem(AUTH_SYNC_KEY, JSON.stringify(message))
  } catch {
    // BroadcastChannel may still be available when storage is restricted.
  }
}

export function subscribeAuthChanges(handler: (change: AuthChange, transport: AuthTransport) => void): () => void {
  const seen: string[] = []
  const deliver = (value: unknown, transport: AuthTransport) => {
    const message = parseMessage(value)
    if (!message || seen.includes(message.id)) return
    seen.push(message.id)
    if (seen.length > 100) seen.shift()
    handler(message, transport)
  }
  const onStorage = (e: StorageEvent) => {
    try {
      if (e.storageArea && e.storageArea !== window.localStorage) return
    } catch {
      return
    }
    if (e.key === AUTH_SYNC_KEY && e.newValue) {
      try { deliver(JSON.parse(e.newValue), 'storage') } catch { /* ignore malformed notifications */ }
    } else if (e.key === SESSION_TOKEN_KEY) {
      if (e.newValue === null) handler({ type: 'signout' }, 'storage')
      else handler({ type: 'signin' }, 'storage')
    } else if (e.key === null) {
      handler({ type: 'signout' }, 'storage')
    }
  }

  let channel: BroadcastChannel | null = null
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(AUTH_SYNC_CHANNEL)
      channel.onmessage = (e: MessageEvent) => deliver(e.data, 'broadcast')
      activeChannels.add(channel)
    }
  } catch {
    channel = null
  }
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener('storage', onStorage)
    if (channel) {
      activeChannels.delete(channel)
      channel.close()
    }
  }
}
