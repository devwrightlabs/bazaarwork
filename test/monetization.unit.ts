import { isValidAppRoute } from '../shared/routes'
/**
 * Comprehensive unit tests for BazaarWork Monetization & Anti-Leakage Suite:
 * - Feature 1: Exact integer micro-Pi fee math (0% freelancer commission, zero float drift)
 * - Feature 2: Watermarked preview generation (image SVG & text excerpt redaction)
 * - Feature 3: USD-pegged Pi conversion & 15-minute checkout rate lock math
 * - Feature 4: Seller ad pricing constants & exact ledger aggregation
 *
 * Run with: npm run test:unit
 */
import assert from 'node:assert/strict'
import {
  calculateBuyerFee,
  getConfiguredFeeBps,
  getConfiguredFeeMinPi,
  toMicroPi,
  fromMicroPi,
  sumMicroPiToPi,
  GIG_BOOST_PRICES_PI,
  PRO_SUBSCRIPTION_PRICE_PI,
  BID_BOOST_PRICE_PI,
} from '../shared/fees'
import { usdToLockedPi, setTestPiUsdRate, getPiUsdRate, DEFAULT_PI_USD_RATE } from '../shared/piPrice'
import { generateWatermarkedPreview } from '../shared/watermark'
import { redactContactInfo } from '../shared/redaction'
import { createPiPegQuote, verifyPiPegSettlement } from '../shared/piPeg'
import { assertPaidRailReady, checkSupportAdminToken, isPaidRailConfigured } from '../shared/paymentRail'
import {
  WAVE1_BAZAARWORK_FLAGS,
  checkFeatureAdminToken,
  checkTier2PatchLock,
  isFeatureEnabled,
  isFlagRowRuntimeEnabled,
  requireFeature,
} from '../shared/featureFlags'

let passed = 0
let failed = 0

function test(name: string, fn: () => void | Promise<void>) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passed++
      console.log(`  PASS  ${name}`)
    })
    .catch((err) => {
      failed++
      console.error(`  FAIL  ${name}
       ${err instanceof Error ? err.message : String(err)}`)
    })
}

console.log('\n[Unit] BazaarWork Monetization Exact-Math & Anti-Leakage Suite')

// ── Feature 1: Exact Integer Micro-Pi Fee Math ───────────────────────────────
await test('toMicroPi / fromMicroPi avoids binary float drift on 19.99 and 0.33', () => {
  assert.equal(toMicroPi(19.99), 19_990_000)
  assert.equal(fromMicroPi(19_990_000), 19.99)
  assert.equal(toMicroPi(0.33), 330_000)
  assert.equal(fromMicroPi(330_000), 0.33)
})

await test('5% buyer fee on 0.33 Pi → fee=0.0165 Pi, total=0.3465 Pi, freelancer=0.33 Pi (0% commission)', () => {
  const f = calculateBuyerFee(0.33, 500, 0)
  assert.equal(f.subtotalPi, 0.33)
  assert.equal(f.feePi, 0.0165)
  assert.equal(f.totalPi, 0.3465)
  assert.equal(f.freelancerPayoutPi, 0.33)
  assert.equal(f.freelancerCommissionBps, 0)
  assert.equal(f.totalMicroPi, f.subtotalMicroPi + f.feeMicroPi)
})

await test('5% buyer fee on 19.99 Pi → fee=0.9995 Pi, total=20.9895 Pi, freelancer=19.99 Pi', () => {
  const f = calculateBuyerFee(19.99, 500)
  assert.equal(f.feePi, 0.9995)
  assert.equal(f.totalPi, 20.9895)
  assert.equal(f.freelancerPayoutPi, 19.99)
})

await test('5% buyer fee on 38, 95, 150, 190 Pi exact decimals', () => {
  const f38 = calculateBuyerFee(38)
  assert.equal(f38.feePi, 1.9)
  assert.equal(f38.totalPi, 39.9)
  assert.equal(f38.freelancerPayoutPi, 38)

  const f95 = calculateBuyerFee(95)
  assert.equal(f95.feePi, 4.75)
  assert.equal(f95.totalPi, 99.75)
  assert.equal(f95.freelancerPayoutPi, 95)

  const f150 = calculateBuyerFee(150)
  assert.equal(f150.feePi, 7.5)
  assert.equal(f150.totalPi, 157.5)
  assert.equal(f150.freelancerPayoutPi, 150)

  const f190 = calculateBuyerFee(190)
  assert.equal(f190.feePi, 9.5)
  assert.equal(f190.totalPi, 199.5)
  assert.equal(f190.freelancerPayoutPi, 190)
})

await test('Half-up rounding at micro-Pi boundary (0.000001 Pi @ 500 bps)', () => {
  const f = calculateBuyerFee(0.00001, 500, 0)
  assert.equal(f.subtotalMicroPi, 10)
  // 10 * 500 = 5000 -> (5000 + 5000) / 10000 = 1 micro-Pi
  assert.equal(f.feeMicroPi, 1)
  assert.equal(f.totalMicroPi, 11)
})

await test('Custom PLATFORM_FEE_BPS (e.g. 250 = 2.5%, 0 = 0%, invalid falls back to 500)', () => {
  assert.equal(getConfiguredFeeBps(undefined), 500)
  assert.equal(getConfiguredFeeBps('250'), 250)
  assert.equal(getConfiguredFeeBps('0'), 0)
  assert.equal(getConfiguredFeeBps('-5'), 500)
  assert.equal(getConfiguredFeeBps('99999'), 500)
  const fCustom = calculateBuyerFee(100, 250)
  assert.equal(fCustom.feePi, 2.5)
  assert.equal(fCustom.totalPi, 102.5)
  assert.equal(fCustom.freelancerPayoutPi, 100)
})

