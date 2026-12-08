import { Hono } from 'hono';
import { asc, desc, eq } from 'drizzle-orm';
import type { Env } from '../env';
import { getDb } from '../db';
import {
  user,
  programs,
  programWaitlists,
  tryoutPackages,
  questions,
  materials,
  flashcardDecks,
  flashcards,
  products,
  coupons,
  orders,
  userEntitlements,
  appSettings,
  affiliates,
  referralClicks,
  affiliateCommissions,
  affiliateWithdrawals,
} from '../db/schema';
import { createAuth, getSessionUser } from '../auth';
import { generateId, isAdminRole, isSuperAdminRole } from '../lib/helpers';
import { approveOrderById } from '../lib/order-approval';
import { sendVerificationEmailBrevo } from '../lib/email';
import { mergeSiteConfig, SITE_CONFIG_KEYS } from '../lib/site-config';
import {
  validateTryoutPackageJson,
  validateMaterialsJson,
  validateFlashcardsJson,
} from '../lib/qc';

type AdminSessionUser = {
  id: string;
  email: string;
  name: string;
  role: string;
};

export const adminRoute = new Hono<{ Bindings: Env; Variables: { adminUser: AdminSessionUser } }>();

// Admin guard middleware (allows admin & super_admin)
adminRoute.use('*', async (c, next) => {
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Unauthorized' }, 401);
  if (!isAdminRole(currentUser.role)) return c.json({ error: 'Akses khusus Admin.' }, 403);
  c.set('adminUser', {
    id: currentUser.id,
    email: currentUser.email,
    name: currentUser.name,
    role: currentUser.role,
  });
  await next();
});

// 1. Overview Dashboard
adminRoute.get('/overview', async (c) => {
  const db = getDb(c.env.DB);
  const allUsers = await db.select().from(user);
  const allOrders = await db.select().from(orders).orderBy(desc(orders.createdAt));
  const allProds = await db.select().from(products);
  const allPackages = await db.select().from(tryoutPackages);
  const allMaterials = await db.select().from(materials);
  const allDecks = await db.select().from(flashcardDecks);
  const allCommissions = await db.select().from(affiliateCommissions);
  const allWithdrawals = await db.select().from(affiliateWithdrawals);
  const allWaitlists = await db.select().from(programWaitlists);
  const allPrograms = await db.select().from(programs);

  const uMap = new Map(allUsers.map((u) => [u.id, u]));
  const pMap = new Map(allProds.map((p) => [p.id, p]));

  const paidOrders = allOrders.filter((o) => o.status === 'paid');
  const totalRevenue = paidOrders.reduce((s, o) => s + o.finalAmount, 0);
  const pendingVerificationCount = allOrders.filter((o) => o.status === 'pending_verification').length;
  const pendingPaymentCount = allOrders.filter((o) => o.status === 'pending_payment').length;
  const totalEarnedComm = allCommissions.reduce((s, r) => s + r.commissionAmount, 0);
  const totalPaidWithdraw = allWithdrawals.filter((w) => w.status === 'paid').reduce((s, w) => s + w.amount, 0);

  const waitlistByProgram = allPrograms
    .filter((p) => p.status === 'coming_soon')
    .map((p) => ({
      programId: p.id,
      title: p.title,
      count: allWaitlists.filter((w) => w.programId === p.id).length,
    }))
    .sort((a, b) => b.count - a.count);

  const recentOrders = allOrders.slice(0, 6).map((o) => ({
    id: o.id,
    orderCode: o.orderCode,
    userName: uMap.get(o.userId)?.name || '-',
    userEmail: uMap.get(o.userId)?.email || '-',
    productName: pMap.get(o.productId)?.name || '-',
    finalAmount: o.finalAmount,
    status: o.status,
    createdAt: o.createdAt,
  }));

  return c.json({
    metrics: {
      totalUsers: allUsers.length,
      verifiedUsersCount: allUsers.filter((u) => u.emailVerified).length,
      adminsCount: allUsers.filter((u) => isAdminRole(u.role)).length,
      totalRevenue,
      paidOrdersCount: paidOrders.length,
      pendingVerificationCount,
      pendingPaymentCount,
      packagesCount: allPackages.length,
      materialsCount: allMaterials.length,
      decksCount: allDecks.length,
      affiliateOwed: Math.max(0, totalEarnedComm - totalPaidWithdraw),
      pendingWithdrawalsCount: allWithdrawals.filter((w) => w.status === 'pending').length,
    },
    waitlistByProgram,
    recentOrders,
  });
});

// 2. Orders Management (ACC 1-klik & Reject)
adminRoute.get('/orders', async (c) => {
  const db = getDb(c.env.DB);
  const allOrders = await db.select().from(orders).orderBy(desc(orders.createdAt));
  const allUsers = await db.select().from(user);
  const allProds = await db.select().from(products);
  const uMap = new Map(allUsers.map((u) => [u.id, u]));
  const pMap = new Map(allProds.map((p) => [p.id, p]));

  return c.json({
    orders: allOrders.map((o) => ({
      ...o,
      userName: uMap.get(o.userId)?.name || '-',
      userEmail: uMap.get(o.userId)?.email || '-',
      productName: pMap.get(o.productId)?.name || '-',
      productType: pMap.get(o.productId)?.type || '-',
      proofUrl: o.proofKey && o.proofKey.startsWith('data:image/') ? o.proofKey : null,
    })),
  });
});

