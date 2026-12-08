import type { CardState } from './types.ts';

export interface ConfusionEvent {
  /** The fact being asked. */
  factId: string;
  /** The fact the wrongly chosen option belongs to. */
  chosenFactId: string;
}

export interface ConfusionPair {
  a: string;
  b: string;
  count: number;
}

export interface Vault {
  wrong: string[];
  lowConfidence: string[];
  stubborn: string[];
  confusionPairs: ConfusionPair[];
}

/** Pairs mixed up at least this many times (in either direction) become a shelf entry. */
export const CONFUSION_MIN_COUNT = 2;

/** Builds the four Memory Vault shelves from card states and wrong-option events. */
export function buildVault(cards: readonly CardState[], confusions: readonly ConfusionEvent[]): Vault {
  const counts = new Map<string, ConfusionPair>();
  for (const e of confusions) {
    if (e.factId === e.chosenFactId) continue;
    const [a, b] = [e.factId, e.chosenFactId].sort() as [string, string];
    const key = JSON.stringify([a, b]);
    const pair = counts.get(key) ?? { a, b, count: 0 };
    pair.count += 1;
    counts.set(key, pair);
  }
  return {
    wrong: cards.filter((c) => c.lastOutcome === 'wrong').map((c) => c.factId),
    lowConfidence: cards.filter((c) => c.lastOutcome === 'low_confidence').map((c) => c.factId),
    stubborn: cards.filter((c) => c.leech).map((c) => c.factId),
    confusionPairs: [...counts.values()]
      .filter((p) => p.count >= CONFUSION_MIN_COUNT)
      .sort((x, y) => y.count - x.count || x.a.localeCompare(y.a)),
  };
}
