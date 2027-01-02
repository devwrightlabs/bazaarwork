// Worker inquiry endpoint tests. Runs the production Cloudflare Worker against
// an in-memory SQLite database that implements the D1 prepare/bind API.
import assert from 'node:assert/strict'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import worker from '../cloudflare/worker'

const SECRET = 'local-inquiry-test-secret-not-production'

// SQLite through Python's standard library, so the tests run on Node 20 in CI
// (node:sqlite is not available there).
class PySqlite {
  private proc: ChildProcessWithoutNullStreams
  private lines: AsyncIterator<string>
  private queue: Promise<unknown> = Promise.resolve()
  constructor() {
    this.proc = spawn('python3', [new URL('./sqlite-bridge.py', import.meta.url).pathname], { stdio: ['pipe', 'pipe', 'inherit'] })
    this.lines = createInterface({ input: this.proc.stdout })[Symbol.asyncIterator]()
  }
  call(req: Record<string, unknown>): Promise<any> {
    const run = async () => {
      this.proc.stdin.write(JSON.stringify(req) + '\n')
      const next = await this.lines.next()
      const res = JSON.parse(String(next.value))
      if (!res.ok) throw new Error(res.error)
      return res
    }
    const p = this.queue.then(run, run)
    this.queue = p.catch(() => undefined)
    return p
  }
  close() { this.proc.stdin.end(); this.proc.kill() }
}

function makeD1(db: PySqlite) {
  const wrap = (sql: string, params: unknown[] = []): any => ({
    bind(...args: unknown[]) { return wrap(sql, args.map((a) => (a === undefined ? null : a))) },
    async first() { return (await db.call({ op: 'get', sql, params })).row ?? null },
    async all() { return { results: (await db.call({ op: 'all', sql, params })).rows, success: true } },
    async run() { const r = await db.call({ op: 'run', sql, params }); return { success: true, meta: { changes: Number(r.changes) } } },
  })
  return { prepare: (sql: string) => wrap(sql) }
}

async function sign(userId: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(userId))
  return userId + '.' + Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('')
}

const schema = readFileSync(new URL('../cloudflare/d1-schema.sql', import.meta.url), 'utf8')
const sqlite = new PySqlite()
await sqlite.call({ op: 'exec', sql: schema })
const now = new Date().toISOString()
for (const [id, name] of [['buyer1', 'Buyer One'], ['seller1', 'Seller One'], ['other1', 'Other User'], ['buyer2', 'Buyer Two']]) {
  await sqlite.call({ op: 'run', sql: 'INSERT INTO users (id, pi_uid, username, display_name, avatar, created_at) VALUES (?, ?, ?, ?, ?, ?)', params: [id, 'pi-' + id, id, name, '', now] })
}
for (const [gid, sid, title] of [['gig1', 'seller1', 'Logo design'], ['gig2', 'other1', 'Other gig']]) {
  await sqlite.call({ op: 'run', sql: 'INSERT INTO gigs (id, seller_id, title, description, category, image, packages, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', params: [gid, sid, title, 'Desc', 'design', '', '{}', now] })
}

const env: any = { DB: makeD1(sqlite), ASSETS: { fetch: async () => new Response('', { status: 404 }) }, SESSION_SECRET: SECRET, PI_MODE: 'live' }

async function call(user: string | null, method: string, path: string, body?: unknown) {
  const headers: Record<string, string> = {}
  if (user) headers.authorization = 'Bearer ' + (await sign(user))
  if (body !== undefined) headers['content-type'] = 'application/json'
  const res = await worker.fetch(new Request('https://bazaarwork.test' + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined }), env)
  const text = await res.text()
  let data: any = null
  try { data = JSON.parse(text) } catch { data = text }
  return { status: res.status, data }
}

const count = async (table: string) => Number((await sqlite.call({ op: 'get', sql: `SELECT COUNT(*) AS n FROM ${table}` })).row.n)
let passed = 0
async function test(name: string, fn: () => Promise<void>) {
  await fn()
  passed++
  console.log('ok  ' + name)
}

let draftId = ''
let threadId = ''

await test('unauthenticated inquiry requests are rejected', async () => {
  for (const [m, p] of [['GET', '/api/inquiries'], ['POST', '/api/inquiries'], ['GET', '/api/inquiries/x/messages'], ['POST', '/api/inquiries/x/messages']] as const) {
    const r = await call(null, m, p, m === 'POST' ? {} : undefined)
    assert.equal(r.status, 401, m + ' ' + p)
  }
})

