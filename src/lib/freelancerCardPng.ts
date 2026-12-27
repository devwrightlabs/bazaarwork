// Shareable freelancer gig card (portrait 1080x1350 PNG + QR) for phone stories and chats.
// Never labels a freelancer "verified": BazaarWork does not independently verify skills here.

import { qrMatrix } from './gigCardPng'

export const FREELANCER_CARD_WIDTH = 1080
export const FREELANCER_CARD_HEIGHT = 1350

export function canonicalSellerUrl(sellerId: string): string {
  return 'https://bazaarwork-app.pages.dev/seller/' + encodeURIComponent(sellerId)
}

export interface FreelancerCardInput {
  sellerId: string
  displayName: string
  username: string
  gigTitle: string
  category: string
  pricePi: number
  deliveryDays: number
  founding?: boolean
  rating?: number
  reviewCount?: number
}

export function freelancerCardLayout(input: FreelancerCardInput) {
  const price = Math.round((Number(input.pricePi) || 0) * 100) / 100
  const days = Math.max(1, Math.trunc(input.deliveryDays || 1))
  const reviews = Math.max(0, Math.trunc(input.reviewCount || 0))
  return {
    url: canonicalSellerUrl(input.sellerId),
    kicker: 'Work with me on BazaarWork',
    name: input.displayName || 'Pi freelancer',
    handle: '@' + (input.username || 'freelancer'),
    role: input.founding ? 'Founding Freelancer' : 'Pi Freelancer',
    gig: input.gigTitle,
    category: input.category,
    price: 'From ' + price + ' Pi',
    delivery: days + ' day' + (days === 1 ? '' : 's') + ' delivery',
    reviews: reviews > 0 ? reviews + ' review' + (reviews === 1 ? '' : 's') + ' · ' + (Math.round((input.rating || 0) * 10) / 10).toFixed(1) + ' / 5' : 'New on BazaarWork',
    scan: 'Scan to see my gigs and hire me in Pi',
    footer: '0% Freelancer Commission · Powered by PegPay',
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = String(text || '').split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const next = line ? line + ' ' + w : w
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line)
      line = w
    } else line = next
  }
  if (line) lines.push(line)
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines)
    kept[maxLines - 1] = kept[maxLines - 1].replace(/\s+\S*$/, '') + '…'
    return kept
  }
  return lines
}

export async function renderFreelancerCardPng(input: FreelancerCardInput): Promise<string> {
  const layout = freelancerCardLayout(input)
  const canvas = document.createElement('canvas')
  canvas.width = FREELANCER_CARD_WIDTH
  canvas.height = FREELANCER_CARD_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is unavailable')
  const W = FREELANCER_CARD_WIDTH

  ctx.fillStyle = '#FFFBF2'
  ctx.fillRect(0, 0, W, FREELANCER_CARD_HEIGHT)
  const band = ctx.createLinearGradient(0, 0, W, 520)
  band.addColorStop(0, '#0D6E6E')
  band.addColorStop(1, '#0A4F4F')
  ctx.fillStyle = band
  ctx.fillRect(0, 0, W, 560)

  ctx.fillStyle = '#E0A458'
  ctx.font = '700 40px sans-serif'
  ctx.fillText('BazaarWork', 80, 120)
  ctx.fillStyle = '#F5EFE6'
  ctx.font = '500 36px sans-serif'
  ctx.fillText(layout.kicker, 80, 190)

  ctx.font = '800 84px sans-serif'
  wrap(ctx, layout.name, W - 160, 2).forEach((l, i) => ctx.fillText(l, 80, 310 + i * 92))
  ctx.fillStyle = '#CFE8E6'
  ctx.font = '500 40px sans-serif'
  ctx.fillText(layout.handle + ' · ' + layout.role, 80, 500)

  ctx.fillStyle = '#8A5A12'
  ctx.font = '700 32px sans-serif'
  ctx.fillText(layout.category, 80, 650)
  ctx.fillStyle = '#1B1F1D'
  ctx.font = '700 60px sans-serif'
  wrap(ctx, layout.gig, W - 160, 2).forEach((l, i) => ctx.fillText(l, 80, 730 + i * 72))

  ctx.fillStyle = '#0D6E6E'
  ctx.font = '800 72px sans-serif'
  ctx.fillText(layout.price, 80, 920)
  ctx.fillStyle = '#4B5563'
  ctx.font = '500 34px sans-serif'
  ctx.fillText(layout.delivery + ' · ' + layout.reviews, 80, 975)

  const qr = qrMatrix(layout.url)
  const qrSize = 250
  const qx = W - 80 - qrSize
  const qy = 1030
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(qx - 16, qy - 16, qrSize + 32, qrSize + 32)
  ctx.strokeStyle = '#E6DAC8'
  ctx.lineWidth = 2
  ctx.strokeRect(qx - 16, qy - 16, qrSize + 32, qrSize + 32)
  const cell = qrSize / qr.size
  ctx.fillStyle = '#121412'
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.dark(x, y)) ctx.fillRect(qx + x * cell, qy + y * cell, Math.ceil(cell), Math.ceil(cell))
    }
  }
  ctx.fillStyle = '#1B1F1D'
  ctx.font = '600 34px sans-serif'
  wrap(ctx, layout.scan, qx - 140, 2).forEach((l, i) => ctx.fillText(l, 80, 1120 + i * 46))
  ctx.fillStyle = '#4B5563'
  ctx.font = '500 28px sans-serif'
  ctx.fillText(layout.url.replace('https://', ''), 80, 1230)
  ctx.fillText(layout.footer, 80, 1280)

  return canvas.toDataURL('image/png')
}
