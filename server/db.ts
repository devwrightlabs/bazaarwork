/**
 * db.ts — driver-switched database module.
 *
 * When DATABASE_URL starts with postgres(ql):// → real pg pool (production).
 * Otherwise → in-process PGlite (dev / test). No top-level await; call
 * initDb() once before any route accesses db or pool.
 *
 * ESM live-binding semantics: callers that do `import { db, pool } from './db'`
 * will always read the current value because we export `db` and `pool` as
 * reassignable `let` bindings. TypeScript strict mode forbids reassigning an
 * imported binding, but exporting module re-assigns its own let without issue.
 */

import { getTableColumns, isTable, sql } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import * as schema from '../shared/schema'
import { mkdir, readdir, readFile } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Pool } from 'pg'

const _url = process.env.DATABASE_URL ?? ''
export const dbKind: 'pg' | 'pglite' = /^postgres(ql)?:\/\//i.test(_url) ? 'pg' : 'pglite'

// These are module-level bindings reassigned inside initDb().
// Initialised to safe sentinel values; will throw descriptively before initDb() runs.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- sentinel; replaced before use
export let db: NodePgDatabase<typeof schema> = null as any
export let pool: Pool | null = null

// Timestamp columns store UTC without a time zone. Drizzle reads them as UTC,
// but PostgreSQL's DEFAULT NOW() discards the offset of the session time zone.
// Generate UTC in the database for ORM inserts, including through transaction poolers.
// This changes only runtime insert expressions, not the database schema.
function useUtcTimestampDefaults(): void {
  for (const table of Object.values(schema)) {
    if (!isTable(table)) continue
    for (const column of Object.values(getTableColumns(table))) {
      const timestamp = column as typeof column & { withTimezone?: boolean }
      if (column.columnType === 'PgTimestamp' && !timestamp.withTimezone && column.hasDefault && column.defaultFn === undefined) {
        const defaultFn = () => sql.raw("(now() AT TIME ZONE 'UTC')")
        column.defaultFn = defaultFn as unknown as typeof column.defaultFn
      }
    }
  }
}

export async function initDb(): Promise<void> {
  useUtcTimestampDefaults()
  if (dbKind === 'pg') {
    const { default: pg } = await import('pg')
    const { drizzle } = await import('drizzle-orm/node-postgres')
    const p = new pg.Pool({
      connectionString: _url,
      // Session-level UTC also covers raw SQL that uses database defaults.
      onConnect: async (client) => {
        await client.query("SET TIME ZONE 'UTC'")
      },
    })
    pool = p
    db = drizzle(p, { schema }) as NodePgDatabase<typeof schema>
    await ensureSchema()
  } else {
    const { PGlite } = await import('@electric-sql/pglite')
    const { drizzle } = await import('drizzle-orm/pglite')
    // Determine storage path.
    let dataDir: string
    if (_url.startsWith('pglite://')) {
      dataDir = _url.slice('pglite://'.length) || 'memory://'
    } else if (_url.startsWith('file:')) {
      dataDir = _url.slice('file:'.length) || '.data/pglite'
    } else if (process.env.NODE_ENV === 'test') {
      dataDir = 'memory://'
    } else {
      dataDir = '.data/pglite'
    }
    // Ensure the storage directory exists (no-op for memory://).
    if (!dataDir.startsWith('memory://')) {
      await mkdir(dataDir, { recursive: true })
    }
    const client = new PGlite(dataDir)
    pool = null
    // Cast: PgliteDatabase satisfies the NodePgDatabase interface for our purposes.
    await client.exec("SET TIME ZONE 'UTC'")
    db = drizzle(client, { schema }) as unknown as NodePgDatabase<typeof schema>
    await ensureSchema()
  }
}

export async function ensureSchema(): Promise<void> {

  const __dir = dirname(fileURLToPath(import.meta.url))
  const migrationsDir = join(__dir, '..', 'drizzle')

  let files: string[]
  try {
    const all = await readdir(migrationsDir)
    files = all.filter((f) => f.endsWith('.sql')).sort()
  } catch {
    console.warn('[db] No ./drizzle directory found; skipping schema bootstrap.')
    return
  }

  for (const file of files) {
    const raw = await readFile(join(migrationsDir, file), 'utf8')
    const statements = raw.split('--> statement-breakpoint')
    for (const stmt of statements) {
      const trimmed = stmt.trim()
      if (!trimmed) continue
      try {
        await db.execute(sql.raw(trimmed))
      } catch (err) {
        // DrizzleQueryError wraps the original PG error in `cause`.
        // Check both the wrapper message and the cause message.
        const msg = String(err)
        const causeMsg = err instanceof Error && err.cause ? String(err.cause) : ''
        // Ignore "already exists" / "duplicate" errors on repeated schema runs.
        if (/already exists|duplicate/i.test(msg) || /already exists|duplicate/i.test(causeMsg)) continue
        throw err
      }
    }
  }
  console.log(`[db] Schema ensured via ${dbKind} migration.`)
}