await test('opening the chat (POST without a message) creates no thread', async () => {
  const r = await call('buyer1', 'POST', '/api/inquiries', { sellerId: 'seller1', gigId: 'gig1' })
  assert.equal(r.status, 200)
  assert.ok(String(r.data.inquiry.id).startsWith('inqdraft_'), 'expected a pending draft id')
  assert.equal(r.data.message, null)
  draftId = r.data.inquiry.id
  assert.equal(await count('inquiries'), 0)
  const g = await call('buyer1', 'GET', `/api/inquiries/${encodeURIComponent(draftId)}/messages`)
  assert.equal(g.status, 200)
  assert.deepEqual(g.data.messages, [])
  assert.equal(await count('inquiries'), 0)
  const list = await call('buyer1', 'GET', '/api/inquiries')
  assert.equal(list.status, 200)
  assert.deepEqual(list.data.inquiries, [])
})

await test('another user cannot read or write a pending draft', async () => {
  const g = await call('other1', 'GET', `/api/inquiries/${encodeURIComponent(draftId)}/messages`)
  assert.equal(g.status, 403)
  const p = await call('seller1', 'POST', `/api/inquiries/${encodeURIComponent(draftId)}/messages`, { body: 'hi' })
  assert.equal(p.status, 403)
  const tampered = draftId.slice(0, -1) + (draftId.endsWith('0') ? '1' : '0')
  const t = await call('buyer1', 'GET', `/api/inquiries/${encodeURIComponent(tampered)}/messages`)
  assert.equal(t.status, 404)
  assert.equal(await count('inquiries'), 0)
})

await test('first send creates the thread and stores the message (contact info redacted)', async () => {
  const r = await call('buyer1', 'POST', `/api/inquiries/${encodeURIComponent(draftId)}/messages`, { body: 'Can you deliver in 2 days? Email me at buyer@example.com' })
  assert.equal(r.status, 201)
  assert.equal(await count('inquiries'), 1)
  assert.equal(await count('inquiry_messages'), 1)
  threadId = r.data.message.inquiryId
  assert.ok(!threadId.startsWith('inqdraft_'))
  assert.equal(r.data.contactRedacted, true)
  assert.ok(!String(r.data.message.body).includes('buyer@example.com'))
  const row = (await sqlite.call({ op: 'get', sql: 'SELECT buyer_id, seller_id, gig_id FROM inquiries' })).row as Record<string, unknown>
  assert.deepEqual([row.buyer_id, row.seller_id, row.gig_id], ['buyer1', 'seller1', 'gig1'])
})

await test('later sends from the same draft id append to the same thread', async () => {
  const r = await call('buyer1', 'POST', `/api/inquiries/${encodeURIComponent(draftId)}/messages`, { body: 'Also, do you include source files?' })
  assert.equal(r.status, 201)
  assert.equal(r.data.message.inquiryId, threadId)
  assert.equal(await count('inquiries'), 1)
})

await test('seller can read and reply; both see the thread in their list', async () => {
  const g = await call('seller1', 'GET', `/api/inquiries/${threadId}/messages`)
  assert.equal(g.status, 200)
  assert.equal(g.data.messages.length, 2)
  const p = await call('seller1', 'POST', `/api/inquiries/${threadId}/messages`, { body: 'Yes, 2 days works.' })
  assert.equal(p.status, 201)
  for (const u of ['buyer1', 'seller1']) {
    const list = await call(u, 'GET', '/api/inquiries')
    assert.equal(list.status, 200)
    assert.equal(list.data.inquiries.length, 1)
    assert.equal(list.data.inquiries[0].id, threadId)
    assert.equal(list.data.inquiries[0].messageCount, 3)
    assert.equal(list.data.inquiries[0].lastMessage.body, 'Yes, 2 days works.')
    assert.equal(list.data.inquiries[0].gig.title, 'Logo design')
    assert.ok(list.data.inquiries[0].seller.displayName)
    assert.equal(list.data.inquiries[0].seller.piUid, undefined)
  }
  const other = await call('other1', 'GET', '/api/inquiries')
  assert.deepEqual(other.data.inquiries, [])
})

