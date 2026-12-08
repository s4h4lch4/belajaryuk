import { Hono } from 'hono';
import { desc, eq } from 'drizzle-orm';
import type { Env } from '../env';
import { getDb } from '../db';
import {
  affiliates,
  referralClicks,
  affiliateCommissions,
  affiliateWithdrawals,
  appSettings,
  user,
} from '../db/schema';
import { getSessionUser } from '../auth';
import { generateId } from '../lib/helpers';

export const affiliateRoute = new Hono<{ Bindings: Env }>();

// Public endpoint: track referral link click (?ref=KODE)
affiliateRoute.post('/track-click', async (c) => {
  const db = getDb(c.env.DB);
  const body = await c.req.json<{ code?: string }>().catch(() => ({} as { code?: string }));
  const code = (body.code || '').trim().toUpperCase();
  if (!code) return c.json({ ok: false });

  const [aff] = await db.select().from(affiliates).where(eq(affiliates.code, code)).limit(1);
  if (!aff || aff.status !== 'active') return c.json({ ok: false });

  await db.insert(referralClicks).values({
    id: generateId('clk'),
    affiliateId: aff.id,
    code: aff.code,
    visitorHash: c.req.header('cf-connecting-ip') || null,
    createdAt: Date.now(),
  });

  return c.json({
    ok: true,
    code: aff.code,
    buyerDiscountType: aff.buyerDiscountType,
    buyerDiscountValue: aff.buyerDiscountValue,
  });
});

// Get current user's affiliate dashboard
affiliateRoute.get('/me', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Unauthorized' }, 401);

  const settingsRows = await db.select().from(appSettings);
  const settings = Object.fromEntries(settingsRows.map((s) => [s.key, s.value]));
  const minWithdrawal = Number(settings.affiliate_min_withdrawal || 50000);

  const [aff] = await db
    .select()
    .from(affiliates)
    .where(eq(affiliates.userId, currentUser.id))
    .limit(1);

  if (!aff) {
    return c.json({
      registered: false,
      minWithdrawal,
      defaultCommissionRate: Number(settings.affiliate_default_commission_rate || 10),
      defaultBuyerDiscountType: settings.affiliate_default_buyer_discount_type || 'percent',
      defaultBuyerDiscountValue: Number(settings.affiliate_default_buyer_discount_value || 25),
    });
  }

  const clicks = await db
    .select()
    .from(referralClicks)
    .where(eq(referralClicks.affiliateId, aff.id));

  const referredUsers = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.referredByCode, aff.code));

  const commissions = await db
    .select()
    .from(affiliateCommissions)
    .where(eq(affiliateCommissions.affiliateId, aff.id))
    .orderBy(desc(affiliateCommissions.createdAt));

  const withdrawals = await db
    .select()
    .from(affiliateWithdrawals)
    .where(eq(affiliateWithdrawals.affiliateId, aff.id))
    .orderBy(desc(affiliateWithdrawals.createdAt));

  const totalEarned = commissions.reduce((sum, r) => sum + r.commissionAmount, 0);
  const totalPendingWithdraw = withdrawals
    .filter((w) => w.status === 'pending')
    .reduce((sum, w) => sum + w.amount, 0);
  const totalWithdrawn = withdrawals
    .filter((w) => w.status === 'paid')
    .reduce((sum, w) => sum + w.amount, 0);
  const availableBalance = Math.max(0, totalEarned - totalPendingWithdraw - totalWithdrawn);

  return c.json({
    registered: true,
    affiliate: aff,
    minWithdrawal,
    metrics: {
      totalClicks: clicks.length,
      totalSignups: referredUsers.length,
      totalPaidOrders: commissions.length,
      totalEarned,
      availableBalance,
      pendingWithdrawal: totalPendingWithdraw,
      totalWithdrawn,
    },
    commissions,
    withdrawals,
  });
});

