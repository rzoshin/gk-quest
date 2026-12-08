import { Grade, type Answer } from './types.ts';

/** Answers slower than this count as Good rather than Easy, even when Sure. */
export const FAST_ANSWER_MS = 15_000;
/** Right-but-Unsure answers get at most this share of the interval FSRS suggests. */
export const UNSURE_INTERVAL_FACTOR = 0.7;

/** Maps an answer and its confidence to an FSRS grade (spec: "Answer to grade"). */
export function toGrade(answer: Pick<Answer, 'correct' | 'confidence' | 'latencyMs'>): Grade {
  if (!answer.correct) return Grade.Again;
  switch (answer.confidence) {
    case 'guessed':
      return Grade.Hard;
    case 'unsure':
      return Grade.Good;
    case 'sure':
      return answer.latencyMs < FAST_ANSWER_MS ? Grade.Easy : Grade.Good;
  }
}

/** Wrong and Guessed answers are lapses for mastery and leech counting. */
export function isLapse(answer: Pick<Answer, 'correct' | 'confidence'>): boolean {
  return !answer.correct || answer.confidence === 'guessed';
}

/** Factor applied to the scheduler's interval (1 = unchanged). */
export function intervalFactor(answer: Pick<Answer, 'correct' | 'confidence'>): number {
  return answer.correct && answer.confidence === 'unsure' ? UNSURE_INTERVAL_FACTOR : 1;
}
