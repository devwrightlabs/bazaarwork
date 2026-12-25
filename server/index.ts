import fs from 'node:fs'
import path from 'node:path'
import express, { type Express, type NextFunction, type Request, type Response } from 'express'
import { ZodError } from 'zod'
import { initDb, db } from './db'
import { sessionMiddleware } from './auth'
import { createApiRouter } from './routes'
import { isPaidRailConfigured } from '../shared/paymentRail'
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

  // Security + Pi Browser / PiNet compatibility headers (never set X-Frame-Options).
  app.use((_req, res, next) => {
    res.removeHeader('X-Frame-Options')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()')
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
        "script-src 'self' https://sdk.minepi.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: https:",
        "connect-src 'self' https://socialchain.app",
        "frame-ancestors 'self' https://*.pinet.com https://*.minepi.com",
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
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
  })

  app.use(sessionMiddleware())
  // Real non-Pi social card: always 200 image/png, never the SPA HTML shell.
  app.get('/og-image.png', (_req, res) => {
    const candidates = [
      path.resolve(process.cwd(), 'dist', 'og-image.png'),
      path.resolve(process.cwd(), 'public', 'og-image.png'),
    ]
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        res.setHeader('Content-Type', 'image/png')
        res.setHeader('Cache-Control', 'public, max-age=86400')
        return res.status(200).sendFile(file)
      }
    }
    return res.status(404).end()
  })

  // Real non-Pi briefcase favicon.ico: always 200 image/x-icon, never SPA HTML.
  app.get('/favicon.ico', (_req, res) => {
    const candidates = [
      path.resolve(process.cwd(), 'dist', 'favicon.ico'),
      path.resolve(process.cwd(), 'public', 'favicon.ico'),
    ]
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        res.setHeader('Content-Type', 'image/x-icon')
        res.setHeader('Cache-Control', 'public, max-age=86400')
        return res.status(200).sendFile(file)
      }
    }
    return res.status(404).end()
  })


  // Sitemap and web manifest: real XML/JSON, never the SPA HTML shell.
  const sendPublicAsset = (res: Response, filename: string, contentType: string) => {
    const candidates = [
      path.resolve(process.cwd(), 'dist', filename),
      path.resolve(process.cwd(), 'public', filename),
    ]
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        res.setHeader('Content-Type', contentType)
        res.setHeader('Cache-Control', 'public, max-age=3600')
        res.setHeader('X-Content-Type-Options', 'nosniff')
        return res.status(200).sendFile(file)
      }
    }
    return res.status(404).type('text/plain').send('Not found')
  }
  app.get('/sitemap.xml', (_req, res) => sendPublicAsset(res, 'sitemap.xml', 'application/xml; charset=utf-8'))
  app.get('/manifest.json', (_req, res) => sendPublicAsset(res, 'manifest.json', 'application/manifest+json; charset=utf-8'))
  app.get('/robots.txt', (_req, res) => sendPublicAsset(res, 'robots.txt', 'text/plain; charset=utf-8'))

  // Domain validation key: always text/plain, never the SPA HTML shell.
  app.get('/validation-key.txt', (_req, res) => {
    const key = (process.env.VALIDATION_KEY_TXT || process.env.VALADATIONKEYTXT || '').trim()
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.status(key ? 200 : 404).send(key || 'validation-key.txt not configured')
  })

  app.use('/api/health', (_req, res) => res.json({ ok: true, piMode: PI_MODE, paidUpgradesAvailable: isPaidRailConfigured(process.env) }))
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
  if (process.env.AUTO_SEED !== 'false') {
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
