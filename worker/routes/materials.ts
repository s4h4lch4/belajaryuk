import { Hono } from 'hono';
import { asc, eq, and } from 'drizzle-orm';
import type { Env } from '../env';
import { getDb } from '../db';
import { materials, materialProgress } from '../db/schema';
import { getSessionUser } from '../auth';
import { generateId, getUserAccessSummary, touchUserStreak } from '../lib/helpers';

export const materialsRoute = new Hono<{ Bindings: Env }>();

materialsRoute.get('/', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);

  const rows = await db
    .select()
    .from(materials)
    .where(eq(materials.status, 'published'))
    .orderBy(asc(materials.category), asc(materials.orderIndex));

  const access = currentUser
    ? await getUserAccessSummary(db, currentUser.id, currentUser.role)
    : null;

  const progressRows = currentUser
    ? await db.select().from(materialProgress).where(eq(materialProgress.userId, currentUser.id))
    : [];
  const progMap = new Map(progressRows.map((p) => [p.materialId, p]));

  return c.json({
    hasMembership: Boolean(access?.hasMembership),
    materials: rows.map((m) => {
      const unlocked = m.isFree || Boolean(access?.hasMembership);
      const prog = progMap.get(m.id);
      return {
        id: m.id,
        slug: m.slug,
        category: m.category,
        subTopic: m.subTopic,
        orderIndex: m.orderIndex,
        title: m.title,
        summary: m.summary,
        estimatedMinutes: m.estimatedMinutes,
        isFree: m.isFree,
        unlocked,
        isCompleted: prog?.isCompleted ?? false,
        isBookmarked: prog?.isBookmarked ?? false,
      };
    }),
  });
});

materialsRoute.get('/:slug', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  const slug = c.req.param('slug');

  const [m] = await db
    .select()
    .from(materials)
    .where(and(eq(materials.slug, slug), eq(materials.status, 'published')))
    .limit(1);

  if (!m) return c.json({ error: 'Materi tidak ditemukan.' }, 404);

  const access = currentUser
    ? await getUserAccessSummary(db, currentUser.id, currentUser.role)
    : null;
  const unlocked = m.isFree || Boolean(access?.hasMembership);

  let isCompleted = false;
  let isBookmarked = false;
  if (currentUser) {
    const [prog] = await db
      .select()
      .from(materialProgress)
      .where(and(eq(materialProgress.userId, currentUser.id), eq(materialProgress.materialId, m.id)))
      .limit(1);
    isCompleted = prog?.isCompleted ?? false;
    isBookmarked = prog?.isBookmarked ?? false;
  }

  return c.json({
    material: {
      id: m.id,
      slug: m.slug,
      category: m.category,
      subTopic: m.subTopic,
      orderIndex: m.orderIndex,
      title: m.title,
      summary: m.summary,
      estimatedMinutes: m.estimatedMinutes,
      isFree: m.isFree,
      unlocked,
      keyPoints: unlocked ? (JSON.parse(m.keyPointsJson || '[]') as string[]) : [],
      contentMd: unlocked ? m.contentMd : '',
      imageSvg: unlocked ? m.imageSvg : null,
      imageUrl: unlocked ? m.imageUrl : null,
      isCompleted,
      isBookmarked,
    },
  });
});

materialsRoute.post('/:materialId/progress', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Silakan login terlebih dahulu.' }, 401);

  const materialId = c.req.param('materialId');
  const [mat] = await db
    .select({ id: materials.id })
    .from(materials)
    .where(eq(materials.id, materialId))
    .limit(1);
  if (!mat) return c.json({ error: 'Materi tidak ditemukan.' }, 404);

  const body = await c.req.json<{ isCompleted?: boolean; isBookmarked?: boolean }>();

  const [existing] = await db
    .select()
    .from(materialProgress)
    .where(and(eq(materialProgress.userId, currentUser.id), eq(materialProgress.materialId, materialId)))
    .limit(1);

  const nextCompleted = typeof body.isCompleted === 'boolean' ? body.isCompleted : (existing?.isCompleted ?? false);
  const nextBookmarked = typeof body.isBookmarked === 'boolean' ? body.isBookmarked : (existing?.isBookmarked ?? false);
  const now = Date.now();

  if (existing) {
    await db
      .update(materialProgress)
      .set({ isCompleted: nextCompleted, isBookmarked: nextBookmarked, updatedAt: now })
      .where(eq(materialProgress.id, existing.id));
  } else {
    await db.insert(materialProgress).values({
      id: generateId('mp'),
      userId: currentUser.id,
      materialId,
      isCompleted: nextCompleted,
      isBookmarked: nextBookmarked,
      updatedAt: now,
    });
  }

  if (nextCompleted) {
    await touchUserStreak(db, currentUser.id);
  }

  return c.json({ ok: true, isCompleted: nextCompleted, isBookmarked: nextBookmarked });
});
