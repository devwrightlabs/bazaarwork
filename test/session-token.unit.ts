import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import express from 'express'
import request from 'supertest'
import {
  CURRENT_SESSION_KID,
  LEGACY_SESSION_CUTOFF_MS,
  SESSION_TTL_SECONDS,
  issueSessionToken,
  sessionKeysFromEnv,
  verifySessionToken,
} from '../shared/sessionToken'
import { cookieMutationAllowed } from '../shared/csrf'

const secret = 'session-token-test-secret'
const keys = sessionKeysFromEnv({ SESSION_SECRET: secret })
const now = Date.parse('2027-01-02T00:00:00.000Z')

function legacy(userId: string, key = secret) {
  return userId + '.' + crypto.createHmac('sha256', key).update(userId).digest('hex')
}

function decodePayload(token: string) {
  const part = token.split('.')[2]
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as { sub: string; jti: string; iat: number; exp: number }
}

let passed = 0
async function test(name: string, fn: () => Promise<void> | void) {
  await fn()
  passed++
  console.log('ok - ' + name)
}

await test('two sign-ins by the same user produce different tokens', async () => {
  const a = await issueSessionToken('user-1', keys, now)
  const b = await issueSessionToken('user-1', keys, now)
  assert.notEqual(a, b)
  const pa = decodePayload(a)
  const pb = decodePayload(b)
  assert.notEqual(pa.jti, pb.jti)
  assert.equal(Buffer.from(pa.jti, 'base64url').length, 16)
  assert.equal(a.split('.')[0], 'v1')
  assert.equal(a.split('.')[1], CURRENT_SESSION_KID)
  assert.equal(pa.exp - pa.iat, SESSION_TTL_SECONDS)
  assert.equal((await verifySessionToken(a, keys, now))?.userId, 'user-1')
})

await test('tampered, expired, future iat, unknown kid, and wrong version are rejected', async () => {
  const token = await issueSessionToken('user-1', keys, now)
  const parts = token.split('.')
  const tampered = parts.slice(0, 3).join('.') + '.' + (parts[3][0] === 'A' ? 'B' : 'A') + parts[3].slice(1)
  assert.equal(await verifySessionToken(tampered, keys, now), null)

  const payload = decodePayload(token)
  const expiredNow = (payload.exp + 1) * 1000
  assert.equal(await verifySessionToken(token, keys, expiredNow), null)

  const future = await issueSessionToken('user-1', keys, now + 120_000)
  assert.equal(await verifySessionToken(future, keys, now), null)
  const skewed = await issueSessionToken('user-1', keys, now + 30_000)
  assert.equal((await verifySessionToken(skewed, keys, now))?.userId, 'user-1')

  const unknown = ['v1', 'missing', parts[2], parts[3]].join('.')
  assert.equal(await verifySessionToken(unknown, keys, now), null)

  const wrongVersion = ['v2', parts[1], parts[2], parts[3]].join('.')
  assert.equal(await verifySessionToken(wrongVersion, keys, now), null)
})

await test('previous kid remains valid after rotation', async () => {
  const rotated = sessionKeysFromEnv({
    SESSION_SECRET: 'new-secret',
    SESSION_KEY_ID: '2',
    SESSION_SECRET_PREVIOUS: secret,
    SESSION_KEY_ID_PREVIOUS: '1',
  })
  const old = await issueSessionToken('user-1', keys, now)
  assert.equal((await verifySessionToken(old, rotated, now))?.kid, '1')
  const fresh = await issueSessionToken('user-1', rotated, now)
  assert.equal(fresh.split('.')[1], '2')
  assert.equal((await verifySessionToken(fresh, rotated, now))?.kid, '2')
  assert.equal(await verifySessionToken(old, sessionKeysFromEnv({ SESSION_SECRET: 'new-secret', SESSION_KEY_ID: '2' }), now), null)
})

await test('legacy token is accepted before the cutoff and rejected after it', async () => {
  const token = legacy('user-1')
  assert.equal(LEGACY_SESSION_CUTOFF_MS, Date.parse('2027-01-12T00:00:00.000Z'))
  assert.equal((await verifySessionToken(token, keys, Date.parse('2027-01-08T00:00:00.000Z')))?.legacy, true)
  const before = await verifySessionToken(token, keys, LEGACY_SESSION_CUTOFF_MS - 1)
  assert.equal(before?.userId, 'user-1')
  assert.equal(before?.legacy, true)
  assert.ok(before?.reissueToken?.startsWith('v1.'))
  assert.equal(await verifySessionToken(token, keys, LEGACY_SESSION_CUTOFF_MS), null)
  assert.equal(await verifySessionToken(token, keys, LEGACY_SESSION_CUTOFF_MS + 1), null)
})

await test('legacy token is reissued as a stable new-format token', async () => {
  const token = legacy('user-1')
  const first = await verifySessionToken(token, keys, now)
  const second = await verifySessionToken(token, keys, now + 1000)
  assert.ok(first?.reissueToken)
  assert.equal(first?.reissueToken, second?.reissueToken)
  const upgraded = await verifySessionToken(first!.reissueToken!, keys, now)
  assert.equal(upgraded?.legacy, false)
  assert.equal(upgraded?.userId, 'user-1')
  assert.equal(upgraded?.sessionVersion, first?.sessionVersion)
})

await test('constant-time comparison is the path actually used', async () => {
  const token = await issueSessionToken('user-1', keys, now)
  const original = crypto.subtle.verify.bind(crypto.subtle)
  let calls = 0
  crypto.subtle.verify = ((...args: Parameters<SubtleCrypto['verify']>) => {
    calls++
    return original(...args)
  }) as SubtleCrypto['verify']
  try {
    assert.equal((await verifySessionToken(token, keys, now))?.userId, 'user-1')
    assert.ok(calls > 0, 'crypto.subtle.verify was not used')
    const legacyCalls = calls
    assert.equal((await verifySessionToken(legacy('user-1'), keys, now))?.legacy, true)
    assert.ok(calls > legacyCalls, 'legacy verification did not use crypto.subtle.verify')
  } finally {
    crypto.subtle.verify = original
  }
})

await test('cookie mutation guard rules', () => {
  assert.equal(cookieMutationAllowed({ method: 'POST', path: '/api/me/profile', origin: 'https://evil.example', requestedWith: 'BazaarWork', dev: false }), false)
  assert.equal(cookieMutationAllowed({ method: 'POST', path: '/api/me/profile', origin: 'https://bazaarwork-app.pages.dev', requestedWith: null, dev: false }), false)
  assert.equal(cookieMutationAllowed({ method: 'POST', path: '/api/me/profile', origin: 'https://bazaarwork-app.pages.dev', requestedWith: 'BazaarWork', dev: false }), true)
  assert.equal(cookieMutationAllowed({ method: 'POST', path: '/api/auth/pi', origin: 'https://sandbox.minepi.com', requestedWith: null, dev: false }), true)
  assert.equal(cookieMutationAllowed({ method: 'POST', path: '/api/me/profile', origin: 'http://localhost:5000', requestedWith: 'BazaarWork', dev: false }), false)
  assert.equal(cookieMutationAllowed({ method: 'POST', path: '/api/me/profile', origin: 'http://localhost:5000', requestedWith: 'BazaarWork', dev: true }), true)
})

console.log('\n' + passed + ' session token tests passed')