adminRoute.post('/orders/:orderId/approve', async (c) => {
  const db = getDb(c.env.DB);
  const adminUser = await getSessionUser(c.env, c.req.raw);
  const orderId = c.req.param('orderId');

  const res = await approveOrderById(db, orderId, adminUser?.id || 'admin');
  if (!res.ok) return c.json({ error: res.error || 'Gagal menyetujui order.' }, 404);
  return c.json(res);
});

adminRoute.post('/orders/:orderId/reject', async (c) => {
  const db = getDb(c.env.DB);
  const orderId = c.req.param('orderId');
  const body = await c.req.json<{ reason?: string }>().catch(() => ({} as { reason?: string }));

  await db
    .update(orders)
    .set({
      status: 'rejected',
      rejectReason: body.reason?.trim() || 'Bukti transfer tidak sesuai dengan nominal kode unik.',
      updatedAt: Date.now(),
    })
    .where(eq(orders.id, orderId));

  return c.json({ ok: true });
});

// 3. Tryout Packages: List, Validate QC, Import JSON, Update Meta
adminRoute.get('/packages', async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db.select().from(tryoutPackages).orderBy(asc(tryoutPackages.packageNumber));
  return c.json({ packages: rows });
});

adminRoute.post('/packages/validate', async (c) => {
  const payload = await c.req.json().catch(() => null);
  const result = validateTryoutPackageJson(payload);
  return c.json({
    valid: result.valid,
    issues: result.issues,
    summary: result.summary,
  });
});