await test('a third user cannot read or write the thread', async () => {
  const g = await call('other1', 'GET', `/api/inquiries/${threadId}/messages`)
  assert.equal(g.status, 403)
  const p = await call('other1', 'POST', `/api/inquiries/${threadId}/messages`, { body: 'let me in' })
  assert.equal(p.status, 403)
  assert.equal(await count('inquiry_messages'), 3)
  const missing = await call('buyer1', 'GET', '/api/inquiries/nope/messages')
  assert.equal(missing.status, 404)
})

await test('reopening the chat returns the existing thread without creating another', async () => {
  const r = await call('buyer1', 'POST', '/api/inquiries', { sellerId: 'seller1', gigId: 'gig1' })
  assert.equal(r.status, 200)
  assert.equal(r.data.inquiry.id, threadId)
  assert.equal(await count('inquiries'), 1)
})

await test('PR #7 flow: first send via POST /api/inquiries with a message creates the thread', async () => {
  const before = await count('inquiries')
  const r = await call('buyer2', 'POST', '/api/inquiries', { sellerId: 'seller1', gigId: 'gig1', message: 'Do you offer revisions?', attachments: [] })
  assert.equal(r.status, 201)
  assert.ok(r.data.message)
  assert.equal(r.data.message.body, 'Do you offer revisions?')
  assert.equal(await count('inquiries'), before + 1)
  const again = await call('buyer2', 'POST', '/api/inquiries', { sellerId: 'seller1', gigId: 'gig1', message: 'And rush delivery?' })
  assert.equal(again.status, 201)
  assert.equal(again.data.inquiry.id, r.data.inquiry.id)
  assert.equal(await count('inquiries'), before + 1)
})

await test('validation: self inquiry, unknown seller, gig of another seller, empty message', async () => {
  assert.equal((await call('seller1', 'POST', '/api/inquiries', { sellerId: 'seller1' })).status, 400)
  assert.equal((await call('buyer1', 'POST', '/api/inquiries', { sellerId: 'ghost' })).status, 404)
  assert.equal((await call('buyer1', 'POST', '/api/inquiries', { sellerId: 'seller1', gigId: 'gig2' })).status, 400)
  assert.equal((await call('buyer1', 'POST', `/api/inquiries/${threadId}/messages`, { body: '   ' })).status, 400)
  assert.equal((await call('buyer1', 'POST', `/api/inquiries/${threadId}/messages`, { body: 'x', attachments: 'bad' })).status, 400)
})

await test('profile contact without a gig reuses the existing gig thread', async () => {
  const before = await count('inquiries')
  const open = await call('buyer1', 'POST', '/api/inquiries', { sellerId: 'seller1' })
  assert.equal(open.status, 200)
  assert.equal(open.data.inquiry.id, threadId)
  const sellerSide = await call('seller1', 'POST', '/api/inquiries', { sellerId: 'buyer1' })
  assert.equal(sellerSide.status, 200)
  assert.equal(sellerSide.data.inquiry.id, threadId)
  const send = await call('buyer1', 'POST', '/api/inquiries', { sellerId: 'seller1', message: 'Following up from your profile' })
  assert.equal(send.status, 201)
  assert.equal(send.data.inquiry.id, threadId)
  assert.equal(await count('inquiries'), before)
})

await test('signed-in unrelated user cannot list, read, or write buyer and seller threads', async () => {
  const list = await call('other1', 'GET', '/api/inquiries')
  assert.equal(list.status, 200)
  assert.ok(list.data.inquiries.every((inq: any) => inq.buyerId === 'other1' || inq.sellerId === 'other1'))
  assert.ok(!list.data.inquiries.some((inq: any) => inq.id === threadId))
  assert.equal((await call('buyer2', 'GET', `/api/inquiries/${threadId}/messages`)).status, 403)
  assert.equal((await call('buyer2', 'POST', `/api/inquiries/${threadId}/messages`, { body: 'intrude' })).status, 403)
})

