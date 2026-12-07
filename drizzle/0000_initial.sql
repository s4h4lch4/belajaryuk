-- BelajarYuk Initial D1 Schema Migration

CREATE TABLE IF NOT EXISTS user (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  email_verified INTEGER NOT NULL DEFAULT 0,
  image TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  streak_count INTEGER NOT NULL DEFAULT 0,
  last_active_date TEXT,
  referred_by_code TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS session (
  id TEXT PRIMARY KEY NOT NULL,
  expires_at INTEGER NOT NULL,
  token TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS account (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  access_token TEXT,
  refresh_token TEXT,
  id_token TEXT,
  access_token_expires_at INTEGER,
  refresh_token_expires_at INTEGER,
  scope TEXT,
  password TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS verification (
  id TEXT PRIMARY KEY NOT NULL,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER,
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS programs (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'coming_soon',
  order_index INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS program_waitlists (
  id TEXT PRIMARY KEY NOT NULL,
  program_id TEXT NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES user(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS waitlist_program_email_idx ON program_waitlists(program_id, email);

CREATE TABLE IF NOT EXISTS tryout_packages (
  id TEXT PRIMARY KEY NOT NULL,
  program_slug TEXT NOT NULL DEFAULT 'cpns-skd-2026',
  package_number INTEGER NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'SKD',
  difficulty_tier TEXT NOT NULL DEFAULT 'Fondasi',
  duration_minutes INTEGER NOT NULL DEFAULT 100,
  question_count INTEGER NOT NULL DEFAULT 110,
  is_free INTEGER NOT NULL DEFAULT 0,
  price INTEGER NOT NULL DEFAULT 15000,
  status TEXT NOT NULL DEFAULT 'published',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY NOT NULL,
  package_id TEXT NOT NULL REFERENCES tryout_packages(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  category TEXT NOT NULL,
  sub_topic TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'medium',
  question TEXT NOT NULL,
  image_svg TEXT,
  image_url TEXT,
  options_json TEXT NOT NULL,
  explanation TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS question_pkg_num_idx ON questions(package_id, number);
CREATE INDEX IF NOT EXISTS question_sub_topic_idx ON questions(sub_topic);

CREATE TABLE IF NOT EXISTS tryout_attempts (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  package_id TEXT NOT NULL REFERENCES tryout_packages(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'in_progress',
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  remaining_seconds INTEGER NOT NULL DEFAULT 6000,
  twk_score INTEGER NOT NULL DEFAULT 0,
  tiu_score INTEGER NOT NULL DEFAULT 0,
  tkp_score INTEGER NOT NULL DEFAULT 0,
  total_score INTEGER NOT NULL DEFAULT 0,
  passed_twk INTEGER NOT NULL DEFAULT 0,
  passed_tiu INTEGER NOT NULL DEFAULT 0,
  passed_tkp INTEGER NOT NULL DEFAULT 0,
  passed_all INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS attempt_user_idx ON tryout_attempts(user_id);
CREATE INDEX IF NOT EXISTS attempt_pkg_idx ON tryout_attempts(package_id);

CREATE TABLE IF NOT EXISTS tryout_answers (
  id TEXT PRIMARY KEY NOT NULL,
  attempt_id TEXT NOT NULL REFERENCES tryout_attempts(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  question_number INTEGER NOT NULL,
  selected_key TEXT,
  is_flagged INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  is_mistake INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS answer_attempt_question_idx ON tryout_answers(attempt_id, question_id);
CREATE INDEX IF NOT EXISTS answer_attempt_idx ON tryout_answers(attempt_id);

CREATE TABLE IF NOT EXISTS materials (
  id TEXT PRIMARY KEY NOT NULL,
  program_slug TEXT NOT NULL DEFAULT 'cpns-skd-2026',
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  sub_topic TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  estimated_minutes INTEGER NOT NULL DEFAULT 8,
  is_free INTEGER NOT NULL DEFAULT 0,
  key_points_json TEXT NOT NULL DEFAULT '[]',
  content_md TEXT NOT NULL,
  image_svg TEXT,
  image_url TEXT,
  status TEXT NOT NULL DEFAULT 'published',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS material_sub_topic_idx ON materials(sub_topic);

CREATE TABLE IF NOT EXISTS material_progress (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  material_id TEXT NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  is_completed INTEGER NOT NULL DEFAULT 0,
  is_bookmarked INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS mat_prog_user_mat_idx ON material_progress(user_id, material_id);

CREATE TABLE IF NOT EXISTS flashcard_decks (
  id TEXT PRIMARY KEY NOT NULL,
  program_slug TEXT NOT NULL DEFAULT 'cpns-skd-2026',
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  sub_topic TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  is_free INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'published',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS deck_sub_topic_idx ON flashcard_decks(sub_topic);

CREATE TABLE IF NOT EXISTS flashcards (
  id TEXT PRIMARY KEY NOT NULL,
  deck_id TEXT NOT NULL REFERENCES flashcard_decks(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'medium',
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  hint TEXT,
  image_svg TEXT,
  image_url TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS flashcard_deck_num_idx ON flashcards(deck_id, number);

CREATE TABLE IF NOT EXISTS flashcard_reviews (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  flashcard_id TEXT NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
  ease_factor REAL NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 0,
  repetitions INTEGER NOT NULL DEFAULT 0,
  next_review_at INTEGER NOT NULL,
  last_reviewed_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS fc_rev_user_card_idx ON flashcard_reviews(user_id, flashcard_id);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  type TEXT NOT NULL,
  price INTEGER NOT NULL,
  original_price INTEGER,
  package_quota INTEGER NOT NULL DEFAULT 0,
  duration_days INTEGER NOT NULL DEFAULT 0,
  features_json TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1,
  is_highlighted INTEGER NOT NULL DEFAULT 0,
  order_index INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS coupons (
  id TEXT PRIMARY KEY NOT NULL,
  code TEXT NOT NULL UNIQUE,
  discount_type TEXT NOT NULL DEFAULT 'percent',
  discount_value INTEGER NOT NULL,
  max_uses INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY NOT NULL,
  order_code TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  target_package_id TEXT,
  base_price INTEGER NOT NULL,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  unique_code INTEGER NOT NULL,
  final_amount INTEGER NOT NULL,
  coupon_code TEXT,
  referral_code TEXT,
  affiliate_id TEXT,
  proof_key TEXT,
  status TEXT NOT NULL DEFAULT 'pending_payment',
  reject_reason TEXT,
  approved_by TEXT,
  approved_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS order_user_idx ON orders(user_id);
CREATE INDEX IF NOT EXISTS order_status_idx ON orders(status);

CREATE TABLE IF NOT EXISTS user_entitlements (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  order_id TEXT,
  entitlement_type TEXT NOT NULL,
  package_id TEXT,
  remaining_quota INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS entitlement_user_idx ON user_entitlements(user_id);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS affiliates (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL UNIQUE REFERENCES user(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  commission_rate INTEGER NOT NULL DEFAULT 15,
  buyer_discount_type TEXT NOT NULL DEFAULT 'percent',
  buyer_discount_value INTEGER NOT NULL DEFAULT 5,
  bank_name TEXT,
  account_number TEXT,
  account_holder TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS referral_clicks (
  id TEXT PRIMARY KEY NOT NULL,
  affiliate_id TEXT NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  visitor_hash TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ref_click_aff_idx ON referral_clicks(affiliate_id);

CREATE TABLE IF NOT EXISTS affiliate_commissions (
  id TEXT PRIMARY KEY NOT NULL,
  affiliate_id TEXT NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  buyer_email_masked TEXT NOT NULL,
  order_amount INTEGER NOT NULL,
  commission_rate_snapshot INTEGER NOT NULL,
  commission_amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'available',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS aff_comm_aff_idx ON affiliate_commissions(affiliate_id);

CREATE TABLE IF NOT EXISTS affiliate_withdrawals (
  id TEXT PRIMARY KEY NOT NULL,
  affiliate_id TEXT NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  bank_name TEXT NOT NULL,
  account_number TEXT NOT NULL,
  account_holder TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  transfer_ref TEXT,
  admin_note TEXT,
  created_at INTEGER NOT NULL,
  processed_at INTEGER
);
CREATE INDEX IF NOT EXISTS aff_wd_aff_idx ON affiliate_withdrawals(affiliate_id);
