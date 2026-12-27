// Inquiry draft rules for BazaarWork gig pages.
// A tapped "ask before you order" question only prefills an editable draft.
// Contact Seller always starts from a blank draft, and a question tapped while
// signed out is carried through sign-in as a question id in the return URL.

export const ASK_PARAM = 'ask'

export interface InquiryDraft {
  prefill: string
  open: boolean
}

export function draftForContactSeller(): InquiryDraft {
  return { prefill: '', open: true }
}

export function draftForQuestion(message: string): InquiryDraft {
  return { prefill: message, open: true }
}

export function closedDraft(): InquiryDraft {
  return { prefill: '', open: false }
}

export function gigReturnPath(gigId: string, tier: string, askId?: string | null): string {
  const params = new URLSearchParams()
  params.set('tier', tier)
  if (askId) params.set(ASK_PARAM, askId)
  return '/gig/' + gigId + '?' + params.toString()
}

export function restoredQuestionMessage(
  askId: string | null | undefined,
  questions: ReadonlyArray<{ id: string; message: string }>,
): string | null {
  if (!askId) return null
  const match = questions.find((q) => q.id === askId)
  return match ? match.message : null
}

export interface InquirySummary {
  id: string
  buyerId: string
  sellerId: string
  gigId: string | null
}

// Find an existing thread without creating one. Opening the chat must not
// create an inquiry; the thread is created only when the buyer presses send.
export function findExistingInquiry(
  inquiries: ReadonlyArray<InquirySummary>,
  target: { userId: string; sellerId: string; gigId?: string | null },
): InquirySummary | null {
  // Profile contact opens the chat without a gig. The server then reuses the
  // most recent thread between the two users, so match any gig in that case.
  const anyGig = target.gigId === undefined
  const gigId = target.gigId ?? null
  return (
    inquiries.find(
      (inq) =>
        (anyGig || (inq.gigId ?? null) === gigId) &&
        ((inq.buyerId === target.userId && inq.sellerId === target.sellerId) ||
          (inq.sellerId === target.userId && inq.buyerId === target.sellerId)),
    ) ?? null
  )
}