await test('missing inquiry tables return a clear unavailable error', async () => {
  const broken = new PySqlite()
  await broken.call({ op: 'exec', sql: schema })
  await broken.call({ op: 'run', sql: 'INSERT INTO users (id, pi_uid, username, display_name, avatar, created_at) VALUES (?, ?, ?, ?, ?, ?)', params: ['buyer1', 'pi-b', 'b', 'B', '', now] })
  await broken.call({ op: 'drop', tables: ['inquiry_messages', 'inquiries'] })
  const saved = env.DB
  env.DB = makeD1(broken)
  try {
    const r = await call('buyer1', 'GET', '/api/inquiries')
    assert.equal(r.status, 503)
    assert.equal(r.data.code, 'INQUIRIES_UNAVAILABLE')
  } finally {
    env.DB = saved
    broken.close()
  }
})


await test('missing SESSION_SECRET rejects sign-in and inquiry drafts instead of using a built-in secret', async () => {
  const saved = env.SESSION_SECRET
  // A token signed with the old built-in fallback must not be trusted.
  const fallback = 'bazaarwork-cf-session-secret'
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(fallback), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('buyer1'))
  const forged = 'buyer1.' + Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('')
  const before = await count('inquiries')
  const realFetch = globalThis.fetch
  let piCalls = 0
  globalThis.fetch = (async () => { piCalls++; return new Response(JSON.stringify({ uid: 'pi-buyer1', username: 'buyer1' }), { status: 200 }) }) as typeof fetch
  try {
    for (const missing of [undefined, '', '   ']) {
      if (missing === undefined) delete env.SESSION_SECRET
      else env.SESSION_SECRET = missing
      for (const path of ['/api/auth/pi', '/api/auth/login']) {
        const res = await worker.fetch(new Request('https://bazaarwork.test' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accessToken: 'local-test-token' }) }), env)
        const data: any = await res.json().catch(() => null)
        assert.equal(res.status, 503, path + ' should be refused when SESSION_SECRET is missing')
        assert.equal(data?.sessionToken, undefined)
        assert.equal(res.headers.get('set-cookie'), null)
      }
      const draft = await worker.fetch(new Request('https://bazaarwork.test/api/inquiries', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + forged }, body: JSON.stringify({ sellerId: 'seller1', gigId: 'gig1' }) }), env)
      assert.ok(draft.status === 401 || draft.status === 503, 'draft open rejected, got ' + draft.status)
      const draftBody: any = await draft.json().catch(() => null)
      assert.equal(draftBody?.inquiry, undefined)
      const send = await worker.fetch(new Request('https://bazaarwork.test/api/inquiries', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + forged }, body: JSON.stringify({ sellerId: 'seller1', gigId: 'gig1', message: 'hello' }) }), env)
      assert.ok(send.status === 401 || send.status === 503, 'inquiry send rejected, got ' + send.status)
      const me = await worker.fetch(new Request('https://bazaarwork.test/api/auth/me', { headers: { authorization: 'Bearer ' + forged } }), env)
      const meBody: any = await me.json().catch(() => null)
      assert.equal(meBody?.user ?? null, null, 'fallback-signed session is not trusted')
    }
    assert.equal(piCalls, 0, 'sign-in refused before contacting Pi')
    assert.equal(await count('inquiries'), before)
  } finally {
    globalThis.fetch = realFetch
    env.SESSION_SECRET = saved
  }
  // With the test secret restored, the same draft flow works again.
  const ok = await call('buyer1', 'POST', '/api/inquiries', { sellerId: 'seller1', gigId: 'gig1' })
  assert.equal(ok.status, 200)
})

await test('attachment URLs must be https or a supported data type', async () => {
  const open = await call('buyer2', 'POST', '/api/inquiries', { sellerId: 'seller1', gigId: 'gig1' })
  assert.equal(open.status, 200)
  const id = open.data.inquiry.id as string
  const bad = [
    { name: 'x.html', mimeType: 'text/html', size: 10, url: 'data:text/html;base64,PGh0bWw+' },
    { name: 'x.svg', mimeType: 'image/svg+xml', size: 10, url: 'data:image/svg+xml;base64,PHN2Zz4=' },
    { name: 'x.png', mimeType: 'image/png', size: 10, url: 'javascript:alert(1)' },
    { name: 'x.png', mimeType: 'image/png', size: 10, url: 'http://example.com/x.png' },
    { name: 'x.txt', mimeType: 'text/plain', size: 10, url: 'data:text/html,hello' },
  ]
  for (const a of bad) {
    const r = await call('buyer2', 'POST', '/api/inquiries/' + id + '/messages', { body: 'see file', attachments: [a] })
    assert.equal(r.status, 400, 'rejected ' + a.url.slice(0, 30))
  }
  const good = [
    { name: 'brief.pdf', mimeType: 'application/pdf', size: 10, url: 'data:application/pdf;base64,JVBERi0=' },
    { name: 'photo.png', mimeType: 'image/png', size: 10, url: 'data:image/png;base64,iVBORw0KGgo=' },
    { name: 'notes.md', mimeType: 'application/octet-stream', size: 10, url: 'data:application/octet-stream;base64,IyBub3Rlcw==' },
    { name: 'link.txt', mimeType: 'text/plain', size: 0, url: 'https://example.com/brief.txt' },
  ]
  for (const a of good) {
    const r = await call('buyer2', 'POST', '/api/inquiries/' + id + '/messages', { body: 'see file', attachments: [a] })
    assert.equal(r.status, 201, 'accepted ' + a.name + ' ' + JSON.stringify(r.data))
  }
})

