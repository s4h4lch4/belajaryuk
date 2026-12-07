import { Hono } from 'hono';
import { asc, eq, and } from 'drizzle-orm';
import type { Env } from '../env';
import { getDb } from '../db';
import { flashcardDecks, flashcards, flashcardReviews } from '../db/schema';
import { getSessionUser } from '../auth';
import { generateId, getUserAccessSummary, touchUserStreak } from '../lib/helpers';
import { calculateSm2, type ReviewRating } from '../lib/sm2';

export const flashcardsRoute = new Hono<{ Bindings: Env }>();

flashcardsRoute.get('/decks', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);

  const decks = await db
    .select()
    .from(flashcardDecks)
    .where(eq(flashcardDecks.status, 'published'))
    .orderBy(asc(flashcardDecks.category), asc(flashcardDecks.orderIndex));

  const allCards = await db.select({ id: flashcards.id, deckId: flashcards.deckId }).from(flashcards);
  const cardsByDeck = new Map<string, string[]>();
  for (const card of allCards) {
    const arr = cardsByDeck.get(card.deckId) || [];
    arr.push(card.id);
    cardsByDeck.set(card.deckId, arr);
  }

  const access = currentUser
    ? await getUserAccessSummary(db, currentUser.id, currentUser.role)
    : null;

  const reviews = currentUser
    ? await db.select().from(flashcardReviews).where(eq(flashcardReviews.userId, currentUser.id))
    : [];
  const revMap = new Map(reviews.map((r) => [r.flashcardId, r]));
  const now = Date.now();

  return c.json({
    hasMembership: Boolean(access?.hasMembership),
    decks: decks.map((d) => {
      const cardIds = cardsByDeck.get(d.id) || [];
      let dueCount = 0;
      let masteredCount = 0;

      for (const cid of cardIds) {
        const rev = revMap.get(cid);
        if (!rev || rev.nextReviewAt <= now) {
          dueCount++;
        }
        if (rev && rev.intervalDays >= 7) {
          masteredCount++;
        }
      }

      return {
        ...d,
        unlocked: d.isFree || Boolean(access?.hasMembership),
        totalCards: cardIds.length,
        dueCount,
        masteredCount,
      };
    }),
  });
});

flashcardsRoute.get('/decks/:slug/cards', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  const slug = c.req.param('slug');

  const [deck] = await db
    .select()
    .from(flashcardDecks)
    .where(and(eq(flashcardDecks.slug, slug), eq(flashcardDecks.status, 'published')))
    .limit(1);

  if (!deck) return c.json({ error: 'Deck flashcard tidak ditemukan.' }, 404);

  const access = currentUser
    ? await getUserAccessSummary(db, currentUser.id, currentUser.role)
    : null;
  const unlocked = deck.isFree || Boolean(access?.hasMembership);
  if (!unlocked) {
    return c.json({ error: 'Deck ini memerlukan Langganan Belajar.', locked: true, deck }, 403);
  }

  const cards = await db
    .select()
    .from(flashcards)
    .where(eq(flashcards.deckId, deck.id))
    .orderBy(asc(flashcards.number));

  const reviews = currentUser
    ? await db.select().from(flashcardReviews).where(eq(flashcardReviews.userId, currentUser.id))
    : [];
  const revMap = new Map(reviews.map((r) => [r.flashcardId, r]));
  const now = Date.now();

  const enriched = cards.map((card) => {
    const rev = revMap.get(card.id);
    return {
      ...card,
      review: rev
        ? {
            easeFactor: rev.easeFactor,
            intervalDays: rev.intervalDays,
            repetitions: rev.repetitions,
            nextReviewAt: rev.nextReviewAt,
            isDue: rev.nextReviewAt <= now,
          }
        : {
            easeFactor: 2.5,
            intervalDays: 0,
            repetitions: 0,
            nextReviewAt: now,
            isDue: true,
          },
    };
  });

  // Sort due cards first
  enriched.sort((a, b) => Number(b.review.isDue) - Number(a.review.isDue) || a.number - b.number);

  return c.json({ deck, cards: enriched });
});

flashcardsRoute.post('/cards/:cardId/review', async (c) => {
  const db = getDb(c.env.DB);
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Silakan login untuk menyimpan progres flashcard.' }, 401);

  const cardId = c.req.param('cardId');
  const body = await c.req.json<{ rating: ReviewRating }>();
  if (!['again', 'hard', 'good', 'easy'].includes(body.rating)) {
    return c.json({ error: 'Rating tidak valid.' }, 400);
  }

  const [existing] = await db
    .select()
    .from(flashcardReviews)
    .where(and(eq(flashcardReviews.userId, currentUser.id), eq(flashcardReviews.flashcardId, cardId)))
    .limit(1);

  const now = Date.now();
  const next = calculateSm2(
    existing
      ? {
          easeFactor: existing.easeFactor,
          intervalDays: existing.intervalDays,
          repetitions: existing.repetitions,
        }
      : null,
    body.rating,
    now
  );

  if (existing) {
    await db
      .update(flashcardReviews)
      .set({
        easeFactor: next.easeFactor,
        intervalDays: next.intervalDays,
        repetitions: next.repetitions,
        nextReviewAt: next.nextReviewAt,
        lastReviewedAt: now,
      })
      .where(eq(flashcardReviews.id, existing.id));
  } else {
    await db.insert(flashcardReviews).values({
      id: generateId('fcr'),
      userId: currentUser.id,
      flashcardId: cardId,
      easeFactor: next.easeFactor,
      intervalDays: next.intervalDays,
      repetitions: next.repetitions,
      nextReviewAt: next.nextReviewAt,
      lastReviewedAt: now,
    });
  }

  await touchUserStreak(db, currentUser.id);
  return c.json({ ok: true, review: next });
});
