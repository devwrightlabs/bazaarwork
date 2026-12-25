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

/** Strip the homepage canonical and mark 404 HTML noindex for non-JS crawlers. */
export function applyNotFoundSeo(html: string): string {
  let out = html.replace(/<link\s+rel=["']canonical["'][^>]*>\s*/gi, '')
  if (!/name=["']robots["']/i.test(out)) {
    out = out.replace(/<\/head>/i, '    <meta name="robots" content="noindex, nofollow">\n  </head>')
  } else {
    out = out.replace(/<meta\s+name=["']robots["'][^>]*>/i, '<meta name="robots" content="noindex, nofollow">')
  }
  return out
}
