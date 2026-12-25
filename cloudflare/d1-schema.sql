
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  pi_uid TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  is_client INTEGER NOT NULL DEFAULT 1,
  is_freelancer INTEGER NOT NULL DEFAULT 0,
  freelancer_status TEXT NOT NULL DEFAULT 'none',
  shop_name TEXT,
  founding_freelancer INTEGER NOT NULL DEFAULT 0,
  skills TEXT NOT NULL DEFAULT '[]',
  verified_skills TEXT NOT NULL DEFAULT '[]',
  portfolio TEXT NOT NULL DEFAULT '[]',
  response_time TEXT NOT NULL DEFAULT '1 hour',
  level TEXT NOT NULL DEFAULT 'New',
  seller_rating REAL NOT NULL DEFAULT 0,
  seller_review_count INTEGER NOT NULL DEFAULT 0,
  client_rating REAL NOT NULL DEFAULT 0,
  client_review_count INTEGER NOT NULL DEFAULT 0,
  completed_orders INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gigs (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  image TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '[]',
  pricing_mode TEXT NOT NULL DEFAULT 'pi_fixed',
  packages TEXT NOT NULL,
  delivery_days INTEGER NOT NULL DEFAULT 3,
  active INTEGER NOT NULL DEFAULT 1,
  featured INTEGER NOT NULL DEFAULT 0,
  rating REAL NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS saved_gigs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gig_id TEXT NOT NULL REFERENCES gigs(id) ON DELETE CASCADE,
  saved_at TEXT NOT NULL,
  UNIQUE(user_id, gig_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  gig_id TEXT NOT NULL REFERENCES gigs(id),
  buyer_id TEXT NOT NULL REFERENCES users(id),
  seller_id TEXT NOT NULL REFERENCES users(id),
  package_tier TEXT NOT NULL,
  title TEXT NOT NULL,
  amount_pi REAL NOT NULL,
  subtotal_pi REAL,
  fee_bps INTEGER NOT NULL DEFAULT 500,
  platform_fee_pi REAL NOT NULL DEFAULT 0,
  total_pi REAL,
  subtotal_usd REAL,
  locked_pi_usd_rate REAL,
  rate_locked_at TEXT,
  rate_lock_expires_at TEXT,
  delivery_days INTEGER NOT NULL,
  requirements TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'created',
  delivery_note TEXT,
  dispute_reason TEXT,
  revision_count INTEGER NOT NULL DEFAULT 0,
  max_revisions INTEGER NOT NULL DEFAULT 2,
  revision_note TEXT,
  revision_requested_at TEXT,
  created_at TEXT NOT NULL,
  funded_at TEXT,
  delivered_at TEXT,
  disputed_at TEXT,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS escrow (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  provider_payment_id TEXT,
  amount_pi REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'awaiting_funding',
  funded_at TEXT,
  released_at TEXT,
  refunded_at TEXT
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  gig_id TEXT REFERENCES gigs(id) ON DELETE SET NULL,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  reviewer_role TEXT NOT NULL DEFAULT 'buyer',
  rating INTEGER NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS freelancer_applications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shop_name TEXT NOT NULL,
  bio TEXT NOT NULL,
  skills TEXT NOT NULL DEFAULT '[]',
  portfolio TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS order_milestones (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  amount_pi REAL NOT NULL,
  due_days INTEGER NOT NULL DEFAULT 2,
  status TEXT NOT NULL DEFAULT 'pending',
  deliverable_note TEXT,
  submitted_at TEXT,
  approved_at TEXT,
  released_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inquiries (
  id TEXT PRIMARY KEY,
  gig_id TEXT REFERENCES gigs(id) ON DELETE SET NULL,
  buyer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inquiry_messages (
  id TEXT PRIMARY KEY,
  inquiry_id TEXT NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  attachments TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS platform_fee_ledger (
  id TEXT PRIMARY KEY,
  order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
  buyer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  freelancer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  revenue_source TEXT NOT NULL,
  subtotal_micro_pi INTEGER NOT NULL DEFAULT 0,
  fee_bps INTEGER NOT NULL DEFAULT 500,
  fee_micro_pi INTEGER NOT NULL DEFAULT 0,
  total_micro_pi INTEGER NOT NULL DEFAULT 0,
  subtotal_pi REAL NOT NULL DEFAULT 0,
  fee_pi REAL NOT NULL DEFAULT 0,
  total_pi REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_deliverables (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  preview_watermarked_url TEXT NOT NULL,
  original_file_data TEXT NOT NULL,
  watermark_text TEXT NOT NULL,
  unlocked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS gig_boosts (
  id TEXT PRIMARY KEY,
  gig_id TEXT NOT NULL REFERENCES gigs(id) ON DELETE CASCADE,
  seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  placement TEXT NOT NULL,
  price_pi REAL NOT NULL,
  impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  starts_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pro_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL DEFAULT 'verified_pioneer_pro',
  price_pi REAL NOT NULL DEFAULT 190,
  boost_credits_remaining INTEGER NOT NULL DEFAULT 2,
  starts_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS job_briefs (
  id TEXT PRIMARY KEY,
  buyer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  budget_pi REAL NOT NULL,
  budget_usd REAL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS brief_proposals (
  id TEXT PRIMARY KEY,
  brief_id TEXT NOT NULL REFERENCES job_briefs(id) ON DELETE CASCADE,
  freelancer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cover_letter TEXT NOT NULL,
  bid_pi REAL NOT NULL,
  delivery_days INTEGER NOT NULL DEFAULT 5,
  featured INTEGER NOT NULL DEFAULT 0,
  boosted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS retainers (
  id TEXT PRIMARY KEY,
  gig_id TEXT NOT NULL REFERENCES gigs(id) ON DELETE CASCADE,
  buyer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  monthly_subtotal_pi REAL NOT NULL,
  fee_bps INTEGER NOT NULL DEFAULT 500,
  platform_fee_pi REAL NOT NULL DEFAULT 0,
  total_monthly_pi REAL NOT NULL,
  billing_cycle_days INTEGER NOT NULL DEFAULT 30,
  cycles_completed INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  next_billing_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS dispute_events (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL,
  event_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  evidence_url TEXT,
  evidence_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_messages (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  contact_redacted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============================================================================
-- Portable Support & Feedback Hub (/support)
-- ============================================================================
CREATE TABLE IF NOT EXISTS support_items (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'public',
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  status TEXT NOT NULL DEFAULT 'open',
  author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  author_username TEXT NOT NULL DEFAULT 'Anonymous Pioneer',
  contact_email TEXT,
  upvote_count INTEGER NOT NULL DEFAULT 0,
  admin_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS support_upvotes (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES support_items(id) ON DELETE CASCADE,
  voter_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(item_id, voter_key)
);

-- Replay protection: each live Pi payment ID can activate at most one paid upgrade.
CREATE TABLE IF NOT EXISTS consumed_pi_payments (
  pi_payment_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  purpose TEXT NOT NULL,
  amount_pi REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Canonical fail-closed feature flags (FEATURE_FLAGS_SPEC.md v1.0.0)
CREATE TABLE IF NOT EXISTS feature_flags (
  key TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  stage TEXT NOT NULL DEFAULT 'wave1' CHECK (stage IN ('draft', 'wave1', 'wave2', 'ga')),
  compliance_tier INTEGER NOT NULL DEFAULT 0 CHECK (compliance_tier IN (0, 1, 2)),
  requires_legal_signoff INTEGER NOT NULL DEFAULT 0 CHECK (requires_legal_signoff IN (0, 1)),
  legal_signoff_ref TEXT,
  description TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (compliance_tier != 2 OR requires_legal_signoff = 1)
);

CREATE TABLE IF NOT EXISTS feature_flag_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  flag_key TEXT NOT NULL,
  previous_enabled INTEGER NOT NULL CHECK (previous_enabled IN (0, 1)),
  new_enabled INTEGER NOT NULL CHECK (new_enabled IN (0, 1)),
  actor TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (flag_key) REFERENCES feature_flags(key)
);

CREATE INDEX IF NOT EXISTS idx_feature_flag_audit_key_created
  ON feature_flag_audit (flag_key, created_at DESC);

-- Wave 1 starter flags for BazaarWork (all enabled = 0, ZERO Tier 2 DARE Act flags)
INSERT OR IGNORE INTO feature_flags (key, enabled, stage, compliance_tier, requires_legal_signoff, description, updated_by)
VALUES
  ('saved_gigs', 0, 'wave1', 0, 0, 'Bookmark gigs for later mobile review.', 'system'),
  ('proposal_templates', 0, 'wave1', 0, 0, 'Reusable freelancer pitch snippets when replying to client briefs.', 'system'),
  ('gig_boosts', 0, 'wave1', 1, 0, 'Paid 7-day gig boost placements (Monetization — Paused).', 'system');
