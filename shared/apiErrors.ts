export const SERVICE_UNAVAILABLE = 'Service temporarily unavailable'
export const UNEXPECTED_SERVER_ERROR = 'Unexpected server error.'

export function isSellerApiRequest(method: string, pathname: string): boolean {
  return (method === 'GET' || method === 'HEAD') && /^\/api\/(?:users|sellers)\/[^/]+\/?$/i.test(pathname)
}

// Only errors explicitly marked as client errors may expose their message.
export function clientError(err: unknown): { status: number; message: string } | null {
  if (!(err instanceof Error)) return null
  const e = err as Error & { status?: unknown; statusCode?: unknown; expose?: unknown; type?: unknown }
  const status = e.status ?? e.statusCode
  if (typeof status !== 'number' || !Number.isInteger(status) || status < 400 || status > 499) return null
  if (e.expose === false) return { status, message: 'Invalid request.' }
  // Body-parser messages can quote the submitted request body.
  if (e.type === 'entity.parse.failed') return { status, message: 'Invalid JSON request body.' }
  return { status, message: e.message || 'Invalid request.' }
}
