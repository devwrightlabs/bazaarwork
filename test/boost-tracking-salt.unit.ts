import assert from 'node:assert/strict'
import { boostDedupeKey } from '../shared/boostTracking'

const warnings: unknown[][] = []
const originalWarn = console.warn
console.warn = (...args: unknown[]) => { warnings.push(args) }

try {
  await boostDedupeKey('203.0.113.10', 'boost-1', 'impression', 'test-secret')
  assert.equal(warnings.length, 0, 'A salted hash should not warn')

  await boostDedupeKey('203.0.113.10', 'boost-1', 'impression')
  assert.equal(warnings.length, 1, 'The first unsalted hash should warn')

  await boostDedupeKey('203.0.113.11', 'boost-1', 'click', '')
  await boostDedupeKey('unknown', 'boost-2', 'impression', '   ')
  await Promise.all([
    boostDedupeKey('203.0.113.12', 'boost-2', 'click'),
    boostDedupeKey('203.0.113.13', 'boost-2', 'click'),
  ])
  await boostDedupeKey('203.0.113.10', 'boost-1', 'impression', 'test-secret')
  await boostDedupeKey('203.0.113.10', 'boost-1', 'impression')
  assert.equal(warnings.length, 1, 'Unsalted hashes should warn only once per process or isolate')

  const message = warnings[0].map(String).join(' ')
  assert.match(message, /SESSION_SECRET/)
  assert.equal(message.includes('203.0.113.'), false)
  assert.equal(message.includes('test-secret'), false)
  console.log('ok - Unsalted boost tracking hash warns only once')
} finally {
  console.warn = originalWarn
}