adminRoute.post('/packages/import', async (c) => {
  const db = getDb(c.env.DB);
  const body = await c.req.json<{
    payload: unknown;
    isFree?: boolean;
    price?: number;
    status?: 'draft' | 'published';
  }>();

  const check = validateTryoutPackageJson(body.payload);
  if (!check.valid || !check.normalized) {
    return c.json({ error: 'Validasi QC gagal. Perbaiki error terlebih dahulu.', issues: check.issues }, 400);
  }

  const pkgData = check.normalized;
  const now = Date.now();
  const [existing] = await db
    .select()
    .from(tryoutPackages)
    .where(eq(tryoutPackages.packageNumber, pkgData.package_number))
    .limit(1);

  const packageId = existing?.id || `pkg-skd-${String(pkgData.package_number).padStart(2, '0')}`;

  if (existing) {
    await db
      .update(tryoutPackages)
      .set({
        title: pkgData.package_title,
        difficultyTier: pkgData.difficulty_tier,
        questionCount: pkgData.questions.length,
        isFree: typeof body.isFree === 'boolean' ? body.isFree : existing.isFree,
        price: typeof body.price === 'number' ? body.price : existing.price,
        status: body.status || existing.status,
        updatedAt: now,
      })
      .where(eq(tryoutPackages.id, packageId));
  } else {
    await db.insert(tryoutPackages).values({
      id: packageId,
      programSlug: 'cpns-skd-2026',
      packageNumber: pkgData.package_number,
      title: pkgData.package_title,
      category: pkgData.category,
      difficultyTier: pkgData.difficulty_tier,
      durationMinutes: 100,
      questionCount: pkgData.questions.length,
      isFree: typeof body.isFree === 'boolean' ? body.isFree : pkgData.package_number === 1,
      price: typeof body.price === 'number' ? body.price : 15000,
      status: body.status || 'published',
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const q of pkgData.questions) {
    await db
      .insert(questions)
      .values({
        id: `${packageId}-q${String(q.number).padStart(3, '0')}`,
        packageId,
        number: q.number,
        category: q.category,
        subTopic: q.sub_topic,
        difficulty: q.difficulty,
        question: q.question,
        imageSvg: q.image_svg ?? null,
        imageUrl: q.image_url ?? null,
        optionsJson: JSON.stringify(q.options),
        explanation: q.explanation,
      })
      .onConflictDoUpdate({
        target: [questions.packageId, questions.number],
        set: {
          category: q.category,
          subTopic: q.sub_topic,
          difficulty: q.difficulty,
          question: q.question,
          imageSvg: q.image_svg ?? null,
          imageUrl: q.image_url ?? null,
          optionsJson: JSON.stringify(q.options),
          explanation: q.explanation,
        },
      });
  }

  return c.json({ ok: true, packageId, importedQuestions: pkgData.questions.length, warnings: check.issues });
});

adminRoute.patch('/packages/:packageId', async (c) => {
  const db = getDb(c.env.DB);
  const packageId = c.req.param('packageId');
  const body = await c.req.json<{ status?: string; isFree?: boolean; price?: number; difficultyTier?: string }>();

  const updates: Record<string, unknown> = { updatedAt: Date.now() };
  if (body.status) updates.status = body.status;
  if (typeof body.isFree === 'boolean') updates.isFree = body.isFree;
  if (typeof body.price === 'number') updates.price = body.price;
  if (body.difficultyTier) updates.difficultyTier = body.difficultyTier;

  await db.update(tryoutPackages).set(updates).where(eq(tryoutPackages.id, packageId));
  return c.json({ ok: true });
});

// 4. Materials JSON Uploader & Management
adminRoute.get('/materials', async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db.select().from(materials).orderBy(asc(materials.category), asc(materials.orderIndex));
  return c.json({ materials: rows });
});

adminRoute.post('/materials/import', async (c) => {
  const db = getDb(c.env.DB);
  const payload = await c.req.json().catch(() => null);
  const check = validateMaterialsJson(payload);
  if (!check.valid || !check.normalized) {
    return c.json({ error: 'Validasi JSON Materi gagal.', issues: check.issues }, 400);
  }

  const now = Date.now();
  let count = 0;
  for (const m of check.normalized.materials) {
    await db
      .insert(materials)
      .values({
        id: generateId('mat'),
        programSlug: check.normalized.program_slug || 'cpns-skd-2026',
        slug: m.slug,
        category: m.category,
        subTopic: m.sub_topic,
        orderIndex: m.order_index || 1,
        title: m.title,
        summary: m.summary,
        estimatedMinutes: m.estimated_minutes || 8,
        isFree: Boolean(m.is_free),
        keyPointsJson: JSON.stringify(m.key_points || []),
        contentMd: m.content_md,
        imageSvg: m.image_svg ?? null,
        imageUrl: m.image_url ?? null,
        status: m.status || 'published',
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: materials.slug,
        set: {
          category: m.category,
          subTopic: m.sub_topic,
          orderIndex: m.order_index || 1,
          title: m.title,
          summary: m.summary,
          estimatedMinutes: m.estimated_minutes || 8,
          isFree: Boolean(m.is_free),
          keyPointsJson: JSON.stringify(m.key_points || []),
          contentMd: m.content_md,
          imageSvg: m.image_svg ?? null,
          imageUrl: m.image_url ?? null,
          status: m.status || 'published',
          updatedAt: now,
        },
      });
    count++;
  }

  return c.json({ ok: true, importedCount: count, issues: check.issues });
});

adminRoute.patch('/materials/:materialId', async (c) => {
  const db = getDb(c.env.DB);
  const materialId = c.req.param('materialId');
  const body = await c.req.json<{ status?: string; isFree?: boolean }>();
  const updates: Record<string, unknown> = { updatedAt: Date.now() };
  if (body.status) updates.status = body.status;
  if (typeof body.isFree === 'boolean') updates.isFree = body.isFree;
  await db.update(materials).set(updates).where(eq(materials.id, materialId));
  return c.json({ ok: true });
});

// 5. Flashcards JSON Uploader & Management
adminRoute.get('/flashcards', async (c) => {
  const db = getDb(c.env.DB);
  const decks = await db.select().from(flashcardDecks).orderBy(asc(flashcardDecks.category), asc(flashcardDecks.orderIndex));
  const cards = await db.select({ deckId: flashcards.deckId }).from(flashcards);
  const countMap = new Map<string, number>();
  for (const card of cards) {
    countMap.set(card.deckId, (countMap.get(card.deckId) || 0) + 1);
  }
  return c.json({
    decks: decks.map((d) => ({ ...d, cardCount: countMap.get(d.id) || 0 })),
  });
});

adminRoute.post('/flashcards/import', async (c) => {
  const db = getDb(c.env.DB);
  const payload = await c.req.json().catch(() => null);
  const check = validateFlashcardsJson(payload);
  if (!check.valid || !check.normalized) {
    return c.json({ error: 'Validasi JSON Flashcard gagal.', issues: check.issues }, 400);
  }

  const now = Date.now();
  let deckCount = 0;
  let cardCount = 0;

  for (const d of check.normalized.decks) {
    const [existing] = await db.select().from(flashcardDecks).where(eq(flashcardDecks.slug, d.slug)).limit(1);
    const deckId = existing?.id || generateId('deck');

    if (existing) {
      await db
        .update(flashcardDecks)
        .set({
          category: d.category,
          subTopic: d.sub_topic,
          orderIndex: d.order_index || 1,
          title: d.title,
          description: d.description,
          isFree: Boolean(d.is_free),
          status: d.status || 'published',
          updatedAt: now,
        })
        .where(eq(flashcardDecks.id, deckId));
    } else {
      await db.insert(flashcardDecks).values({
        id: deckId,
        programSlug: check.normalized.program_slug || 'cpns-skd-2026',
        slug: d.slug,
        category: d.category,
        subTopic: d.sub_topic,
        orderIndex: d.order_index || 1,
        title: d.title,
        description: d.description,
        isFree: Boolean(d.is_free),
        status: d.status || 'published',
        createdAt: now,
        updatedAt: now,
      });
    }

    for (const card of d.cards) {
      await db
        .insert(flashcards)
        .values({
          id: generateId('fc'),
          deckId,
          number: card.number,
          difficulty: card.difficulty || 'medium',
          front: card.front,
          back: card.back,
          hint: card.hint ?? null,
          imageSvg: card.image_svg ?? null,
          imageUrl: card.image_url ?? null,
        })
        .onConflictDoUpdate({
          target: [flashcards.deckId, flashcards.number],
          set: {
            difficulty: card.difficulty || 'medium',
            front: card.front,
            back: card.back,
            hint: card.hint ?? null,
            imageSvg: card.image_svg ?? null,
            imageUrl: card.image_url ?? null,
          },
        });
      cardCount++;
    }
    deckCount++;
  }

  return c.json({ ok: true, importedDecks: deckCount, importedCards: cardCount, issues: check.issues });
});

adminRoute.patch('/flashcards/:deckId', async (c) => {
  const db = getDb(c.env.DB);
  const deckId = c.req.param('deckId');
  const body = await c.req.json<{ status?: string; isFree?: boolean }>();
  const updates: Record<string, unknown> = { updatedAt: Date.now() };
  if (body.status) updates.status = body.status;
  if (typeof body.isFree === 'boolean') updates.isFree = body.isFree;
  await db.update(flashcardDecks).set(updates).where(eq(flashcardDecks.id, deckId));
  return c.json({ ok: true });
});

// 6. Affiliates & Withdrawals Management
adminRoute.get('/affiliates', async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db.select().from(affiliates).orderBy(desc(affiliates.createdAt));
  const users = await db.select().from(user);
  const clicks = await db.select().from(referralClicks);
  const uMap = new Map(users.map((u) => [u.id, u]));
  const comms = await db.select().from(affiliateCommissions);
  const wds = await db.select().from(affiliateWithdrawals).orderBy(desc(affiliateWithdrawals.createdAt));

  return c.json({
    affiliates: rows.map((a) => {
      const affComms = comms.filter((cm) => cm.affiliateId === a.id);
      const earned = affComms.reduce((s, cm) => s + cm.commissionAmount, 0);
      const withdrawn = wds
        .filter((w) => w.affiliateId === a.id && w.status === 'paid')
        .reduce((s, w) => s + w.amount, 0);
      const clicksCount = clicks.filter((cl) => cl.affiliateId === a.id).length;
      const codeUpper = a.code.toUpperCase();
      const referredUsersCount = users.filter(
        (u) => (u.referredByCode || '').toUpperCase() === codeUpper
      ).length;

      return {
        ...a,
        userName: uMap.get(a.userId)?.name || '-',
        userEmail: uMap.get(a.userId)?.email || '-',
        clicksCount,
        referredUsersCount,
        paidOrdersCount: affComms.length,
        totalEarned: earned,
        totalWithdrawn: withdrawn,
        availableBalance: Math.max(0, earned - withdrawn),
      };
    }),
    withdrawals: wds.map((w) => {
      const aff = rows.find((a) => a.id === w.affiliateId);
      return {
        ...w,
        affiliateCode: aff?.code || '-',
        userEmail: aff ? uMap.get(aff.userId)?.email || '-' : '-',
      };
    }),
  });
});

