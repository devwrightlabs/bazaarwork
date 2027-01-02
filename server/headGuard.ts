import type { RequestHandler } from 'express'
import { isPublicHeadAllowed } from '../shared/headRoutes'

/** Reject HEAD before authentication or any handler outside the public read-only allowlist. */
export const headGuard: RequestHandler = (req, res, next) => {
  if (req.method === 'HEAD') {
    const path = new URL(req.originalUrl, 'http://localhost').pathname
    // Express routing is case-insensitive by default; the allowlist remains exact.
    const lower = path.toLowerCase()
    if ((lower === '/api' || lower.startsWith('/api/')) && !isPublicHeadAllowed(path)) {
      res.status(405).set('Allow', 'GET').end()
      return
    }
  }
  next()
}
