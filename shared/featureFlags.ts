/**
 * Shared Fail-Closed Feature Flags Core (FEATURE_FLAGS_SPEC.md v1.0.0).
 *
 * Non-negotiables:
 *  - Fail-closed everywhere: missing flag, disabled flag, missing DB, or DB error -> false / 503 FEATURE_DISABLED.
 *  - Default OFF (enabled = 0 / false). Max 3 dormant flags per app.
 *  - Zero Tier 2 DARE Act flags seeded in Wave 1.
 *  - Defense-in-depth Tier 2 hard lock at both PATCH and runtime evaluation.
 *  - Admin auth via FEATURE_ADMIN_TOKEN (fallback SUPPORT_ADMIN_TOKEN), min 16 chars, constant-time compare.
 */

import { constantTimeEqual } from './paymentRail'

export type FeatureStage = 'draft' | 'wave1' | 'wave2' | 'ga'
export type ComplianceTier = 0 | 1 | 2

export interface FeatureFlagRow {
  key: string
  enabled: boolean
  stage: FeatureStage
  complianceTier: ComplianceTier
  requiresLegalSignoff: boolean
  legalSignoffRef: string | null
  description: string
  updatedBy: string
  updatedAt: string
}

export interface FeatureFlagAuditRow {
  id: number
  flagKey: string
  previousEnabled: boolean
  newEnabled: boolean
  actor: string
  reason: string
  createdAt: string
}

export interface FeatureAdminEnv {
  FEATURE_ADMIN_TOKEN?: string
  SUPPORT_ADMIN_TOKEN?: string
  ALLOW_TIER2_FLAGS?: string
}

export const FLAG_KEY_REGEX = /^[a-z0-9_]{2,64}$/
export const MIN_ADMIN_TOKEN_LENGTH = 16

/**
 * Canonical Wave 1 starter flags for BazaarWork (FEATURE_FLAGS_SPEC.md §6).
 * Exactly 3 flags, ALL enabled = false (0), ZERO Tier 2 DARE Act flags.
 */
export const WAVE1_BAZAARWORK_FLAGS: ReadonlyArray<{
  key: string
  enabled: false
  stage: FeatureStage
  complianceTier: ComplianceTier
  requiresLegalSignoff: false
  description: string
}> = [
  {
    key: 'saved_gigs',
    enabled: false,
    stage: 'wave1',
    complianceTier: 0,
    requiresLegalSignoff: false,
    description: 'Bookmark gigs for later mobile review.',
  },
  {
    key: 'proposal_templates',
    enabled: false,
    stage: 'wave1',
    complianceTier: 0,
    requiresLegalSignoff: false,
    description: 'Reusable freelancer pitch snippets when replying to client briefs.',
  },
  {
    key: 'gig_boosts',
    enabled: false,
    stage: 'wave1',
    complianceTier: 1,
    requiresLegalSignoff: false,
    description: 'Paid 7-day gig boost placements (Monetization — Paused).',
  },
] as const

export interface ProposalTemplate {
  id: string
  title: string
  category: string
  body: string
}

export const STARTER_PROPOSAL_TEMPLATES: ReadonlyArray<ProposalTemplate> = [
  {
    id: 'tpl_milestone_build',
    title: 'Pi App Milestone Pitch',
    category: 'development',
    body: 'Hi! I can deliver this in 2 clear escrow milestones: (1) working prototype & architecture review, (2) final build with Pi SDK v2 verification and handoff docs.',
  },
  {
    id: 'tpl_design_sprint',
    title: 'Design System & Figma Sprint',
    category: 'design',
    body: 'Hi! I will start with mobile-first 390px wireframes for approval before finalizing high-contrast Figma screens and export-ready assets.',
  },
  {
    id: 'tpl_content_audit',
    title: 'Web3 Copy & Launch Brief',
    category: 'writing',
    body: 'Hi! I will deliver an outline within 24 hours, followed by a clean draft and one full revision round before final approval.',
  },
]

export function isValidFlagKey(key: unknown): key is string {
  return typeof key === 'string' && FLAG_KEY_REGEX.test(key)
}

export type FeatureAdminAuthStatus = 'unconfigured' | 'unauthorized' | 'valid'

