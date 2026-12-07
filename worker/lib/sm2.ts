export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export interface Sm2State {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
}

export interface Sm2Result extends Sm2State {
  nextReviewAt: number;
}

const QUALITY_MAP: Record<ReviewRating, number> = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5,
};

export function calculateSm2(current: Sm2State | null, rating: ReviewRating, nowMs = Date.now()): Sm2Result {
  const q = QUALITY_MAP[rating];
  let easeFactor = current?.easeFactor ?? 2.5;
  let repetitions = current?.repetitions ?? 0;
  let intervalDays = current?.intervalDays ?? 0;

  if (q < 3) {
    repetitions = 0;
    intervalDays = 0; // Review again soon (10 minutes)
  } else {
    if (repetitions === 0) {
      intervalDays = rating === 'easy' ? 4 : 1;
    } else if (repetitions === 1) {
      intervalDays = rating === 'easy' ? 7 : 4;
    } else {
      const multiplier = rating === 'hard' ? 1.2 : rating === 'easy' ? easeFactor * 1.3 : easeFactor;
      intervalDays = Math.max(1, Math.round(intervalDays * multiplier));
    }
    repetitions += 1;
  }

  easeFactor = easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (easeFactor < 1.3) easeFactor = 1.3;

  const nextReviewAt =
    intervalDays === 0
      ? nowMs + 10 * 60 * 1000
      : nowMs + intervalDays * 24 * 60 * 60 * 1000;

  return {
    easeFactor: Number(easeFactor.toFixed(2)),
    intervalDays,
    repetitions,
    nextReviewAt,
  };
}
