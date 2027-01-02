// Shared stateless session tokens for the Worker and Express.
// Format: v1.<kid>.<base64url payload>.<base64url HMAC-SHA256>
// Payload: { sub: userId, jti: random 128-bit session ID, iat, exp } (seconds).

export const SESSION_TOKEN_VERSION = 'v1'
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60
export const SESSION_CLOCK_SKEW_SECONDS = 60
export const CURRENT_SESSION_KID = '1'

// Ship no later than 2027-01-05; if the deploy slips, move this to deploy day + 7 in the same PR before merge.
export const LEGACY_SESSION_CUTOFF_MS = Date.parse('2027-01-12T00:00:00.000Z')

// Stable issue time for deterministic legacy upgrades. Reissuing the same
// legacy credential must not create a different session on every request.
export const LEGACY_REISSUE_IAT = Math.floor(Date.parse('2027-01-01T00:00:00.000Z') / 1000)

export interface SessionKey {
  kid: string
  secret: string
}

export interface SessionTokenPayload {
  sub: string
  jti: string
  iat: number
  exp: number
}

export interface VerifiedSession {
  userId: string
  kid: string | null
  jti: string | null
  legacy: boolean
  reissueToken?: string
  sessionVersion: string
}

const encoder = new TextEncoder()
const KID_RE = /^[A-Za-z0-9_-]{1,32}$/
const B64_RE = /^[A-Za-z0-9_-]+$/
const LEGACY_SIGNATURE_RE = /^[a-f0-9]{64}$/

function base64url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function decodeBase64url(value: string): Uint8Array | null {
  if (!B64_RE.test(value) || value.length % 4 === 1) return null
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4)
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    return base64url(bytes) === value ? bytes : null
  } catch {
    return null
  }
}

async function hmacKey(secret: string, usage: Array<'sign' | 'verify'>): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, usage)
}

async function sign(secret: string, value: string): Promise<Uint8Array> {
  const key = await hmacKey(secret, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)))
}

// Web Crypto verifies the MAC without exposing a byte-by-byte comparison.
async function verifyMac(secret: string, value: string, signature: Uint8Array): Promise<boolean> {
  const key = await hmacKey(secret, ['verify'])
  return crypto.subtle.verify('HMAC', key, signature, encoder.encode(value))
}

