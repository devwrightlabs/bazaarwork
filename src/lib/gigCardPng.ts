import * as QRCodeModule from '../vendor/qrcode-core/qrcode.cjs'

type QrApi = {
  create(text: string, options?: { errorCorrectionLevel?: string }): {
    modules: { size: number; get(x: number, y: number): boolean | number }
  }
}

const QRCode: QrApi = typeof (QRCodeModule as unknown as QrApi).create === 'function'
  ? (QRCodeModule as unknown as QrApi)
  : ((QRCodeModule as unknown as { default: QrApi }).default)

export const GIG_CARD_WIDTH = 1200
export const GIG_CARD_HEIGHT = 630

export function canonicalGigUrl(gigId: string): string {
  return 'https://bazaarwork-app.pages.dev/gig/' + gigId
}

export function formatGigCardPrice(pricePi: number): string {
  const rounded = Math.round(pricePi * 100) / 100
  return String(rounded) + ' Pi'
}

export function gigCardLayout(input: {
  id: string
  title: string
  category: string
  username: string
  pricePi: number
  deliveryDays: number
  founding?: boolean
  verified?: boolean
}) {
  const price = formatGigCardPrice(input.pricePi)
  const badge = input.founding ? 'Founding Freelancer' : input.verified ? 'Verified Freelancer' : 'Freelancer'
  return {
    url: canonicalGigUrl(input.id),
    title: input.title,
    category: input.category,
    seller: '@' + input.username,
    badge,
    delivery: input.deliveryDays + ' day' + (input.deliveryDays === 1 ? '' : 's') + ' delivery',
    price,
    footer: '0% Freelancer Commission · Powered by PegPay',
    wordmark: 'BazaarWork',
  }
}

export function qrMatrix(text: string): { size: number; dark: (x: number, y: number) => boolean } {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' })
  const size = qr.modules.size
  return {
    size,
    dark: (x: number, y: number) => Boolean(qr.modules.get(x, y)),
  }
}

function drawBrandMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const grad = ctx.createLinearGradient(x, y, x + size, y + size)
  grad.addColorStop(0, '#D9913B')
  grad.addColorStop(0.55, '#D97706')
  grad.addColorStop(1, '#0D6E6E')
  ctx.fillStyle = grad
  const r = size * 0.25
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + size, y, x + size, y + size, r)
  ctx.arcTo(x + size, y + size, x, y + size, r)
  ctx.arcTo(x, y + size, x, y, r)
  ctx.arcTo(x, y, x + size, y, r)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#FFFBF2'
  ctx.lineWidth = Math.max(2, size * 0.06)
  ctx.strokeRect(x + size * 0.22, y + size * 0.38, size * 0.56, size * 0.38)
  ctx.beginPath()
  ctx.moveTo(x + size * 0.38, y + size * 0.38)
  ctx.lineTo(x + size * 0.38, y + size * 0.28)
  ctx.lineTo(x + size * 0.62, y + size * 0.28)
  ctx.lineTo(x + size * 0.62, y + size * 0.38)
  ctx.stroke()
}

export async function renderGigCardPng(input: Parameters<typeof gigCardLayout>[0]): Promise<string> {
  const layout = gigCardLayout(input)
  const canvas = document.createElement('canvas')
  canvas.width = GIG_CARD_WIDTH
  canvas.height = GIG_CARD_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is unavailable')

  ctx.fillStyle = '#121412'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const glow = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
  glow.addColorStop(0, 'rgba(13,110,110,0.35)')
  glow.addColorStop(1, 'rgba(217,145,59,0.18)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  drawBrandMark(ctx, 64, 56, 72)
  ctx.fillStyle = '#F5EFE6'
  ctx.font = '700 42px sans-serif'
  ctx.fillText('BazaarWork', 156, 106)

  ctx.fillStyle = '#E0A458'
  ctx.font = '600 24px sans-serif'
  ctx.fillText(layout.category, 64, 190)

  ctx.fillStyle = '#F5EFE6'
  ctx.font = '700 46px sans-serif'
  const maxTitleWidth = 740
  const words = layout.title.split(/\s+/)
  const titleLines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? line + ' ' + word : word
    if (ctx.measureText(next).width > maxTitleWidth && line) {
      titleLines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) titleLines.push(line)
  const shown = titleLines.slice(0, 2)
  if (titleLines.length > 2) shown[1] = shown[1].replace(/\s+\S*$/, '') + '…'
  shown.forEach((part, i) => ctx.fillText(part, 64, 250 + i * 56))

  ctx.font = '500 30px sans-serif'
  ctx.fillStyle = '#C8C2B6'
  ctx.fillText(layout.seller + ' · ' + layout.badge, 64, 372)
  ctx.fillText(layout.delivery, 64, 416)

  ctx.fillStyle = '#2DD4BF'
  ctx.font = '800 64px sans-serif'
  ctx.fillText(layout.price, 64, 490)

  ctx.fillStyle = '#F5EFE6'
  ctx.font = '600 24px sans-serif'
  ctx.fillText(layout.footer, 64, 560)

  const qr = qrMatrix(layout.url)
  const qrSize = 280
  const quiet = 16
  const originX = 860
  const originY = 170
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(originX - quiet, originY - quiet, qrSize + quiet * 2, qrSize + quiet * 2)
  const cell = qrSize / qr.size
  ctx.fillStyle = '#121412'
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.dark(x, y)) ctx.fillRect(originX + x * cell, originY + y * cell, Math.ceil(cell), Math.ceil(cell))
    }
  }

  return canvas.toDataURL('image/png')
}