await test('sumMicroPiToPi sums multiple revenue buckets with zero decimal drift', () => {
  const total = sumMicroPiToPi([
    toMicroPi(7.5),
    toMicroPi(38),
    toMicroPi(95),
    toMicroPi(190),
    toMicroPi(15),
  ])
  assert.equal(total, 345.5)
})

// ── Feature 2: Watermarked Preview Generator ─────────────────────────────────
await test('Image deliverable produces watermarked SVG preview without exposing raw payload', () => {
  const secretRaw = 'data:image/png;base64,SUPER_SECRET_RAW_PIXELS_12345'
  const wm = generateWatermarkedPreview({
    filename: 'wallet-ui-final.png',
    mimeType: 'image/png',
    originalData: secretRaw,
    orderId: 'ord_test_999',
  })
  assert.ok(wm.previewUrl.startsWith('data:image/svg+xml;base64,'))
  assert.ok(wm.watermarkText.includes('BAZAARWORK ESCROW PREVIEW'))
  assert.ok(!wm.previewUrl.includes('SUPER_SECRET_RAW_PIXELS_12345'))
})

await test('Text deliverable produces watermarked excerpt truncated to safe preview length', () => {
  const longDoc = 'A'.repeat(350) + 'SECRET_END_MARKER_999' + 'B'.repeat(400)
  const wm = generateWatermarkedPreview({
    filename: 'smart-contract-audit.md',
    mimeType: 'text/markdown',
    originalData: longDoc,
    orderId: 'ord_test_888',
  })
  const decoded = decodeURIComponent(wm.previewUrl.replace('data:text/plain;charset=utf-8,', ''))
  assert.ok(decoded.includes('BAZAARWORK ESCROW PREVIEW'))
  assert.ok(decoded.includes('TRUNCATED — FULL ORIGINAL UNLOCKS ON ESCROW RELEASE'))
  assert.ok(!decoded.includes('SECRET_END_MARKER_999'))
})

// ── Feature 3: USD-Pegged Pi Conversion & Live Rate Lock ─────────────────────
await test('usdToLockedPi computes exact centi-Pi conversion at $0.0526/Pi and $0.26/Pi', () => {
  // $39.00 at $0.26/Pi = exact 150.00 Pi
  assert.equal(usdToLockedPi(39, 0.26), 150)
  // $10.00 at $0.0526/Pi = 190.114... -> 190.11 Pi
  assert.equal(usdToLockedPi(10, DEFAULT_PI_USD_RATE), 190.11)
  // $19.99 at $0.25/Pi = 79.96 Pi
  assert.equal(usdToLockedPi(19.99, 0.25), 79.96)
})

await test('getPiUsdRate respects deterministic test override and resets cleanly', async () => {
  setTestPiUsdRate(0.26)
  const q = await getPiUsdRate({ disableLiveFetch: true })
  assert.equal(q.piUsdRate, 0.26)
  assert.equal(q.source, 'test_override')
  assert.equal(q.lockWindowMinutes, 15)
  setTestPiUsdRate(null)
})

// ── Feature 4: Seller Ad Pricing Constants ───────────────────────────────────
await test('Seller advertising & Pro pricing constants match Pi Idea Vetter spec', () => {
  assert.equal(GIG_BOOST_PRICES_PI.category_pin, 38)
  assert.equal(GIG_BOOST_PRICES_PI.homepage_spotlight, 95)
  assert.equal(PRO_SUBSCRIPTION_PRICE_PI, 190)
  assert.equal(BID_BOOST_PRICE_PI, 15)
})


// ── Feature 5: Buyer Fee Floor (0.5 Pi default, configurable via env) ────────
await test('Buyer Fee Floor applies 0.5 Pi min on 5 Pi order (freelancer still gets 100%)', () => {
  const f = calculateBuyerFee(5, 500)
  assert.equal(f.subtotalPi, 5)
  assert.equal(f.feePi, 0.5)
  assert.equal(f.totalPi, 5.5)
  assert.equal(f.freelancerPayoutPi, 5)
  assert.equal(f.freelancerCommissionBps, 0)
  assert.equal(f.feeFloorApplied, true)
  assert.equal(f.minFeePi, 0.5)
})

await test('Normal 150 Pi order exceeds 0.5 Pi floor -> exact 5% (7.5 Pi) with feeFloorApplied=false', () => {
  const f = calculateBuyerFee(150, 500)
  assert.equal(f.feePi, 7.5)
  assert.equal(f.totalPi, 157.5)
  assert.equal(f.feeFloorApplied, false)
})

await test('getConfiguredFeeMinPi supports 0, custom positive values, and defaults to 0.5', () => {
  assert.equal(getConfiguredFeeMinPi(undefined), 0.5)
  assert.equal(getConfiguredFeeMinPi('0'), 0)
  assert.equal(getConfiguredFeeMinPi('1.25'), 1.25)
  assert.equal(getConfiguredFeeMinPi('-2'), 0.5)
})

// ── Feature 6: Contact Redaction (Anti-Leakage Chat Guard) ───────────────────
await test('redactContactInfo masks email, phone, Telegram, WhatsApp, Discord, and off-platform URLs', () => {
  const res = redactContactInfo('Reach me at alice@example.com or +1 555-234-5678 or t.me/alice_dev or https://offplatform.io/pay')
  assert.equal(res.redacted, true)
  assert.ok(res.redactionCount >= 4)
  assert.ok(!res.text.includes('alice@example.com'))
  assert.ok(!res.text.includes('555-234-5678'))
  assert.ok(!res.text.includes('t.me/alice_dev'))
  assert.ok(!res.text.includes('offplatform.io'))
  assert.ok(res.text.includes('[redacted — keep chat in BazaarWork until order completion]'))
})

await test('redactContactInfo preserves BazaarWork URLs and normal project chat', () => {
  const clean = 'Check my gig at https://bazaarwork-app.pages.dev/gig/123 — delivery in 3 days!'
  const res = redactContactInfo(clean)
  assert.equal(res.redacted, false)
  assert.equal(res.text, clean)
})

