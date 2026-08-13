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

export function sessionMiddleware(): RequestHandler {
  const isProd = process.env.NODE_ENV === 'production'
  if (isProd && !process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET must be set in production for secure session signing.')
  }
  const secret = process.env.SESSION_SECRET || 'bazaarwork-dev-secret-change-me'

  // Use Postgres session store when running against a real pg pool;
  // fall back to in-memory MemoryStore for pglite (dev/test).
  const store =
    dbKind === 'pg' && pool != null
      ? new PgStore({ pool, tableName: 'user_sessions', createTableIfMissing: true })
      : undefined   // express-session defaults to MemoryStore

  return session({
    store,
    secret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 1000 * 60 * 60 * 24 * 30,
    },
  })
}

/** Loads the logged-in user (if any) onto req.currentUser. */
export const attachUser: RequestHandler = async (req, _res, next) => {
  if (req.session.userId) {
    const user = await storage.getUser(req.session.userId)
    if (user) req.currentUser = user
    else req.session.userId = undefined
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
