// Cookie-only mutations require an allowed Origin and a custom request header.
// Bearer-authenticated requests are not cookie-only. Pi sign-in is exempt because
// it establishes the session and is authenticated by the Pi access token.

export const CSRF_FORBIDDEN_MESSAGE = 'Forbidden.'
export const CSRF_REQUEST_HEADER = 'x-requested-with'

const EXACT_ORIGINS = new Set([
  'https://bazaarwork-app.pages.dev',
  'https://bazaarwork.devwrightlabs.workers.dev',
])

export function isAllowedCookieOrigin(origin: string | null | undefined, dev: boolean): boolean {
  if (!origin) return false
  let url: URL
  try {
    url = new URL(origin)
  } catch {
    return false
  }
  if (url.origin !== origin || url.username || url.password) return false
  if (EXACT_ORIGINS.has(origin)) return true
  if (url.protocol === 'https:' && (
    url.hostname.endsWith('.pinet.com') || url.hostname.endsWith('.minepi.com')
  )) return true
  return dev && url.protocol === 'http:' && (
    url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]'
  )
}

export function isPiSignInPath(path: string): boolean {
  return path === '/api/auth/pi' || path === '/api/auth/login'
}

export function cookieMutationAllowed(input: {
  method: string
  path: string
  origin: string | null | undefined
  requestedWith: string | null | undefined
  dev: boolean
}): boolean {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(input.method.toUpperCase())) return true
  if (isPiSignInPath(input.path)) return true
  return isAllowedCookieOrigin(input.origin, input.dev) && Boolean(input.requestedWith?.trim())
}
