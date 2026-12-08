import { describe, expect, it } from 'vitest';
import { intervalFactor, isLapse, toGrade } from '../src/grading.ts';
import { Grade } from '../src/types.ts';

describe('toGrade', () => {
  it('maps wrong to Again whatever the confidence', () => {
    for (const confidence of ['sure', 'unsure', 'guessed'] as const) {
      expect(toGrade({ correct: false, confidence, latencyMs: 1000 })).toBe(Grade.Again);
    }
  });
  it('maps right+guessed to Hard and right+unsure to Good', () => {
    expect(toGrade({ correct: true, confidence: 'guessed', latencyMs: 1000 })).toBe(Grade.Hard);
    expect(toGrade({ correct: true, confidence: 'unsure', latencyMs: 1000 })).toBe(Grade.Good);
  });
  it('maps right+sure to Easy when fast and Good at 15 s or slower', () => {
    expect(toGrade({ correct: true, confidence: 'sure', latencyMs: 14_999 })).toBe(Grade.Easy);
    expect(toGrade({ correct: true, confidence: 'sure', latencyMs: 15_000 })).toBe(Grade.Good);
  });
});

describe('lapses and interval factor', () => {
  it('treats wrong and guessed as lapses', () => {
    expect(isLapse({ correct: false, confidence: 'sure' })).toBe(true);
    expect(isLapse({ correct: true, confidence: 'guessed' })).toBe(true);
    expect(isLapse({ correct: true, confidence: 'unsure' })).toBe(false);
  });
  it('shortens only right+unsure intervals', () => {
    expect(intervalFactor({ correct: true, confidence: 'unsure' })).toBe(0.7);
    expect(intervalFactor({ correct: true, confidence: 'sure' })).toBe(1);
    expect(intervalFactor({ correct: false, confidence: 'unsure' })).toBe(1);
  });
});
