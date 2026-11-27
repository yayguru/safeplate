-- SafePlate schema (Cloudflare D1 / SQLite)
CREATE TABLE IF NOT EXISTS users (
  uid TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS passports (
  uid TEXT PRIMARY KEY,
  avoid TEXT NOT NULL DEFAULT '[]',
  diets TEXT NOT NULL DEFAULT '[]',
  share_with_kitchen INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS restaurants (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  owner_uid TEXT NOT NULL,
  tables_count INTEGER NOT NULL DEFAULT 10,
  demo INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS dishes (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  section TEXT NOT NULL DEFAULT 'Mains',
  name TEXT NOT NULL,          -- JSON {lang: text}
  description TEXT NOT NULL DEFAULT '{}', -- JSON {lang: text}
  price_milli INTEGER NOT NULL, -- price in 1/1000 Pi
  allergens TEXT NOT NULL DEFAULT '[]',
  traces TEXT NOT NULL DEFAULT '[]',
  tags TEXT NOT NULL DEFAULT '[]',
  available INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS dishes_r ON dishes(restaurant_id, sort);
CREATE TABLE IF NOT EXISTS bills (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  table_no INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open', -- open | closed
  created_at INTEGER NOT NULL,
  closed_at INTEGER
);
CREATE INDEX IF NOT EXISTS bills_open ON bills(restaurant_id, table_no, status);
CREATE TABLE IF NOT EXISTS bill_items (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL,
  dish_id TEXT NOT NULL,
  qty INTEGER NOT NULL,
  price_milli INTEGER NOT NULL,
  added_by TEXT NOT NULL,
  round_id TEXT,               -- null = still in the table basket
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS items_bill ON bill_items(bill_id);
CREATE TABLE IF NOT EXISTS rounds (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL,
  restaurant_id TEXT NOT NULL,
  table_no INTEGER NOT NULL,
  round_no INTEGER NOT NULL,
  sent_by TEXT NOT NULL,
  allergy_note TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'new', -- new | cooking | ready | served
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rounds_r ON rounds(restaurant_id, status);
CREATE TABLE IF NOT EXISTS shares (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL,
  uid TEXT NOT NULL,
  mode TEXT NOT NULL,           -- mine | equal | full
  base_milli INTEGER NOT NULL,
  tip_milli INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open', -- open | approved | paid | cancelled
  payment_id TEXT UNIQUE,
  txid TEXT,
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);
CREATE INDEX IF NOT EXISTS shares_bill ON shares(bill_id);
-- Only used when PI_MODE=mock (public demo without a registered Pi app).
CREATE TABLE IF NOT EXISTS mock_payments (
  identifier TEXT PRIMARY KEY,
  user_uid TEXT NOT NULL,
  amount REAL NOT NULL,
  memo TEXT NOT NULL,
  metadata TEXT NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0,
  txid TEXT,
  completed INTEGER NOT NULL DEFAULT 0,
  cancelled INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