// ── Feature 7: PiPeg USD-Locked Settlement Adapter ───────────────────────────
await test('PiPeg simulated adapter generates signed quote and verifies settlement deterministically', async () => {
  const quote = await createPiPegQuote({
    orderId: 'ord_pipeg_1',
    subtotalUsd: 50,
    lockedPiUsdRate: 0.25,
    subtotalPi: 200,
    feePi: 10,
    totalPi: 210,
  })
  assert.equal(quote.provider, 'pipeg')
  assert.equal(quote.mode, 'simulated')
  assert.ok(quote.quoteId.startsWith('pipeg_'))
  assert.equal(quote.totalPi, 210)
  const ver = await verifyPiPegSettlement({ quoteId: quote.quoteId, totalPi: quote.totalPi })
  assert.equal(ver.verified, true)
  assert.equal(ver.mode, 'simulated')
})


// ── Feature 8: Fail-Closed Payment Rail & Support Admin Token Guards ─────────
await test('assertPaidRailReady fails closed with 503 when PI_API_KEY and ALLOW_SIMULATED_PAYMENTS are unset', async () => {
  assert.equal(isPaidRailConfigured({}), false)
  const r = await assertPaidRailReady({}, { expectedAmountPi: 38 })
  assert.equal(r.ok, false)
  assert.equal(r.status, 503)
  assert.equal(r.code, 'PAYMENT_RAIL_UNCONFIGURED')
})

await test('assertPaidRailReady allows earned Pro credit and explicit ALLOW_SIMULATED_PAYMENTS=true', async () => {
  const credit = await assertPaidRailReady({}, { expectedAmountPi: 38, usingCredit: true })
  assert.equal(credit.ok, true)
  assert.equal(credit.mode, 'credit')

  assert.equal(isPaidRailConfigured({ ALLOW_SIMULATED_PAYMENTS: 'true' }), true)
  const sim = await assertPaidRailReady({ ALLOW_SIMULATED_PAYMENTS: 'true' }, { expectedAmountPi: 190 })
  assert.equal(sim.ok, true)
  assert.equal(sim.mode, 'simulated')
})

await test('checkSupportAdminToken fails closed: unconfigured (503) -> invalid (403) -> valid (200)', () => {
  assert.equal(checkSupportAdminToken(undefined, 'anything'), 'unconfigured')
  assert.equal(checkSupportAdminToken('   ', 'anything'), 'unconfigured')
  assert.equal(checkSupportAdminToken('secret-123', undefined), 'invalid')
  assert.equal(checkSupportAdminToken('secret-123', 'wrong'), 'invalid')
  assert.equal(checkSupportAdminToken('secret-123', 'secret-123'), 'valid')
  assert.equal(checkSupportAdminToken('secret-123', undefined, 'Bearer secret-123'), 'valid')
})

