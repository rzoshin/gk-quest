import type { Grade, MemoryState } from './types.ts';

/** Result of scheduling one review. */
export interface ScheduleResult {
  memory: MemoryState;
  dueAt: Date;
}

/**
 * The port the engine schedules through. The FSRS adapter implements it, and tests
 * use a simple deterministic fake. Implementations must not mutate their inputs.
 */
export interface MemoryScheduler {
  /** A fresh memory state for a card first seen at `now`. */
  init(now: Date): MemoryState;
  /** Schedule a review with the given grade and desired retention. */
  review(memory: MemoryState, grade: Grade, now: Date, desiredRetention: number): ScheduleResult;
  /** Estimated probability of recall at `now` (0–1). Unseen cards return 0. */
  recall(memory: MemoryState | null, now: Date): number;
}
