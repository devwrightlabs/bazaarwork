import express, { type Express, type NextFunction, type Request, type Response } from 'express'
import { ZodError } from 'zod'
import { initDb, dbKind, db } from './db'
import { sessionMiddleware } from './auth'
import { createApiRouter } from './routes'
import { setupVite, serveStatic } from './vite'
import { PI_MODE } from './pi'
import { gigs } from '../shared/schema'
import { sql } from 'drizzle-orm'

const isProd = process.env.NODE_ENV === 'production'
const PORT = Number(process.env.PORT) || 5000

export function buildApp(): Express {
  const app = express()

  app.set('trust proxy', 1)
  app.use(express.json({ limit: '1mb' }))

  // Security + Pi Browser compatibility headers.
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    // The Pi SDK is loaded from sdk.minepi.com and the app runs inside the Pi Browser,
    // so the CSP must allow that origin while keeping the rest locked down.
    const isDev = process.env.NODE_ENV !== 'production'
    // In dev, Vite serves HMR over a websocket; allow it so live reload works.
    const connectSrc = ["'self'", 'https://api.minepi.com', 'https://sdk.minepi.com']
    if (isDev) connectSrc.push('ws:', 'wss:')
    // 'unsafe-eval' is only required by Vite's dev/HMR runtime; drop it in production.
    const scriptSrc = isDev
      ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://sdk.minepi.com"
      : "script-src 'self' 'unsafe-inline' https://sdk.minepi.com"
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        scriptSrc,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: https:",
        `connect-src ${connectSrc.join(' ')}`,
        "frame-src 'self' https://sdk.minepi.com",
        "frame-ancestors 'self' https://*.pi https://*.minepi.com https://*.replit.dev https://*.replit.app https://*.repl.co",
      ].join('; '),
    )
    next()
  })

  // Same-origin in this single-server setup; reflect origin for credentialed API calls.
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Credentials', 'true')
      res.setHeader('Vary', 'Origin')
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
  })

  app.use(sessionMiddleware())
  app.use('/api/health', (_req, res) => res.json({ ok: true, piMode: PI_MODE }))
  app.use('/api', createApiRouter())

  // API error handler.
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      return res.status(400).json({ error: 'Validation failed.', details: err.flatten() })
    }
    const message = err instanceof Error ? err.message : 'Unexpected server error.'
    console.error('[api error]', message)
    res.status(400).json({ error: message })
  })

  return app
}

async function main() {
  // initDb FIRST — before any middleware or route that accesses db/pool.
  await initDb()

  // Auto-seed demo data on an empty local (pglite) DB so zero-setup previews
  // (StackBlitz / Replit / local dev) show a populated marketplace. Never runs
  // in production, and only when the DB is actually empty — idempotent + safe.
  if (!isProd && dbKind !== 'pg') {
    try {
      const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(gigs)
      if (!row || !row.count) {
        const { runSeed } = await import('./seed')
        await runSeed()
      }
    } catch (err) {
      console.warn('[autoseed] skipped:', err instanceof Error ? err.message : err)
    }
  }

  const app = buildApp()

  if (isProd) {
    serveStatic(app)
  } else {
    await setupVite(app)
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `BazaarWork server running on http://0.0.0.0:${PORT} (PI_MODE=${PI_MODE}, ${isProd ? 'production' : 'development'})`,
    )
  })
}

main().catch((err) => {
  console.error('Failed to start server:', err)
  process.exit(1)
})
