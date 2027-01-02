import type { ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'
import { SERVICE_UNAVAILABLE, UNEXPECTED_SERVER_ERROR, clientError, isSellerApiRequest } from '../shared/apiErrors'
export const apiErrorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: 'Validation failed.', details: err.flatten() })
  }
  const client = clientError(err)
  if (client) return res.status(client.status).json({ error: client.message })
  console.error('[api error]', err)
  if (res.headersSent) return next(err)
  const pathname = req.originalUrl.split('?')[0]
  res.setHeader('Cache-Control', 'no-store')
  if (isSellerApiRequest(req.method, pathname)) {
    return res.status(503).setHeader('Retry-After', '30').json({ error: SERVICE_UNAVAILABLE })
  }
  res.status(500).json({ error: UNEXPECTED_SERVER_ERROR })
};
