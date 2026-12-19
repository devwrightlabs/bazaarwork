ALTER TABLE gigs ADD COLUMN IF NOT EXISTS pricing_mode TEXT NOT NULL DEFAULT 'pi_fixed';
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN IF NOT EXISTS subtotal_pi DOUBLE PRECISION;
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN IF NOT EXISTS fee_bps INTEGER NOT NULL DEFAULT 500;
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN IF NOT EXISTS platform_fee_pi DOUBLE PRECISION NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN IF NOT EXISTS total_pi DOUBLE PRECISION;
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN IF NOT EXISTS subtotal_usd DOUBLE PRECISION;
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN IF NOT EXISTS locked_pi_usd_rate DOUBLE PRECISION;
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN IF NOT EXISTS rate_locked_at TIMESTAMP;
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN IF NOT EXISTS rate_lock_expires_at TIMESTAMP;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS platform_fee_ledger (
  id TEXT PRIMARY KEY,
  order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
  buyer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  freelancer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  revenue_source TEXT NOT NULL,
  subtotal_micro_pi BIGINT NOT NULL DEFAULT 0,
  fee_bps INTEGER NOT NULL DEFAULT 500,
  fee_micro_pi BIGINT NOT NULL DEFAULT 0,
  total_micro_pi BIGINT NOT NULL DEFAULT 0,
  subtotal_pi DOUBLE PRECISION NOT NULL DEFAULT 0,
  fee_pi DOUBLE PRECISION NOT NULL DEFAULT 0,
  total_pi DOUBLE PRECISION NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
--> statement-breakpoint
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
  unlocked_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS gig_boosts (
  id TEXT PRIMARY KEY,
  gig_id TEXT NOT NULL REFERENCES gigs(id) ON DELETE CASCADE,
  seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  placement TEXT NOT NULL,
  price_pi DOUBLE PRECISION NOT NULL,
  impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  starts_at TIMESTAMP NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMP NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS pro_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL DEFAULT 'verified_pioneer_pro',
  price_pi DOUBLE PRECISION NOT NULL DEFAULT 190,
  boost_credits_remaining INTEGER NOT NULL DEFAULT 2,
  starts_at TIMESTAMP NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMP NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS job_briefs (
  id TEXT PRIMARY KEY,
  buyer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  budget_pi DOUBLE PRECISION NOT NULL,
  budget_usd DOUBLE PRECISION,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS brief_proposals (
  id TEXT PRIMARY KEY,
  brief_id TEXT NOT NULL REFERENCES job_briefs(id) ON DELETE CASCADE,
  freelancer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cover_letter TEXT NOT NULL,
  bid_pi DOUBLE PRECISION NOT NULL,
  delivery_days INTEGER NOT NULL DEFAULT 5,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  boosted_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);