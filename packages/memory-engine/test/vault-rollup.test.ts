import { describe, expect, it } from 'vitest';
import { newCardState } from '../src/review.ts';
import { lessonMastery, moduleMastery } from '../src/rollup.ts';
import { buildVault } from '../src/vault.ts';

describe('buildVault', () => {
  it('sorts cards onto shelves and finds repeated confusion pairs in either direction', () => {
    const cards = [
      { ...newCardState('a'), lastOutcome: 'wrong' as const },
      { ...newCardState('b'), lastOutcome: 'low_confidence' as const },
      { ...newCardState('c'), lastOutcome: 'confident' as const, leech: true },
    ];
    const v = buildVault(cards, [
      { factId: 'x', chosenFactId: 'y' },
      { factId: 'y', chosenFactId: 'x' },
      { factId: 'p', chosenFactId: 'q' },
      { factId: 'z', chosenFactId: 'z' },
    ]);
    expect(v.wrong).toEqual(['a']);
    expect(v.lowConfidence).toEqual(['b']);
    expect(v.stubborn).toEqual(['c']);
    expect(v.confusionPairs).toEqual([{ a: 'x', b: 'y', count: 2 }]);
  });
});

describe('buildVault keys', () => {
  it('keeps pairs apart even when ids contain the old delimiter', () => {
    const v = buildVault([], [
      { factId: 'a|b', chosenFactId: 'c' },
      { factId: 'a|b', chosenFactId: 'c' },
      { factId: 'a', chosenFactId: 'b|c' },
    ]);
    expect(v.confusionPairs).toEqual([{ a: 'a|b', b: 'c', count: 2 }]);
  });
});

describe('mastery roll-up', () => {
  it('weights recall by format coverage', () => {
    expect(lessonMastery([])).toBe(0);
    expect(lessonMastery([{ recall: 0.8, formatsPassed: 2 }, { recall: 0.8, formatsPassed: 1 }])).toBeCloseTo((0.8 + 0.4) / 2);
    expect(lessonMastery([{ recall: 1, formatsPassed: 5 }])).toBe(1);
  });
  it('weights modules by card count', () => {
    expect(moduleMastery([{ mastery: 1, cardCount: 30 }, { mastery: 0, cardCount: 10 }])).toBeCloseTo(0.75);
    expect(moduleMastery([])).toBe(0);
  });
});
