import { Hono } from 'hono';
import { asc, desc, eq, and } from 'drizzle-orm';
import type { Env } from '../env';
import { getDb } from '../db';
import {
  tryoutPackages,
  questions,
  tryoutAttempts,
  tryoutAnswers,
  userEntitlements,
  products,
} from '../db/schema';
import { getSessionUser } from '../auth';
import {
  EXAM_DURATION_SECONDS,
  PASSING_GRADE,
  generateId,
  getUserAccessSummary,
  touchUserStreak,
} from '../lib/helpers';

export const tryoutRoute = new Hono<{ Bindings: Env }>();

interface ParsedOption {
  key: 'A' | 'B' | 'C' | 'D' | 'E';
  text: string;
  image_svg: string | null;
  image_url: string | null;
  score: number;
}

function computeAuthoritativeRemaining(startedAt: number, durationMinutes: number): number {
  const durationSec = Math.min(EXAM_DURATION_SECONDS, (durationMinutes || 100) * 60);
  const elapsedSec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  return Math.max(0, durationSec - elapsedSec);
}

// List all published tryout packages + user access & attempt status
tryoutRoute.get('/packages', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);

  const [pkgs, singlePackProducts] = await Promise.all([
    db
      .select()
      .from(tryoutPackages)
      .where(eq(tryoutPackages.status, 'published'))
      .orderBy(asc(tryoutPackages.packageNumber)),
    db
      .select({ price: products.price })
      .from(products)
      .where(and(eq(products.type, 'tryout_pack'), eq(products.isActive, true)))
      .orderBy(asc(products.orderIndex))
      .limit(1),
  ]);
  const authoritativeSinglePrice = singlePackProducts[0]?.price;

  const access = currentUser
    ? await getUserAccessSummary(db, currentUser.id, currentUser.role)
    : null;

  const userAttempts = currentUser
    ? await db
        .select()
        .from(tryoutAttempts)
        .where(eq(tryoutAttempts.userId, currentUser.id))
        .orderBy(desc(tryoutAttempts.startedAt))
    : [];

  const attemptByPkg = new Map<string, typeof userAttempts>();
  for (const att of userAttempts) {
    const list = attemptByPkg.get(att.packageId) || [];
    list.push(att);
    attemptByPkg.set(att.packageId, list);
  }

  return c.json({
    remainingQuota: access?.remainingTryoutQuota ?? 0,
    packages: pkgs.map((pkg) => {
      const unlocked =
        pkg.isFree ||
        Boolean(access?.hasAllTryouts) ||
        Boolean(access?.unlockedPackageIds.has(pkg.id));
      const attempts = attemptByPkg.get(pkg.id) || [];
      const inProgress = attempts.find((a) => a.status === 'in_progress') || null;
      const latestCompleted = attempts.find((a) => a.status === 'completed') || null;
      const bestScore = attempts
        .filter((a) => a.status === 'completed')
        .reduce((max, a) => Math.max(max, a.totalScore), 0);

      return {
        ...pkg,
        price: pkg.isFree ? 0 : (authoritativeSinglePrice ?? pkg.price),
        unlocked,
        canUnlockWithQuota: !unlocked && (access?.remainingTryoutQuota ?? 0) > 0,
        inProgressAttemptId: inProgress?.id ?? null,
        latestCompletedAttemptId: latestCompleted?.id ?? null,
        bestScore: latestCompleted ? bestScore : null,
        passedAll: latestCompleted?.passedAll ?? false,
        attemptCount: attempts.filter((a) => a.status === 'completed').length,
      };
    }),
  });
});

// Unlock a package using remaining bundle quota
tryoutRoute.post('/packages/:packageId/unlock', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Silakan login terlebih dahulu.' }, 401);

  const packageId = c.req.param('packageId');
  const [pkg] = await db.select().from(tryoutPackages).where(eq(tryoutPackages.id, packageId)).limit(1);
  if (!pkg) return c.json({ error: 'Paket tidak ditemukan.' }, 404);

  const access = await getUserAccessSummary(db, currentUser.id, currentUser.role);
  if (pkg.isFree || access.hasAllTryouts || access.unlockedPackageIds.has(pkg.id)) {
    return c.json({ ok: true, alreadyUnlocked: true });
  }

  const quotaRows = await db
    .select()
    .from(userEntitlements)
    .where(and(eq(userEntitlements.userId, currentUser.id), eq(userEntitlements.entitlementType, 'tryout_quota')));

  const usable = quotaRows.find((r) => r.remainingQuota > 0 && (!r.expiresAt || r.expiresAt > Date.now()));
  if (!usable) {
    return c.json({ error: 'Kuota paket tryout tidak mencukupi. Silakan beli paket terlebih dahulu.' }, 403);
  }

  await db
    .update(userEntitlements)
    .set({ remainingQuota: usable.remainingQuota - 1 })
    .where(eq(userEntitlements.id, usable.id));

  await db.insert(userEntitlements).values({
    id: generateId('ent'),
    userId: currentUser.id,
    orderId: usable.orderId,
    entitlementType: 'single_package',
    packageId: pkg.id,
    remainingQuota: 0,
    expiresAt: null,
    createdAt: Date.now(),
  });

  return c.json({ ok: true, unlocked: true });
});

