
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