// ---------- Live Pi payment verification hardening + replay protection ----------
function mockPiApi(payload: Record<string, unknown>, status = 200): typeof fetch {
  return (async () => new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch
}
const LIVE_ENV = { PI_API_KEY: 'unit-test-key' }

await test('live Pi payment with transaction_verified=false & developer_completed=false -> 402 PI_PAYMENT_NOT_COMPLETED', async () => {
  const r = await assertPaidRailReady(LIVE_ENV, {
    piPaymentId: 'pay_incomplete', expectedAmountPi: 38, expectedPiUid: 'uid_a',
    fetchImpl: mockPiApi({ amount: 38, user_uid: 'uid_a', status: { transaction_verified: false, developer_completed: false } }),
  })
  assert.equal(r.ok, false)
  assert.equal(r.status, 402)
  assert.equal(r.code, 'PI_PAYMENT_NOT_COMPLETED')
})

await test('live Pi payment with user_cancelled=true -> 402 PI_PAYMENT_CANCELLED', async () => {
  const r = await assertPaidRailReady(LIVE_ENV, {
    piPaymentId: 'pay_cancelled', expectedAmountPi: 38,
    fetchImpl: mockPiApi({ amount: 38, status: { user_cancelled: true, transaction_verified: true } }),
  })
  assert.equal(r.ok, false)
  assert.equal(r.status, 402)
  assert.equal(r.code, 'PI_PAYMENT_CANCELLED')
})

await test('live Pi payment with missing / non-numeric amount -> 402 PI_PAYMENT_UNDERPAID', async () => {
  for (const amount of [undefined, '38', Number.NaN, null]) {
    const r = await assertPaidRailReady(LIVE_ENV, {
      piPaymentId: 'pay_noamount', expectedAmountPi: 38,
      fetchImpl: mockPiApi({ amount, status: { transaction_verified: true } }),
    })
    assert.equal(r.ok, false, `amount=${String(amount)}`)
    assert.equal(r.status, 402)
    assert.equal(r.code, 'PI_PAYMENT_UNDERPAID')
  }
  const under = await assertPaidRailReady(LIVE_ENV, {
    piPaymentId: 'pay_under', expectedAmountPi: 95,
    fetchImpl: mockPiApi({ amount: 38, status: { developer_completed: true } }),
  })
  assert.equal(under.code, 'PI_PAYMENT_UNDERPAID')
})

await test('live Pi payment user_uid mismatch against expectedPiUid -> 403 PI_PAYMENT_USER_MISMATCH', async () => {
  let consumeCalled = false
  const r = await assertPaidRailReady(LIVE_ENV, {
    piPaymentId: 'pay_other_user', expectedAmountPi: 190, expectedPiUid: 'uid_a',
    fetchImpl: mockPiApi({ amount: 190, user_uid: 'uid_b', status: { developer_completed: true } }),
    consumePayment: async () => { consumeCalled = true; return true },
  })
  assert.equal(r.ok, false)
  assert.equal(r.status, 403)
  assert.equal(r.code, 'PI_PAYMENT_USER_MISMATCH')
  assert.equal(consumeCalled, false, 'mismatched payments must not be consumed')
})

await test('valid verified Pi payment -> ok live on first call, 409 PI_PAYMENT_ALREADY_USED on replay', async () => {
  const consumed = new Set<string>()
  const consumePayment = async (pid: string) => { if (consumed.has(pid)) return false; consumed.add(pid); return true }
  const opts = {
    piPaymentId: 'pay_valid_once', expectedAmountPi: 38, expectedPiUid: 'uid_a',
    fetchImpl: mockPiApi({ amount: 38, user_uid: 'uid_a', status: { transaction_verified: true, developer_completed: true } }),
    consumePayment,
  }
  const first = await assertPaidRailReady(LIVE_ENV, opts)
  assert.equal(first.ok, true)
  assert.equal(first.mode, 'live')
  const replay = await assertPaidRailReady(LIVE_ENV, opts)
  assert.equal(replay.ok, false)
  assert.equal(replay.status, 409)
  assert.equal(replay.code, 'PI_PAYMENT_ALREADY_USED')
})

// ---------- Wave 1A Fail-Closed Feature Flags (FEATURE_FLAGS_SPEC.md §7) ----------
await test('Wave 1 BazaarWork flag registry has exactly 3 flags, all default OFF, 0 Tier 2 flags', () => {
  assert.equal(WAVE1_BAZAARWORK_FLAGS.length, 3)
  assert.deepEqual(WAVE1_BAZAARWORK_FLAGS.map((f) => f.key), ['saved_gigs', 'proposal_templates', 'gig_boosts'])
  for (const f of WAVE1_BAZAARWORK_FLAGS) {
    assert.equal(f.enabled, false)
    assert.notEqual(f.complianceTier, 2, 'ZERO Tier 2 DARE Act flags allowed in Wave 1')
    assert.equal(f.requiresLegalSignoff, false)
  }
})

await test('Feature flags fail closed: missing flag, disabled flag, and DB throw -> false / 503 FEATURE_DISABLED', async () => {
  const missing = await isFeatureEnabled(async () => null, {}, 'nonexistent')
  assert.equal(missing, false)
  const missingRes = await requireFeature(async () => null, {}, 'nonexistent')
  assert.deepEqual(missingRes, { status: 503, body: { error: 'FEATURE_DISABLED', flag: 'nonexistent' } })

  const disabled = await requireFeature(async () => ({ enabled: false, complianceTier: 0, requiresLegalSignoff: false }), {}, 'saved_gigs')
  assert.deepEqual(disabled, { status: 503, body: { error: 'FEATURE_DISABLED', flag: 'saved_gigs' } })

  const dbThrow = await requireFeature(async () => { throw new Error('D1 unavailable') }, {}, 'proposal_templates')
  assert.deepEqual(dbThrow, { status: 503, body: { error: 'FEATURE_DISABLED', flag: 'proposal_templates' } })

  const enabledOk = await requireFeature(async () => ({ enabled: true, complianceTier: 0, requiresLegalSignoff: false }), {}, 'proposal_templates')
  assert.equal(enabledOk, null)
})

await test('Feature admin auth fails closed: unset/<16 chars -> unconfigured (503), mismatch -> unauthorized (401), match -> valid', () => {
  assert.equal(checkFeatureAdminToken({}, 'anything'), 'unconfigured')
  assert.equal(checkFeatureAdminToken({ FEATURE_ADMIN_TOKEN: 'too-short-15chr' }, 'too-short-15chr'), 'unconfigured')
  const secret = 'bw-feature-admin-secret-32-chars!'
  assert.equal(checkFeatureAdminToken({ FEATURE_ADMIN_TOKEN: secret }, undefined), 'unauthorized')
  assert.equal(checkFeatureAdminToken({ FEATURE_ADMIN_TOKEN: secret }, 'wrong-token-value'), 'unauthorized')
  assert.equal(checkFeatureAdminToken({ FEATURE_ADMIN_TOKEN: secret }, secret), 'valid')
  assert.equal(checkFeatureAdminToken({ FEATURE_ADMIN_TOKEN: secret }, undefined, `Bearer ${secret}`), 'valid')
  assert.equal(checkFeatureAdminToken({ SUPPORT_ADMIN_TOKEN: secret }, secret), 'valid')
})

await test('Tier 2 hard lock: PATCH returns 403 COMPLIANCE_LOCKED and runtime evaluation fails closed without ALLOW_TIER2_FLAGS', () => {
  const tier2NoRef = { key: 'milestone_pi_escrow', enabled: true, complianceTier: 2 as const, requiresLegalSignoff: true, legalSignoffRef: null }
  const lock1 = checkTier2PatchLock(tier2NoRef, true, {})
  assert.equal(lock1.locked, true)
  if (lock1.locked) {
    assert.equal(lock1.status, 403)
    assert.equal(lock1.body.error, 'COMPLIANCE_LOCKED')
  }

  const tier2WithRef = { ...tier2NoRef, legalSignoffRef: 'LEGAL-PR-99' }
  const lock2 = checkTier2PatchLock(tier2WithRef, true, {})
  assert.equal(lock2.locked, true)

  const unlocked = checkTier2PatchLock(tier2WithRef, true, { ALLOW_TIER2_FLAGS: 'true' })
  assert.equal(unlocked.locked, false)

  // Defense-in-depth runtime check: even if DB row is forced enabled=true, runtime returns false without ALLOW_TIER2_FLAGS="true"
  assert.equal(isFlagRowRuntimeEnabled(tier2WithRef, {}), false)
  assert.equal(isFlagRowRuntimeEnabled(tier2WithRef, { ALLOW_TIER2_FLAGS: 'true' }), true)
})


await test('Wave 2: isValidAppRoute accepts every valid SPA route and rejects unmatched routes', () => {
  const valid = [
    '/',
    '/browse',
    '/browse/development',
    '/gig/gig_123',
    '/gig/does-not-exist',
    '/seller/user_1',
    '/orders',
    '/orders/ord_1',
    '/order/ord_1',
    '/dashboard',
    '/briefs',
    '/support',
    '/login',
    '/auth',
    '/terms',
    '/privacy',
    '/refund',
    '/onboarding',
    '/post-gig',
    '/saved',
    '/admin/features',
    '/admin/flags',
  ]
  for (const route of valid) {
    assert.equal(isValidAppRoute(route), true, `expected valid route: ${route}`)
  }
  const invalid = ['/does-not-exist', '/foo/bar/baz', '/browse/a/b', '/missing.png', '/wp-admin']
  for (const route of invalid) {
    assert.equal(isValidAppRoute(route), false, `expected invalid route: ${route}`)
  }
})

// ---------- CTO Ship Gate: no runtime D1 DDL + Tier 1 pause + malformed flag keys ----------
await test('Worker missing-table D1 mock: fail-closed flags, FLAGS_UNAVAILABLE, and 0 DDL', async () => {
  const worker = (await import('../cloudflare/worker')).default
  const sql: string[] = []
  const missing = () => { throw new Error('no such table: feature_flags') }
  const stmt: any = {
    bind() { return stmt },
    async first() { return missing() },
    async all() { return missing() },
    async run() { return missing() },
  }
  const db = {
    prepare(query: string) { sql.push(String(query)); return stmt },
    async exec(query: string) { sql.push(String(query)); return missing() },
    async batch() { return missing() },
  }
  const env: any = {
    DB: db,
    ASSETS: { fetch: async () => new Response('missing', { status: 404 }) },
    FEATURE_ADMIN_TOKEN: 'bw-cto-ship-gate-admin-token',
    SESSION_SECRET: 'local-verify-session-secret-32-chars-ok',
    PI_MODE: 'mock',
  }
  const token = 'bw-cto-ship-gate-admin-token'

  const pub = await worker.fetch(new Request('https://bazaarwork.test/api/features'), env)
  assert.equal(pub.status, 200)
  assert.equal(pub.headers.get('cache-control'), 'no-store')
  const pubBody = await pub.json() as any
  assert.deepEqual(pubBody.flags, {})
  assert.equal(pubBody.degraded, true)

  const gated = await worker.fetch(new Request('https://bazaarwork.test/api/proposal-templates'), env)
  assert.equal(gated.status, 503)
  const gatedBody = await gated.json() as any
  assert.equal(gatedBody.error, 'FEATURE_DISABLED')

  const adminGet = await worker.fetch(new Request('https://bazaarwork.test/api/admin/features', {
    headers: { 'x-admin-token': token },
  }), env)
  assert.equal(adminGet.status, 503)
  assert.equal(((await adminGet.json()) as any).error, 'FLAGS_UNAVAILABLE')

  const adminPatch = await worker.fetch(new Request('https://bazaarwork.test/api/admin/features/proposal_templates', {
    method: 'PATCH',
    headers: { 'x-admin-token': token, 'content-type': 'application/json' },
    body: JSON.stringify({ enabled: true }),
  }), env)
  assert.equal(adminPatch.status, 503)
  assert.equal(((await adminPatch.json()) as any).error, 'FLAGS_UNAVAILABLE')

  const ddl = sql.filter((q) => /^\s*(CREATE|ALTER|DROP|INSERT)\b/i.test(q))
  assert.deepEqual(ddl, [], 'expected 0 DDL/INSERT statements, got: ' + ddl.join(' | '))
})

await test('Worker PATCH malformed percent flag key returns 400 INVALID_FLAG_KEY (never 500)', async () => {
  const worker = (await import('../cloudflare/worker')).default
  const env: any = {
    DB: {
      prepare() { throw new Error('DB should not be queried for a malformed flag key') },
      async batch() { throw new Error('DB should not be queried for a malformed flag key') },
    },
    ASSETS: { fetch: async () => new Response('missing', { status: 404 }) },
    FEATURE_ADMIN_TOKEN: 'bw-cto-ship-gate-admin-token',
  }
  const res = await worker.fetch(new Request('https://bazaarwork.test/api/admin/features/%E0%A4%A', {
    method: 'PATCH',
    headers: { 'x-admin-token': 'bw-cto-ship-gate-admin-token', 'content-type': 'application/json' },
    body: JSON.stringify({ enabled: true }),
  }), env)
  assert.equal(res.status, 400)
  assert.equal(((await res.json()) as any).error, 'INVALID_FLAG_KEY')
})

function memoryFlagDb() {
  const flags = new Map<string, Record<string, unknown>>([
    ['proposal_templates', { key: 'proposal_templates', enabled: 0, stage: 'wave1', compliance_tier: 0, requires_legal_signoff: 0, legal_signoff_ref: null, description: 'templates', updated_by: 'system', updated_at: '2026-12-25T00:00:00.000Z' }],
    ['saved_gigs', { key: 'saved_gigs', enabled: 0, stage: 'wave1', compliance_tier: 0, requires_legal_signoff: 0, legal_signoff_ref: null, description: 'saved', updated_by: 'system', updated_at: '2026-12-25T00:00:00.000Z' }],
    ['gig_boosts', { key: 'gig_boosts', enabled: 0, stage: 'wave1', compliance_tier: 1, requires_legal_signoff: 0, legal_signoff_ref: null, description: 'boosts', updated_by: 'system', updated_at: '2026-12-25T00:00:00.000Z' }],
  ])
  const audit: Record<string, unknown>[] = []
  const sql: string[] = []
  function statement(query: string, bound: unknown[] = []): any {
    return {
      bind(...values: unknown[]) { return statement(query, values) },
      async first() {
        if (/FROM feature_flags WHERE key = \?/i.test(query)) return flags.get(String(bound[0])) ?? null
        if (/FROM feature_flag_audit WHERE flag_key = \?/i.test(query)) {
          const rows = audit.filter((a) => a.flag_key === bound[0])
          return rows[rows.length - 1] ?? null
        }
        return null
      },
      async all() {
        if (/FROM feature_flags/i.test(query)) return { results: [...flags.values()] }
        if (/FROM feature_flag_audit/i.test(query)) return { results: [...audit].reverse() }
        return { results: [] }
      },
      async run() {
        if (/^UPDATE feature_flags/i.test(query.trim())) {
          const row = flags.get(String(bound[3]))
          if (row) {
            row.enabled = bound[0]
            row.updated_by = bound[1]
            row.updated_at = bound[2]
          }
        }
        if (/^INSERT INTO feature_flag_audit/i.test(query.trim())) {
          audit.push({
            id: audit.length + 1,
            flag_key: bound[0],
            previous_enabled: bound[1],
            new_enabled: bound[2],
            actor: bound[3],
            reason: bound[4],
            created_at: bound[5],
          })
        }
        return { success: true, meta: { changes: 1 } }
      },
    }
  }
  return {
    sql,
    flags,
    db: {
      prepare(query: string) { sql.push(String(query)); return statement(query) },
      async batch(statements: any[]) {
        const out = []
        for (const s of statements) out.push(await s.run())
        return out
      },
    },
  }
}

await test('Worker Tier 1 pause: enabling gig_boosts is 403 MONETIZATION_PAUSED; disabling stays 200; admin list reports tier1_paused', async () => {
  const worker = (await import('../cloudflare/worker')).default
  const mem = memoryFlagDb()
  const token = 'bw-cto-ship-gate-admin-token'
  const env: any = {
    DB: mem.db,
    ASSETS: { fetch: async () => new Response('missing', { status: 404 }) },
    FEATURE_ADMIN_TOKEN: token,
  }
  const list = await worker.fetch(new Request('https://bazaarwork.test/api/admin/features', { headers: { 'x-admin-token': token } }), env)
  assert.equal(list.status, 200)
  assert.equal(((await list.json()) as any).tier1_paused, true)

  const on = await worker.fetch(new Request('https://bazaarwork.test/api/admin/features/gig_boosts', {
    method: 'PATCH',
    headers: { 'x-admin-token': token, 'content-type': 'application/json' },
    body: JSON.stringify({ enabled: true }),
  }), env)
  assert.equal(on.status, 403)
  assert.equal(((await on.json()) as any).error, 'MONETIZATION_PAUSED')
  assert.equal(Number(mem.flags.get('gig_boosts')!.enabled), 0)

  mem.flags.get('gig_boosts')!.enabled = 1
  const off = await worker.fetch(new Request('https://bazaarwork.test/api/admin/features/gig_boosts', {
    method: 'PATCH',
    headers: { 'x-admin-token': token, 'content-type': 'application/json' },
    body: JSON.stringify({ enabled: false }),
  }), env)
  assert.equal(off.status, 200)
  assert.equal(Number(mem.flags.get('gig_boosts')!.enabled), 0)
})


await test('Pi sandbox detection matches sandbox.minepi.com hostname, referrer, and ancestorOrigins', async () => {
  const { isPiSandbox, piInitOptions } = await import('../src/lib/pi')
  const g = globalThis as any
  const setEnv = (opts: { hostname?: string; referrer?: string; ancestors?: string[] }) => {
    g.window = {
      location: {
        hostname: opts.hostname ?? 'bazaarwork-app.pages.dev',
        ancestorOrigins: opts.ancestors ?? [],
      },
    }
    g.document = { referrer: opts.referrer ?? '' }
  }
  setEnv({ hostname: 'sandbox.minepi.com' })
  assert.equal(isPiSandbox(), true)
  assert.deepEqual(piInitOptions(), { version: '2.0', sandbox: true })

  setEnv({ referrer: 'https://sandbox.minepi.com/app/bazaarwork' })
  assert.equal(isPiSandbox(), true)
  assert.equal(piInitOptions().sandbox, true)

  setEnv({ ancestors: ['https://sandbox.minepi.com'] })
  assert.equal(isPiSandbox(), true)

  setEnv({ hostname: 'bazaarwork-app.pages.dev', referrer: 'https://minepi.com/', ancestors: ['https://app-cdn.minepi.com'] })
  assert.equal(isPiSandbox(), false)
  const outside = piInitOptions()
  assert.deepEqual(outside, { version: '2.0' })
  assert.equal(Object.prototype.hasOwnProperty.call(outside, 'sandbox'), false)
})


await test('Pi environment detection requires a Pi signal and does not treat every iframe as Pi Browser', async () => {
  const { isPiBrowserEnvironment, piInitOptions } = await import('../src/lib/pi')
  const g = globalThis as any
  const saved = ['window', 'document', 'navigator'].map((key) => [key, Object.getOwnPropertyDescriptor(g, key)] as const)
  const set = (key: string, value: unknown) => Object.defineProperty(g, key, { value, configurable: true, writable: true })
  const check = (opts: { ua?: string; referrer?: string; ancestors?: string[]; iframe?: boolean; sdk?: boolean; host?: string }) => {
    const host = opts.host ?? 'bazaarwork-app.pages.dev'
    const win: any = {
      Pi: opts.sdk === false ? undefined : {},
      location: { href: 'https://' + host + '/', hostname: host, ancestorOrigins: opts.ancestors ?? [] },
    }
    win.self = win
    win.top = opts.iframe ? {} : win
    set('window', win)
    set('document', { referrer: opts.referrer ?? '' })
    set('navigator', { userAgent: opts.ua ?? 'Mozilla/5.0' })
    return isPiBrowserEnvironment()
  }
  try {
    assert.equal(check({ iframe: true }), false)
    assert.equal(check({ iframe: true, referrer: 'https://example.com/', ancestors: ['https://example.com'] }), false)
    assert.equal(check({ iframe: true, referrer: 'https://minepi.com.example.com/' }), false)
    assert.equal(check({ iframe: true, referrer: 'https://example.com/?next=https://pinet.com' }), false)
    assert.equal(check({}), false)
    assert.equal(check({ ua: 'Mozilla/5.0 PiBrowser/1.0' }), true)
    assert.equal(check({ iframe: true, referrer: 'https://sandbox.minepi.com/' }), true)
    assert.deepEqual(piInitOptions(), { version: '2.0', sandbox: true })
    assert.equal(check({ iframe: true, ancestors: ['https://app-cdn.minepi.com'] }), true)
    assert.deepEqual(piInitOptions(), { version: '2.0' })
    assert.equal(check({ iframe: true, referrer: 'https://fireside.pinet.com/' }), true)
    assert.equal(check({ host: 'app.pinet.com' }), true)
    assert.equal(check({ ua: 'PiBrowser/1.0', sdk: false }), false)
  } finally {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(g, key, descriptor)
      else delete g[key]
    }
  }
})

