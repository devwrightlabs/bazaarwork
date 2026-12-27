// Inquiry attachment link rules, shared by the Express inquiry routes and the
// client chat. These mirror the production Worker's rules so an attachment that
// the Worker would reject is also hidden or rejected everywhere else.
import type { InquiryAttachment } from './marketplace'

// Attachment links: https URLs, or inline data URLs of the file types the chat
// lets people attach (.txt, .md, .pdf, .png, .jpg, .jpeg, .webp, .json, .csv).
const INQUIRY_ATTACHMENT_DATA_TYPES = new Set([
  'text/plain',
  'text/markdown',
  'text/x-markdown',
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/json',
  'text/csv',
  'application/csv',
])
const INQUIRY_ATTACHMENT_EXTENSIONS = new Set(['txt', 'md', 'pdf', 'png', 'jpg', 'jpeg', 'webp', 'json', 'csv'])

export const INQUIRY_ATTACHMENT_REJECTED =
  'Attachments must be an https link or a supported file (image, PDF, text, CSV, or JSON).'

export function inquiryAttachmentUrlAllowed(url: string, mimeType: string, name: string): boolean {
  if (/^https:\/\//i.test(url)) {
    try {
      const parsed = new URL(url)
      return parsed.protocol === 'https:' && !parsed.username && !parsed.password
    } catch {
      return false
    }
  }
  const match = /^data:([^;,]*)((?:;[^;,=]+(?:=[^;,]*)?)*)(;base64)?,/i.exec(url)
  if (!match) return false
  const dataType = match[1].trim().toLowerCase()
  if (INQUIRY_ATTACHMENT_DATA_TYPES.has(dataType)) return true
  // Browsers sometimes leave the type empty or use application/octet-stream.
  if (dataType === '' || dataType === 'application/octet-stream') {
    const ext = name.toLowerCase().split('.').pop() || ''
    const declared = mimeType.toLowerCase().split(';')[0].trim()
    return (
      INQUIRY_ATTACHMENT_EXTENSIONS.has(ext) &&
      (declared === '' || declared === 'application/octet-stream' || INQUIRY_ATTACHMENT_DATA_TYPES.has(declared))
    )
  }
  return false
}

export type InquiryAttachmentCheck =
  | { ok: true; attachments: InquiryAttachment[] }
  | { ok: false; error: string }

// Validates attachments on a message being sent. Same limits as the Worker.
export function checkInquiryAttachments(raw: unknown): InquiryAttachmentCheck {
  if (raw == null) return { ok: true, attachments: [] }
  if (!Array.isArray(raw)) return { ok: false, error: 'Invalid attachment.' }
  if (raw.length > 3) return { ok: false, error: 'You can attach up to 3 files.' }
  const out: InquiryAttachment[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') return { ok: false, error: 'Invalid attachment.' }
    const a = item as Record<string, unknown>
    const name = typeof a.name === 'string' ? a.name : ''
    const mimeType = typeof a.mimeType === 'string' ? a.mimeType : ''
    const size = typeof a.size === 'number' ? a.size : NaN
    const url = typeof a.url === 'string' ? a.url : ''
    if (!name || name.length > 160 || !mimeType || mimeType.length > 100) return { ok: false, error: 'Invalid attachment.' }
    if (!Number.isInteger(size) || size < 0 || size > 5 * 1024 * 1024) return { ok: false, error: 'Attachment is too large.' }
    if (!url || url.length > 200_000) return { ok: false, error: 'Invalid attachment.' }
    if (!inquiryAttachmentUrlAllowed(url, mimeType, name)) {
      return { ok: false, error: INQUIRY_ATTACHMENT_REJECTED }
    }
    out.push({ name, mimeType, size, url })
  }
  return { ok: true, attachments: out }
}

// Messages saved before attachment links were restricted may still hold unsafe
// URLs (javascript:, http:, data:text/html, ...). Recheck every stored
// attachment and drop any that would not be accepted today. Accepts either the
// stored JSON text or an already-parsed value.
export function safeStoredInquiryAttachments(raw: unknown): InquiryAttachment[] {
  let parsed: unknown = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(parsed)) return []
  const out: InquiryAttachment[] = []
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue
    const a = item as Record<string, unknown>
    const name = typeof a.name === 'string' ? a.name : ''
    const mimeType = typeof a.mimeType === 'string' ? a.mimeType : ''
    const size = typeof a.size === 'number' && Number.isFinite(a.size) ? a.size : 0
    const url = typeof a.url === 'string' ? a.url : ''
    if (!name || !url || url.length > 200_000) continue
    if (!inquiryAttachmentUrlAllowed(url, mimeType, name)) continue
    out.push({ name, mimeType, size, url })
  }
  return out
}

// Returns a copy of a message with unsafe stored attachments removed.
export function withSafeAttachments<T extends { attachments?: unknown }>(message: T): T {
  return { ...message, attachments: safeStoredInquiryAttachments(message.attachments) }
}
