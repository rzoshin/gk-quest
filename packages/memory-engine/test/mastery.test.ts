import { describe, expect, it } from 'vitest';
import { masteryRank, nextMastery, type MasteryInput } from '../src/mastery.ts';
import { MASTERY_STATES } from '../src/types.ts';

const base = (over: Partial<MasteryInput>): MasteryInput => ({
  current: 'learning',
  answer: { correct: true, confidence: 'sure', context: 'review' },
  elapsedDays: 0,
  formatsPassed: ['mcq'],
  recentLapses: [false],
  ...over,
});

describe('nextMastery', () => {
  it('reaches understood only through lesson Quick Recall', () => {
    expect(nextMastery(base({ answer: { correct: true, confidence: 'unsure', context: 'lesson', quickRecall: true } }))).toBe('understood');
    expect(nextMastery(base({ answer: { correct: true, confidence: 'sure', context: 'lesson' } }))).toBe('learning');
    expect(nextMastery(base({ answer: { correct: true, confidence: 'sure', context: 'quest' } }))).toBe('learning');
  });
  it('first answer on an unseen card starts at learning', () => {
    expect(nextMastery(base({ current: 'not_started', answer: { correct: true, confidence: 'sure', context: 'lesson', quickRecall: true } }))).toBe('learning');
    expect(nextMastery(base({ current: 'not_started', answer: { correct: false, confidence: 'sure', context: 'lesson' } }))).toBe('learning');
  });
  it('needs a 1-day gap for recalling', () => {
    expect(nextMastery(base({ current: 'understood', elapsedDays: 0.5 }))).toBe('understood');
    expect(nextMastery(base({ current: 'understood', elapsedDays: 1 }))).toBe('recalling');
  });
  it('needs Sure after 7+ days for retained', () => {
    expect(nextMastery(base({ current: 'recalling', elapsedDays: 7, answer: { correct: true, confidence: 'unsure', context: 'review' } }))).toBe('recalling');
    expect(nextMastery(base({ current: 'recalling', elapsedDays: 6.9 }))).toBe('recalling');
    expect(nextMastery(base({ current: 'recalling', elapsedDays: 7 }))).toBe('retained');
  });
  it('needs 21+ days, 2 formats and no recent lapse for mastered', () => {
    const ok = base({ current: 'retained', elapsedDays: 21, formatsPassed: ['mcq', 'typed_recall'], recentLapses: [false, false] });
    expect(nextMastery(ok)).toBe('mastered');
    expect(nextMastery({ ...ok, formatsPassed: ['mcq'] })).toBe('retained');
    expect(nextMastery({ ...ok, elapsedDays: 20 })).toBe('retained');
    expect(nextMastery({ ...ok, recentLapses: [true, false] })).toBe('retained');
  });
  it('drops one state on wrong or guessed, never below learning', () => {
    expect(nextMastery(base({ current: 'retained', answer: { correct: false, confidence: 'sure', context: 'review' } }))).toBe('recalling');
    expect(nextMastery(base({ current: 'mastered', answer: { correct: true, confidence: 'guessed', context: 'review' } }))).toBe('retained');
    expect(nextMastery(base({ current: 'learning', answer: { correct: false, confidence: 'sure', context: 'review' } }))).toBe('learning');
  });
  it('ranks mastery states in order', () => {
    expect(MASTERY_STATES.map(masteryRank)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(masteryRank('not_started')).toBe(0);
    expect(masteryRank('mastered')).toBe(5);
  });
});