await test('PegPay parser reads piUsdRate before other price fields', async () => {
  const { parsePegPayRate } = await import('../shared/pegpay')
  assert.equal(parsePegPayRate({ piUsdRate: 0.41, priceUsd: 0.2, piUsd: 0.3, price: 0.1, rate: 0.05 }), 0.41)
  assert.equal(parsePegPayRate({ priceUsd: 0.22 }), 0.22)
  assert.equal(parsePegPayRate({ piUsd: 0.33 }), 0.33)
  assert.equal(parsePegPayRate({ price: 0.44 }), 0.44)
  assert.equal(parsePegPayRate({ rate: 0.55 }), 0.55)
})

await test('PegPay service binding is preferred, 15m cache and refresh, and down fallback is degraded', async () => {
  const peg = await import('../shared/pegpay')
  peg.resetPegPayCache()
  const calls: string[] = []
  const binding = {
    fetch: async (input: RequestInfo | URL) => {
      calls.push(String(input))
      return new Response(JSON.stringify({ piUsdRate: 0.25 }), { status: 200, headers: { 'content-type': 'application/json' } })
    },
  }
  const originalFetch = globalThis.fetch
  let globalCalls = 0
  globalThis.fetch = (async () => {
    globalCalls += 1
    throw new Error('global fetch should not run when PEGPAY is bound')
  }) as typeof fetch
  try {
    const live = await peg.getPegPayPrice({ PEGPAY: binding, PEGPAY_API_URL: 'https://pi-gateway-app.pages.dev' })
    assert.equal(live.source, 'service-binding')
    assert.equal(live.piUsdRate, 0.25)
    assert.equal(live.degraded, false)
    assert.equal(live.attribution, 'Powered by PegPay')
    assert.equal(live.cacheTtlMs, 900000)
    assert.equal(calls[0], 'https://pi-gateway.internal/v1/dashboard/price')
    assert.equal(globalCalls, 0)

    const cached = await peg.getPegPayPrice({ PEGPAY: binding })
    assert.equal(cached.source, 'cache')
    assert.equal(calls.length, 1)

    const refreshed = await peg.getPegPayPrice({ PEGPAY: binding }, true)
    assert.equal(refreshed.source, 'service-binding')
    assert.equal(calls.length, 2)
  } finally {
    globalThis.fetch = originalFetch
  }

  peg.resetPegPayCache()
  const down = await peg.getPegPayPrice({ PEGPAY_API_URL: 'http://127.0.0.1:9' })
  assert.equal(down.source, 'fallback')
  assert.equal(down.degraded, true)
  assert.equal(down.piUsdRate, 0.0526)
})

