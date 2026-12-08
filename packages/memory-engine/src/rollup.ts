import { MASTERED_MIN_FORMATS } from './mastery.ts';

export interface CardRecall {
  /** Current recall probability, 0–1 (0 for unseen cards). */
  recall: number;
  formatsPassed: number;
}

/**
 * Lesson mastery: mean of recall × format coverage (types passed / 2, capped at 1).
 * Decays as recall decays, so an abandoned topic visibly fades. Empty lessons score 0.
 */
export function lessonMastery(cards: readonly CardRecall[]): number {
  if (cards.length === 0) return 0;
  const total = cards.reduce(
    (sum, c) => sum + clamp01(c.recall) * Math.min(1, c.formatsPassed / MASTERED_MIN_FORMATS),
    0,
  );
  return total / cards.length;
}

/** Module mastery: lesson mastery weighted by each lesson's card count. */
export function moduleMastery(lessons: readonly { mastery: number; cardCount: number }[]): number {
  const cards = lessons.reduce((n, l) => n + l.cardCount, 0);
  if (cards === 0) return 0;
  return lessons.reduce((sum, l) => sum + clamp01(l.mastery) * l.cardCount, 0) / cards;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
