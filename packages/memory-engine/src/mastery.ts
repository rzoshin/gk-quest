import { MASTERY_STATES, type Answer, type MasteryState, type QuestionType } from './types.ts';

export const RECALLING_MIN_DAYS = 1;
export const RETAINED_MIN_DAYS = 7;
export const MASTERED_MIN_DAYS = 21;
export const MASTERED_MIN_FORMATS = 2;

const rank = (s: MasteryState) => MASTERY_STATES.indexOf(s);
const at = (i: number): MasteryState => MASTERY_STATES[Math.max(0, Math.min(MASTERY_STATES.length - 1, i))]!;

export interface MasteryInput {
  current: MasteryState;
  answer: Pick<Answer, 'correct' | 'confidence' | 'context' | 'quickRecall'>;
  /** Days since the previous scheduled review; null for the first one. */
  elapsedDays: number | null;
  /** Distinct question types passed, including this answer if it passed. */
  formatsPassed: readonly QuestionType[];
  /** Lapse flags of the last reviews, newest last, including this answer. */
  recentLapses: readonly boolean[];
}

/**
 * Next mastery state after one scheduled answer. Moves at most one step up per answer.
 * A wrong or Guessed answer drops one step, never below "learning".
 */
export function nextMastery(input: MasteryInput): MasteryState {
  const { current, answer, elapsedDays, formatsPassed, recentLapses } = input;
  // The first answer only marks the card as seen; it cannot also count as the Quick Recall pass.
  if (current === 'not_started') return 'learning';
  const lapse = !answer.correct || answer.confidence === 'guessed';
  const base: MasteryState = current;

  if (lapse) return at(Math.max(rank('learning'), rank(base) - 1));

  const sure = answer.confidence === 'sure';
  const days = elapsedDays ?? 0;
  switch (base) {
    case 'learning':
      return answer.context === 'lesson' && answer.quickRecall === true ? 'understood' : base;
    case 'understood':
      return elapsedDays !== null && days >= RECALLING_MIN_DAYS ? 'recalling' : base;
    case 'recalling':
      return sure && days >= RETAINED_MIN_DAYS ? 'retained' : base;
    case 'retained': {
      const noRecentLapse = recentLapses.slice(-2).every((l) => !l);
      return sure && days >= MASTERED_MIN_DAYS && formatsPassed.length >= MASTERED_MIN_FORMATS && noRecentLapse
        ? 'mastered'
        : base;
    }
    default:
      return base;
  }
}

export function masteryRank(state: MasteryState): number {
  return rank(state);
}