await test('Milestone estimator splits sum cleanly with 5% buyer fee and Pi-only formatting', async () => {
  const peg = await import('../shared/pegpay')
  for (const count of [2, 3, 4] as const) {
    const parts = peg.splitMilestonePi(100, count)
    const sum = parts.reduce((a, b) => a + b, 0)
    assert.equal(Math.round(sum * 1e6) / 1e6, 100)
    assert.equal(parts.length, count)
  }
  assert.deepEqual(peg.splitMilestonePi(100, 2), [50, 50])
  assert.deepEqual(peg.splitMilestonePi(100, 3), [30, 40, 30])
  assert.equal(peg.buyerServiceFeePi(100), 5)
  const label = peg.formatPiAmount(42.5)
  assert.equal(label, '42.5 Pi')
  assert.equal(label.includes('$'), false)
  assert.equal(label.includes('π'), false)
})


await test('scoped milestone brief presets, checklist edits, and Pi fee text', async () => {
  const brief = await import('../shared/scopedBrief')
  const quick = brief.buildPresetBrief('design', 2, 'quick')
  const standard = brief.buildPresetBrief('design', 7, 'standard')
  const full = brief.buildPresetBrief('design', 14, 'full')
  assert.equal(quick.milestoneCount, 2)
  assert.equal(standard.milestoneCount, 3)
  assert.equal(full.milestoneCount, 4)
  assert.equal(quick.deliverables.length, 2)
  assert.equal(standard.deliverables.length, 3)
  assert.equal(full.deliverables.length, 4)

  const first = quick.deliverables[0]
  const toggled = brief.toggleDeliverable(quick, first.id)
  assert.equal(toggled.deliverables[0].done, true)
  assert.equal(brief.toggleDeliverable(toggled, first.id).deliverables[0].done, false)

  const added = brief.addDeliverable(quick, 'Custom logo lockup')
  assert.equal(added.deliverables.length, 3)
  assert.equal(added.deliverables[2].text, 'Custom logo lockup')
  const removed = brief.removeDeliverable(added, added.deliverables[2].id)
  assert.equal(removed.deliverables.length, 2)

  const fees = brief.briefFeeSummary(100)
  assert.equal(fees.subtotalPi, 100)
  assert.equal(fees.buyerFeePi, 5)
  assert.equal(fees.freelancerCommissionPi, 0)
  assert.equal(fees.freelancerPayoutPi, 100)
  assert.equal(fees.totalPi, 105)

  const text = brief.formatScopedBrief(added, 'Logo design', 100)
  assert.match(text, /Buyer service fee \(5%\): 5 Pi/)
  assert.match(text, /Freelancer commission: 0 Pi/)
  assert.match(text, /Custom logo lockup/)
  assert.equal(text.includes('$'), false)
  assert.equal(text.includes('π'), false)
})

