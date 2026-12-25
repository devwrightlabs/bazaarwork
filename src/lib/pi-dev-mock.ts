/**
 * pi-dev-mock.ts — Dev/test Pi SDK mock that renders a REAL Allow/Deny popup.
 *
 * Installs `window.Pi` ONLY when:
 *   - Running in dev mode (import.meta.env.DEV or VITE_PI_MODE !== 'live'), AND
 *   - `window.Pi` is not already set (guards the real Pi Browser SDK), AND
 *   - `window.__PI_MOCK_INSTALLED__` is not set (guards the QA harness's own injected mock).
 *
 * Import this module for its side-effect in src/main.tsx BEFORE the app renders.
 *
 * The popup buttons carry data-testid="pi-allow" and data-testid="pi-deny" so
 * the Playwright QA harness can drive them.
 *
 * The dev username is set by callers via `setDevUsername(name)` (or the global
 * `window.__PI_DEV_USERNAME__`) before calling authenticate().
 */

const IS_DEV = import.meta.env.DEV || import.meta.env.VITE_PI_MODE !== 'live'

declare global {
  interface Window {
    Pi?: {
      init: (config: { version: string; sandbox?: boolean }) => Promise<void> | void
      authenticate: (
        scopes: string[],
        onIncompletePaymentFound: (payment: unknown) => void,
      ) => Promise<{ user: { uid: string; username: string }; accessToken: string }>
      createPayment: (
        data: { amount: number; memo: string; metadata: Record<string, unknown> },
        callbacks: {
          onReadyForServerApproval?: (paymentId: string) => void
          onReadyForServerCompletion?: (paymentId: string, txid: string) => void
          onCancel?: (paymentId: string) => void
          onError?: (error: Error, payment?: unknown) => void
        },
      ) => void
    }
    __PI_DEV_USERNAME__?: string
    __PI_MOCK_INSTALLED__?: boolean
  }
}

/** Set the username that the mock authenticate() will resolve with. */
export function setDevUsername(name: string): void {
  if (typeof window !== 'undefined') {
    window.__PI_DEV_USERNAME__ = name
  }
}

function renderPopup({
  title,
  body,
  onAllow,
  onDeny,
}: {
  title: string
  body: string
  onAllow: () => void
  onDeny: () => void
}): void {
  const existing = document.getElementById('pi-mock-popup')
  if (existing) existing.remove()

  const overlay = document.createElement('div')
  overlay.id = 'pi-mock-popup'
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.setAttribute('aria-label', title)
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.55);font-family:system-ui,sans-serif'

  const sheet = document.createElement('div')
  sheet.style.cssText =
    'width:100%;max-width:480px;background:#1b1030;color:#fff;border-radius:20px 20px 0 0;padding:22px 20px 28px;box-shadow:0 -8px 40px rgba(0,0,0,.5)'
  sheet.innerHTML =
    '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">' +
    '<div style="width:34px;height:34px;border-radius:9px;background:#7d2ae8;display:grid;place-items:center;font-weight:800;font-size:0.95rem">Pi</div>' +
    '<strong style="font-size:1.05rem">Pi Network</strong>' +
    '</div>' +
    '<h3 style="margin:0 0 6px;font-size:1.1rem">' + title + '</h3>' +
    '<p style="margin:0 0 18px;color:#c9bfe0;font-size:.92rem;line-height:1.5">' + body + '</p>' +
    '<div style="display:flex;gap:10px">' +
    '<button data-testid="pi-deny" style="flex:1;padding:.85rem;border-radius:12px;border:1px solid rgba(255,255,255,.25);background:transparent;color:#fff;font-weight:600;font-size:.95rem;cursor:pointer">Deny</button>' +
    '<button data-testid="pi-allow" style="flex:1;padding:.85rem;border-radius:12px;border:0;background:linear-gradient(120deg,#7d2ae8,#a855f7);color:#fff;font-weight:700;font-size:.95rem;cursor:pointer">Allow</button>' +
    '</div>'

  overlay.appendChild(sheet)
  document.body.appendChild(overlay)

  const allowBtn = sheet.querySelector<HTMLElement>('[data-testid="pi-allow"]')
  const denyBtn = sheet.querySelector<HTMLElement>('[data-testid="pi-deny"]')

  allowBtn?.addEventListener('click', () => {
    overlay.remove()
    onAllow()
  })
  denyBtn?.addEventListener('click', () => {
    overlay.remove()
    onDeny()
  })
}

// In dev mode, install our mock unless the QA harness has already installed its own
// (signalled by window.__PI_MOCK_INSTALLED__). We DO override the real Pi Browser SDK
// here because outside the Pi Browser it cannot authenticate and is useless in dev.
if (IS_DEV && !window.__PI_MOCK_INSTALLED__) {
  window.__PI_MOCK_INSTALLED__ = true

  window.Pi = {
    init(_config) {
      return Promise.resolve()
    },

    authenticate(_scopes, _onIncompletePaymentFound) {
      const rawUsername = window.__PI_DEV_USERNAME__ ?? 'devuser'
      const username = rawUsername.trim().toLowerCase().replace(/[^a-z0-9_]/g, '') || 'devuser'
      const uid = `mock_${username}`
      const accessToken = `devmock:${username}`

      return new Promise<{ user: { uid: string; username: string }; accessToken: string }>(
        (resolve, reject) => {
          renderPopup({
            title: 'Sign in with Pi',
            body:
              `Signing in as <strong>${username}</strong>. ` +
              'Allow this app to use your Pi identity?',
            onAllow: () => {
              resolve({ user: { uid, username }, accessToken })
            },
            onDeny: () => {
              reject(new Error('User denied authentication'))
            },
          })
        },
      )
    },

    createPayment(data, callbacks) {
      renderPopup({
        title: 'Confirm Pi Payment',
        body: `Pay <strong>${data.amount} Pi</strong> — ${data.memo ?? 'Purchase'}?`,
        onAllow: () => {
          const paymentId = `mock_pay_${Date.now()}`
          try {
            callbacks.onReadyForServerApproval?.(paymentId)
          } catch (_) {}
          try {
            callbacks.onReadyForServerCompletion?.(paymentId, `mock_txid_${Date.now()}`)
          } catch (_) {}
        },
        onDeny: () => {
          try {
            callbacks.onCancel?.('user_cancelled')
          } catch (_) {}
        },
      })
    },
  }
}