adminRoute.patch('/affiliates/:affiliateId', async (c) => {
  const db = getDb(c.env.DB);
  const affiliateId = c.req.param('affiliateId');
  const body = await c.req.json<{
    code?: string;
    status?: string;
    commissionRate?: number;
    buyerDiscountType?: string;
    buyerDiscountValue?: number;
  }>();

  const [existing] = await db.select().from(affiliates).where(eq(affiliates.id, affiliateId)).limit(1);
  if (!existing) return c.json({ error: 'Affiliate tidak ditemukan.' }, 404);

  const updates: Record<string, unknown> = { updatedAt: Date.now() };
  let newCodeClean: string | null = null;

  if (typeof body.code === 'string' && body.code.trim()) {
    const cleaned = body.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length < 3 || cleaned.length > 24) {
      return c.json({ error: 'Kode affiliate harus 3 sampai 24 karakter (huruf dan angka saja).' }, 400);
    }
    if (cleaned !== existing.code) {
      const [conflict] = await db.select().from(affiliates).where(eq(affiliates.code, cleaned)).limit(1);
      if (conflict && conflict.id !== affiliateId) {
        return c.json({ error: `Kode "${cleaned}" sudah dipakai affiliate lain.` }, 400);
      }
      updates.code = cleaned;
      newCodeClean = cleaned;
    }
  }

  if (body.status) updates.status = body.status;
  if (typeof body.commissionRate === 'number' && !Number.isNaN(body.commissionRate)) {
    updates.commissionRate = Math.max(0, Math.min(80, body.commissionRate));
  }
  if (body.buyerDiscountType === 'percent' || body.buyerDiscountType === 'fixed') {
    updates.buyerDiscountType = body.buyerDiscountType;
  }
  if (typeof body.buyerDiscountValue === 'number' && !Number.isNaN(body.buyerDiscountValue)) {
    updates.buyerDiscountValue = Math.max(0, body.buyerDiscountValue);
  }

  await db.update(affiliates).set(updates).where(eq(affiliates.id, affiliateId));

  // Keep referred user records & click logs synced when code is corrected
  if (newCodeClean) {
    await db
      .update(user)
      .set({ referredByCode: newCodeClean })
      .where(eq(user.referredByCode, existing.code));
    await db
      .update(referralClicks)
      .set({ code: newCodeClean })
      .where(eq(referralClicks.affiliateId, affiliateId));
  }

  return c.json({ ok: true, code: newCodeClean || existing.code });
});

