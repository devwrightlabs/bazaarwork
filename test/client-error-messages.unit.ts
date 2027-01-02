import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import express from 'express'
import request from 'supertest'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'pglite://memory://'

const dbModule = await import('../server/db')
await dbModule.initDb()
const { apiErrorHandler } = await import('../server/apiErrorHandler')
const { createApiRouter } = await import('../server/routes')
const { sessionMiddleware } = await import('../server/auth')
const { PiAuthError } = await import('../server/pi/live')
const { clientError } = await import('../shared/apiErrors')
const worker = (await import('../cloudflare/worker')).default

let passed = 0
const originalWarn = console.warn
const originalFetch = globalThis.fetch
let warnings: unknown[][] = []

async function test(name: string, fn: () => void | Promise<void>) {
  warnings = []
  console.warn = (...args: unknown[]) => { warnings.push(args) }
  try {
    await fn()
  } finally {
    console.warn = originalWarn
    globalThis.fetch = originalFetch
  }
  passed++
  console.log('ok - ' + name)
}

function findLeaks(text: string, filename = 'sample.ts'): string[] {
  const sf = ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const caught = new Set<string>(['err', 'error', 'e', 'ex', 'exception'])
  const tainted = new Set<string>()
  const declarations: ts.VariableDeclaration[] = []

  function collect(n: ts.Node) {
    if (ts.isCatchClause(n) && n.variableDeclaration && ts.isIdentifier(n.variableDeclaration.name)) {
      caught.add(n.variableDeclaration.name.text)
    }
    if (ts.isVariableDeclaration(n)) declarations.push(n)
    ts.forEachChild(n, collect)
  }
  collect(sf)

  function unwrap(n: ts.Node): ts.Node {
    while (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n) || ts.isTypeAssertionExpression(n)) n = n.expression
    return n
  }

  function leaks(input: ts.Node): boolean {
    const n = unwrap(input)
    // These wrappers return only audited, fixed messages.
    if (ts.isCallExpression(n) && ['publicClientMessage', 'clientError'].includes(n.expression.getText(sf))) return false
    if (ts.isPropertyAccessExpression(n) && ['message', 'stack', 'detail', 'cause', 'sqlMessage'].includes(n.name.text)) {
      const owner = unwrap(n.expression).getText(sf)
      if (owner === 'client' && n.name.text === 'message') return false
      if (caught.has(owner) || tainted.has(owner) || n.name.text === 'stack') return true
      if (/(^|\.)(err|error|exception)$/i.test(owner)) return true
    }
    if (ts.isElementAccessExpression(n) && caught.has(unwrap(n.expression).getText(sf))) {
      const key = n.argumentExpression
      if (ts.isStringLiteral(key) && ['message', 'stack', 'detail', 'cause'].includes(key.text)) return true
    }
    if (ts.isIdentifier(n) && tainted.has(n.text)) {
      const p = n.parent
      if (p && ts.isPropertyAccessExpression(p) && p.name === n) return false
      if (p && ts.isPropertyAssignment(p) && p.name === n) return false
      return true
    }
    let found = false
    ts.forEachChild(n, child => { if (!found && leaks(child)) found = true })
    return found
  }

  for (let i = 0; i < 3; i++) {
    for (const d of declarations) {
      if (ts.isIdentifier(d.name) && d.initializer && leaks(d.initializer)) tainted.add(d.name.text)
      if (ts.isObjectBindingPattern(d.name) && d.initializer && caught.has(d.initializer.getText(sf))) {
        for (const el of d.name.elements) {
          const key = (el.propertyName ?? el.name).getText(sf)
          if (['message', 'stack', 'cause'].includes(key) && ts.isIdentifier(el.name)) tainted.add(el.name.text)
        }
      }
    }
  }

  const problems: string[] = []
  function check(n: ts.Node, payloads: readonly ts.Node[]) {
    if (payloads.some(leaks)) problems.push(filename + ':' + (sf.getLineAndCharacterOfPosition(n.getStart()).line + 1) + ' ' + n.getText(sf))
  }
  function excluded(status: ts.Node | undefined): boolean {
    return !!status && ts.isNumericLiteral(status) && (Number(status.text) < 400 || Number(status.text) >= 500)
  }

  function visit(n: ts.Node) {
    if (ts.isCallExpression(n)) {
      const c = n.expression
      if (ts.isPropertyAccessExpression(c) && ['json', 'send', 'end', 'write'].includes(c.name.text)) {
        let parent: ts.Node = c.expression
        let status: ts.Node | undefined
        let found = false
        while (ts.isCallExpression(parent) && ts.isPropertyAccessExpression(parent.expression)) {
          if (parent.expression.name.text === 'status') {
            found = true
            status = parent.arguments[0]
            break
          }
          parent = parent.expression.expression
        }
        if (found && !excluded(status)) check(n, n.arguments)
      } else {
        const name = ts.isIdentifier(c) ? c.text : ts.isPropertyAccessExpression(c) ? c.name.text : ''
        if (['json', 'jsonError', 'httpError', 'sendError'].includes(name)) {
          const firstCode = name !== 'json'
          const status = firstCode ? n.arguments[0] : n.arguments[1]
          const payload = firstCode ? n.arguments.slice(1) : n.arguments.slice(0, 1)
          if (status && !excluded(status)) check(n, payload)
        }
        if (c.getText(sf) === 'Object.assign' && n.arguments[0] && /Error/.test(n.arguments[0].getText(sf))) {
          check(n, n.arguments.slice(0, 2))
        }
      }
    }
    if (ts.isNewExpression(n)) {
      const name = n.expression.getText(sf)
      if (/^(PiAuthError|HttpError|ClientError)$/.test(name)) check(n, n.arguments ?? [])
      if (name === 'Response' && n.arguments?.[1]) {
        const init = n.arguments[1]
        if (ts.isObjectLiteralExpression(init)) {
          const st = init.properties.find(p => ts.isPropertyAssignment(p) && p.name.getText(sf) === 'status') as ts.PropertyAssignment | undefined
          if (st && !excluded(st.initializer)) check(n, [n.arguments[0]])
        }
      }
    }
    if (ts.isObjectLiteralExpression(n)) {
      const st = n.properties.find(p => ts.isPropertyAssignment(p) && ['status', 'statusCode'].includes(p.name.getText(sf))) as ts.PropertyAssignment | undefined
      const logging = ts.isCallExpression(n.parent) && /^console\.(warn|error|log|info|debug)$/.test(n.parent.expression.getText(sf))
      if (st && !logging && !excluded(st.initializer)) {
        check(n, n.properties.filter(p => ts.isPropertyAssignment(p) && ['error', 'message', 'details', 'body'].includes(p.name.getText(sf))))
      }
    }
    ts.forEachChild(n, visit)
  }
  visit(sf)
  return problems
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = join(dir, e.name)
    return e.isDirectory() ? sourceFiles(p) : /\.(ts|mts|js)$/.test(e.name) ? [p] : []
  })
}