await test('concurrent first messages share one conversation', async () => {
  const before = Number((await sqlite.call({ op: 'get', sql: "SELECT COUNT(*) AS n FROM inquiries WHERE (buyer_id = 'other1' AND seller_id = 'seller1') OR (buyer_id = 'seller1' AND seller_id = 'other1')" })).row.n)
  assert.equal(before, 0)
  const opened = await call('other1', 'POST', '/api/inquiries', { sellerId: 'seller1' })
  assert.equal(opened.status, 200)
  const draft = opened.data.inquiry.id as string
  assert.ok(draft.startsWith('inqdraft_'))
  const results = await Promise.all([
    call('other1', 'POST', '/api/inquiries/' + draft + '/messages', { body: 'first from tab A' }),
    call('other1', 'POST', '/api/inquiries/' + draft + '/messages', { body: 'first from tab B' }),
    call('other1', 'POST', '/api/inquiries', { sellerId: 'seller1', message: 'first from profile contact' }),
  ])
  for (const r of results) assert.equal(r.status, 201, JSON.stringify(r.data))
  const threads = (await sqlite.call({ op: 'all', sql: "SELECT id FROM inquiries WHERE (buyer_id = 'other1' AND seller_id = 'seller1') OR (buyer_id = 'seller1' AND seller_id = 'other1')" })).rows
  assert.equal(threads.length, 1, 'concurrent first messages must not split the conversation')
  const msgs = Number((await sqlite.call({ op: 'get', sql: 'SELECT COUNT(*) AS n FROM inquiry_messages WHERE inquiry_id = ?', params: [threads[0].id] })).row.n)
  assert.equal(msgs, 3)
  const ids = new Set(results.map((r) => r.data.message?.inquiryId ?? r.data.inquiry?.id))
  assert.deepEqual([...ids], [threads[0].id])
})

await test('malformed thread id returns 404 instead of 500', async () => {
  for (const bad of ['%E0%A4%A', '%', '%ZZ']) {
    for (const method of ['GET', 'POST']) {
      const r = await call('buyer1', method, '/api/inquiries/' + bad + '/messages', method === 'POST' ? { body: 'hi' } : undefined)
      assert.equal(r.status, 404, method + ' ' + bad + ' got ' + r.status)
    }
  }
})