// Start or resume an attempt
tryoutRoute.post('/packages/:packageId/start', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Silakan login untuk memulai tryout.' }, 401);

  const packageId = c.req.param('packageId');
  const [pkg] = await db.select().from(tryoutPackages).where(eq(tryoutPackages.id, packageId)).limit(1);
  if (!pkg) return c.json({ error: 'Paket tryout tidak ditemukan.' }, 404);

  const access = await getUserAccessSummary(db, currentUser.id, currentUser.role);
  const unlocked = pkg.isFree || access.hasAllTryouts || access.unlockedPackageIds.has(pkg.id);
  if (!unlocked) {
    return c.json({ error: 'Paket ini masih terkunci. Silakan beli atau buka menggunakan kuota paket.' }, 403);
  }

  const existing = await db
    .select()
    .from(tryoutAttempts)
    .where(
      and(
        eq(tryoutAttempts.userId, currentUser.id),
        eq(tryoutAttempts.packageId, packageId),
        eq(tryoutAttempts.status, 'in_progress')
      )
    )
    .limit(1);

  if (existing.length > 0) {
    return c.json({ attemptId: existing[0].id, resumed: true });
  }

  const attemptId = generateId('att');
  await db.insert(tryoutAttempts).values({
    id: attemptId,
    userId: currentUser.id,
    packageId,
    status: 'in_progress',
    startedAt: Date.now(),
    remainingSeconds: (pkg.durationMinutes || 100) * 60,
  });

  await touchUserStreak(db, currentUser.id);
  return c.json({ attemptId, resumed: false });
});

// Get exam payload (questions WITHOUT scores/explanations + saved answers)
tryoutRoute.get('/attempts/:attemptId', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Unauthorized' }, 401);

  const attemptId = c.req.param('attemptId');
  const [attempt] = await db
    .select()
    .from(tryoutAttempts)
    .where(and(eq(tryoutAttempts.id, attemptId), eq(tryoutAttempts.userId, currentUser.id)))
    .limit(1);

  if (!attempt) return c.json({ error: 'Sesi tryout tidak ditemukan.' }, 404);

  const [pkg] = await db
    .select()
    .from(tryoutPackages)
    .where(eq(tryoutPackages.id, attempt.packageId))
    .limit(1);

  const qs = await db
    .select({
      id: questions.id,
      number: questions.number,
      category: questions.category,
      subTopic: questions.subTopic,
      difficulty: questions.difficulty,
      question: questions.question,
      imageSvg: questions.imageSvg,
      imageUrl: questions.imageUrl,
      optionsJson: questions.optionsJson,
    })
    .from(questions)
    .where(eq(questions.packageId, attempt.packageId))
    .orderBy(asc(questions.number));

  const saved = await db
    .select()
    .from(tryoutAnswers)
    .where(eq(tryoutAnswers.attemptId, attemptId));

  const answersMap: Record<number, { selectedKey: string | null; isFlagged: boolean }> = {};
  for (const ans of saved) {
    answersMap[ans.questionNumber] = {
      selectedKey: ans.selectedKey,
      isFlagged: ans.isFlagged,
    };
  }

  const serverRemaining =
    attempt.status === 'completed'
      ? 0
      : computeAuthoritativeRemaining(attempt.startedAt, pkg?.durationMinutes || 100);

  return c.json({
    attempt: {
      ...attempt,
      remainingSeconds: serverRemaining,
    },
    package: pkg,
    questions: qs.map((q) => {
      const opts = JSON.parse(q.optionsJson) as ParsedOption[];
      return {
        id: q.id,
        number: q.number,
        category: q.category,
        subTopic: q.subTopic,
        difficulty: q.difficulty,
        question: q.question,
        imageSvg: q.imageSvg,
        imageUrl: q.imageUrl,
        options: opts.map((o) => ({
          key: o.key,
          text: o.text,
          imageSvg: o.image_svg,
          imageUrl: o.image_url,
        })),
      };
    }),
    answers: answersMap,
  });
});