adminRoute.post('/withdrawals/:withdrawalId/process', async (c) => {
  const db = getDb(c.env.DB);
  const withdrawalId = c.req.param('withdrawalId');
  const body = await c.req.json<{ status: 'paid' | 'rejected'; transferRef?: string; adminNote?: string }>();

  await db
    .update(affiliateWithdrawals)
    .set({
      status: body.status,
      transferRef: body.transferRef?.trim() || null,
      adminNote: body.adminNote?.trim() || null,
      processedAt: Date.now(),
    })
    .where(eq(affiliateWithdrawals.id, withdrawalId));

  return c.json({ ok: true });
});

// 7. Settings (QRIS upload + defaults), Products, Coupons, Users
adminRoute.get('/settings', async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db.select().from(appSettings);
  const settings = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const allProducts = await db.select().from(products).orderBy(asc(products.orderIndex));
  const allCoupons = await db.select().from(coupons).orderBy(desc(coupons.createdAt));
  const allUsers = await db.select().from(user).orderBy(desc(user.createdAt));

  return c.json({
    settings,
    products: allProducts,
    coupons: allCoupons,
    users: allUsers.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      emailVerified: Boolean(u.emailVerified),
      role: u.role,
      streakCount: u.streakCount,
      createdAt: u.createdAt,
    })),
  });
});

adminRoute.post('/settings', async (c) => {
  const db = getDb(c.env.DB);
  const body = await c.req.json<Record<string, string>>();
  const now = Date.now();
  for (const [key, value] of Object.entries(body)) {
    await db
      .insert(appSettings)
      .values({ key, value: String(value), updatedAt: now })
      .onConflictDoUpdate({ target: appSettings.key, set: { value: String(value), updatedAt: now } });
  }
  return c.json({ ok: true });
});

adminRoute.post('/products', async (c) => {
  const db = getDb(c.env.DB);
  const body = await c.req.json<{
    name?: string;
    description?: string;
    type?: 'tryout_pack' | 'tryout_bundle' | 'membership' | 'all_in_one';
    price?: number;
    originalPrice?: number | null;
    packageQuota?: number;
    durationDays?: number;
    features?: string[];
    isHighlighted?: boolean;
    isActive?: boolean;
    orderIndex?: number;
  }>();

  const name = (body.name || '').trim();
  if (name.length < 2) return c.json({ error: 'Nama paket minimal 2 karakter.' }, 400);
  const validTypes = ['tryout_pack', 'tryout_bundle', 'membership', 'all_in_one'] as const;
  const type = body.type && validTypes.includes(body.type) ? body.type : 'tryout_bundle';
  const price = Number(body.price ?? 0);
  if (Number.isNaN(price) || price < 0) return c.json({ error: 'Harga paket tidak valid.' }, 400);

  const slugBase = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const slug = `${slugBase || 'paket'}-${Date.now().toString(36).slice(-4)}`;
  const existing = await db.select().from(products);

  await db.insert(products).values({
    id: generateId('prod'),
    slug,
    name,
    description: (body.description || '').trim() || 'Paket belajar persiapan CPNS SKD 2026.',
    type,
    price,
    originalPrice: body.originalPrice && Number(body.originalPrice) > 0 ? Number(body.originalPrice) : null,
    packageQuota: Math.max(0, Number(body.packageQuota ?? 0)),
    durationDays: Math.max(0, Number(body.durationDays ?? 0)),
    featuresJson: JSON.stringify((body.features || []).map((f) => f.trim()).filter(Boolean)),
    isActive: body.isActive !== false,
    isHighlighted: Boolean(body.isHighlighted),
    orderIndex: typeof body.orderIndex === 'number' ? body.orderIndex : existing.length + 1,
    createdAt: Date.now(),
  });

  return c.json({ ok: true });
});

