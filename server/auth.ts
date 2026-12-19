import crypto from 'node:crypto'
import session from 'express-session'
import connectPgSimple from 'connect-pg-simple'
import type { RequestHandler } from 'express'
import { pool, dbKind } from './db'
import { storage } from './storage'
import type { User } from '../shared/schema'

declare module 'express-session' {
  interface SessionData {
    userId?: string
  }
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      currentUser?: User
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

export function signSessionToken(userId: string): string {
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(userId).digest('hex')
  return `${userId}.${sig}`
}

export function verifySessionToken(token: string): string | null {
  const dot = token.lastIndexOf('.')
  if (dot <= 0) return null
  const userId = token.slice(0, dot)
  const expected = signSessionToken(userId)
  const a = Buffer.from(token)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return null
  return crypto.timingSafeEqual(a, b) ? userId : null
}

export function sessionMiddleware(): RequestHandler {
  const isProd = process.env.NODE_ENV === 'production'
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
      sameSite: isProd ? 'none' : 'lax',
      secure: isProd,
      maxAge: 1000 * 60 * 60 * 24 * 30,
    },
  })
}

/** Loads the logged-in user onto req.currentUser from Authorization Bearer token or session cookie. */
export const attachUser: RequestHandler = async (req, _res, next) => {
  let userId: string | undefined

  const authHeader = req.headers.authorization
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim()
    const verified = verifySessionToken(token)
    if (verified) userId = verified
  }

  if (!userId && req.session.userId) {
    userId = req.session.userId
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
