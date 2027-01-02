export const SERVICE_UNAVAILABLE = 'Service temporarily unavailable'
export const UNEXPECTED_SERVER_ERROR = 'Unexpected server error.'

// Deliberate messages that application errors may return to clients.
const PUBLIC_CLIENT_MESSAGES = new Set([
  'Pi authentication requires a valid accessToken.',
  'Invalid pagination parameters.',
  'Pi authentication service is unreachable.',
  'Pi authentication failed.',
  'Pi authentication returned an invalid user identity.',
  'Pi sign-in requires a Pi accessToken from the Pi SDK.',
])

const FRAMEWORK_CLIENT_MESSAGES = new Map<string, string>([
  ['entity.parse.failed', 'Invalid JSON request body.'],
  ['entity.too.large', 'Request body is too large.'],
  ['entity.verify.failed', 'Invalid request body.'],
  ['charset.unsupported', 'Unsupported request charset.'],
  ['encoding.unsupported', 'Unsupported request encoding.'],
  ['parameters.too.many', 'Too many request parameters.'],
  ['querystring.parse.rangeError', 'Invalid request body.'],
  ['request.aborted', 'Request was interrupted.'],
  ['request.size.invalid', 'Invalid request body size.'],
])

const STATUS_CLIENT_MESSAGES = new Map<number, string>([
  [401, 'Authentication required.'],
  [403, 'Forbidden.'],
  [404, 'Not found.'],
  [405, 'Method not allowed.'],
  [406, 'Not acceptable.'],
  [409, 'Request conflicts with the current state.'],
  [413, 'Request body is too large.'],
  [415, 'Unsupported media type.'],
  [429, 'Too many requests. Please try again later.'],
])

export function isSellerApiRequest(method: string, pathname: string): boolean {
  return (method === 'GET' || method === 'HEAD') && /^\/api\/(?:users|sellers)\/[^/]+\/?$/i.test(pathname)
}

export function publicClientMessage(err: unknown, fallback = 'Invalid request.'): string {
  if (!(err instanceof Error)) return fallback
  if (PUBLIC_CLIENT_MESSAGES.has(err.message)) return err.message
  const e = err as Error & { status?: unknown; statusCode?: unknown; type?: unknown; code?: unknown }
  // Do not log the whole error: request parser errors can contain the request body.
  console.warn('[client error]', {
    status: e.status ?? e.statusCode,
    name: e.name,
    type: typeof e.type === 'string' ? e.type : undefined,
    code: typeof e.code === 'string' || typeof e.code === 'number' ? e.code : undefined,
    message: e.message,
  })
  return fallback
}

// Only audited client-error messages may be returned to the client.
export function clientError(err: unknown): { status: number; message: string } | null {
  if (!(err instanceof Error)) return null
  const e = err as Error & { status?: unknown; statusCode?: unknown; expose?: unknown; type?: unknown; code?: unknown }
  const status = e.status ?? e.statusCode
  if (typeof status !== 'number' || !Number.isInteger(status) || status < 400 || status > 499) return null

  const framework = typeof e.type === 'string' ? FRAMEWORK_CLIENT_MESSAGES.get(e.type) : undefined
  const fallback = STATUS_CLIENT_MESSAGES.get(status) ?? 'Invalid request.'
  if (e.expose === false || e.name === 'URIError' || framework) {
    // Parser errors can quote submitted data, so omit their original messages.
    console.warn('[client error]', {
      status,
      name: e.name,
      type: typeof e.type === 'string' ? e.type : undefined,
      code: typeof e.code === 'string' || typeof e.code === 'number' ? e.code : undefined,
    })
    if (e.expose === false) return { status, message: 'Invalid request.' }
    if (framework) return { status, message: framework }
    return { status, message: 'Invalid URL encoding.' }
  }
  return { status, message: publicClientMessage(err, fallback) }
}
