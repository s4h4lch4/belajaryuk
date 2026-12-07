import { Hono } from 'hono';
import { asc, eq, and } from 'drizzle-orm';
import type { Env } from '../env';
import { getDb } from '../db';
import { programs, programWaitlists } from '../db/schema';
import { getSessionUser } from '../auth';
import { generateId } from '../lib/helpers';

export const programsRoute = new Hono<{ Bindings: Env }>();

programsRoute.get('/', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);

  const allPrograms = await db.select().from(programs).orderBy(asc(programs.orderIndex));

  let joinedProgramIds = new Set<string>();
  if (currentUser) {
    const joined = await db
      .select({ programId: programWaitlists.programId })
      .from(programWaitlists)
      .where(eq(programWaitlists.email, currentUser.email.toLowerCase()));
    joinedProgramIds = new Set(joined.map((r) => r.programId));
  }

  return c.json({
    programs: allPrograms.map((p) => ({
      ...p,
      joinedWaitlist: joinedProgramIds.has(p.id),
    })),
  });
});

programsRoute.post('/:programId/waitlist', async (c) => {
  const db = getDb(c.env.DB);
  const programId = c.req.param('programId');
  const currentUser = await getSessionUser(c.env, c.req.raw);
  const body = await c.req.json<{ email?: string }>().catch(() => ({} as { email?: string }));

  const email = (currentUser?.email || body.email || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return c.json({ error: 'Email tidak valid.' }, 400);
  }

  const [program] = await db.select().from(programs).where(eq(programs.id, programId)).limit(1);
  if (!program) {
    return c.json({ error: 'Program tidak ditemukan.' }, 404);
  }

  const existing = await db
    .select()
    .from(programWaitlists)
    .where(and(eq(programWaitlists.programId, programId), eq(programWaitlists.email, email)))
    .limit(1);

  if (existing.length > 0) {
    return c.json({ ok: true, alreadyJoined: true, message: 'Kamu sudah terdaftar di daftar tunggu program ini.' });
  }

  await db.insert(programWaitlists).values({
    id: generateId('wl'),
    programId,
    userId: currentUser?.id ?? null,
    email,
    createdAt: Date.now(),
  });

  return c.json({ ok: true, alreadyJoined: false, message: 'Berhasil masuk daftar tunggu. Kami akan mengabari saat program dibuka.' });
});