const secret = 'private internal detail: SELECT * FROM private_users'
const app = express()
app.use(express.json({ limit: '1kb' }))
app.use(sessionMiddleware())
app.get('/api/test-client-error/:kind', (req, _res, next) => {
  if (req.params.kind === 'statusCode') next(Object.assign(new Error(secret), { statusCode: 409 }))
  else if (req.params.kind === 'auth') next(new PiAuthError(secret, 401))
  else next(Object.assign(new Error(secret), { status: 400 }))
})
app.use('/api', createApiRouter())
app.use('/api', apiErrorHandler)

try {
  await test('4xx responses and thrown client errors do not expose caught error messages', () => {
    const root = fileURLToPath(new URL('..', import.meta.url))
    const problems: string[] = []
    for (const f of [...sourceFiles(join(root, 'server')), join(root, 'cloudflare/worker.ts'), ...sourceFiles(join(root, 'shared'))]) {
      problems.push(...findLeaks(readFileSync(f, 'utf8'), f.slice(root.length)))
    }
    assert.deepEqual(problems, [])
  })

  await test('static audit detects direct, aliased, and destructured error text', () => {
    const bad = [
      'try {} catch (x) { res.status(400).json({ error: (x as Error).message }) }',
      'try {} catch (x) { const detail = x.message; const again = detail; return json({ error: again }, 409) }',
      'try {} catch (x) { const { message } = x; return jsonError(400, message) }',
      'try {} catch (x) { throw new PiAuthError(x.message, 401) }',
      'try {} catch (x) { throw Object.assign(new Error(x.message), { status: 403 }) }',
      'try {} catch (x) { return new Response(x.stack, { status: 400 }) }',
      'try {} catch (x) { const result = { status: 402, error: x.message } }',
    ]
    for (const sample of bad) assert.ok(findLeaks(sample).length > 0, sample)
    assert.deepEqual(findLeaks('try {} catch (x) { console.warn(x); res.status(400).json({ error: "Invalid request." }) }'), [])
  })

  await test('Express hides unknown 4xx error messages while preserving status and logging details', async () => {
    for (const [kind, status, error] of [
      ['status', 400, 'Invalid request.'],
      ['statusCode', 409, 'Request conflicts with the current state.'],
      ['auth', 401, 'Authentication required.'],
    ] as const) {
      warnings = []
      const res = await request(app).get('/api/test-client-error/' + kind)
      assert.equal(res.status, status)
      assert.deepEqual(res.body, { error })
      assert.ok(!res.text.includes(secret))
      assert.ok(JSON.stringify(warnings).includes(secret))
    }
    assert.deepEqual(clientError(Object.assign(new Error(secret), { statusCode: 422 })), { status: 422, message: 'Invalid request.' })
  })

  await test('Express replaces request parsing and decoding errors with fixed messages', async () => {
    const cases = [
      { encoding: 'gzip', type: 'application/json', body: 'not compressed', status: 400, error: 'Invalid request.' },
      { encoding: 'identity', type: 'application/json; charset=ascii', body: '{}', status: 415, error: 'Unsupported request charset.' },
      { encoding: 'weird', type: 'application/json', body: '{}', status: 415, error: 'Unsupported request encoding.' },
      { encoding: 'identity', type: 'application/json', body: '{"private-token":', status: 400, error: 'Invalid JSON request body.' },
      { encoding: 'identity', type: 'application/json', body: JSON.stringify({ value: 'x'.repeat(2000) }), status: 413, error: 'Request body is too large.' },
    ]
    for (const c of cases) {
      warnings = []
      const res = await request(app).post('/api/sellers/seller1')
        .set('Content-Type', c.type).set('Content-Encoding', c.encoding).send(c.encoding === 'identity' ? c.body : Buffer.from(c.body))
      assert.equal(res.status, c.status, c.body)
      assert.deepEqual(res.body, { error: c.error })
      assert.ok(warnings.length > 0)
      assert.ok(!JSON.stringify(warnings).includes('private-token'))
    }
    const uri = await request(app).get('/api/sellers/%E0%A4%A')
    assert.equal(uri.status, 400)
    assert.deepEqual(uri.body, { error: 'Invalid URL encoding.' })
  })

  await test('Express and Worker Pi sign-in hide upstream status and response bodies', async () => {
    globalThis.fetch = async () => new Response(secret, { status: 403, headers: { 'Content-Type': 'application/json' } })
    // Supertest communicates with local server through node:http, not global fetch.
    const expressRes = await request(app).post('/api/auth/pi').send({ accessToken: 'test-access-token' })
    assert.equal(expressRes.status, 401)
    assert.deepEqual(expressRes.body, { error: 'Pi authentication failed.' })
    assert.ok(warnings.some(w => w[0] === '[pi auth] upstream authentication failed'))

    warnings = []
    const env: any = {
      DB: {},
      ASSETS: { fetch: async () => new Response('missing', { status: 404 }) },
      SESSION_SECRET: 'local-verify-session-secret-32-chars-ok',
      PI_MODE: 'live',
    }
    const response = await worker.fetch(new Request('https://bazaarwork.test/api/auth/pi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessToken: 'test-access-token' }),
    }), env)
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), { error: 'Pi authentication failed.' })
    assert.ok(warnings.some(w => w[0] === '[pi auth] upstream authentication failed'))
  })
} finally {
  console.warn = originalWarn
  globalThis.fetch = originalFetch
  if (dbModule.pool) await dbModule.pool.end()
}

console.log('\n' + passed + ' client error message tests passed')
process.exit(0)
