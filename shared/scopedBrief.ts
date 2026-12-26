import { calculateBuyerFee } from './fees'
import { splitMilestonePi } from './pegpay'

export type BriefPresetId = 'quick' | 'standard' | 'full'

export interface BriefDeliverable {
  id: string
  text: string
  done: boolean
  milestone: number
  targetDay: number
}

export interface ScopedBrief {
  preset: BriefPresetId
  milestoneCount: 2 | 3 | 4
  deliverables: BriefDeliverable[]
  revisionCap: number
  turnaroundDays: number
  acceptance: string
}

const CATEGORY_DELIVERABLES: Record<string, string[]> = {
  development: ['Scope and technical plan', 'Working implementation', 'Source files and handoff notes', 'Bug-fix pass'],
  design: ['Moodboard and direction', 'Draft screens', 'Final design files', 'Export package'],
  writing: ['Outline', 'First draft', 'Edited final copy', 'Source document'],
  marketing: ['Campaign plan', 'Draft assets', 'Final assets', 'Performance notes'],
  video: ['Shot list', 'Rough cut', 'Final cut', 'Export files'],
  music: ['Reference track notes', 'Draft mix', 'Final master', 'Stems'],
  translation: ['Source review', 'Draft translation', 'Proofread final', 'Glossary'],
  business: ['Discovery notes', 'Draft deliverable', 'Final deliverable', 'Summary notes'],
}

export const BRIEF_PRESETS: { id: BriefPresetId; label: string; milestones: 2 | 3 | 4 }[] = [
  { id: 'quick', label: 'Quick Turnaround (2 Milestones)', milestones: 2 },
  { id: 'standard', label: 'Standard Project (3 Milestones)', milestones: 3 },
  { id: 'full', label: 'Full Build (4 Milestones)', milestones: 4 },
]

export function defaultPresetForGig(deliveryDays: number): BriefPresetId {
  if (deliveryDays <= 3) return 'quick'
  if (deliveryDays <= 10) return 'standard'
  return 'full'
}

export function buildPresetBrief(category: string, deliveryDays: number, preset: BriefPresetId): ScopedBrief {
  const meta = BRIEF_PRESETS.find((p) => p.id === preset) ?? BRIEF_PRESETS[1]
  const pool = CATEGORY_DELIVERABLES[category] ?? CATEGORY_DELIVERABLES.business
  const count = meta.milestones
  const deliverables: BriefDeliverable[] = pool.slice(0, count).map((text, i) => ({
    id: preset + '-' + (i + 1),
    text,
    done: false,
    milestone: i + 1,
    targetDay: Math.max(1, Math.round(((i + 1) / count) * Math.max(1, deliveryDays))),
  }))
  return {
    preset,
    milestoneCount: count,
    deliverables,
    revisionCap: count,
    turnaroundDays: Math.max(1, deliveryDays),
    acceptance: 'Buyer accepts each milestone when the listed deliverables are complete and match this brief.',
  }
}

export function toggleDeliverable(brief: ScopedBrief, id: string): ScopedBrief {
  return {
    ...brief,
    deliverables: brief.deliverables.map((d) => (d.id === id ? { ...d, done: !d.done } : d)),
  }
}

export function addDeliverable(brief: ScopedBrief, text: string): ScopedBrief {
  const clean = text.trim()
  if (!clean) return brief
  const milestone = brief.milestoneCount
  return {
    ...brief,
    deliverables: [
      ...brief.deliverables,
      {
        id: 'custom-' + (brief.deliverables.length + 1) + '-' + clean.slice(0, 12),
        text: clean,
        done: false,
        milestone,
        targetDay: brief.turnaroundDays,
      },
    ],
  }
}

export function removeDeliverable(brief: ScopedBrief, id: string): ScopedBrief {
  return { ...brief, deliverables: brief.deliverables.filter((d) => d.id !== id) }
}

export function briefFeeSummary(subtotalPi: number) {
  const fee = calculateBuyerFee(subtotalPi)
  return {
    subtotalPi: fee.subtotalPi,
    buyerFeePi: fee.feePi,
    freelancerCommissionPi: 0,
    freelancerPayoutPi: fee.freelancerPayoutPi,
    totalPi: fee.totalPi,
    feeFloorApplied: fee.feeFloorApplied,
  }
}

export function formatBriefPi(amount: number): string {
  const rounded = Math.round(amount * 100) / 100
  return String(rounded) + ' Pi'
}

export function formatScopedBrief(brief: ScopedBrief, gigTitle: string, subtotalPi: number): string {
  const fees = briefFeeSummary(subtotalPi)
  const parts = splitMilestonePi(subtotalPi, brief.milestoneCount)
  const lines = [
    '# Scoped milestone brief',
    '',
    'Gig: ' + gigTitle,
    'Preset: ' + (BRIEF_PRESETS.find((p) => p.id === brief.preset)?.label ?? brief.preset),
    'Turnaround: ' + brief.turnaroundDays + ' days',
    'Revision cap: ' + brief.revisionCap,
    'Acceptance: ' + brief.acceptance,
    '',
    '## Milestones',
  ]
  for (let i = 0; i < brief.milestoneCount; i++) {
    lines.push('')
    lines.push('### Milestone ' + (i + 1) + ' — ' + formatBriefPi(parts[i]))
    for (const item of brief.deliverables.filter((d) => d.milestone === i + 1)) {
      lines.push('- [' + (item.done ? 'x' : ' ') + '] ' + item.text + ' (target day ' + item.targetDay + ')')
    }
  }
  lines.push('')
  lines.push('## Pi fee summary')
  lines.push('Subtotal: ' + formatBriefPi(fees.subtotalPi))
  lines.push('Buyer service fee (5%): ' + formatBriefPi(fees.buyerFeePi))
  lines.push('Freelancer commission: 0 Pi (freelancer keeps 100% of subtotal)')
  lines.push('Total: ' + formatBriefPi(fees.totalPi))
  lines.push('')
  lines.push('Powered by PegPay')
  return lines.join('\n')
}