// Auto-save answers & remaining seconds
tryoutRoute.post('/attempts/:attemptId/save', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Unauthorized' }, 401);

  const attemptId = c.req.param('attemptId');
  const [attempt] = await db
    .select()
    .from(tryoutAttempts)
    .where(and(eq(tryoutAttempts.id, attemptId), eq(tryoutAttempts.userId, currentUser.id)))
    .limit(1);

  if (!attempt) return c.json({ error: 'Sesi tidak ditemukan.' }, 404);
  if (attempt.status === 'completed') return c.json({ error: 'Tryout sudah selesai.' }, 400);

  const [pkg] = await db
    .select({ durationMinutes: tryoutPackages.durationMinutes })
    .from(tryoutPackages)
    .where(eq(tryoutPackages.id, attempt.packageId))
    .limit(1);

  const serverRemaining = computeAuthoritativeRemaining(attempt.startedAt, pkg?.durationMinutes || 100);
  if (serverRemaining <= 0) {
    return c.json({ error: 'Waktu ujian telah habis. Silakan kumpulkan jawaban.' }, 400);
  }

  const body = await c.req.json<{
    remainingSeconds?: number;
    answers?: Array<{ questionId: string; questionNumber: number; selectedKey: string | null; isFlagged: boolean }>;
  }>();

  const now = Date.now();
  await db
    .update(tryoutAttempts)
    .set({ remainingSeconds: serverRemaining })
    .where(eq(tryoutAttempts.id, attemptId));

  if (Array.isArray(body.answers) && body.answers.length > 0) {
    for (const item of body.answers) {
      await db
        .insert(tryoutAnswers)
        .values({
          id: generateId('ans'),
          attemptId,
          questionId: item.questionId,
          questionNumber: item.questionNumber,
          selectedKey: item.selectedKey,
          isFlagged: Boolean(item.isFlagged),
          score: 0,
          isMistake: false,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [tryoutAnswers.attemptId, tryoutAnswers.questionId],
          set: {
            selectedKey: item.selectedKey,
            isFlagged: Boolean(item.isFlagged),
            updatedAt: now,
          },
        });
    }
  }

  return c.json({ ok: true, savedAt: now, remainingSeconds: serverRemaining });
});

// Submit & score attempt according to BKN Passing Grade rules
tryoutRoute.post('/attempts/:attemptId/submit', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Unauthorized' }, 401);

  const attemptId = c.req.param('attemptId');
  const [attempt] = await db
    .select()
    .from(tryoutAttempts)
    .where(and(eq(tryoutAttempts.id, attemptId), eq(tryoutAttempts.userId, currentUser.id)))
    .limit(1);

  if (!attempt) return c.json({ error: 'Sesi tidak ditemukan.' }, 404);
  if (attempt.status === 'completed') {
    return c.json({ ok: true, attemptId, alreadyCompleted: true });
  }

  type SubmitBody = {
    remainingSeconds?: number;
    answers?: Array<{ questionId: string; questionNumber: number; selectedKey: string | null; isFlagged: boolean }>;
  };
  const body: SubmitBody = await c.req.json<SubmitBody>().catch(() => ({}));

  const now = Date.now();
  const qs = await db
    .select()
    .from(questions)
    .where(eq(questions.packageId, attempt.packageId))
    .orderBy(asc(questions.number));

  const savedRows = await db
    .select()
    .from(tryoutAnswers)
    .where(eq(tryoutAnswers.attemptId, attemptId));

  const answerMap = new Map<string, { selectedKey: string | null; isFlagged: boolean }>();
  for (const r of savedRows) {
    answerMap.set(r.questionId, { selectedKey: r.selectedKey, isFlagged: r.isFlagged });
  }
  if (Array.isArray(body.answers)) {
    for (const item of body.answers) {
      answerMap.set(item.questionId, { selectedKey: item.selectedKey, isFlagged: Boolean(item.isFlagged) });
    }
  }

  let twkScore = 0;
  let tiuScore = 0;
  let tkpScore = 0;

  for (const q of qs) {
    const opts = JSON.parse(q.optionsJson) as ParsedOption[];
    const userAns = answerMap.get(q.id);
    const selectedKey = userAns?.selectedKey || null;
    const picked = selectedKey ? opts.find((o) => o.key === selectedKey) : null;
    const earned = picked ? picked.score : 0;

    if (q.category === 'TWK') twkScore += earned;
    else if (q.category === 'TIU') tiuScore += earned;
    else if (q.category === 'TKP') tkpScore += earned;

    const isMistake =
      q.category === 'TKP' ? earned <= 3 : earned < 5;

    await db
      .insert(tryoutAnswers)
      .values({
        id: generateId('ans'),
        attemptId,
        questionId: q.id,
        questionNumber: q.number,
        selectedKey,
        isFlagged: Boolean(userAns?.isFlagged),
        score: earned,
        isMistake,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [tryoutAnswers.attemptId, tryoutAnswers.questionId],
        set: {
          selectedKey,
          isFlagged: Boolean(userAns?.isFlagged),
          score: earned,
          isMistake,
          updatedAt: now,
        },
      });
  }

  const totalScore = twkScore + tiuScore + tkpScore;
  const passedTwk = twkScore >= PASSING_GRADE.TWK;
  const passedTiu = tiuScore >= PASSING_GRADE.TIU;
  const passedTkp = tkpScore >= PASSING_GRADE.TKP;
  const passedAll = passedTwk && passedTiu && passedTkp;

  await db
    .update(tryoutAttempts)
    .set({
      status: 'completed',
      finishedAt: now,
      remainingSeconds: typeof body.remainingSeconds === 'number' ? Math.max(0, Math.floor(body.remainingSeconds)) : attempt.remainingSeconds,
      twkScore,
      tiuScore,
      tkpScore,
      totalScore,
      passedTwk,
      passedTiu,
      passedTkp,
      passedAll,
    })
    .where(eq(tryoutAttempts.id, attemptId));

  await touchUserStreak(db, currentUser.id);

  return c.json({
    ok: true,
    attemptId,
    scores: { twkScore, tiuScore, tkpScore, totalScore, passedTwk, passedTiu, passedTkp, passedAll },
  });
});