await test('stored attachments with unsafe URLs are dropped when messages are displayed', async () => {
  const stored = [
    { name: 'brief.pdf', mimeType: 'application/pdf', size: 10, url: 'data:application/pdf;base64,JVBERi0=' },
    { name: 'link.txt', mimeType: 'text/plain', size: 0, url: 'https://example.com/brief.txt' },
    { name: 'evil.png', mimeType: 'image/png', size: 10, url: 'javascript:alert(1)' },
    { name: 'page.html', mimeType: 'text/html', size: 10, url: 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==' },
    { name: 'pic.svg', mimeType: 'image/svg+xml', size: 10, url: 'data:image/svg+xml;base64,PHN2Zz4=' },
    { name: 'plain.png', mimeType: 'image/png', size: 10, url: 'http://example.com/x.png' },
    { name: 'creds.txt', mimeType: 'text/plain', size: 0, url: 'https://user:pass@example.com/brief.txt' },
    'not-an-object',
  ]
  const msgId = 'imsg_legacy_unsafe'
  await sqlite.call({
    op: 'run',
    sql: 'INSERT INTO inquiry_messages (id, inquiry_id, sender_id, body, attachments, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    params: [msgId, threadId, 'seller1', 'legacy attachments', JSON.stringify(stored), new Date().toISOString()],
  })
  const read = await call('buyer1', 'GET', '/api/inquiries/' + threadId + '/messages')
  assert.equal(read.status, 200)
  const msg = read.data.messages.find((m: any) => m.id === msgId)
  assert.ok(msg, 'legacy message returned')
  assert.deepEqual(msg.attachments.map((a: any) => a.name), ['brief.pdf', 'link.txt'])
  const list = await call('buyer1', 'GET', '/api/inquiries')
  assert.equal(list.status, 200)
  const thread = list.data.inquiries.find((i: any) => i.id === threadId)
  assert.ok(thread, 'thread listed')
  if (thread.lastMessage?.id === msgId) {
    assert.deepEqual(thread.lastMessage.attachments.map((a: any) => a.name), ['brief.pdf', 'link.txt'])
  }
  const sellerRead = await call('seller1', 'GET', '/api/inquiries/' + threadId + '/messages')
  const sellerMsg = sellerRead.data.messages.find((m: any) => m.id === msgId)
  assert.deepEqual(sellerMsg.attachments.map((a: any) => a.name), ['brief.pdf', 'link.txt'])
  // The stored row itself is left unchanged; only the displayed copy is filtered.
  const row = (await sqlite.call({ op: 'get', sql: 'SELECT attachments FROM inquiry_messages WHERE id = ?', params: [msgId] })).row
  assert.equal(JSON.parse(row.attachments).length, stored.length)
})

await test('stored attachments that are not a list display as no attachments', async () => {
  const msgId = 'imsg_legacy_bad_json'
  await sqlite.call({
    op: 'run',
    sql: 'INSERT INTO inquiry_messages (id, inquiry_id, sender_id, body, attachments, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    params: [msgId, threadId, 'seller1', 'bad attachments json', '{"url":"javascript:alert(1)"}', new Date().toISOString()],
  })
  const read = await call('buyer1', 'GET', '/api/inquiries/' + threadId + '/messages')
  const msg = read.data.messages.find((m: any) => m.id === msgId)
  assert.deepEqual(msg.attachments, [])
})

await test('session signatures are checked in full and tampered tokens are rejected', async () => {
  const good = await sign('buyer1')
  const me = async (token: string, cookie = false) => {
    const headers: Record<string, string> = cookie ? { cookie: 'bw_sid=' + token } : { authorization: 'Bearer ' + token }
    const res = await worker.fetch(new Request('https://bazaarwork.test/api/auth/me', { headers }), env)
    const data: any = await res.json().catch(() => null)
    return data?.user?.id ?? null
  }
  assert.equal(await me(good), 'buyer1')
  assert.equal(await me(good, true), 'buyer1')
  const dot = good.lastIndexOf('.')
  const sig = good.slice(dot + 1)
  const flip = (hex: string, i: number) => hex.slice(0, i) + (hex[i] === '0' ? '1' : '0') + hex.slice(i + 1)
  for (const i of [0, 1, 31, 63]) {
    const bad = good.slice(0, dot + 1) + flip(sig, i)
    assert.equal(await me(bad), null, 'tampered signature at ' + i)
    assert.equal(await me(bad, true), null, 'tampered cookie signature at ' + i)
  }
  assert.equal(await me(good.slice(0, -1)), null, 'short signature')
  assert.equal(await me(good + '0'), null, 'long signature')
  assert.equal(await me('seller1' + good.slice(dot)), null, 'signature of another user')
  // Source check: the comparison no longer uses === on the signature.
  const src = readFileSync(new URL('../cloudflare/worker.ts', import.meta.url), 'utf8')
  const shared = readFileSync(new URL('../shared/sessionToken.ts', import.meta.url), 'utf8')
  assert.ok(shared.includes('crypto.subtle.verify'))
  assert.ok(src.includes('verifySessionToken'))
  assert.ok(!src.includes('expected === cookieVal'))
  assert.ok(src.includes('signaturesMatch(await inquiryDraftSignature(payload, secret), sig)'))
})

await test('tampered inquiry draft ids are rejected', async () => {
  const draftOpen = await call('buyer1', 'POST', '/api/inquiries', { sellerId: 'other1' })
  assert.equal(draftOpen.status, 200)
  const id = draftOpen.data.inquiry.id as string
  if (id.startsWith('inqdraft_')) {
    const tampered = id.slice(0, -1) + (id.endsWith('0') ? '1' : '0')
    const r = await call('buyer1', 'GET', '/api/inquiries/' + tampered + '/messages')
    assert.equal(r.status, 404)
    const ok = await call('buyer1', 'GET', '/api/inquiries/' + id + '/messages')
    assert.equal(ok.status, 200)
  } else {
    // Thread already exists, so the draft path is not exercised here.
    assert.ok(id.startsWith('inq_'))
  }
})

await test('seller profile API distinguishes an existing seller from a missing one', async () => {
  for (const kind of ['sellers', 'users']) {
    const ok = await call(null, 'GET', '/api/' + kind + '/seller1')
    assert.equal(ok.status, 200)
    assert.equal(ok.data.user.id, 'seller1')
    for (const id of ['1', 'does-not-exist']) {
      const missing = await call(null, 'GET', '/api/' + kind + '/' + id)
      assert.equal(missing.status, 404)
      assert.equal(missing.data.error, 'User not found.')
    }
  }
})

await test('seller profile API returns a generic 503 when the database fails', async () => {
  const original = env.DB
  const originalError = console.error
  const failure = new Error('raw internal database detail: private_users')
  const logs: unknown[][] = []
  console.error = (...args: unknown[]) => { logs.push(args) }
  try {
    for (const kind of ['sellers', 'users']) {
      for (const stage of ['initial', 'secondary', 'session']) {
        logs.length = 0
        env.DB = {
          prepare(sql: string) {
            if (stage !== 'secondary' || !/FROM users WHERE id\s*=/i.test(sql)) throw failure
            return original.prepare(sql)
          },
        }
        const headers: Record<string, string> = {}
        if (stage === 'session') headers.authorization = 'Bearer ' + await sign('buyer1')
        const res = await worker.fetch(new Request('https://bazaarwork.test/api/' + kind + '/seller1', { headers }), env)
        const text = await res.text()
        assert.equal(res.status, 503, kind + ' ' + stage)
        assert.equal(res.headers.get('retry-after'), '30')
        assert.deepEqual(JSON.parse(text), { error: 'Service temporarily unavailable' })
        assert.ok(!text.includes('raw internal'))
        assert.ok(logs.some((args) => args.includes(failure)), 'server logs the real error')
      }
    }

    env.DB = { prepare() { throw failure } }
    logs.length = 0
    const other = await call(null, 'GET', '/api/categories')
    assert.equal(other.status, 500)
    assert.deepEqual(other.data, { error: 'Unexpected server error.' })
    assert.ok(logs.some((args) => args.includes(failure)))

    env.DB = original
    const validation = await call(null, 'GET', '/api/gigs?sort=invalid')
    assert.equal(validation.status, 400)
    assert.deepEqual(validation.data, { error: 'Invalid sort parameter.' })
  } finally {
    env.DB = original
    console.error = originalError
  }
})

await test('seller page HTML returns 404 for missing sellers, 200 for existing sellers, and 503 on database errors', async () => {
  const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const originalAssets = env.ASSETS
  const originalDb = env.DB
  const writes: string[] = []
  env.ASSETS = { fetch: async () => new Response(indexHtml, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }) }
  env.DB = {
    prepare(sql: string) {
      if (!/^\s*(SELECT|PRAGMA)\b/i.test(sql)) writes.push(sql)
      return originalDb.prepare(sql)
    },
  }
  const get = (path: string) => worker.fetch(new Request('https://bazaarwork.test' + path, { headers: { Accept: 'text/html' } }), env)
  try {
    for (const path of ['/seller/does-not-exist', '/seller/1', '/seller/does-not-exist/']) {
      const res = await get(path)
      const html = await res.text()
      assert.equal(res.status, 404, path)
      assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow', path)
      assert.ok(html.includes('<meta name="robots" content="noindex, nofollow">'), path)
      assert.ok(!html.includes('rel="canonical"'), path)
    }
    const valid = await get('/seller/seller1')
    assert.equal(valid.status, 200)
    assert.equal(valid.headers.get('x-robots-tag'), null)
    assert.ok((await valid.text()).includes('rel="canonical"'))
    assert.deepEqual(writes, [])

    env.DB = { prepare() { throw new Error('database unavailable') } }
    for (const path of ['/seller/seller1', '/seller/seller1/']) {
      const transient = await get(path)
      const html = await transient.text()
      assert.equal(transient.status, 503, path)
      assert.equal(transient.headers.get('retry-after'), '30', path)
      assert.equal(transient.headers.get('x-robots-tag'), 'noindex, nofollow', path)
      assert.equal(transient.headers.get('cache-control'), 'no-store', path)
      assert.ok(html.includes('<meta name="robots" content="noindex, nofollow">'), path)
      assert.ok(!html.includes('rel="canonical"'), path)
    }
    env.DB = { prepare() { return { bind() { return { async first() { throw new Error('lookup failed') } } } } } }
    const lookupError = await get('/seller/seller1')
    assert.equal(lookupError.status, 503)
    assert.equal(lookupError.headers.get('retry-after'), '30')

    env.DB = originalDb
    const recovered = await get('/seller/seller1')
    assert.equal(recovered.status, 200)
    assert.equal(recovered.headers.get('retry-after'), null)
  } finally {
    env.ASSETS = originalAssets
    env.DB = originalDb
  }
})