adminRoute.patch('/products/:productId', async (c) => {
  const db = getDb(c.env.DB);
  const productId = c.req.param('productId');
  const body = await c.req.json<{
    price?: number;
    originalPrice?: number | null;
    isActive?: boolean;
    isHighlighted?: boolean;
    name?: string;
    description?: string;
    type?: 'tryout_pack' | 'tryout_bundle' | 'membership' | 'all_in_one';
    packageQuota?: number;
    durationDays?: number;
    orderIndex?: number;
    features?: string[];
  }>();
  const updates: Record<string, unknown> = {};
  if (typeof body.price === 'number') updates.price = body.price;
  if (body.originalPrice !== undefined) updates.originalPrice = body.originalPrice;
  if (typeof body.isActive === 'boolean') updates.isActive = body.isActive;
  if (typeof body.isHighlighted === 'boolean') updates.isHighlighted = body.isHighlighted;
  if (body.name) updates.name = body.name;
  if (typeof body.description === 'string') updates.description = body.description;
  if (body.type && ['tryout_pack', 'tryout_bundle', 'membership', 'all_in_one'].includes(body.type)) {
    updates.type = body.type;
  }
  if (typeof body.packageQuota === 'number' && !Number.isNaN(body.packageQuota)) {
    updates.packageQuota = Math.max(0, body.packageQuota);
  }
  if (typeof body.durationDays === 'number' && !Number.isNaN(body.durationDays)) {
    updates.durationDays = Math.max(0, body.durationDays);
  }
  if (typeof body.orderIndex === 'number' && !Number.isNaN(body.orderIndex)) {
    updates.orderIndex = body.orderIndex;
  }
  if (Array.isArray(body.features)) {
    updates.featuresJson = JSON.stringify(body.features.map((f) => f.trim()).filter(Boolean));
  }
  await db.update(products).set(updates).where(eq(products.id, productId));
  return c.json({ ok: true });
});

adminRoute.delete('/products/:productId', async (c) => {
  const db = getDb(c.env.DB);
  const productId = c.req.param('productId');
  const existingOrders = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.productId, productId))
    .limit(1);

  if (existingOrders.length > 0) {
    return c.json(
      { error: 'Paket ini sudah memiliki riwayat transaksi. Nonaktifkan saja agar riwayat order tetap aman.' },
      400
    );
  }

  await db.delete(products).where(eq(products.id, productId));
  return c.json({ ok: true });
});

adminRoute.post('/coupons', async (c) => {
  const adminUser = c.get('adminUser');
  if (!isSuperAdminRole(adminUser.role)) {
    return c.json({ error: 'Hanya Super Admin yang dapat mengelola kupon promo.' }, 403);
  }
  const db = getDb(c.env.DB);
  const body = await c.req.json<{ code: string; discountType: 'percent' | 'fixed'; discountValue: number; maxUses?: number | null }>();
  const code = (body.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 3) return c.json({ error: 'Kode kupon minimal 3 karakter.' }, 400);

  await db.insert(coupons).values({
    id: generateId('coup'),
    code,
    discountType: body.discountType || 'percent',
    discountValue: Number(body.discountValue || 0),
    maxUses: body.maxUses ? Number(body.maxUses) : null,
    usedCount: 0,
    expiresAt: null,
    isActive: true,
    createdAt: Date.now(),
  });
  return c.json({ ok: true });
});

adminRoute.patch('/coupons/:couponId', async (c) => {
  const adminUser = c.get('adminUser');
  if (!isSuperAdminRole(adminUser.role)) {
    return c.json({ error: 'Hanya Super Admin yang dapat mengelola kupon promo.' }, 403);
  }
  const db = getDb(c.env.DB);
  const couponId = c.req.param('couponId');
  const body = await c.req.json<{ isActive: boolean }>();
  await db.update(coupons).set({ isActive: Boolean(body.isActive) }).where(eq(coupons.id, couponId));
  return c.json({ ok: true });
});

adminRoute.delete('/coupons/:couponId', async (c) => {
  const adminUser = c.get('adminUser');
  if (!isSuperAdminRole(adminUser.role)) {
    return c.json({ error: 'Hanya Super Admin yang dapat menghapus kupon promo.' }, 403);
  }
  const db = getDb(c.env.DB);
  const couponId = c.req.param('couponId');
  await db.delete(coupons).where(eq(coupons.id, couponId));
  return c.json({ ok: true });
});

// 12. Programs Catalog CRUD (Admin & Super Admin)
adminRoute.get('/programs', async (c) => {
  const db = getDb(c.env.DB);
  const allPrograms = await db.select().from(programs).orderBy(asc(programs.orderIndex));
  const allWaitlists = await db.select().from(programWaitlists);
  return c.json({
    programs: allPrograms.map((p) => ({
      ...p,
      waitlistCount: allWaitlists.filter((w) => w.programId === p.id).length,
    })),
  });
});

