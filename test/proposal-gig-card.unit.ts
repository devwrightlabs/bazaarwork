import assert from 'node:assert/strict'
import { buildProposalPdf, buildProposalModel, pdfSafeText, proposalFilename, PROPOSAL_ACCEPT_LABEL } from '../src/lib/proposalPdf'
import { freelancerCardLayout, canonicalSellerUrl } from '../src/lib/freelancerCardPng'
import { gigCardLayout } from '../src/lib/gigCardPng'
import { buildPresetBrief } from '../shared/scopedBrief'
import { briefFeeSummary } from '../shared/scopedBrief'

let passed = 0
function test(name: string, fn: () => void) {
  fn()
  passed++
  console.log('ok - ' + name)
}

const brief = buildPresetBrief('design', 7, 'standard')
const pdfText = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1')

test('proposal PDF is a valid single-page PDF with proposal content', () => {
  const bytes = buildProposalPdf({ gigId: 'g1', gigTitle: 'Logo design', freelancerName: 'Asha', clientName: 'Bakery', brief, amountPi: 100 })
  const text = pdfText(bytes)
  assert.ok(text.startsWith('%PDF-1.4'))
  assert.ok(text.trimEnd().endsWith('%%EOF'))
  assert.ok(text.includes('(Project Proposal)'))
  assert.ok(text.includes('(Logo design)'))
  assert.ok(text.includes('(' + PROPOSAL_ACCEPT_LABEL + ')'))
  assert.ok(text.includes('bazaarwork-app.pages.dev/gig/g1'))
  assert.ok(text.includes('(Before you accept)'))
  assert.ok(!text.includes('$'))
})

test('proposal keeps existing fee rules: 0% seller, 5% buyer, existing 0.5 Pi floor', () => {
  const small = buildProposalModel({ gigId: 'g1', gigTitle: 'T', freelancerName: 'F', brief, amountPi: 4 })
  const fees = briefFeeSummary(4)
  assert.equal(fees.buyerFeePi, 0.5)
  assert.deepEqual(small.fees.map((f) => f.value), ['4 Pi', '0.5 Pi', '0 Pi', '4 Pi', '4.5 Pi'])
  assert.ok(small.fees[1].label.includes('minimum fee applied'))
  const big = buildProposalModel({ gigId: 'g1', gigTitle: 'T', freelancerName: 'F', brief, amountPi: 100 })
  assert.deepEqual(big.fees.map((f) => f.value), ['100 Pi', '5 Pi', '0 Pi', '100 Pi', '105 Pi'])
})

test('proposal escapes PDF delimiters and strips currency glyphs', () => {
  const bytes = buildProposalPdf({ gigId: 'g2', gigTitle: 'Logo (v2) \\ $pecial \u03c0', freelancerName: 'A', brief, amountPi: 20 })
  const text = pdfText(bytes)
  assert.ok(text.includes('Logo \\(v2\\) \\\\ pecial Pi'))
  assert.equal(pdfSafeText('a (b)'), 'a (b)')
  assert.equal(proposalFilename('Logo Design!'), 'bazaarwork-proposal-logo-design.pdf')
})

test('long milestone lists paginate instead of overflowing', () => {
  let long = brief
  for (let i = 0; i < 40; i++) {
    long = { ...long, deliverables: [...long.deliverables, { id: 'c' + i, text: 'Extra deliverable number ' + i + ' with a fairly long description', done: false, milestone: (i % 3) + 1, targetDay: 5 }] }
  }
  const text = pdfText(buildProposalPdf({ gigId: 'g3', gigTitle: 'Big', freelancerName: 'A', brief: long, amountPi: 50 }))
  const count = Number(/\/Count (\d+)/.exec(text)?.[1])
  assert.ok(count >= 2, 'expected multiple pages, got ' + count)
})

test('freelancer card never says verified and links to the seller profile QR', () => {
  const layout = freelancerCardLayout({ sellerId: 's 1', displayName: 'Asha', username: 'asha', gigTitle: 'Logo', category: 'design', pricePi: 12.5, deliveryDays: 3, reviewCount: 0 })
  assert.equal(layout.url, 'https://bazaarwork-app.pages.dev/seller/s%201')
  assert.equal(canonicalSellerUrl('abc'), 'https://bazaarwork-app.pages.dev/seller/abc')
  assert.equal(layout.price, 'From 12.5 Pi')
  assert.ok(!JSON.stringify(layout).toLowerCase().includes('verified'))
  assert.equal(layout.reviews, 'New on BazaarWork')
})

test('existing landscape gig card no longer labels self-reported skills as verified', () => {
  const layout = gigCardLayout({ id: 'g', title: 'T', category: 'design', username: 'u', pricePi: 5, deliveryDays: 2, verified: true })
  assert.ok(!layout.badge.toLowerCase().includes('verified'))
})

import { canonicalGigUrl } from '../src/lib/gigCardPng'
import { buildPreOrderQuestions, estimatedDeliveryDate } from '../src/lib/preOrderQuestions'

test('canonical gig URL percent-encodes the gig ID', () => {
  assert.equal(canonicalGigUrl('gig-123'), 'https://bazaarwork-app.pages.dev/gig/gig-123')
  assert.equal(canonicalGigUrl('a b/c?d#e'), 'https://bazaarwork-app.pages.dev/gig/a%20b%2Fc%3Fd%23e')
  const bytes = buildProposalPdf({ gigId: 'x/y', gigTitle: 'Logo design', freelancerName: 'Asha', brief, amountPi: 100 })
  assert.ok(pdfText(bytes).includes('bazaarwork-app.pages.dev/gig/x%2Fy'))
})

test('ask-before-you-order starters name the package and stay Pi-only', () => {
  const qs = buildPreOrderQuestions({ gigTitle: 'Logo   design', packageName: 'Standard', deliveryDays: 3, revisions: 2 })
  assert.equal(qs.length, 4)
  assert.ok(qs.every((q) => q.message.includes('Standard')))
  assert.ok(qs[0].message.includes('"Logo design"'))
  assert.ok(qs[2].message.includes('within 3 days'))
  assert.ok(qs[3].message.includes('2 revisions'))
  assert.ok(!JSON.stringify(qs).includes('$'))
  const unlimited = buildPreOrderQuestions({ gigTitle: '', packageName: '', deliveryDays: 0, revisions: 999 })
  assert.ok(unlimited[3].message.includes('unlimited revisions'))
  assert.ok(unlimited[2].message.startsWith('Hi! How soon'))
  const from = new Date(2026, 11, 27)
  assert.equal(estimatedDeliveryDate(3, from)?.getDate(), 30)
  assert.equal(estimatedDeliveryDate(0, from), null)
})

console.log(passed + ' passed')