await test('Worker catalog, gig detail and seller JSON include delivery stats and preserve null scores', async () => {
  const addOrder = async (id: string, funded: string, delivered: string) => {
    await sqlite.call({
      op: 'run',
      sql: "INSERT INTO orders (id, gig_id, buyer_id, seller_id, package_tier, title, amount_pi, delivery_days, status, created_at, funded_at, delivered_at) VALUES (?, 'gig1', 'buyer1', 'seller1', 'basic', 'Logo design', 10, 2, 'completed', ?, ?, ?)",
      params: [id, funded, funded, delivered],
    })
  }
  const scores = async () => {
    const catalog = await call(null, 'GET', '/api/gigs')
    const detail = await call(null, 'GET', '/api/gigs/gig1')
    const profile = await call(null, 'GET', '/api/sellers/seller1')
    for (const r of [catalog, detail, profile]) assert.equal(r.status, 200)
    return [
      catalog.data.find((g: any) => g.id === 'gig1').seller,
      detail.data.seller,
      profile.data.user,
      profile.data.gigs[0].seller,
    ].map((u: any) => ({
      score: u.onTimeDeliveryScore,
      delivered: u.totalDeliveredOrders,
    }))
  }
  const expectAll = async (score: number | null, delivered: number) => {
    assert.deepEqual(await scores(), Array.from({ length: 4 }, () => ({ score, delivered })))
  }
  try {
    await expectAll(null, 0)
    await addOrder('delivery-unknown', 'invalid', '2026-12-02T00:00:00Z')
    await expectAll(null, 1)
    await sqlite.call({ op: 'run', sql: "DELETE FROM orders WHERE id = 'delivery-unknown'" })
    await addOrder('delivery-late', '2026-12-01T00:00:00Z', '2026-12-05T00:00:00Z')
    await expectAll(0, 1)
    await addOrder('delivery-early', '2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z')
    await expectAll(50, 2)
    const other = await call(null, 'GET', '/api/sellers/other1')
    assert.equal(other.status, 200)
    assert.equal(other.data.user.onTimeDeliveryScore, null)
    assert.equal(other.data.user.totalDeliveredOrders, 0)
    const sorted = await call(null, 'GET', '/api/gigs?sort=on_time')
    assert.equal(sorted.status, 200)
    assert.deepEqual(sorted.data.map((g: any) => g.id), ['gig1', 'gig2'])
    await sqlite.call({ op: 'run', sql: "UPDATE orders SET delivered_at = '2026-12-05T00:00:00Z' WHERE id LIKE 'delivery-%'" })
    const zero = await call(null, 'GET', '/api/gigs?sort=on_time')
    assert.equal(zero.status, 200)
    assert.deepEqual(zero.data.map((g: any) => [g.id, g.seller.onTimeDeliveryScore]), [['gig1', 0], ['gig2', null]])
  } finally {
    await sqlite.call({ op: 'run', sql: "DELETE FROM orders WHERE id LIKE 'delivery-%'" })
  }
})

console.log(`\n${passed} worker inquiry tests passed`)
sqlite.close()
