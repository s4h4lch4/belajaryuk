import { Hono } from 'hono';
import { asc, desc, eq, and, gte, inArray } from 'drizzle-orm';
import type { Env } from '../env';
import { getDb } from '../db';
import {
  products,
  coupons,
  affiliates,
  orders,
  appSettings,
} from '../db/schema';
import { getSessionUser } from '../auth';
import { generateId, generateOrderCode, generateUniqueCode, isAdminRole } from '../lib/helpers';
import { extractAmountFromNotification, generateDynamicQris } from '../lib/qris';
import { approveOrderById } from '../lib/order-approval';

export const commerceRoute = new Hono<{ Bindings: Env }>();

const ORDER_EXPIRY_MS = 24 * 60 * 60 * 1000;

async function computeDiscount(
  db: ReturnType<typeof getDb>,
  basePrice: number,
  userId: string,
  couponCodeRaw?: string,
  referralCodeRaw?: string
) {
  let discountAmount = 0;
  let appliedCoupon: string | null = null;
  let appliedReferral: string | null = null;
  let affiliateId: string | null = null;
  let discountLabel = '';

  const refCode = (referralCodeRaw || '').trim().toUpperCase();
  if (refCode) {
    const [aff] = await db.select().from(affiliates).where(eq(affiliates.code, refCode)).limit(1);
    if (aff && aff.status === 'active') {
      if (aff.userId === userId) {
        return { error: 'Kamu tidak bisa menggunakan kode referral milikmu sendiri.' };
      }
      appliedReferral = aff.code;
      affiliateId = aff.id;
      if (aff.buyerDiscountType === 'percent' && aff.buyerDiscountValue > 0) {
        discountAmount = Math.round((basePrice * aff.buyerDiscountValue) / 100);
        discountLabel = `Diskon referral ${aff.code} (${aff.buyerDiscountValue}%)`;
      } else if (aff.buyerDiscountType === 'fixed' && aff.buyerDiscountValue > 0) {
        discountAmount = Math.min(basePrice, aff.buyerDiscountValue);
        discountLabel = `Diskon referral ${aff.code}`;
      }
    }
  }

  const cCode = (couponCodeRaw || '').trim().toUpperCase();
  if (cCode) {
    const [coupon] = await db.select().from(coupons).where(eq(coupons.code, cCode)).limit(1);
    if (!coupon || !coupon.isActive) {
      return { error: 'Kode kupon tidak ditemukan atau sudah tidak aktif.' };
    }
    if (coupon.expiresAt && coupon.expiresAt < Date.now()) {
      return { error: 'Kode kupon sudah kedaluwarsa.' };
    }
    if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
      return { error: 'Kuota pemakaian kupon ini sudah habis.' };
    }

    const couponDiscount =
      coupon.discountType === 'percent'
        ? Math.round((basePrice * coupon.discountValue) / 100)
        : Math.min(basePrice, coupon.discountValue);

    if (couponDiscount >= discountAmount) {
      discountAmount = couponDiscount;
      appliedCoupon = coupon.code;
      discountLabel = `Kupon ${coupon.code}`;
    }
  }

  discountAmount = Math.min(Math.max(0, discountAmount), Math.max(0, basePrice - 1000));
  return {
    error: null,
    discountAmount,
    appliedCoupon,
    appliedReferral,
    affiliateId,
    discountLabel,
  };
}

// List active products
commerceRoute.get('/products', async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db
    .select()
    .from(products)
    .where(eq(products.isActive, true))
    .orderBy(asc(products.orderIndex));

  return c.json({
    products: rows.map((p) => ({
      ...p,
      features: JSON.parse(p.featuresJson || '[]') as string[],
    })),
  });
});

