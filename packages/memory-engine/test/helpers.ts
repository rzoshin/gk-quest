import type { MemoryScheduler } from '../src/scheduler.ts';
import { DAY_MS, Grade, type Answer } from '../src/types.ts';

/** Deterministic fake: interval doubles per Good, ×3 per Easy, 1.2× per Hard, resets on Again. */
export const fakeScheduler: MemoryScheduler = {
  init: () => ({ days: 1 }),
  review(memory, grade, now) {
    const d = (memory as { days: number }).days;
    const next = grade === Grade.Again ? 1 : grade === Grade.Hard ? d * 1.2 : grade === Grade.Good ? d * 2 : d * 3;
    return { memory: { days: next }, dueAt: new Date(now.getTime() + next * DAY_MS) };
  },
  recall: (memory) => (memory ? 0.9 : 0),
};

export const day = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * DAY_MS);

export const ans = (over: Partial<Answer> = {}): Answer => ({
  correct: true,
  confidence: 'sure',
  latencyMs: 5000,
  questionType: 'mcq',
  context: 'review',
  ...over,
});
