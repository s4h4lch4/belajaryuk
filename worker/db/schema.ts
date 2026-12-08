import { sqliteTable, text, integer, real, uniqueIndex, index } from 'drizzle-orm/sqlite-core';

// ==========================================
// 1. AUTH TABLES (Better Auth + BelajarYuk)
// ==========================================
export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  role: text('role').notNull().default('user'), // 'user' | 'admin'
  streakCount: integer('streak_count').notNull().default(0),
  lastActiveDate: text('last_active_date'), // YYYY-MM-DD
  referredByCode: text('referred_by_code'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
});

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp' }),
  refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp' }),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }),
  updatedAt: integer('updated_at', { mode: 'timestamp' }),
});

// ==========================================
// 2. MULTI-PROGRAM HUB & WAITLIST
// ==========================================
export const programs = sqliteTable('programs', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull(),
  description: text('description').notNull(),
  status: text('status').notNull().default('coming_soon'), // 'active' | 'coming_soon'
  orderIndex: integer('order_index').notNull().default(1),
  createdAt: integer('created_at').notNull(),
});

export const programWaitlists = sqliteTable(
  'program_waitlists',
  {
    id: text('id').primaryKey(),
    programId: text('program_id')
      .notNull()
      .references(() => programs.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [uniqueIndex('waitlist_program_email_idx').on(table.programId, table.email)]
);

// ==========================================
// 3. BANK SOAL & TRYOUT CAT BKN
// ==========================================
export const tryoutPackages = sqliteTable('tryout_packages', {
  id: text('id').primaryKey(),
  programSlug: text('program_slug').notNull().default('cpns-skd-2026'),
  packageNumber: integer('package_number').notNull().unique(),
  title: text('title').notNull(),
  category: text('category').notNull().default('SKD'),
  difficultyTier: text('difficulty_tier').notNull().default('Fondasi'), // 'Fondasi' | 'Standar BKN' | 'HOTS'
  durationMinutes: integer('duration_minutes').notNull().default(100),
  questionCount: integer('question_count').notNull().default(110),
  isFree: integer('is_free', { mode: 'boolean' }).notNull().default(false),
  price: integer('price').notNull().default(15000),
  status: text('status').notNull().default('published'), // 'draft' | 'published'
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const questions = sqliteTable(
  'questions',
  {
    id: text('id').primaryKey(),
    packageId: text('package_id')
      .notNull()
      .references(() => tryoutPackages.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    category: text('category').notNull(), // 'TWK' | 'TIU' | 'TKP'
    subTopic: text('sub_topic').notNull(),
    difficulty: text('difficulty').notNull().default('medium'), // 'easy' | 'medium' | 'hard'
    question: text('question').notNull(),
    imageSvg: text('image_svg'),
    imageUrl: text('image_url'),
    optionsJson: text('options_json').notNull(), // JSON array of { key, text, image_svg, image_url, score }
    explanation: text('explanation').notNull(),
  },
  (table) => [
    uniqueIndex('question_pkg_num_idx').on(table.packageId, table.number),
    index('question_sub_topic_idx').on(table.subTopic),
  ]
);

export const tryoutAttempts = sqliteTable(
  'tryout_attempts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    packageId: text('package_id')
      .notNull()
      .references(() => tryoutPackages.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('in_progress'), // 'in_progress' | 'completed'
    startedAt: integer('started_at').notNull(),
    finishedAt: integer('finished_at'),
    remainingSeconds: integer('remaining_seconds').notNull().default(6000),
    twkScore: integer('twk_score').notNull().default(0),
    tiuScore: integer('tiu_score').notNull().default(0),
    tkpScore: integer('tkp_score').notNull().default(0),
    totalScore: integer('total_score').notNull().default(0),
    passedTwk: integer('passed_twk', { mode: 'boolean' }).notNull().default(false),
    passedTiu: integer('passed_tiu', { mode: 'boolean' }).notNull().default(false),
    passedTkp: integer('passed_tkp', { mode: 'boolean' }).notNull().default(false),
    passedAll: integer('passed_all', { mode: 'boolean' }).notNull().default(false),
  },
  (table) => [
    index('attempt_user_idx').on(table.userId),
    index('attempt_pkg_idx').on(table.packageId),
  ]
);

export const tryoutAnswers = sqliteTable(
  'tryout_answers',
  {
    id: text('id').primaryKey(),
    attemptId: text('attempt_id')
      .notNull()
      .references(() => tryoutAttempts.id, { onDelete: 'cascade' }),
    questionId: text('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    questionNumber: integer('question_number').notNull(),
    selectedKey: text('selected_key'), // 'A' | 'B' | 'C' | 'D' | 'E' | null
    isFlagged: integer('is_flagged', { mode: 'boolean' }).notNull().default(false),
    score: integer('score').notNull().default(0),
    isMistake: integer('is_mistake', { mode: 'boolean' }).notNull().default(false),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('answer_attempt_question_idx').on(table.attemptId, table.questionId),
    index('answer_attempt_idx').on(table.attemptId),
  ]
);

// ==========================================
// 4. BELAJAR MATERI & FLASHCARD SRS
// ==========================================
export const materials = sqliteTable(
  'materials',
  {
    id: text('id').primaryKey(),
    programSlug: text('program_slug').notNull().default('cpns-skd-2026'),
    slug: text('slug').notNull().unique(),
    category: text('category').notNull(), // 'TWK' | 'TIU' | 'TKP'
    subTopic: text('sub_topic').notNull(),
    orderIndex: integer('order_index').notNull().default(1),
    title: text('title').notNull(),
    summary: text('summary').notNull(),
    estimatedMinutes: integer('estimated_minutes').notNull().default(8),
    isFree: integer('is_free', { mode: 'boolean' }).notNull().default(false),
    keyPointsJson: text('key_points_json').notNull().default('[]'),
    contentMd: text('content_md').notNull(),
    imageSvg: text('image_svg'),
    imageUrl: text('image_url'),
    status: text('status').notNull().default('published'), // 'draft' | 'published'
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('material_sub_topic_idx').on(table.subTopic)]
);

export const materialProgress = sqliteTable(
  'material_progress',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    materialId: text('material_id')
      .notNull()
      .references(() => materials.id, { onDelete: 'cascade' }),
    isCompleted: integer('is_completed', { mode: 'boolean' }).notNull().default(false),
    isBookmarked: integer('is_bookmarked', { mode: 'boolean' }).notNull().default(false),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [uniqueIndex('mat_prog_user_mat_idx').on(table.userId, table.materialId)]
);

export const flashcardDecks = sqliteTable(
  'flashcard_decks',
  {
    id: text('id').primaryKey(),
    programSlug: text('program_slug').notNull().default('cpns-skd-2026'),
    slug: text('slug').notNull().unique(),
    category: text('category').notNull(), // 'TWK' | 'TIU' | 'TKP'
    subTopic: text('sub_topic').notNull(),
    orderIndex: integer('order_index').notNull().default(1),
    title: text('title').notNull(),
    description: text('description').notNull(),
    isFree: integer('is_free', { mode: 'boolean' }).notNull().default(false),
    status: text('status').notNull().default('published'), // 'draft' | 'published'
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('deck_sub_topic_idx').on(table.subTopic)]
);

export const flashcards = sqliteTable(
  'flashcards',
  {
    id: text('id').primaryKey(),
    deckId: text('deck_id')
      .notNull()
      .references(() => flashcardDecks.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    difficulty: text('difficulty').notNull().default('medium'),
    front: text('front').notNull(),
    back: text('back').notNull(),
    hint: text('hint'),
    imageSvg: text('image_svg'),
    imageUrl: text('image_url'),
  },
  (table) => [uniqueIndex('flashcard_deck_num_idx').on(table.deckId, table.number)]
);

export const flashcardReviews = sqliteTable(
  'flashcard_reviews',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    flashcardId: text('flashcard_id')
      .notNull()
      .references(() => flashcards.id, { onDelete: 'cascade' }),
    easeFactor: real('ease_factor').notNull().default(2.5),
    intervalDays: integer('interval_days').notNull().default(0),
    repetitions: integer('repetitions').notNull().default(0),
    nextReviewAt: integer('next_review_at').notNull(),
    lastReviewedAt: integer('last_reviewed_at').notNull(),
  },
  (table) => [uniqueIndex('fc_rev_user_card_idx').on(table.userId, table.flashcardId)]
);

// ==========================================
// 5. PRODUK, KUPON, ORDER QRIS & HAK AKSES
// ==========================================
export const products = sqliteTable('products', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  type: text('type').notNull(), // 'tryout_pack' | 'tryout_bundle' | 'membership' | 'all_in_one'
  price: integer('price').notNull(),
  originalPrice: integer('original_price'),
  packageQuota: integer('package_quota').notNull().default(0), // e.g. 1, 5, 10, 35
  durationDays: integer('duration_days').notNull().default(0), // e.g. 30, 90, 180
  featuresJson: text('features_json').notNull().default('[]'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  isHighlighted: integer('is_highlighted', { mode: 'boolean' }).notNull().default(false),
  orderIndex: integer('order_index').notNull().default(1),
  createdAt: integer('created_at').notNull(),
});

export const coupons = sqliteTable('coupons', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  discountType: text('discount_type').notNull().default('percent'), // 'percent' | 'fixed'
  discountValue: integer('discount_value').notNull(),
  maxUses: integer('max_uses'),
  usedCount: integer('used_count').notNull().default(0),
  expiresAt: integer('expires_at'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at').notNull(),
});

export const orders = sqliteTable(
  'orders',
  {
    id: text('id').primaryKey(),
    orderCode: text('order_code').notNull().unique(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id),
    targetPackageId: text('target_package_id'), // optional for single tryout pack
    basePrice: integer('base_price').notNull(),
    discountAmount: integer('discount_amount').notNull().default(0),
    uniqueCode: integer('unique_code').notNull(), // 101..999
    finalAmount: integer('final_amount').notNull(), // basePrice - discountAmount + uniqueCode
    couponCode: text('coupon_code'),
    referralCode: text('referral_code'),
    affiliateId: text('affiliate_id'),
    proofKey: text('proof_key'), // R2 object key
    status: text('status').notNull().default('pending_payment'), // 'pending_payment' | 'pending_verification' | 'paid' | 'rejected'
    rejectReason: text('reject_reason'),
    approvedBy: text('approved_by'),
    approvedAt: integer('approved_at'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    index('order_user_idx').on(table.userId),
    index('order_status_idx').on(table.status),
  ]
);

export const userEntitlements = sqliteTable(
  'user_entitlements',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    orderId: text('order_id'),
    entitlementType: text('entitlement_type').notNull(), // 'membership' | 'all_tryouts' | 'tryout_quota' | 'single_package'
    packageId: text('package_id'),
    remainingQuota: integer('remaining_quota').notNull().default(0),
    expiresAt: integer('expires_at'), // null = lifetime
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('entitlement_user_idx').on(table.userId)]
);

export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

// ==========================================
// 6. AFFILIATE & REFERRAL SYSTEM
// ==========================================
export const affiliates = sqliteTable('affiliates', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: 'cascade' }),
  code: text('code').notNull().unique(),
  status: text('status').notNull().default('pending'), // 'pending' | 'active' | 'suspended'
  commissionRate: integer('commission_rate').notNull().default(10), // percent (e.g. 10 = 10%)
  buyerDiscountType: text('buyer_discount_type').notNull().default('percent'), // 'percent' | 'fixed'
  buyerDiscountValue: integer('buyer_discount_value').notNull().default(25), // 25% or Rp5000
  bankName: text('bank_name'),
  accountNumber: text('account_number'),
  accountHolder: text('account_holder'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const referralClicks = sqliteTable(
  'referral_clicks',
  {
    id: text('id').primaryKey(),
    affiliateId: text('affiliate_id')
      .notNull()
      .references(() => affiliates.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    visitorHash: text('visitor_hash'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('ref_click_aff_idx').on(table.affiliateId)]
);

export const affiliateCommissions = sqliteTable(
  'affiliate_commissions',
  {
    id: text('id').primaryKey(),
    affiliateId: text('affiliate_id')
      .notNull()
      .references(() => affiliates.id, { onDelete: 'cascade' }),
    orderId: text('order_id')
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: 'cascade' }),
    buyerEmailMasked: text('buyer_email_masked').notNull(),
    orderAmount: integer('order_amount').notNull(),
    commissionRateSnapshot: integer('commission_rate_snapshot').notNull(),
    commissionAmount: integer('commission_amount').notNull(),
    status: text('status').notNull().default('available'), // 'pending' | 'available' | 'paid'
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('aff_comm_aff_idx').on(table.affiliateId)]
);

export const affiliateWithdrawals = sqliteTable(
  'affiliate_withdrawals',
  {
    id: text('id').primaryKey(),
    affiliateId: text('affiliate_id')
      .notNull()
      .references(() => affiliates.id, { onDelete: 'cascade' }),
    amount: integer('amount').notNull(),
    bankName: text('bank_name').notNull(),
    accountNumber: text('account_number').notNull(),
    accountHolder: text('account_holder').notNull(),
    status: text('status').notNull().default('pending'), // 'pending' | 'paid' | 'rejected'
    transferRef: text('transfer_ref'),
    adminNote: text('admin_note'),
    createdAt: integer('created_at').notNull(),
    processedAt: integer('processed_at'),
  },
  (table) => [index('aff_wd_aff_idx').on(table.affiliateId)]
);