// Preview price with coupon / referral
commerceRoute.post('/preview', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Silakan login terlebih dahulu.' }, 401);

  const body = await c.req.json<{ productId: string; couponCode?: string; referralCode?: string }>();
  const [prod] = await db.select().from(products).where(eq(products.id, body.productId)).limit(1);
  if (!prod || !prod.isActive) return c.json({ error: 'Produk tidak ditemukan.' }, 404);

  const calc = await computeDiscount(db, prod.price, currentUser.id, body.couponCode, body.referralCode);
  if (calc.error !== null) return c.json({ error: calc.error }, 400);

  const discountAmount = calc.discountAmount ?? 0;
  return c.json({
    basePrice: prod.price,
    discountAmount,
    subtotal: prod.price - discountAmount,
    appliedCoupon: calc.appliedCoupon ?? null,
    appliedReferral: calc.appliedReferral ?? null,
    discountLabel: calc.discountLabel ?? '',
  });
});

// Create Dynamic QRIS order with collision-free 3-digit unique code
commerceRoute.post('/orders', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Silakan login untuk membuat pesanan.' }, 401);

  const body = await c.req.json<{
    productId: string;
    targetPackageId?: string;
    couponCode?: string;
    referralCode?: string;
  }>();

  const [prod] = await db.select().from(products).where(eq(products.id, body.productId)).limit(1);
  if (!prod || !prod.isActive) return c.json({ error: 'Produk tidak ditemukan.' }, 404);

  const effectiveRef = body.referralCode || currentUser.referredByCode || undefined;
  const calc = await computeDiscount(db, prod.price, currentUser.id, body.couponCode, effectiveRef);
  if (calc.error !== null) return c.json({ error: calc.error }, 400);

  const discountAmount = calc.discountAmount ?? 0;
  const now = Date.now();
  const activeSince = now - ORDER_EXPIRY_MS;

  // Ensure no two active pending orders share the exact same finalAmount
  const activeOrders = await db
    .select({ finalAmount: orders.finalAmount })
    .from(orders)
    .where(
      and(
        inArray(orders.status, ['pending_payment', 'pending_verification']),
        gte(orders.createdAt, activeSince)
      )
    );
  const usedAmounts = new Set(activeOrders.map((o) => o.finalAmount));

  let uniqueCode = generateUniqueCode();
  let finalAmount = prod.price - discountAmount + uniqueCode;
  for (let attempt = 0; attempt < 30 && usedAmounts.has(finalAmount); attempt++) {
    uniqueCode = generateUniqueCode();
    finalAmount = prod.price - discountAmount + uniqueCode;
  }

  const orderId = generateId('ord');
  const orderCode = generateOrderCode();

  await db.insert(orders).values({
    id: orderId,
    orderCode,
    userId: currentUser.id,
    productId: prod.id,
    targetPackageId: body.targetPackageId || null,
    basePrice: prod.price,
    discountAmount,
    uniqueCode,
    finalAmount,
    couponCode: calc.appliedCoupon ?? null,
    referralCode: calc.appliedReferral ?? null,
    affiliateId: calc.affiliateId ?? null,
    proofKey: null,
    status: 'pending_payment',
    rejectReason: null,
    approvedBy: null,
    approvedAt: null,
    createdAt: now,
    updatedAt: now,
  });

  return c.json({ ok: true, orderId, orderCode });
});

// List current user's orders
commerceRoute.get('/orders', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Unauthorized' }, 401);

  const rows = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, currentUser.id))
    .orderBy(desc(orders.createdAt));

  const prods = await db.select().from(products);
  const prodMap = new Map(prods.map((p) => [p.id, p]));

  return c.json({
    orders: rows.map((o) => ({
      ...o,
      productName: prodMap.get(o.productId)?.name || 'Produk BelajarYuk',
      productType: prodMap.get(o.productId)?.type || 'tryout_pack',
    })),
  });
});

// Get single order detail + Dynamic QRIS string (auto-amount)
commerceRoute.get('/orders/:orderId', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Unauthorized' }, 401);

  const orderId = c.req.param('orderId');
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return c.json({ error: 'Pesanan tidak ditemukan.' }, 404);
  if (order.userId !== currentUser.id && !isAdminRole(currentUser.role)) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const [prod] = await db.select().from(products).where(eq(products.id, order.productId)).limit(1);
  const settingsRows = await db.select().from(appSettings);
  const settings = Object.fromEntries(settingsRows.map((s) => [s.key, s.value]));

  const staticQris = settings.qris_static_string || '';
  const dynamicQris = staticQris ? generateDynamicQris(staticQris, order.finalAmount) : null;

  return c.json({
    order: {
      ...order,
      productName: prod?.name || 'Produk BelajarYuk',
      productType: prod?.type || 'tryout_pack',
      productDescription: prod?.description || '',
    },
    qris: {
      merchantName: settings.qris_merchant_name || 'ESHA DIGITAL SOLUTION (GoPay Merchant)',
      dynamicPayload: dynamicQris,
    },
  });
});

