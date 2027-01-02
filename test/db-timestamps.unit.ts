import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mock } from 'node:test'
import { getTableColumns, isTable, sql } from 'drizzle-orm'

process.env.NODE_ENV = 'test'

if (process.argv.includes('--pg-probe')) {
  // Verify the production driver configuration without opening a database connection.
  process.env.DATABASE_URL = 'postgres://local:local@127.0.0.1:1/local'
  const require = createRequire(import.meta.url)
  const pg = require('pg')
  let hook: ((client: any) => Promise<void>) | undefined
  pg.Pool = class {
    options: any
    constructor(options: any) {
      this.options = options
      hook = options.onConnect
    }
    async query() { return { rows: [] } }
    async end() {}
  }
  const dbModule = await import('../server/db')
  await dbModule.initDb()
  assert.equal(dbModule.dbKind, 'pg')
  assert.ok(hook)
  const queries: string[] = []
  await hook({ query: async (query: string) => { queries.push(query) } })
  assert.deepEqual(queries, ["SET TIME ZONE 'UTC'"])
  const { users } = await import('../shared/schema')
  const compiled = dbModule.db.insert(users).values({ id: 'u', piUid: 'p', username: 'u', displayName: 'u', avatar: '' }).toSQL()
  assert.ok(compiled.sql.includes("(now() AT TIME ZONE 'UTC')"), compiled.sql)
  console.log('ok - production PostgreSQL connections use UTC')
  process.exit(0)
}

process.env.DATABASE_URL = 'pglite://memory://'

function checkChild(args: string[], tz: string) {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--conditions=node', new URL(import.meta.url).pathname, ...args], {
    env: { ...process.env, TZ: tz },
    encoding: 'utf8',
    timeout: 60000,
  })
  assert.equal(result.status, 0, (result.stdout ?? '') + (result.stderr ?? ''))
}

if (!process.argv.includes('--child')) {
  checkChild(['--pg-probe'], process.env.TZ ?? 'UTC')
  console.log('ok - production PostgreSQL connections use UTC')
  for (const tz of ['America/Nassau', 'Asia/Tokyo', 'UTC']) {
    checkChild(['--child'], tz)
    console.log('ok - database timestamps are UTC with TZ=' + tz)
  }
  process.exit(0)
}

const dbModule = await import('../server/db')
await dbModule.initDb()
const { db } = dbModule
const schema = await import('../shared/schema')

let defaults = 0
let timestamps = 0
for (const table of Object.values(schema)) {
  if (!isTable(table)) continue
  for (const column of Object.values(getTableColumns(table))) {
    if (column.columnType === 'PgTimestamp' || column.columnType === 'PgTimestampString') {
      timestamps++
      const value = column.mapFromDriverValue('2027-01-01 12:00:00.123')
      assert.equal((value as Date).toISOString(), '2027-01-01T12:00:00.123Z', column.name)
      const summer = column.mapFromDriverValue('2027-07-01 12:00:00.123')
      assert.equal((summer as Date).toISOString(), '2027-07-01T12:00:00.123Z', column.name)
      if (column.hasDefault) {
        defaults++
        assert.ok(column.defaultFn, column.name + ' should generate a UTC timestamp')
      }
    }
  }
}
assert.equal(timestamps, 47)
assert.equal(defaults, 28)

for (const fixed of [Date.UTC(2027, 0, 1, 12, 0, 0, 123), Date.UTC(2027, 6, 1, 12, 0, 0, 456)]) {
  mock.timers.enable({ apis: ['Date'], now: fixed })
  const expected = new Date(fixed).toISOString()
  const suffix = String(fixed)
  const uid = 'user-' + suffix
  await db.insert(schema.users).values([
    { id: uid, piUid: 'pi-' + suffix, username: uid, displayName: uid, avatar: '' },
    { id: uid + '-2', piUid: 'pi-' + suffix + '-2', username: uid + '-2', displayName: uid, avatar: '' },
  ])

  // The ORM insert must remain UTC even if a pooled connection uses another time zone.
  await db.execute(sql.raw("SET TIME ZONE 'America/Nassau'"))
  const [inquiry] = await db.insert(schema.inquiries).values({ buyerId: uid, sellerId: uid + '-2' }).returning()
  await db.execute(sql.raw("SET TIME ZONE 'UTC'"))
  assert.equal(inquiry.createdAt.toISOString(), expected)
  assert.equal(inquiry.updatedAt.toISOString(), expected)

  await db.transaction(async tx => {
    const [message] = await tx.insert(schema.inquiryMessages).values({ inquiryId: inquiry.id, senderId: uid, body: 'Hello' }).returning()
    assert.equal(message.createdAt.toISOString(), expected)
    const rows = await tx.select().from(schema.inquiries)
    assert.equal(rows.find(row => row.id === inquiry.id)!.updatedAt.toISOString(), expected)
  })

  const rawUser = uid + '-raw'
  const raw = await (db as any).$client.query('INSERT INTO users (id, pi_uid, username, display_name, avatar) VALUES ($1, $1, $1, $2, $3) RETURNING created_at::text AS created_at', [rawUser, 'Raw', ''])
  const rawValue = String((raw as any).rows[0].created_at)
  assert.equal(new Date(rawValue.replace(' ', 'T') + 'Z').toISOString(), expected)

  const explicit = new Date(fixed - 3 * 86400000)
  const [explicitInquiry] = await db.insert(schema.inquiries).values({
    buyerId: uid, sellerId: uid + '-2', createdAt: explicit, updatedAt: explicit,
  }).returning()
  assert.equal(explicitInquiry.createdAt.toISOString(), explicit.toISOString())
  assert.equal(explicitInquiry.updatedAt.toISOString(), explicit.toISOString())
  mock.timers.reset()
}

await (db as any).$client.close()
process.exit(0)