await test('gig card layout uses canonical URL and Pi-only price, with a QR matrix', async () => {
  const card = await import('../src/lib/gigCardPng')
  const url = card.canonicalGigUrl('gig-123')
  assert.equal(url, 'https://bazaarwork-app.pages.dev/gig/gig-123')
  const layout = card.gigCardLayout({
    id: 'gig-123',
    title: 'Logo design',
    category: 'design',
    username: 'ada',
    pricePi: 150,
    deliveryDays: 3,
    verified: true,
  })
  assert.equal(layout.url, url)
  assert.equal(layout.price, '150 Pi')
  assert.equal(card.formatGigCardPrice(150), '150 Pi')
  const blob = JSON.stringify(layout)
  assert.equal(blob.includes('$'), false)
  assert.equal(blob.includes('π'), false)
  const qr = card.qrMatrix(url)
  assert.ok(qr.size >= 21)
  let dark = 0
  for (let y = 0; y < qr.size; y++) for (let x = 0; x < qr.size; x++) if (qr.dark(x, y)) dark++
  assert.ok(dark > 20)
})


await test('BW-1 extra request stroops math is exact and Pi-only', async () => {
  const trust = await import('../shared/orderTrust')
  assert.equal(trust.piToStroops('0.1') + trust.piToStroops('0.2'), trust.piToStroops('0.3'))
  assert.equal(trust.stroopsToPi(trust.piToStroops('0.1') + trust.piToStroops('0.2')), '0.3')
  const tricky = trust.computeExtraRequestTotals('19.99', [
    { id: 'a', label: 'Extra pass', extraPi: '0.1', extraDays: 1 },
    { id: 'b', label: 'Second pass', extraPi: '0.2', extraDays: 2 },
  ])
  assert.equal(tricky.extraPi, '0.3')
  assert.equal(tricky.addedDays, 3)
  const priced = trust.computeExtraRequestTotals('300', [
    { id: 'c', label: 'Extra screens', extraPi: '40', extraDays: 2 },
  ])
  assert.equal(priced.originalPi, '300')
  assert.equal(priced.extraPi, '40')
  assert.equal(priced.buyerFeePi, '2')
  assert.equal(priced.freelancerCommissionPi, '0')
  assert.equal(priced.freelancerCommissionStroops, 0n)
  assert.equal(priced.newTotalPi, '342')
  const text = trust.formatExtraRequestProposal('300', [
    { id: 'c', label: 'Extra screens', extraPi: '40', extraDays: 2 },
  ])
  assert.match(text, /5% buyer fee on extra \+2 Pi/)
  assert.match(text, /Freelancer commission: 0 Pi/)
  assert.equal(text.includes('$'), false)
  assert.equal(text.includes('π'), false)
  assert.equal(/USD/i.test(text), false)
})

