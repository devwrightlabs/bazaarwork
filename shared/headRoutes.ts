// Public read-only routes for which HEAD may be answered by the corresponding GET handler.
export const PUBLIC_HEAD_ROUTES: ReadonlySet<string> = new Set([
  '/api/health',
  '/api/categories',
  '/api/gigs',
  '/api/features',
  '/api/rates/pi-usd',
  '/api/pegpay/price',
  '/validation-key.txt',
])

const PUBLIC_HEAD_PATTERNS = [
  /^\/api\/gigs\/([^/]+)$/,
  /^\/api\/(?:users|sellers)\/([^/]+)$/,
]

export function isPublicHeadAllowed(path: string): boolean {
  return PUBLIC_HEAD_ROUTES.has(path) || PUBLIC_HEAD_PATTERNS.some((pattern) => pattern.test(path))
}