// Fallback manual proof upload (stored as compressed data URL in D1, zero R2 needed)
commerceRoute.post('/orders/:orderId/proof', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Unauthorized' }, 401);

  const orderId = c.req.param('orderId');
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order || order.userId !== currentUser.id) {
    return c.json({ error: 'Pesanan tidak ditemukan.' }, 404);
  }
  if (order.status === 'paid') {
    return c.json({ error: 'Pesanan ini sudah lunas.' }, 400);
  }

  const body = await c.req.json<{ proofDataUrl?: string }>().catch(() => ({} as { proofDataUrl?: string }));
  const dataUrl = (body.proofDataUrl || '').trim();
  if (!dataUrl.startsWith('data:image/')) {
    return c.json({ error: 'Bukti transfer harus berupa gambar yang valid.' }, 400);
  }
  if (dataUrl.length > 900_000) {
    return c.json({ error: 'Ukuran gambar bukti terlalu besar setelah kompresi. Coba gambar lebih kecil.' }, 400);
  }

  await db
    .update(orders)
    .set({
      proofKey: dataUrl,
      status: 'pending_verification',
      rejectReason: null,
      updatedAt: Date.now(),
    })
    .where(eq(orders.id, order.id));

  return c.json({
    ok: true,
    status: 'pending_verification',
  });
});

// MacroDroid Auto-Verify Webhook for GoPay Merchant Notifications
commerceRoute.post('/webhook/qris-notify', async (c) => {
  const db = getDb(c.env.DB);
  const settingsRows = await db.select().from(appSettings);
  const settings = Object.fromEntries(settingsRows.map((s) => [s.key, s.value]));

  const expectedSecret = c.env.QRIS_WEBHOOK_SECRET || settings.qris_webhook_secret || '';
  const providedSecret =
    c.req.header('x-webhook-secret') ||
    c.req.header('authorization')?.replace(/^Bearer\s+/i, '') ||
    c.req.query('secret') ||
    '';

  if (!expectedSecret || providedSecret !== expectedSecret) {
    return c.json({ error: 'Invalid webhook secret' }, 401);
  }

  let rawText = '';
  const contentType = c.req.header('content-type') || '';
  if (contentType.includes('application/json')) {
    const body = await c.req.json<{ title?: string; text?: string; message?: string; amount?: number }>().catch(() => ({} as { title?: string; text?: string; message?: string; amount?: number }));
    if (typeof body.amount === 'number' && body.amount >= 100) {
      rawText = `Rp${body.amount}`;
    } else {
      rawText = [body.title, body.text, body.message].filter(Boolean).join(' ');
    }
  } else {
    rawText = await c.req.text();
  }

  const amount = extractAmountFromNotification(rawText);
  if (!amount) {
    return c.json({ ok: false, matched: false, reason: 'Nominal Rp tidak ditemukan pada teks notifikasi.' });
  }

  const activeSince = Date.now() - ORDER_EXPIRY_MS;
  const candidates = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.finalAmount, amount),
        inArray(orders.status, ['pending_payment', 'pending_verification']),
        gte(orders.createdAt, activeSince)
      )
    )
    .orderBy(desc(orders.createdAt))
    .limit(1);

  if (candidates.length === 0) {
    return c.json({ ok: true, matched: false, amount, reason: 'Tidak ada order pending dengan nominal tersebut.' });
  }

  const matched = candidates[0];
  const result = await approveOrderById(db, matched.id, 'auto_qris_webhook');
  return c.json({
    ok: result.ok,
    matched: true,
    orderCode: matched.orderCode,
    amount,
  });
});