adminRoute.post('/programs', async (c) => {
  const db = getDb(c.env.DB);
  const body = await c.req.json<{
    title?: string;
    subtitle?: string;
    description?: string;
    status?: 'active' | 'coming_soon';
    orderIndex?: number;
  }>();
  const title = (body.title || '').trim();
  const subtitle = (body.subtitle || '').trim();
  const description = (body.description || '').trim();
  if (title.length < 2) return c.json({ error: 'Judul program minimal 2 karakter.' }, 400);

  const slugBase = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const slug = `${slugBase || 'program'}-${Date.now().toString(36).slice(-4)}`;
  const existing = await db.select().from(programs);

  await db.insert(programs).values({
    id: generateId('prog'),
    slug,
    title,
    subtitle: subtitle || 'Program Persiapan Ujian',
    description: description || 'Materi terstruktur, latihan soal, dan simulasi ujian berbasis waktu.',
    status: body.status === 'active' ? 'active' : 'coming_soon',
    orderIndex: typeof body.orderIndex === 'number' ? body.orderIndex : existing.length + 1,
    createdAt: Date.now(),
  });

  return c.json({ ok: true });
});

adminRoute.patch('/programs/:programId', async (c) => {
  const db = getDb(c.env.DB);
  const programId = c.req.param('programId');
  const body = await c.req.json<{
    title?: string;
    subtitle?: string;
    description?: string;
    status?: 'active' | 'coming_soon';
    orderIndex?: number;
  }>();

  const updates: Record<string, unknown> = {};
  if (typeof body.title === 'string' && body.title.trim()) updates.title = body.title.trim();
  if (typeof body.subtitle === 'string') updates.subtitle = body.subtitle.trim();
  if (typeof body.description === 'string') updates.description = body.description.trim();
  if (body.status === 'active' || body.status === 'coming_soon') updates.status = body.status;
  if (typeof body.orderIndex === 'number' && !Number.isNaN(body.orderIndex)) updates.orderIndex = body.orderIndex;

  await db.update(programs).set(updates).where(eq(programs.id, programId));
  return c.json({ ok: true });
});

adminRoute.delete('/programs/:programId', async (c) => {
  const db = getDb(c.env.DB);
  const programId = c.req.param('programId');
  await db.delete(programs).where(eq(programs.id, programId));
  return c.json({ ok: true });
});

// 13. Super Admin Full Site CMS Config
adminRoute.get('/site-config', async (c) => {
  const adminUser = c.get('adminUser');
  if (!isSuperAdminRole(adminUser.role)) {
    return c.json({ error: 'Hanya Super Admin yang dapat mengakses Kontrol Situs.' }, 403);
  }
  const db = getDb(c.env.DB);
  const rows = await db.select().from(appSettings);
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const allCoupons = await db.select().from(coupons).orderBy(desc(coupons.createdAt));
  return c.json({
    config: mergeSiteConfig(map),
    qris: {
      merchantName: map.qris_merchant_name || '',
      staticString: map.qris_static_string || '',
      webhookSecret: map.qris_webhook_secret || '',
    },
    coupons: allCoupons,
  });
});

adminRoute.post('/site-config', async (c) => {
  const adminUser = c.get('adminUser');
  if (!isSuperAdminRole(adminUser.role)) {
    return c.json({ error: 'Hanya Super Admin yang dapat mengubah tampilan & konfigurasi situs.' }, 403);
  }
  const db = getDb(c.env.DB);
  const body = await c.req.json<Record<string, string>>();
  const now = Date.now();
  for (const key of SITE_CONFIG_KEYS) {
    if (body[key] !== undefined) {
      await db
        .insert(appSettings)
        .values({ key: `site_${key}`, value: String(body[key]), updatedAt: now })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value: String(body[key]), updatedAt: now },
        });
    }
  }
  return c.json({ ok: true });
});

adminRoute.post('/users/:userId/grant', async (c) => {
  const db = getDb(c.env.DB);
  const adminUser = c.get('adminUser');
  const userId = c.req.param('userId');
  const body = await c.req.json<{ type: 'membership' | 'all_tryouts' | 'admin'; days?: number }>();
  const now = Date.now();

  if (body.type === 'admin') {
    if (!isSuperAdminRole(adminUser.role)) {
      return c.json({ error: 'Hanya Super Admin yang dapat menjadikan pengguna sebagai Admin.' }, 403);
    }
    await db
      .update(user)
      .set({ role: 'admin', emailVerified: true, updatedAt: new Date() })
      .where(eq(user.id, userId));
    return c.json({ ok: true });
  }

  await db.insert(userEntitlements).values({
    id: generateId('ent'),
    userId,
    orderId: 'manual_admin_grant',
    entitlementType: body.type,
    packageId: null,
    remainingQuota: 0,
    expiresAt: body.type === 'membership' ? now + (body.days || 90) * 24 * 60 * 60 * 1000 : null,
    createdAt: now,
  });

  return c.json({ ok: true });
});