// Get full result, ranking, percentile, sub-topic breakdown, and pembahasan
tryoutRoute.get('/attempts/:attemptId/result', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Unauthorized' }, 401);

  const attemptId = c.req.param('attemptId');
  const [attempt] = await db
    .select()
    .from(tryoutAttempts)
    .where(and(eq(tryoutAttempts.id, attemptId), eq(tryoutAttempts.userId, currentUser.id)))
    .limit(1);

  if (!attempt) return c.json({ error: 'Hasil tryout tidak ditemukan.' }, 404);
  if (attempt.status !== 'completed') return c.json({ error: 'Tryout belum diselesaikan.' }, 400);

  const [pkg] = await db
    .select()
    .from(tryoutPackages)
    .where(eq(tryoutPackages.id, attempt.packageId))
    .limit(1);

  // Ranking & percentile among all completed attempts for the same package
  const allCompleted = await db
    .select({ id: tryoutAttempts.id, totalScore: tryoutAttempts.totalScore })
    .from(tryoutAttempts)
    .where(and(eq(tryoutAttempts.packageId, attempt.packageId), eq(tryoutAttempts.status, 'completed')))
    .orderBy(desc(tryoutAttempts.totalScore));

  const totalParticipants = allCompleted.length;
  const higherCount = allCompleted.filter((r) => r.totalScore > attempt.totalScore).length;
  const rank = higherCount + 1;
  const percentile =
    totalParticipants <= 1
      ? 100
      : Math.round(((totalParticipants - rank) / (totalParticipants - 1)) * 100);

  const qs = await db
    .select()
    .from(questions)
    .where(eq(questions.packageId, attempt.packageId))
    .orderBy(asc(questions.number));

  const ansRows = await db
    .select()
    .from(tryoutAnswers)
    .where(eq(tryoutAnswers.attemptId, attemptId));

  const ansMap = new Map(ansRows.map((a) => [a.questionId, a]));

  const subTopicStats = new Map<string, { category: string; subTopic: string; earned: number; max: number; count: number }>();

  const reviewItems = qs.map((q) => {
    const opts = JSON.parse(q.optionsJson) as ParsedOption[];
    const a = ansMap.get(q.id);
    const earned = a?.score ?? 0;

    const stat = subTopicStats.get(q.subTopic) || {
      category: q.category,
      subTopic: q.subTopic,
      earned: 0,
      max: 0,
      count: 0,
    };
    stat.earned += earned;
    stat.max += 5;
    stat.count += 1;
    subTopicStats.set(q.subTopic, stat);

    return {
      id: q.id,
      number: q.number,
      category: q.category,
      subTopic: q.subTopic,
      difficulty: q.difficulty,
      question: q.question,
      imageSvg: q.imageSvg,
      imageUrl: q.imageUrl,
      options: opts.map((o) => ({
        key: o.key,
        text: o.text,
        imageSvg: o.image_svg,
        imageUrl: o.image_url,
        score: o.score,
      })),
      explanation: q.explanation,
      selectedKey: a?.selectedKey ?? null,
      earnedScore: earned,
      isMistake: a?.isMistake ?? true,
    };
  });

  const subTopicBreakdown = Array.from(subTopicStats.values())
    .map((s) => ({
      ...s,
      accuracyPct: s.max > 0 ? Math.round((s.earned / s.max) * 100) : 0,
    }))
    .sort((a, b) => a.accuracyPct - b.accuracyPct);

  return c.json({
    attempt,
    package: pkg,
    passingGrade: PASSING_GRADE,
    ranking: {
      rank,
      totalParticipants,
      percentile,
    },
    subTopicBreakdown,
    weakestSubTopics: subTopicBreakdown.slice(0, 3),
    questions: reviewItems,
  });
});