/**
 * Fail-closed admin authentication (FEATURE_FLAGS_SPEC.md §3.4).
 * Uses FEATURE_ADMIN_TOKEN, falling back to SUPPORT_ADMIN_TOKEN if set.
 * Missing or shorter than 16 chars -> 'unconfigured' (HTTP 503 ADMIN_UNAVAILABLE).
 * Missing/mismatched X-Admin-Token or Authorization: Bearer -> 'unauthorized' (HTTP 401).
 */
export function checkFeatureAdminToken(
  env: FeatureAdminEnv,
  headerToken: string | undefined,
  authHeader?: string | undefined,
): FeatureAdminAuthStatus {
  const expected = (env.FEATURE_ADMIN_TOKEN || env.SUPPORT_ADMIN_TOKEN || '').trim()
  if (!expected || expected.length < MIN_ADMIN_TOKEN_LENGTH) {
    return 'unconfigured'
  }
  let provided = headerToken?.trim() ?? ''
  if (!provided && authHeader?.toLowerCase().startsWith('bearer ')) {
    provided = authHeader.slice(7).trim()
  }
  if (!provided) return 'unauthorized'
  return constantTimeEqual(provided, expected) ? 'valid' : 'unauthorized'
}

/**
 * Runtime evaluation of a flag row (defense-in-depth Tier 2 lock).
 */
export function isFlagRowRuntimeEnabled(
  row: Pick<FeatureFlagRow, 'enabled' | 'complianceTier' | 'requiresLegalSignoff'> | null | undefined,
  env: Pick<FeatureAdminEnv, 'ALLOW_TIER2_FLAGS'>,
): boolean {
  if (!row || !row.enabled) return false
  if ((row.complianceTier === 2 || row.requiresLegalSignoff) && env.ALLOW_TIER2_FLAGS !== 'true') {
    return false
  }
  return true
}

/**
 * PATCH enforcement for Tier 2 compliance lock (FEATURE_FLAGS_SPEC.md §3.3 step 4).
 */
export function checkTier2PatchLock(
  row: Pick<FeatureFlagRow, 'key' | 'complianceTier' | 'requiresLegalSignoff' | 'legalSignoffRef'>,
  nextEnabled: boolean,
  env: Pick<FeatureAdminEnv, 'ALLOW_TIER2_FLAGS'>,
): { locked: false } | { locked: true; status: 403; body: { error: 'COMPLIANCE_LOCKED'; flag: string; message: string } } {
  if (nextEnabled && (row.complianceTier === 2 || row.requiresLegalSignoff)) {
    const hasLegalRef = Boolean(row.legalSignoffRef && row.legalSignoffRef.trim().length > 0)
    const serverUnlocked = env.ALLOW_TIER2_FLAGS === 'true'
    if (!hasLegalRef || !serverUnlocked) {
      return {
        locked: true,
        status: 403,
        body: {
          error: 'COMPLIANCE_LOCKED',
          flag: row.key,
          message: 'Tier 2 flag requires legal_signoff_ref and server unlock.',
        },
      }
    }
  }
  return { locked: false }
}

/**
 * Layer 1 fail-closed guard (FEATURE_FLAGS_SPEC.md §4.1).
 * Any missing flag, disabled flag, or DB/runtime error resolves to false.
 */
export async function isFeatureEnabled(
  readFlagRow: (key: string) => Promise<Pick<FeatureFlagRow, 'enabled' | 'complianceTier' | 'requiresLegalSignoff'> | null | undefined>,
  env: Pick<FeatureAdminEnv, 'ALLOW_TIER2_FLAGS'>,
  key: string,
): Promise<boolean> {
  if (!key || typeof key !== 'string') return false
  try {
    const row = await readFlagRow(key)
    return isFlagRowRuntimeEnabled(row, env)
  } catch {
    return false
  }
}

/**
 * Layer 1 route guard returning null when allowed or a 503 FEATURE_DISABLED descriptor when blocked.
 */
export async function requireFeature(
  readFlagRow: (key: string) => Promise<Pick<FeatureFlagRow, 'enabled' | 'complianceTier' | 'requiresLegalSignoff'> | null | undefined>,
  env: Pick<FeatureAdminEnv, 'ALLOW_TIER2_FLAGS'>,
  key: string,
): Promise<null | { status: 503; body: { error: 'FEATURE_DISABLED'; flag: string } }> {
  const enabled = await isFeatureEnabled(readFlagRow, env, key)
  if (!enabled) {
    return { status: 503, body: { error: 'FEATURE_DISABLED', flag: key } }
  }
  return null
}