async function hashPrefix(token: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(token)))
  return Array.from(digest.slice(0, 4), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function logRejected(token: string, kid: string | null, reason: string): Promise<void> {
  console.warn('[session token rejected]', { kid, hash: await hashPrefix(token), reason })
}

function validKeys(keys: readonly SessionKey[]): SessionKey[] {
  return keys.filter((key) => key.secret && KID_RE.test(key.kid))
}

export function sessionKeysFromEnv(env: {
  SESSION_SECRET?: string
  SESSION_KEY_ID?: string
  SESSION_SECRET_PREVIOUS?: string
  SESSION_KEY_ID_PREVIOUS?: string
}): SessionKey[] {
  const keys: SessionKey[] = []
  const current = typeof env.SESSION_SECRET === 'string' ? env.SESSION_SECRET.trim() : ''
  if (current) keys.push({ kid: env.SESSION_KEY_ID?.trim() || CURRENT_SESSION_KID, secret: current })
  const previous = typeof env.SESSION_SECRET_PREVIOUS === 'string' ? env.SESSION_SECRET_PREVIOUS.trim() : ''
  if (previous) keys.push({ kid: env.SESSION_KEY_ID_PREVIOUS?.trim() || '0', secret: previous })
  return keys
}

async function sessionVersion(secret: string, identifier: string): Promise<string> {
  const digest = await sign(secret, 'bazaarwork-session-version:' + identifier)
  return base64url(digest.slice(0, 16))
}

export async function issueSessionToken(
  userId: string,
  keys: readonly SessionKey[],
  nowMs = Date.now(),
): Promise<string> {
  const current = validKeys(keys)[0]
  if (!current) throw new Error('Session signing is unavailable')
  if (!userId) throw new Error('Session user is required')
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  const now = Math.floor(nowMs / 1000)
  const payload: SessionTokenPayload = {
    sub: userId,
    jti: base64url(bytes),
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  }
  const encoded = base64url(encoder.encode(JSON.stringify(payload)))
  const signed = SESSION_TOKEN_VERSION + '.' + current.kid + '.' + encoded
  return signed + '.' + base64url(await sign(current.secret, signed))
}

async function reissueLegacy(token: string, userId: string, key: SessionKey): Promise<string> {
  // Legacy tokens were identical across a user's devices and reissue is deterministic, so those devices share one reissued jti until the next sign-in or until it expires about 30 days later; this is accepted because it is no worse than the current behavior.
  const digest = await sign(key.secret, 'bazaarwork-legacy-session:' + token)
  const payload: SessionTokenPayload = {
    sub: userId,
    jti: base64url(digest.slice(0, 16)),
    iat: LEGACY_REISSUE_IAT,
    exp: LEGACY_REISSUE_IAT + SESSION_TTL_SECONDS,
  }
  const encoded = base64url(encoder.encode(JSON.stringify(payload)))
  const signed = SESSION_TOKEN_VERSION + '.' + key.kid + '.' + encoded
  return signed + '.' + base64url(await sign(key.secret, signed))
}

export async function verifySessionToken(
  token: string,
  keys: readonly SessionKey[],
  nowMs = Date.now(),
): Promise<VerifiedSession | null> {
  if (!token || token.length > 4096) return null
  const available = validKeys(keys)
  if (!available.length) return null
  const parts = token.split('.')

  if (parts[0] === SESSION_TOKEN_VERSION) {
    if (parts.length !== 4 || !KID_RE.test(parts[1])) {
      await logRejected(token, null, 'malformed')
      return null
    }
    const kid = parts[1]
    const key = available.find((candidate) => candidate.kid === kid)
    if (!key) {
      await logRejected(token, kid, 'unknown kid')
      return null
    }
    const signature = decodeBase64url(parts[3])
    const payloadBytes = decodeBase64url(parts[2])
    if (!signature || signature.length !== 32 || !payloadBytes) {
      await logRejected(token, kid, 'malformed')
      return null
    }
    const signed = parts.slice(0, 3).join('.')
    if (!(await verifyMac(key.secret, signed, signature))) {
      await logRejected(token, kid, 'invalid signature')
      return null
    }
    let payload: Partial<SessionTokenPayload>
    try {
      payload = JSON.parse(new TextDecoder().decode(payloadBytes)) as Partial<SessionTokenPayload>
    } catch {
      await logRejected(token, kid, 'invalid payload')
      return null
    }
    if (
      typeof payload.sub !== 'string' || !payload.sub ||
      typeof payload.jti !== 'string' || !payload.jti ||
      typeof payload.iat !== 'number' || !Number.isSafeInteger(payload.iat) ||
      typeof payload.exp !== 'number' || !Number.isSafeInteger(payload.exp)
    ) {
      await logRejected(token, kid, 'invalid payload')
      return null
    }
    const now = Math.floor(nowMs / 1000)
    if (payload.iat > now + SESSION_CLOCK_SKEW_SECONDS) {
      await logRejected(token, kid, 'future iat')
      return null
    }
    if (payload.exp <= now || payload.exp <= payload.iat || payload.exp - payload.iat > SESSION_TTL_SECONDS) {
      await logRejected(token, kid, 'expired or invalid lifetime')
      return null
    }
    return {
      userId: payload.sub,
      kid,
      jti: payload.jti,
      legacy: false,
      sessionVersion: await sessionVersion(key.secret, payload.jti),
    }
  }

  if (parts[0]?.startsWith('v') || parts.length < 2) {
    await logRejected(token, null, 'unknown version')
    return null
  }
  if (nowMs >= LEGACY_SESSION_CUTOFF_MS) {
    await logRejected(token, null, 'legacy cutoff')
    return null
  }
  const dot = token.lastIndexOf('.')
  const userId = token.slice(0, dot)
  const signatureHex = token.slice(dot + 1)
  if (!userId || !LEGACY_SIGNATURE_RE.test(signatureHex)) {
    await logRejected(token, null, 'malformed legacy token')
    return null
  }
  const signature = Uint8Array.from(signatureHex.match(/../g)!, (pair) => parseInt(pair, 16))
  for (const key of available) {
    if (await verifyMac(key.secret, userId, signature)) {
      const reissueToken = await reissueLegacy(token, userId, available[0])
      const reissued = await verifySessionToken(reissueToken, available, nowMs)
      if (!reissued) return null
      return {
        userId,
        kid: key.kid,
        jti: reissued.jti,
        legacy: true,
        reissueToken,
        sessionVersion: reissued.sessionVersion,
      }
    }
  }
  await logRejected(token, null, 'invalid legacy signature')
  return null
}

export async function cookieSessionVersion(secret: string, sessionId: string): Promise<string> {
  return sessionVersion(secret, 'cookie:' + sessionId)
}
