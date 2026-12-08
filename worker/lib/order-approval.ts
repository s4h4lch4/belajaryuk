import { eq } from 'drizzle-orm';
import type { AppDb } from '../db';
import {
  orders,
  products,
  coupons,
  affiliates,
  affiliateCommissions,
  user,
  userEntitlements,
} from '../db/schema';
import { generateId, maskEmail } from './helpers';

export async function approveOrderById(
  db: AppDb,
  orderId: string,
  approvedBy: string
): Promise<{ ok: boolean; alreadyPaid?: boolean; error?: string }> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return { ok: false, error: 'Order tidak ditemukan.' };
  if (order.status === 'paid') return { ok: true, alreadyPaid: true };

  const [prod] = await db.select().from(products).where(eq(products.id, order.productId)).limit(1);
  if (!prod) return { ok: false, error: 'Produk tidak ditemukan.' };

  const now = Date.now();
  await db
    .update(orders)
    .set({
      status: 'paid',
      approvedBy,
      approvedAt: now,
      updatedAt: now,
    })
    .where(eq(orders.id, order.id));

  // Grant entitlements based on product type
  if (prod.type === 'tryout_pack') {
    if (order.targetPackageId) {
      await db.insert(userEntitlements).values({
        id: generateId('ent'),
        userId: order.userId,
        orderId: order.id,
        entitlementType: 'single_package',
        packageId: order.targetPackageId,
        remainingQuota: 0,
        expiresAt: null,
        createdAt: now,
      });
    } else {
      await db.insert(userEntitlements).values({
        id: generateId('ent'),
        userId: order.userId,
        orderId: order.id,
        entitlementType: 'tryout_quota',
        packageId: null,
        remainingQuota: prod.packageQuota || 1,
        expiresAt: null,
        createdAt: now,
      });
    }
  } else if (prod.type === 'tryout_bundle') {
    if (prod.packageQuota >= 35) {
      await db.insert(userEntitlements).values({
        id: generateId('ent'),
        userId: order.userId,
        orderId: order.id,
        entitlementType: 'all_tryouts',
        packageId: null,
        remainingQuota: 0,
        expiresAt: null,
        createdAt: now,
      });
    } else {
      await db.insert(userEntitlements).values({
        id: generateId('ent'),
        userId: order.userId,
        orderId: order.id,
        entitlementType: 'tryout_quota',
        packageId: null,
        remainingQuota: prod.packageQuota,
        expiresAt: null,
        createdAt: now,
      });
    }
  } else if (prod.type === 'membership') {
    const expiresAt = now + (prod.durationDays || 30) * 24 * 60 * 60 * 1000;
    await db.insert(userEntitlements).values({
      id: generateId('ent'),
      userId: order.userId,
      orderId: order.id,
      entitlementType: 'membership',
      packageId: null,
      remainingQuota: 0,
      expiresAt,
      createdAt: now,
    });
  } else if (prod.type === 'all_in_one') {
    const expiresAt = now + (prod.durationDays || 180) * 24 * 60 * 60 * 1000;
    const isAllTryouts = prod.packageQuota === 0 || prod.packageQuota >= 35;
    await db.insert(userEntitlements).values([
      {
        id: generateId('ent'),
        userId: order.userId,
        orderId: order.id,
        entitlementType: isAllTryouts ? 'all_tryouts' : 'tryout_quota',
        packageId: null,
        remainingQuota: isAllTryouts ? 0 : prod.packageQuota,
        expiresAt: null,
        createdAt: now,
      },
      {
        id: generateId('ent'),
        userId: order.userId,
        orderId: order.id,
        entitlementType: 'membership',
        packageId: null,
        remainingQuota: 0,
        expiresAt,
        createdAt: now,
      },
    ]);
  }

  // Increment coupon used count if applied
  if (order.couponCode) {
    const [coup] = await db.select().from(coupons).where(eq(coupons.code, order.couponCode)).limit(1);
    if (coup) {
      await db
        .update(coupons)
        .set({ usedCount: coup.usedCount + 1 })
        .where(eq(coupons.id, coup.id));
    }
  }

  // Credit affiliate commission snapshot (anti self-referral double check)
  if (order.affiliateId) {
    const [aff] = await db.select().from(affiliates).where(eq(affiliates.id, order.affiliateId)).limit(1);
    const [buyer] = await db.select().from(user).where(eq(user.id, order.userId)).limit(1);
    if (aff && aff.status === 'active' && aff.userId !== order.userId) {
      const netOrderAmount = Math.max(0, order.basePrice - order.discountAmount);
      const commissionAmount = Math.round((netOrderAmount * aff.commissionRate) / 100);
      await db
        .insert(affiliateCommissions)
        .values({
          id: generateId('comm'),
          affiliateId: aff.id,
          orderId: order.id,
          buyerEmailMasked: maskEmail(buyer?.email || 'user@example.com'),
          orderAmount: netOrderAmount,
          commissionRateSnapshot: aff.commissionRate,
          commissionAmount,
          status: 'available',
          createdAt: now,
        })
        .onConflictDoNothing();
    }
  }

  return { ok: true };
}
