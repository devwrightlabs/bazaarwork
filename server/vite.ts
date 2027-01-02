import type { Express } from 'express'
import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { storage } from './storage'
import { injectGigMetaTags, getPackageForTier } from '../shared/marketplace'
import { isValidAppRoute, applyNotFoundSeo } from '../shared/routes'

const root = process.cwd()

/** Read-only lookup for /seller/:id page requests. */
async function sellerPageStatus(pathname: string): Promise<200 | 404 | 503> {
  const match = pathname.match(/^\/seller\/([^/]+)\/?$/)
  if (!match) return 200
  let id = match[1]
  try {
    id = decodeURIComponent(id)
  } catch {
    /* use the raw id if the path is malformed */
  }
  try {
    return (await storage.getUser(id)) ? 200 : 404
  } catch {
    return 503
  }
}

/** Dev: attach Vite as middleware so the SPA is transformed on the fly. */
export async function setupVite(app: Express) {
  const { createServer } = await import('vite')
  const vite = await createServer({
    root,
    appType: 'custom',
    server: { middlewareMode: true, hmr: true, host: '0.0.0.0', allowedHosts: true },
  })
  app.use(vite.middlewares)
  app.use(async (req, res, next) => {
    try {
      const templatePath = path.resolve(root, 'index.html')
      let template = await fs.promises.readFile(templatePath, 'utf-8')
      template = await vite.transformIndexHtml(req.originalUrl, template)
      const gigMatch = req.path.match(/^\/gig\/([^/]+)$/)
      let missingGig = false
      if (gigMatch) {
        try {
          const gig = await storage.getGig(gigMatch[1])
          missingGig = !gig
        } catch {
          missingGig = false
        }
      }
      const sellerStatus = await sellerPageStatus(req.path)
      const status = missingGig || sellerStatus === 404 || !isValidAppRoute(req.path) ? 404 : sellerStatus
      if (status === 503) {
        template = applyNotFoundSeo(template)
        res.setHeader('Retry-After', '30')
        res.setHeader('X-Robots-Tag', 'noindex, nofollow')
        res.setHeader('Cache-Control', 'no-store')
      } else if (status === 404) {
        template = applyNotFoundSeo(template)
        res.setHeader('X-Robots-Tag', 'noindex, nofollow')
      }
      res.status(status).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(template)
    } catch (err) {
      vite.ssrFixStacktrace(err as Error)
      next(err)
    }
  })
}

/** Prod: serve the built client from dist with SPA fallback. */
export function serveStatic(app: Express) {
  const dist = path.resolve(root, 'dist')
  if (!fs.existsSync(dist)) {
    throw new Error('Client build not found. Run `npm run build` before starting in production.')
  }
  app.use(express.static(dist))
  app.use(async (req, res) => {
    const indexPath = path.resolve(dist, 'index.html')
    const gigMatch = req.path.match(/^\/gig\/([^/]+)$/)
    if (gigMatch) {
      try {
        const gig = await storage.getGig(gigMatch[1])
        if (gig) {
          const html = await fs.promises.readFile(indexPath, 'utf-8')
          const basic = getPackageForTier(gig.packages as Record<string, any>, 'basic')
          const origin = `${req.protocol}://${req.get('host') || 'bazaarwork-app.pages.dev'}`
          const injected = injectGigMetaTags(
            html,
            {
              id: gig.id,
              title: gig.title,
              description: gig.description,
              image: gig.image,
              pricePi: basic.price,
              sellerName: gig.seller.displayName,
            },
            origin,
          )
          return res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(injected)
        }
        const missing = applyNotFoundSeo(await fs.promises.readFile(indexPath, 'utf-8'))
        return res.status(404).set({
          'Content-Type': 'text/html; charset=utf-8',
          'X-Robots-Tag': 'noindex, nofollow',
        }).end(missing)
      } catch {
        /* fall back to static index.html */
      }
    }
    const sellerStatus = await sellerPageStatus(req.path)
    if (sellerStatus === 503) {
      let html: string
      try {
        html = applyNotFoundSeo(await fs.promises.readFile(indexPath, 'utf-8'))
      } catch {
        html = '<!doctype html><html><head><meta name="robots" content="noindex, nofollow"></head><body>Seller profile temporarily unavailable. Please try again later.</body></html>'
      }
      return res.status(503).type('text/html; charset=utf-8').set({
        'Retry-After': '30',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'no-store',
      }).send(html)
    }
    const status = isValidAppRoute(req.path) && !gigMatch && sellerStatus !== 404 ? 200 : 404
    if (status === 404) {
      const html = applyNotFoundSeo(await fs.promises.readFile(indexPath, 'utf-8'))
      res.setHeader('X-Robots-Tag', 'noindex, nofollow')
      return res.status(404).type('text/html; charset=utf-8').send(html)
    }
    res.status(status).type('text/html; charset=utf-8').sendFile(indexPath)
  })
}
