import { Hono } from 'hono';
import { asc, eq, and } from 'drizzle-orm';
import type { Env } from '../env';
import { getDb } from '../db';
import {
  tryoutAttempts,
  tryoutAnswers,
  tryoutPackages,
  questions,
  materials,
  materialProgress,
  flashcardDecks,
  flashcardReviews,
} from '../db/schema';
import { getSessionUser } from '../auth';
import { PASSING_GRADE, getUserAccessSummary } from '../lib/helpers';

export const progressRoute = new Hono<{ Bindings: Env }>();

progressRoute.get('/overview', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Unauthorized' }, 401);

  const access = await getUserAccessSummary(db, currentUser.id, currentUser.role);

  const completedAttempts = await db
    .select()
    .from(tryoutAttempts)
    .where(and(eq(tryoutAttempts.userId, currentUser.id), eq(tryoutAttempts.status, 'completed')))
    .orderBy(asc(tryoutAttempts.finishedAt));

  const pkgs = await db.select().from(tryoutPackages);
  const pkgMap = new Map(pkgs.map((p) => [p.id, p]));

  const scoreTrend = completedAttempts.map((a) => ({
    attemptId: a.id,
    packageTitle: pkgMap.get(a.packageId)?.title || 'Tryout SKD',
    finishedAt: a.finishedAt || a.startedAt,
    twk: a.twkScore,
    tiu: a.tiuScore,
    tkp: a.tkpScore,
    total: a.totalScore,
    passedAll: a.passedAll,
  }));

  // Sub-topic accuracy across recent completed attempts
  const subStats = new Map<string, { category: string; subTopic: string; earned: number; max: number; mistakes: number }>();

  for (const att of completedAttempts.slice(-10)) {
    const ans = await db.select().from(tryoutAnswers).where(eq(tryoutAnswers.attemptId, att.id));
    const qs = await db.select().from(questions).where(eq(questions.packageId, att.packageId));
    const qMap = new Map(qs.map((q) => [q.id, q]));

    for (const a of ans) {
      const q = qMap.get(a.questionId);
      if (!q) continue;
      const cur = subStats.get(q.subTopic) || {
        category: q.category,
        subTopic: q.subTopic,
        earned: 0,
        max: 0,
        mistakes: 0,
      };
      cur.earned += a.score;
      cur.max += 5;
      if (a.isMistake) cur.mistakes += 1;
      subStats.set(q.subTopic, cur);
    }
  }

  const subTopicAnalysis = Array.from(subStats.values())
    .map((s) => ({
      ...s,
      accuracyPct: s.max > 0 ? Math.round((s.earned / s.max) * 100) : 0,
    }))
    .sort((a, b) => a.accuracyPct - b.accuracyPct);

  // Smart Recommendation: 3 weakest sub-topics linked to matching Materials and Flashcard Decks
  const allMaterials = await db
    .select({ slug: materials.slug, title: materials.title, subTopic: materials.subTopic })
    .from(materials)
    .where(eq(materials.status, 'published'));

  const allDecks = await db
    .select({ slug: flashcardDecks.slug, title: flashcardDecks.title, subTopic: flashcardDecks.subTopic })
    .from(flashcardDecks)
    .where(eq(flashcardDecks.status, 'published'));

  const recommendations = subTopicAnalysis.slice(0, 3).map((weak) => {
    const matchedMaterial = allMaterials.find((m) => m.subTopic === weak.subTopic) || null;
    const matchedDeck = allDecks.find((d) => d.subTopic === weak.subTopic) || null;
    return {
      ...weak,
      material: matchedMaterial,
      flashcardDeck: matchedDeck,
    };
  });

  const completedMatCount = (
    await db
      .select()
      .from(materialProgress)
      .where(and(eq(materialProgress.userId, currentUser.id), eq(materialProgress.isCompleted, true)))
  ).length;

  const reviewedCardsCount = (
    await db.select().from(flashcardReviews).where(eq(flashcardReviews.userId, currentUser.id))
  ).length;

  const totalMistakes = subTopicAnalysis.reduce((acc, s) => acc + s.mistakes, 0);

  return c.json({
    streakCount: currentUser.streakCount,
    lastActiveDate: currentUser.lastActiveDate,
    access: {
      hasMembership: access.hasMembership,
      hasAllTryouts: access.hasAllTryouts,
      remainingTryoutQuota: access.remainingTryoutQuota,
      membershipExpiresAt: access.membershipExpiresAt,
    },
    passingGrade: PASSING_GRADE,
    stats: {
      completedTryouts: completedAttempts.length,
      passedTryouts: completedAttempts.filter((a) => a.passedAll).length,
      completedMaterials: completedMatCount,
      totalMaterials: allMaterials.length,
      reviewedFlashcards: reviewedCardsCount,
      totalMistakes,
    },
    scoreTrend,
    subTopicAnalysis,
    recommendations,
  });
});