// Register as affiliate (open for all users)
affiliateRoute.post('/register', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Silakan login terlebih dahulu.' }, 401);

  const [existing] = await db
    .select()
    .from(affiliates)
    .where(eq(affiliates.userId, currentUser.id))
    .limit(1);
  if (existing) {
    return c.json({ error: 'Akun kamu sudah terdaftar sebagai affiliate.' }, 400);
  }

  const body = await c.req.json<{
    desiredCode?: string;
    bankName?: string;
    accountNumber?: string;
    accountHolder?: string;
  }>();

  const cleanCode = (body.desiredCode || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);

  if (cleanCode.length < 4) {
    return c.json({ error: 'Kode referral minimal 4 karakter huruf/angka.' }, 400);
  }

  const [taken] = await db.select().from(affiliates).where(eq(affiliates.code, cleanCode)).limit(1);
  if (taken) {
    return c.json({ error: 'Kode referral ini sudah dipakai. Pilih kode lain.' }, 400);
  }

  const settingsRows = await db.select().from(appSettings);
  const settings = Object.fromEntries(settingsRows.map((s) => [s.key, s.value]));
  const autoApprove = settings.affiliate_auto_approve === 'true';
  const now = Date.now();

  await db.insert(affiliates).values({
    id: generateId('aff'),
    userId: currentUser.id,
    code: cleanCode,
    status: autoApprove ? 'active' : 'pending',
    commissionRate: Number(settings.affiliate_default_commission_rate || 10),
    buyerDiscountType: settings.affiliate_default_buyer_discount_type || 'percent',
    buyerDiscountValue: Number(settings.affiliate_default_buyer_discount_value || 25),
    bankName: body.bankName?.trim() || null,
    accountNumber: body.accountNumber?.trim() || null,
    accountHolder: body.accountHolder?.trim() || null,
    createdAt: now,
    updatedAt: now,
  });

  return c.json({
    ok: true,
    status: autoApprove ? 'active' : 'pending',
    code: cleanCode,
  });
});

// Request withdrawal to Bank / E-Wallet
affiliateRoute.post('/withdraw', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Unauthorized' }, 401);

  const [aff] = await db
    .select()
    .from(affiliates)
    .where(eq(affiliates.userId, currentUser.id))
    .limit(1);

  if (!aff || aff.status !== 'active') {
    return c.json({ error: 'Akun affiliate kamu belum aktif.' }, 403);
  }

  const body = await c.req.json<{
    amount: number;
    bankName: string;
    accountNumber: string;
    accountHolder: string;
  }>();

  const settingsRows = await db.select().from(appSettings);
  const settings = Object.fromEntries(settingsRows.map((s) => [s.key, s.value]));
  const minWithdrawal = Number(settings.affiliate_min_withdrawal || 50000);

  const amount = Math.floor(Number(body.amount || 0));
  if (amount < minWithdrawal) {
    return c.json({ error: `Minimum pencairan adalah Rp${minWithdrawal.toLocaleString('id-ID')}.` }, 400);
  }
  if (!body.bankName || !body.accountNumber || !body.accountHolder) {
    return c.json({ error: 'Nama Bank/E-Wallet, nomor rekening, dan nama pemilik wajib diisi.' }, 400);
  }

  const commissions = await db
    .select()
    .from(affiliateCommissions)
    .where(eq(affiliateCommissions.affiliateId, aff.id));
  const withdrawals = await db
    .select()
    .from(affiliateWithdrawals)
    .where(eq(affiliateWithdrawals.affiliateId, aff.id));

  const totalEarned = commissions.reduce((sum, r) => sum + r.commissionAmount, 0);
  const locked = withdrawals
    .filter((w) => w.status === 'pending' || w.status === 'paid')
    .reduce((sum, w) => sum + w.amount, 0);
  const available = totalEarned - locked;

  if (amount > available) {
    return c.json({ error: `Saldo tersedia tidak mencukupi (tersedia Rp${available.toLocaleString('id-ID')}).` }, 400);
  }

  await db.insert(affiliateWithdrawals).values({
    id: generateId('wd'),
    affiliateId: aff.id,
    amount,
    bankName: body.bankName.trim(),
    accountNumber: body.accountNumber.trim(),
    accountHolder: body.accountHolder.trim(),
    status: 'pending',
    createdAt: Date.now(),
  });

  await db
    .update(affiliates)
    .set({
      bankName: body.bankName.trim(),
      accountNumber: body.accountNumber.trim(),
      accountHolder: body.accountHolder.trim(),
      updatedAt: Date.now(),
    })
    .where(eq(affiliates.id, aff.id));

  return c.json({ ok: true });
});
