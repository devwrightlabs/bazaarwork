/**
 * Canonical SPA route matcher shared between Express (server/vite.ts) and
 * Cloudflare Worker (cloudflare/worker.ts).
 *
 * Valid app routes return HTTP 200 with index.html.
 * Unmatched page routes return real HTTP 404 with index.html so crawlers see
 * a true 404 status while users still see the branded BazaarWork 404 page.
 */

const EXACT_APP_ROUTES = new Set([
  '/',
  '/browse',
  '/login',
  '/auth',
  '/terms',
  '/privacy',
  '/refund',
  '/support',
  '/dashboard',
  '/onboarding',
  '/post-gig',
  '/saved',
  '/orders',
  '/briefs',
  '/admin/features',
  '/admin/flags',
])

const PATTERN_APP_ROUTES: RegExp[] = [
  /^\/browse\/[^/]+$/,
  /^\/gig\/[^/]+$/,
  /^\/seller\/[^/]+$/,
  /^\/order\/[^/]+$/,
  /^\/orders\/[^/]+$/,
]

export function isValidAppRoute(pathname: string): boolean {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (EXACT_APP_ROUTES.has(clean)) return true
  return PATTERN_APP_ROUTES.some((re) => re.test(clean))
}
