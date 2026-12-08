import { DAY_MS, type MemoryScheduler } from '@gk-quest/memory-engine';
import type { FactView } from '../lib/types.ts';

export const fact = (id: string, over: Partial<FactView> = {}): FactView => ({
  id,
  lesson: '1.1',
  module: 1,
  kind: 'date',
  statement: `statement ${id}`,
  prompt: `prompt ${id}`,
  answer: `answer ${id}`,
  accept: [],
  sources: [{ doc: 'D01', page: 1, heading: 'h' }],
  quiz: true,
  flags: [],
  confusableWith: [],
  asked: [],
  ...over,
});

/** Deterministic scheduler: due in 1 day for Good/Easy, 10 minutes for Again. */
export const fake: MemoryScheduler = {
  init: () => ({ n: 0 }),
  review: (m, grade, now) => ({ memory: { n: Number(m.n) + 1 }, dueAt: new Date(now.getTime() + (grade === 1 ? 600_000 : DAY_MS)) }),
  recall: (m) => (m ? 0.8 : 0),
};
