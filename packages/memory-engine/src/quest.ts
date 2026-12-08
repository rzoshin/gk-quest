export interface QuestCard {
  factId: string;
  /** Dates may be ISO strings when reloaded from storage. */
  dueAt: Date | null;
  recall: number;
  /** Linked to a past BCS question. */
  bcsLinked: boolean;
  lastReviewAt: Date | null;
}

export interface QuestInput {
  now: Date;
  cards: readonly QuestCard[];
  dailyMinutes?: number;
  goal: 'bcs' | 'general';
  /** First fact id of the Vault item to revisit, if any (stubborn first, then wrong, then confusion). */
  vaultItem?: string | null;
  /** Next lesson chunk the recommender picked, if any. */
  nextChunkId?: string | null;
  /** True when confusion pairs exist among recently seen cards. */
  recentConfusions?: boolean;
}

export type QuestStep =
  | { kind: 'reviews'; factIds: string[]; seconds: number }
  | { kind: 'vault'; factId: string; seconds: number }
  | { kind: 'new_chunk'; chunkId: string; seconds: number }
  | { kind: 'challenge'; mode: 'chronology' | 'confusion'; factIds: string[]; seconds: number };

export interface QuestPlan {
  steps: QuestStep[];
  catchUpDay: boolean;
  dueCount: number;
  totalSeconds: number;
}

export const SECONDS_PER_REVIEW = 20;
export const SECONDS_PER_CHUNK = 240;
export const SECONDS_VAULT_ITEM = 60;
export const SECONDS_CHALLENGE = 120;
export const REVIEW_SHARE = 0.6;
export const CATCH_UP_OVERDUE = 50;
export const CHALLENGE_WINDOW_DAYS = 7;
const DAY_MS = 86_400_000;

/**
 * Builds the Daily Quest (spec: "Daily Quest builder"). Deterministic for a given input.
 */
export function buildDailyQuest(input: QuestInput): QuestPlan {
  const budget = (input.dailyMinutes ?? 15) * 60;
  const now = input.now.getTime();
  const cards = input.cards.map((c) => ({
    ...c,
    dueAt: c.dueAt === null ? null : new Date(c.dueAt),
    lastReviewAt: c.lastReviewAt === null ? null : new Date(c.lastReviewAt),
  }));

  const due = cards
    .filter((c) => c.dueAt !== null && c.dueAt.getTime() <= now)
    .sort(
      (a, b) =>
        a.recall - b.recall ||
        (input.goal === 'bcs' ? Number(b.bcsLinked) - Number(a.bcsLinked) : 0) ||
        a.factId.localeCompare(b.factId),
    );
  const catchUpDay = due.length >= CATCH_UP_OVERDUE;

  // Cards reviewed in the last week (never in the future) feed the challenge.
  const recent = cards
    .filter((c) => c.lastReviewAt && c.lastReviewAt.getTime() <= now && now - c.lastReviewAt.getTime() <= CHALLENGE_WINDOW_DAYS * DAY_MS)
    .map((c) => c.factId)
    .sort();
  const vaultSeconds = input.vaultItem && budget >= SECONDS_VAULT_ITEM ? SECONDS_VAULT_ITEM : 0;
  const challengeSeconds = recent.length && budget - vaultSeconds >= SECONDS_CHALLENGE ? SECONDS_CHALLENGE : 0;
  const chunk = !catchUpDay && input.nextChunkId ? chunkSeconds(budget - vaultSeconds - challengeSeconds) : 0;
  const fixed = vaultSeconds + challengeSeconds + chunk;
  // Reviews get 60% of the budget, or everything left over on a catch-up day.
  const reviewSeconds = catchUpDay ? Math.max(0, budget - fixed) : Math.min(budget * REVIEW_SHARE, Math.max(0, budget - fixed));
  const reviewIds = due.slice(0, Math.floor(reviewSeconds / SECONDS_PER_REVIEW)).map((c) => c.factId);

  const steps: QuestStep[] = [];
  if (reviewIds.length) steps.push({ kind: 'reviews', factIds: reviewIds, seconds: reviewIds.length * SECONDS_PER_REVIEW });
  if (input.vaultItem && vaultSeconds) steps.push({ kind: 'vault', factId: input.vaultItem, seconds: SECONDS_VAULT_ITEM });
  if (input.nextChunkId && chunk) steps.push({ kind: 'new_chunk', chunkId: input.nextChunkId, seconds: SECONDS_PER_CHUNK });
  if (challengeSeconds) {
    steps.push({
      kind: 'challenge',
      mode: input.recentConfusions ? 'confusion' : 'chronology',
      factIds: recent.slice(0, 6),
      seconds: SECONDS_CHALLENGE,
    });
  }
  return {
    steps,
    catchUpDay,
    dueCount: due.length,
    totalSeconds: steps.reduce((s, x) => s + x.seconds, 0),
  };
}

/** A new chunk fits only in what is left after the Vault item and the challenge. */
function chunkSeconds(remaining: number): number {
  return remaining >= SECONDS_PER_CHUNK ? SECONDS_PER_CHUNK : 0;
}
