import type { Express } from 'express'
import express from 'express'
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()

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
      res.status(200).set({ 'Content-Type': 'text/html' }).end(template)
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
  app.use((_req, res) => {
    res.sendFile(path.resolve(dist, 'index.html'))
  })
}
