CREATE TABLE IF NOT EXISTS "support_items" (
  "id" text PRIMARY KEY NOT NULL,
  "kind" text NOT NULL,
  "visibility" text DEFAULT 'public' NOT NULL,
  "title" text NOT NULL,
  "description" text NOT NULL,
  "category" text DEFAULT 'general' NOT NULL,
  "status" text DEFAULT 'open' NOT NULL,
  "author_id" text REFERENCES "users"("id") ON DELETE SET NULL,
  "author_username" text DEFAULT 'Anonymous Pioneer' NOT NULL,
  "contact_email" text,
  "upvote_count" integer DEFAULT 0 NOT NULL,
  "admin_note" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "support_upvotes" (
  "id" text PRIMARY KEY NOT NULL,
  "item_id" text NOT NULL REFERENCES "support_items"("id") ON DELETE CASCADE,
  "voter_key" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "support_upvotes_item_voter_idx" ON "support_upvotes" ("item_id", "voter_key");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "consumed_pi_payments" (
  "pi_payment_id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL,
  "purpose" text NOT NULL,
  "amount_pi" real NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
