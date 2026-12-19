/**
 * Server-side watermarked preview generator for BazaarWork's Deliverable Locker.
 * Buyers can inspect a watermarked preview BEFORE escrow release; the unwatermarked
 * original file is NEVER exposed until order.status === 'completed'.
 */

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
}

export function generateWatermarkedPreview(args: {
  filename: string
  mimeType: string
  originalData: string
  orderId: string
}): { previewUrl: string; watermarkText: string } {
  const shortOrder = args.orderId.slice(0, 12).toUpperCase()
  const watermarkText = `BAZAARWORK ESCROW PREVIEW • ORDER ${shortOrder} • UNLOCKS ON COMPLETION`

  if (args.mimeType.startsWith('image/')) {
    const safeFile = escapeXml(args.filename.slice(0, 48))
    const safeWm = escapeXml(watermarkText)
    // Generate a self-contained watermarked SVG preview card (never exposing raw downloadable original)
    const svg = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">',
      '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1a1230"/><stop offset="100%" stop-color="#0f0b1c"/></linearGradient></defs>',
      '<rect width="640" height="360" fill="url(#bg)"/>',
      '<rect x="16" y="16" width="608" height="328" rx="14" fill="none" stroke="#7c3aed" stroke-opacity="0.45" stroke-width="2" stroke-dasharray="8 6"/>',
      `<g opacity="0.22" transform="rotate(-24 320 180)" fill="#f5a623" font-family="sans-serif" font-size="16" font-weight="700">`,
      `<text x="40" y="90">${safeWm}</text>`,
      `<text x="10" y="185">${safeWm}</text>`,
      `<text x="40" y="280">${safeWm}</text>`,
      '</g>',
      '<text x="320" y="155" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="20" font-weight="700">Watermarked Image Preview</text>',
      `<text x="320" y="186" text-anchor="middle" fill="#c4b5fd" font-family="sans-serif" font-size="14">${safeFile}</text>`,
      '<text x="320" y="220" text-anchor="middle" fill="#f5a623" font-family="sans-serif" font-size="12">Original full-resolution asset unlocks immediately after Escrow Approval</text>',
      '</svg>',
    ].join('')
    return {
      previewUrl: `data:image/svg+xml;base64,${toBase64Utf8(svg)}`,
      watermarkText,
    }
  }

  // Text / code / document preview: return a safe watermarked excerpt (max 280 chars)
  let rawExcerpt = args.originalData
  if (rawExcerpt.startsWith('data:')) {
    const comma = rawExcerpt.indexOf(',')
    if (comma > 0) {
      const meta = rawExcerpt.slice(0, comma)
      const payload = rawExcerpt.slice(comma + 1)
      if (meta.includes(';base64')) {
        try {
          rawExcerpt = atob(payload).slice(0, 280)
        } catch {
          rawExcerpt = '[Binary document attached — watermarked preview only]'
        }
      } else {
        rawExcerpt = decodeURIComponent(payload).slice(0, 280)
      }
    }
  } else {
    rawExcerpt = rawExcerpt.slice(0, 280)
  }

  const previewText = [
    `=== ${watermarkText} ===`,
    `File: ${args.filename} (${args.mimeType})`,
    '------------------------------------------------------------',
    rawExcerpt,
    rawExcerpt.length >= 280 ? '... [TRUNCATED — FULL ORIGINAL UNLOCKS ON ESCROW RELEASE]' : '',
    '=== END WATERMARKED PREVIEW ===',
  ]
    .filter(Boolean)
    .join('\n')

  return {
    previewUrl: `data:text/plain;charset=utf-8,${encodeURIComponent(previewText)}`,
    watermarkText,
  }
}
