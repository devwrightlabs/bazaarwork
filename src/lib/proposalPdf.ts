// Client-ready proposal PDF built from the scoped milestone brief.
// Pure client-side: writes a minimal PDF 1.4 file (Helvetica text + vector QR), no dependencies,
// no network, no database. Fee numbers come from briefFeeSummary, which uses the existing
// calculateBuyerFee rules (0% freelancer commission, 5% buyer service fee, existing minimum floor).

import { briefFeeSummary, formatBriefPi, BRIEF_PRESETS, type ScopedBrief } from '../../shared/scopedBrief'
import { splitMilestonePi } from '../../shared/pegpay'
import { qrMatrix, canonicalGigUrl } from './gigCardPng'

export interface ProposalInput {
  gigId: string
  gigTitle: string
  freelancerName: string
  clientName?: string
  brief: ScopedBrief
  amountPi: number
  preparedAt?: Date
}

export const PROPOSAL_ACCEPT_LABEL = 'Accept & Pay via BazaarWork'

/** Map text to WinAnsi-safe ASCII so the standard PDF fonts render it. */
export function pdfSafeText(input: string): string {
  return String(input ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u03c0/g, 'Pi')
    .replace(/\$/g, '')
    .replace(/[^\x20-\x7E]/g, '')
}

function pdfEscape(s: string): string {
  return pdfSafeText(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

export function wrapText(text: string, maxChars: number): string[] {
  const words = pdfSafeText(text).split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    if (word.length > maxChars) {
      if (line) lines.push(line)
      for (let i = 0; i < word.length; i += maxChars) lines.push(word.slice(i, i + maxChars))
      line = ''
      continue
    }
    const next = line ? line + ' ' + word : word
    if (next.length > maxChars && line) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines.length ? lines : ['']
}

export interface ProposalModel {
  title: string
  gigTitle: string
  freelancer: string
  client: string
  preset: string
  turnaround: string
  revisions: string
  acceptance: string
  milestones: { heading: string; items: string[] }[]
  fees: { label: string; value: string; strong?: boolean }[]
  feeNote: string
  acceptUrl: string
  prepared: string
  checklist: string[]
}

export function buildProposalModel(input: ProposalInput): ProposalModel {
  const fees = briefFeeSummary(input.amountPi)
  const parts = splitMilestonePi(input.amountPi, input.brief.milestoneCount)
  const milestones = []
  for (let i = 0; i < input.brief.milestoneCount; i++) {
    const items = input.brief.deliverables
      .filter((d) => d.milestone === i + 1)
      .map((d) => d.text + ' (target day ' + d.targetDay + ')')
    milestones.push({
      heading: 'Milestone ' + (i + 1) + ' - ' + formatBriefPi(parts[i] ?? 0),
      items: items.length ? items : ['Deliverables to be agreed'],
    })
  }
  const floor = fees.feeFloorApplied ? ' (minimum fee applied)' : ''
  const date = input.preparedAt ?? new Date()
  return {
    title: 'Project Proposal',
    gigTitle: input.gigTitle,
    freelancer: input.freelancerName || 'Freelancer',
    client: (input.clientName ?? '').trim() || 'Client',
    preset: BRIEF_PRESETS.find((p) => p.id === input.brief.preset)?.label ?? input.brief.preset,
    turnaround: input.brief.turnaroundDays + ' day' + (input.brief.turnaroundDays === 1 ? '' : 's'),
    revisions: String(input.brief.revisionCap),
    acceptance: input.brief.acceptance,
    milestones,
    fees: [
      { label: 'Project subtotal', value: formatBriefPi(fees.subtotalPi) },
      { label: 'Buyer service fee (5%)' + floor, value: formatBriefPi(fees.buyerFeePi) },
      { label: 'Freelancer commission (0%)', value: '0 Pi' },
      { label: 'Freelancer receives', value: formatBriefPi(fees.freelancerPayoutPi) },
      { label: 'Client total', value: formatBriefPi(fees.totalPi), strong: true },
    ],
    feeNote: 'All amounts are in Pi. The freelancer keeps 100% of the subtotal.',
    acceptUrl: canonicalGigUrl(input.gigId),
    prepared: date.toISOString().slice(0, 10),
    checklist: [
      'Do the milestones and deliverables match what you asked for?',
      'Is the turnaround of ' + input.brief.turnaroundDays + ' days realistic for your deadline?',
      'Are up to ' + input.brief.revisionCap + ' revision rounds enough?',
      'Scan the QR or open the gig link to accept and pay in Pi on BazaarWork.',
    ],
  }
}

type Op = string

const PAGE_W = 595.28
const PAGE_H = 841.89

class PdfPage {
  ops: Op[] = []
  text(x: number, y: number, size: number, str: string, bold = false, color = '0.07 0.09 0.15') {
    this.ops.push('BT /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + color + ' rg ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' Td (' + pdfEscape(str) + ') Tj ET')
  }
  rect(x: number, y: number, w: number, h: number, color: string) {
    this.ops.push(color + ' rg ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re f')
  }
  line(x1: number, y1: number, x2: number, y2: number) {
    this.ops.push('0.85 0.80 0.72 RG 0.8 w ' + x1.toFixed(2) + ' ' + y1.toFixed(2) + ' m ' + x2.toFixed(2) + ' ' + y2.toFixed(2) + ' l S')
  }
}

/** Render the proposal as PDF bytes. Adds pages if the milestone list is long. */
export function buildProposalPdf(input: ProposalInput): Uint8Array {
  const m = buildProposalModel(input)
  const pages: PdfPage[] = []
  let page = new PdfPage()
  pages.push(page)
  let y = PAGE_H - 56

  const newPage = () => {
    page = new PdfPage()
    pages.push(page)
    y = PAGE_H - 56
  }
  const ensure = (need: number) => {
    if (y - need < 60) newPage()
  }

  page.rect(0, PAGE_H - 14, PAGE_W, 14, '0.05 0.43 0.43')
  page.text(48, y, 11, 'BazaarWork', true, '0.05 0.43 0.43')
  page.text(PAGE_W - 150, y, 10, 'Prepared ' + m.prepared, false, '0.28 0.33 0.41')
  y -= 30
  page.text(48, y, 24, m.title, true)
  y -= 22
  for (const l of wrapText(m.gigTitle, 60)) {
    page.text(48, y, 15, l, true, '0.20 0.25 0.33')
    y -= 19
  }
  y -= 4
  page.text(48, y, 11, 'From: ' + m.freelancer)
  page.text(300, y, 11, 'For: ' + m.client)
  y -= 16
  page.text(48, y, 11, 'Scope: ' + m.preset + '  |  Turnaround: ' + m.turnaround + '  |  Revisions: ' + m.revisions)
  y -= 14
  page.line(48, y, PAGE_W - 48, y)
  y -= 22

  page.text(48, y, 14, 'Milestones', true)
  y -= 18
  for (const ms of m.milestones) {
    ensure(40)
    page.text(48, y, 12, ms.heading, true, '0.05 0.43 0.43')
    y -= 16
    for (const item of ms.items) {
      for (const l of wrapText(item, 85)) {
        ensure(16)
        page.text(60, y, 11, '- ' + l)
        y -= 15
      }
    }
    y -= 6
  }

  ensure(40)
  for (const l of wrapText('Acceptance: ' + m.acceptance, 95)) {
    ensure(15)
    page.text(48, y, 10, l, false, '0.28 0.33 0.41')
    y -= 14
  }
  y -= 8

  ensure(150)
  page.line(48, y, PAGE_W - 48, y)
  y -= 22
  page.text(48, y, 14, 'Pi fee summary', true)
  y -= 20
  for (const row of m.fees) {
    page.text(48, y, row.strong ? 12 : 11, row.label, Boolean(row.strong))
    page.text(330, y, row.strong ? 12 : 11, row.value, Boolean(row.strong))
    y -= 17
  }
  page.text(48, y, 10, m.feeNote, false, '0.28 0.33 0.41')
  y -= 24

  // Accept & Pay block with QR
  ensure(190)
  const boxTop = y + 12
  const boxH = 176
  page.rect(48, boxTop - boxH, PAGE_W - 96, boxH, '0.98 0.96 0.92')
  page.text(64, y - 8, 14, PROPOSAL_ACCEPT_LABEL, true, '0.05 0.43 0.43')
  page.text(64, y - 28, 10, 'Scan the QR code with your phone camera to open this gig,')
  page.text(64, y - 41, 10, 'review the scope, and pay in Pi through BazaarWork.')
  for (const [i, l] of wrapText(m.acceptUrl, 48).entries()) {
    page.text(64, y - 62 - i * 13, 10, l, false, '0.05 0.43 0.43')
  }
  page.text(64, y - 100, 9, 'BazaarWork never asks for your wallet seed phrase.', false, '0.28 0.33 0.41')
  const qr = qrMatrix(m.acceptUrl)
  const qrSize = 130
  const qx = PAGE_W - 48 - 24 - qrSize
  const qy = boxTop - boxH + 22
  page.rect(qx - 8, qy - 8, qrSize + 16, qrSize + 16, '1 1 1')
  const cell = qrSize / qr.size
  for (let yy = 0; yy < qr.size; yy++) {
    for (let xx = 0; xx < qr.size; xx++) {
      if (qr.dark(xx, yy)) {
        page.rect(qx + xx * cell, qy + qrSize - (yy + 1) * cell, cell + 0.05, cell + 0.05, '0.07 0.08 0.07')
      }
    }
  }
  y = boxTop - boxH - 24

  // Standout: client "Before you accept" checklist
  ensure(30 + m.checklist.length * 16)
  page.text(48, y, 13, 'Before you accept', true)
  y -= 18
  for (const q of m.checklist) {
    for (const l of wrapText(q, 90)) {
      ensure(15)
      page.rect(48, y - 1, 9, 9, '1 1 1')
      page.ops.push('0.05 0.43 0.43 RG 0.8 w 48 ' + (y - 1).toFixed(2) + ' 9 9 re S')
      page.text(64, y, 10.5, l)
      y -= 16
    }
  }

  for (const p of pages) {
    p.text(48, 34, 9, 'Powered by PegPay  |  BazaarWork proposal', false, '0.40 0.45 0.52')
  }

  return assemblePdf(pages)
}

function assemblePdf(pages: PdfPage[]): Uint8Array {
  const objs: string[] = []
  const pageIds: number[] = []
  // 1 catalog, 2 pages, 3 F1, 4 F2, then page/content pairs
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  let next = 5
  for (const p of pages) {
    const pid = next++
    const cid = next++
    pageIds.push(pid)
    const stream = p.ops.join('\n')
    objs[cid] = '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream'
    objs[pid] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PAGE_W + ' ' + PAGE_H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + cid + ' 0 R >>'
  }
  objs[2] = '<< /Type /Pages /Kids [' + pageIds.map((id) => id + ' 0 R').join(' ') + '] /Count ' + pageIds.length + ' >>'

  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'
  const offsets: number[] = []
  for (let i = 1; i < next; i++) {
    offsets[i] = out.length
    out += i + ' 0 obj\n' + objs[i] + '\nendobj\n'
  }
  const xref = out.length
  out += 'xref\n0 ' + next + '\n0000000000 65535 f \n'
  for (let i = 1; i < next; i++) out += String(offsets[i]).padStart(10, '0') + ' 00000 n \n'
  out += 'trailer\n<< /Size ' + next + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n'
  const bytes = new Uint8Array(out.length)
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff
  return bytes
}

export function proposalFilename(gigTitle: string): string {
  const slug = String(gigTitle ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
  return 'bazaarwork-proposal-' + (slug || 'gig') + '.pdf'
}