await test('BW-2 gone-quiet detection and editable nudge presets', async () => {
  const trust = await import('../shared/orderTrust')
  const now = Date.parse('2026-12-25T12:00:00.000Z')
  const quiet = trust.evaluateGoneQuiet({
    status: 'in_progress',
    createdAt: '2026-12-20T12:00:00.000Z',
    fundedAt: '2026-12-20T12:00:00.000Z',
    deliveryDays: 10,
    lastMessageAt: '2026-12-21T12:00:00.000Z',
    now,
  })
  assert.equal(quiet.quiet, true)
  assert.equal(quiet.showStrip, true)
  const dueSoon = trust.evaluateGoneQuiet({
    status: 'in_progress',
    createdAt: '2026-12-23T12:00:00.000Z',
    fundedAt: '2026-12-23T12:00:00.000Z',
    deliveryDays: 2,
    lastMessageAt: '2026-12-25T10:00:00.000Z',
    now,
  })
  assert.equal(dueSoon.dueSoon, true)
  assert.equal(dueSoon.showStrip, true)
  const fresh = trust.evaluateGoneQuiet({
    status: 'in_progress',
    createdAt: '2026-12-25T08:00:00.000Z',
    fundedAt: '2026-12-25T08:00:00.000Z',
    deliveryDays: 7,
    lastMessageAt: '2026-12-25T11:00:00.000Z',
    now,
  })
  assert.equal(fresh.showStrip, false)
  assert.deepEqual(trust.NUDGE_TEMPLATES.map((t) => t.label), [
    'Friendly progress check',
    'Confirm delivery timeline',
    'Ask if any input is needed',
  ])
})

await test('BW-3 chat safety detector flags risks and ignores normal project chat', async () => {
  const trust = await import('../shared/orderTrust')
  assert.equal(trust.detectChatSafetyRisks('Message me on Telegram t.me/seller').kinds.includes('off_platform'), true)
  assert.equal(trust.detectChatSafetyRisks('Please send upfront before we start').kinds.includes('upfront_fee'), true)
  assert.equal(trust.detectChatSafetyRisks('Share your 24-word passphrase').kinds.includes('passphrase'), true)
  const safe = trust.detectChatSafetyRisks('Logo looks great, ready for milestone 2!')
  assert.equal(safe.risky, false)
  assert.equal(safe.kinds.length, 0)
})

console.log(`\n${'─'.repeat(50)}`)
console.log(`Unit Results: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
