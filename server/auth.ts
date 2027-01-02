import session from 'express-session'
import connectPgSimple from 'connect-pg-simple'
import type { RequestHandler } from 'express'
import { pool, dbKind } from './db'
import { storage } from './storage'
import type { User } from '../shared/schema'
import {
  cookieSessionVersion,
  issueSessionToken,
  sessionKeysFromEnv,
  verifySessionToken as verifySharedSessionToken,
  type VerifiedSession,
} from '../shared/sessionToken'

declare module 'express-session' {
  interface SessionData {
    userId?: string
    sessionVersion?: string
  }
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      currentUser?: User
      sessionAuth?: VerifiedSession
      sessionAuthSource?: 'bearer' | 'cookie'
      reissuedSessionToken?: string
    }
  }
}

const PgStore = connectPgSimple(session)

function getSessionSecret(): string {
  const isProd = process.env.NODE_ENV === 'production'
  if (isProd && !process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET must be set in production for secure session signing.')
  }
  return process.env.SESSION_SECRET || 'bazaarwork-dev-secret-change-me'
}

export function sessionKeys() {
  const isProd = process.env.NODE_ENV === 'production'
  if (isProd && !process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET must be set in production for secure session signing.')
  }
  return sessionKeysFromEnv({
    ...process.env,
    SESSION_SECRET: process.env.SESSION_SECRET || 'bazaarwork-dev-secret-change-me',
  })
}

export async function signSessionToken(userId: string): Promise<string> {
  return issueSessionToken(userId, sessionKeys())
}

export async function verifySessionToken(token: string): Promise<VerifiedSession | null> {
  return verifySharedSessionToken(token, sessionKeys())
}

export function sessionMiddleware(): RequestHandler {
  const secret = getSessionSecret()

  const store =
    dbKind === 'pg' && pool != null
      ? new PgStore({ pool, tableName: 'user_sessions', createTableIfMissing: true })
      : undefined

  return session({
    store,
    secret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'none',
      secure: true,
      partitioned: true,
      maxAge: 1000 * 60 * 60 * 24 * 30,
    },
  })
}

/** Loads the logged-in user from a Bearer token, falling back to the session cookie only when no Bearer was sent. */
export const attachUser: RequestHandler = async (req, res, next) => {
  let userId: string | undefined
  const authHeader = req.headers.authorization
  const hasBearer = typeof authHeader === 'string' && authHeader.startsWith('Bearer ')

  if (hasBearer) {
    const token = authHeader.slice(7).trim()
    const verified = await verifySessionToken(token)
    if (verified) {
      userId = verified.userId
      req.sessionAuth = verified
      req.sessionAuthSource = 'bearer'
      if (verified.reissueToken) {
        req.reissuedSessionToken = verified.reissueToken
        res.setHeader('X-Session-Token', verified.reissueToken)
        if (req.session.userId) req.session.touch()
      }
    }
  } else if (req.session.userId) {
    userId = req.session.userId
    req.sessionAuthSource = 'cookie'
    if (!req.session.sessionVersion) {
      const secret = sessionKeys()[0]?.secret
      if (secret) req.session.sessionVersion = await cookieSessionVersion(secret, req.session.id)
    }
  }

  if (userId) {
    const user = await storage.getUser(userId)
    if (user) req.currentUser = user
    else if (req.session.userId) req.session.userId = undefined
  }
  next()
}

export const requireAuth: RequestHandler = (req, res, next) => {
  if (!req.currentUser) return res.status(401).json({ error: 'Sign in with Pi to continue.' })
  next()
}

export const requireApprovedFreelancer: RequestHandler = (req, res, next) => {
  if (!req.currentUser) return res.status(401).json({ error: 'Sign in with Pi to continue.' })
  if (!req.currentUser.isFreelancer || req.currentUser.freelancerStatus !== 'approved') {
    return res.status(403).json({ error: 'Complete freelancer onboarding and vetting before selling services.' })
  }
  next()
}
