import assert from 'node:assert/strict'
import {
  closedDraft,
  draftForContactSeller,
  draftForQuestion,
  findExistingInquiry,
  gigReturnPath,
  restoredQuestionMessage,
} from '../src/lib/inquiryDraft'
import { buildPreOrderQuestions } from '../src/lib/preOrderQuestions'

let passed = 0
function test(name: string, fn: () => void) {
  fn()
  passed++
  console.log('ok - ' + name)
}

const questions = buildPreOrderQuestions({
  gigTitle: 'Logo design',
  packageName: 'Standard',
  deliveryDays: 3,
  revisions: 2,
})

test('stale question draft is cleared when Contact Seller opens the chat', () => {
  const tapped = draftForQuestion(questions[1].message)
  assert.equal(tapped.prefill, questions[1].message)
  assert.equal(tapped.open, true)
  // Buyer closes the drawer without sending, then taps Contact Seller.
  const closed = closedDraft()
  assert.equal(closed.prefill, '')
  // Even if a previous prefill was still held, Contact Seller starts blank.
  const contact = draftForContactSeller()
  assert.equal(contact.prefill, '')
  assert.equal(contact.open, true)
  assert.notEqual(contact.prefill, tapped.prefill)
})

test('a question tapped while signed out is restored after sign-in', () => {
  const path = gigReturnPath('gig_1', 'standard', 'files')
  const url = new URL(path, 'https://bazaarwork-app.pages.dev')
  assert.equal(url.pathname, '/gig/gig_1')
  assert.equal(url.searchParams.get('tier'), 'standard')
  assert.equal(url.searchParams.get('ask'), 'files')
  const restored = restoredQuestionMessage(url.searchParams.get('ask'), questions)
  assert.equal(restored, questions.find((q) => q.id === 'files')?.message)
  assert.ok(restored && restored.includes('which final files'))
})

test('Contact Seller sign-in return does not carry a question', () => {
  const path = gigReturnPath('gig_1', 'basic')
  const url = new URL(path, 'https://bazaarwork-app.pages.dev')
  assert.equal(url.searchParams.get('ask'), null)
  assert.equal(restoredQuestionMessage(url.searchParams.get('ask'), questions), null)
  assert.equal(restoredQuestionMessage('not-a-question', questions), null)
})

test('opening chat finds an existing thread and does not invent one', () => {
  const threads = [
    { id: 'inq_other', buyerId: 'buyer', sellerId: 'seller', gigId: 'gig_2' },
    { id: 'inq_match', buyerId: 'buyer', sellerId: 'seller', gigId: 'gig_1' },
  ]
  assert.equal(findExistingInquiry(threads, { userId: 'buyer', sellerId: 'seller', gigId: 'gig_1' })?.id, 'inq_match')
  assert.equal(findExistingInquiry(threads, { userId: 'buyer', sellerId: 'seller', gigId: 'gig_9' }), null)
  assert.equal(findExistingInquiry([], { userId: 'buyer', sellerId: 'seller', gigId: 'gig_1' }), null)
})

test('profile contact without a gig finds the thread the server reuses', () => {
  const threads = [
    { id: 'inq_recent', buyerId: 'seller', sellerId: 'buyer', gigId: 'gig_2' },
    { id: 'inq_older', buyerId: 'buyer', sellerId: 'seller', gigId: null },
    { id: 'inq_unrelated', buyerId: 'buyer', sellerId: 'someone_else', gigId: 'gig_3' },
  ]
  assert.equal(findExistingInquiry(threads, { userId: 'buyer', sellerId: 'seller' })?.id, 'inq_recent')
  assert.equal(findExistingInquiry(threads, { userId: 'buyer', sellerId: 'seller', gigId: null })?.id, 'inq_older')
  assert.equal(findExistingInquiry(threads, { userId: 'buyer', sellerId: 'nobody' }), null)
})

console.log(passed + ' passed')
