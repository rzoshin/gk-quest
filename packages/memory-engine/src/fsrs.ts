import { DefaultScheduler } from 'ts-fsrs';
import { DEFAULT_RETENTION, EXAM_FINAL_RETENTION } from './review.ts';
import type { MemoryScheduler, ScheduleResult } from './scheduler.ts';
import type { Grade, MemoryState } from './types.ts';

type FsrsScheduler = Awaited<ReturnType<typeof DefaultScheduler>>;

export interface FsrsOptions {
  /** Extra retentions to prepare. 0.9 and 0.95 (used by applyAnswer) are always prepared. Must not be empty if given. */
  retentions?: number[];
  enableFuzz?: boolean;
}

/**
 * MemoryScheduler backed by ts-fsrs (default model). One scheduler instance is
 * built per desired retention, because retention is scheduler configuration.
 */
export async function createFsrsScheduler(options: FsrsOptions = {}): Promise<MemoryScheduler> {
  if (options.retentions && options.retentions.length === 0) throw new Error('retentions must not be empty');
  // Always prepare the retentions applyAnswer can request, plus any the caller adds.
  const retentions = [...new Set([DEFAULT_RETENTION, EXAM_FINAL_RETENTION, ...(options.retentions ?? [])])];
  const byRetention = new Map<number, FsrsScheduler>();
  for (const r of retentions) {
    byRetention.set(r, await DefaultScheduler({ desiredRetention: r, enableFuzz: options.enableFuzz ?? false }));
  }
  const any = byRetention.values().next().value as FsrsScheduler;

  const pick = (r: number): FsrsScheduler => {
    const s = byRetention.get(r);
    if (!s) throw new Error(`No FSRS scheduler prepared for desired retention ${r}`);
    return s;
  };

  return {
    init(now) {
      return { ...any.newCard({ now }) } as MemoryState;
    },
    review(memory, grade, now, desiredRetention): ScheduleResult {
      const s = pick(desiredRetention);
      const result = s.review({ card: reviveDates(memory) as never, grade: grade as never, now });
      const card = result.card as unknown as { dueAt: string | Date };
      return { memory: { ...result.card } as MemoryState, dueAt: new Date(card.dueAt) };
    },
    recall(memory, now) {
      if (!memory) return 0;
      const last = (memory as { lastReviewAt?: string | Date | null }).lastReviewAt;
      if (!last) return 0;
      const elapsed = any.chrono.difference(new Date(last), now);
      return any.model.forgettingCurve(memory as never, Math.max(0, elapsed));
    },
  };
}

/** Memory read back from JSON storage has ISO strings where ts-fsrs expects Dates. */
function reviveDates(memory: MemoryState): MemoryState {
  const out: Record<string, unknown> = { ...memory };
  for (const key of ['dueAt', 'lastReviewAt'] as const) {
    const v = out[key];
    if (typeof v === 'string') out[key] = new Date(v);
  }
  return out;
}