// 8. Super Admin: Create new Admin account
adminRoute.post('/admins', async (c) => {
  const adminUser = c.get('adminUser');
  if (!isSuperAdminRole(adminUser.role)) {
    return c.json({ error: 'Hanya Super Admin yang dapat menambahkan admin baru.' }, 403);
  }

  const body = await c.req.json<{ name?: string; email?: string; password?: string }>().catch(() => ({} as { name?: string; email?: string; password?: string }));
  const name = (body.name || '').trim();
  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';

  if (name.length < 2) {
    return c.json({ error: 'Nama admin minimal 2 karakter.' }, 400);
  }
  if (!email.includes('@') || !email.includes('.')) {
    return c.json({ error: 'Format email tidak valid.' }, 400);
  }
  if (password.length < 6) {
    return c.json({ error: 'Password minimal 6 karakter.' }, 400);
  }

  const db = getDb(c.env.DB);
  const [existing] = await db.select().from(user).where(eq(user.email, email)).limit(1);
  if (existing) {
    return c.json({ error: 'Email tersebut sudah terdaftar. Ubah perannya melalui daftar pengguna.' }, 400);
  }

  const auth = createAuth(c.env, c.req.url);
  await auth.api.signUpEmail({
    body: { name, email, password },
  });

  await db
    .update(user)
    .set({ role: 'admin', emailVerified: true, updatedAt: new Date() })
    .where(eq(user.email, email));

  return c.json({ ok: true, email });
});

// 9. Super Admin: Promote / Demote user role (user <-> admin)
adminRoute.patch('/users/:userId/role', async (c) => {
  const adminUser = c.get('adminUser');
  if (!isSuperAdminRole(adminUser.role)) {
    return c.json({ error: 'Hanya Super Admin yang dapat mengubah peran pengguna.' }, 403);
  }

  const userId = c.req.param('userId');
  const body = await c.req.json<{ role: 'user' | 'admin' }>();
  if (body.role !== 'user' && body.role !== 'admin') {
    return c.json({ error: 'Role tidak valid.' }, 400);
  }

  const db = getDb(c.env.DB);
  const [target] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!target) return c.json({ error: 'Pengguna tidak ditemukan.' }, 404);
  if (target.id === adminUser.id) return c.json({ error: 'Tidak dapat mengubah peran akun sendiri.' }, 400);
  if (target.role === 'super_admin') return c.json({ error: 'Peran Super Admin tidak dapat diubah.' }, 403);

  await db
    .update(user)
    .set({
      role: body.role,
      emailVerified: body.role === 'admin' ? true : target.emailVerified,
      updatedAt: new Date(),
    })
    .where(eq(user.id, userId));

  return c.json({ ok: true });
});

// 10. Delete User (Admin can delete 'user'; Super Admin can delete 'user' & 'admin')
adminRoute.delete('/users/:userId', async (c) => {
  const adminUser = c.get('adminUser');
  const userId = c.req.param('userId');
  const db = getDb(c.env.DB);

  const [target] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!target) return c.json({ error: 'Pengguna tidak ditemukan.' }, 404);
  if (target.id === adminUser.id) return c.json({ error: 'Tidak dapat menghapus akun sendiri.' }, 400);
  if (target.role === 'super_admin') return c.json({ error: 'Akun Super Admin tidak dapat dihapus.' }, 403);
  if (target.role === 'admin' && !isSuperAdminRole(adminUser.role)) {
    return c.json({ error: 'Hanya Super Admin yang dapat menghapus akun Admin.' }, 403);
  }

  await db.delete(user).where(eq(user.id, userId));
  return c.json({ ok: true, deletedEmail: target.email });
});

// 11. Email Verification Diagnostic Test (Brevo)
adminRoute.post('/test-email', async (c) => {
  const adminUser = c.get('adminUser');
  const body = await c.req.json<{ toEmail?: string }>().catch(() => ({} as { toEmail?: string }));
  const toEmail = (body.toEmail || adminUser.email).trim();
  const apiKey = (c.env.BREVO_API_KEY || '').trim();
  const fromEmail = (c.env.EMAIL_FROM || '').trim();

  if (!apiKey) {
    return c.json({ ok: false, error: 'Secret BREVO_API_KEY belum terpasang di Cloudflare Workers.' }, 400);
  }
  if (!fromEmail) {
    return c.json({ ok: false, error: 'Secret EMAIL_FROM belum terpasang di Cloudflare Workers.' }, 400);
  }
  if (apiKey.startsWith('xsmtpsib-')) {
    return c.json({
      ok: false,
      error: 'BREVO_API_KEY yang dipasang adalah SMTP Key (xsmtpsib-). Gunakan API v3 Key (xkeysib-...) dari Brevo > SMTP & API > API Keys.',
      from: fromEmail,
    }, 400);
  }

  try {
    const origin = new URL(c.req.url).origin;
    const result = await sendVerificationEmailBrevo({
      apiKey,
      fromEmail,
      fromName: 'BelajarYuk',
      toEmail,
      toName: adminUser.name,
      verificationUrl: `${origin}/hub`,
    });
    return c.json({ ok: true, to: toEmail, from: fromEmail, messageId: result.messageId || null });
  } catch (err) {
    return c.json({
      ok: false,
      to: toEmail,
      from: fromEmail,
      error: err instanceof Error ? err.message : 'Gagal mengirim email test via Brevo.',
    }, 500);
  }
});
