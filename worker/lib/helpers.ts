import { eq } from 'drizzle-orm';
import type { AppDb } from '../db';
import { user, userEntitlements } from '../db/schema';

export const PASSING_GRADE = {
  TWK: 65,
  TIU: 80,
  TKP: 166,
} as const;

export const EXAM_DURATION_SECONDS = 100 * 60;

export function generateId(prefix = ''): string {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  return prefix ? `${prefix}_${rand}` : rand;
}

export function generateOrderCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 5).toUpperCase();
  return `BY-${yy}${mm}${dd}-${suffix}`;
}

export function generateUniqueCode(): number {
  const bytes = new Uint16Array(1);
  crypto.getRandomValues(bytes);
  return 101 + (bytes[0] % 899);
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function getTodayWib(): string {
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

export function getYesterdayWib(): string {
  const yest = new Date(Date.now() + 7 * 60 * 60 * 1000 - 24 * 60 * 60 * 1000);
  return yest.toISOString().slice(0, 10);
}

export async function touchUserStreak(db: AppDb, userId: string): Promise<number> {
  const [u] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!u) return 0;

  const today = getTodayWib();
  if (u.lastActiveDate === today) {
    return u.streakCount;
  }

  const yesterday = getYesterdayWib();
  const nextStreak = u.lastActiveDate === yesterday ? u.streakCount + 1 : 1;

  await db
    .update(user)
    .set({
      streakCount: nextStreak,
      lastActiveDate: today,
      updatedAt: new Date(),
    })
    .where(eq(user.id, userId));

  return nextStreak;
}

export function isAdminRole(role?: string | null): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function isSuperAdminRole(role?: string | null): boolean {
  return role === 'super_admin';
}

export async function getUserAccessSummary(db: AppDb, userId: string, role?: string) {
  if (isAdminRole(role)) {
    return {
      hasMembership: true,
      hasAllTryouts: true,
      unlockedPackageIds: new Set<string>(),
      remainingTryoutQuota: 999,
      membershipExpiresAt: null as number | null,
    };
  }

  const rows = await db
    .select()
    .from(userEntitlements)
    .where(eq(userEntitlements.userId, userId));

  const now = Date.now();
  let hasMembership = false;
  let hasAllTryouts = false;
  let remainingTryoutQuota = 0;
  let membershipExpiresAt: number | null = null;
  const unlockedPackageIds = new Set<string>();

  for (const row of rows) {
    const expired = row.expiresAt !== null && row.expiresAt < now;
    if (expired) continue;

    if (row.entitlementType === 'membership') {
      hasMembership = true;
      if (row.expiresAt && (!membershipExpiresAt || row.expiresAt > membershipExpiresAt)) {
        membershipExpiresAt = row.expiresAt;
      }
    } else if (row.entitlementType === 'all_tryouts') {
      hasAllTryouts = true;
    } else if (row.entitlementType === 'single_package' && row.packageId) {
      unlockedPackageIds.add(row.packageId);
    } else if (row.entitlementType === 'tryout_quota' && row.remainingQuota > 0) {
      remainingTryoutQuota += row.remainingQuota;
    }
  }

  return {
    hasMembership,
    hasAllTryouts,
    unlockedPackageIds,
    remainingTryoutQuota,
    membershipExpiresAt,
  };
}
