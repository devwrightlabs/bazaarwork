/**
 * Deterministic Anti-Leakage Contact Redaction Guard.
 * Masks external contact details in pre-booking inquiries and pre-completion order chat.
 */

export const REDACTION_PLACEHOLDER = '[redacted — keep chat in BazaarWork until order completion]'

const ALLOWED_HOST_PATTERNS = [
  /bazaarwork-app\.pages\.dev/i,
  /bazaarwork\.devwrightlabs\.workers\.dev/i,
]

export interface RedactionResult {
  text: string
  redacted: boolean
  redactionCount: number
  matchedTypes: string[]
}

export function redactContactInfo(input: string): RedactionResult {
  if (!input || typeof input !== 'string') {
    return { text: '', redacted: false, redactionCount: 0, matchedTypes: [] }
  }
  let text = input
  let count = 0
  const matched = new Set<string>()

  const replaceWith = (regex: RegExp, kind: string, filter?: (m: string) => boolean) => {
    text = text.replace(regex, (match) => {
      if (filter && !filter(match)) return match
      count++
      matched.add(kind)
      return REDACTION_PLACEHOLDER
    })
  }

  // 1. Emails
  replaceWith(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, 'email')

  // 2. Messenger invite links (Telegram, WhatsApp, Discord, Signal, Skype)
  replaceWith(/(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me|wa\.me|api\.whatsapp\.com|discord\.gg|discord\.com\/invite|signal\.me|join\.skype\.com)\/[^\s<>"']+/gi, 'messenger_link')

  // 3. Messenger @handles preceded by platform cue
  replaceWith(/\b(?:telegram|tg|whatsapp|wa|discord|signal|skype|instagram|ig|dm\s+me\s+(?:at|on))\s*[:\-@]?\s*@?[A-Za-z0-9_.]{3,32}\b/gi, 'messenger_handle')

  // 4. External URLs (preserving BazaarWork hosts)
  replaceWith(/\bhttps?:\/\/[^\s<>"']+/gi, 'external_url', (m) => !ALLOWED_HOST_PATTERNS.some((p) => p.test(m)))
  replaceWith(/\bwww\.[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\/[^\s<>"']*)?/gi, 'external_url', (m) => !ALLOWED_HOST_PATTERNS.some((p) => p.test(m)))

  // 5. Phone numbers (7-15 digits, international or local)
  replaceWith(/(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{3,4}[\s.-]\d{3,4}(?:[\s.-]\d{2,4})?\b/g, 'phone', (m) => {
    const digits = m.replace(/\D/g, '')
    return digits.length >= 7 && digits.length <= 15
  })

  return {
    text,
    redacted: count > 0,
    redactionCount: count,
    matchedTypes: Array.from(matched),
  }
}