// Mistake Bank: all questions user answered wrong (TWK/TIU < 5) or TKP <= 3
tryoutRoute.get('/mistakes', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Unauthorized' }, 401);

  const access = await getUserAccessSummary(db, currentUser.id, currentUser.role);
  const categoryFilter = c.req.query('category');

  const userCompletedAttempts = await db
    .select({ id: tryoutAttempts.id, packageId: tryoutAttempts.packageId, finishedAt: tryoutAttempts.finishedAt })
    .from(tryoutAttempts)
    .where(and(eq(tryoutAttempts.userId, currentUser.id), eq(tryoutAttempts.status, 'completed')))
    .orderBy(desc(tryoutAttempts.finishedAt));

  if (userCompletedAttempts.length === 0) {
    return c.json({ hasFullAccess: access.hasMembership, totalMistakes: 0, items: [] });
  }

  const seenQuestionIds = new Set<string>();
  const mistakeItems: Array<{
    questionId: string;
    packageTitle: string;
    number: number;
    category: string;
    subTopic: string;
    difficulty: string;
    question: string;
    imageSvg: string | null;
    imageUrl: string | null;
    options: Array<{ key: string; text: string; imageSvg: string | null; imageUrl: string | null; score: number }>;
    explanation: string;
    lastSelectedKey: string | null;
    lastScore: number;
  }> = [];

  const allPkgs = await db.select().from(tryoutPackages);
  const pkgTitleMap = new Map(allPkgs.map((p) => [p.id, p.title]));

  for (const att of userCompletedAttempts.slice(0, 15)) {
    const wrongAns = await db
      .select()
      .from(tryoutAnswers)
      .where(and(eq(tryoutAnswers.attemptId, att.id), eq(tryoutAnswers.isMistake, true)));

    if (wrongAns.length === 0) continue;

    const pkgQuestions = await db
      .select()
      .from(questions)
      .where(eq(questions.packageId, att.packageId));
    const qMap = new Map(pkgQuestions.map((q) => [q.id, q]));

    for (const wa of wrongAns) {
      if (seenQuestionIds.has(wa.questionId)) continue;
      const q = qMap.get(wa.questionId);
      if (!q) continue;
      if (categoryFilter && categoryFilter !== 'ALL' && q.category !== categoryFilter) continue;

      seenQuestionIds.add(wa.questionId);
      const opts = JSON.parse(q.optionsJson) as ParsedOption[];
      mistakeItems.push({
        questionId: q.id,
        packageTitle: pkgTitleMap.get(att.packageId) || 'Paket SKD',
        number: q.number,
        category: q.category,
        subTopic: q.subTopic,
        difficulty: q.difficulty,
        question: q.question,
        imageSvg: q.imageSvg,
        imageUrl: q.imageUrl,
        options: opts.map((o) => ({
          key: o.key,
          text: o.text,
          imageSvg: o.image_svg,
          imageUrl: o.image_url,
          score: o.score,
        })),
        explanation: q.explanation,
        lastSelectedKey: wa.selectedKey,
        lastScore: wa.score,
      });
    }
  }

  const limitedItems = access.hasMembership ? mistakeItems : mistakeItems.slice(0, 10);

  return c.json({
    hasFullAccess: access.hasMembership,
    totalMistakes: mistakeItems.length,
    items: limitedItems,
  });
});
