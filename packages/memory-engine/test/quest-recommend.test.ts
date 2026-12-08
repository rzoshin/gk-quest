import { describe, expect, it } from 'vitest';
import { buildDailyQuest, type QuestCard } from '../src/quest.ts';
import { recommend, scoreCandidate } from '../src/recommend.ts';
import { day } from './helpers.ts';

const card = (id: string, over: Partial<QuestCard> = {}): QuestCard => ({
  factId: id,
  dueAt: day(-1),
  recall: 0.5,
  bcsLinked: false,
  lastReviewAt: day(-2),
  ...over,
});

describe('buildDailyQuest', () => {
  it('puts lowest-recall due cards first, BCS-linked cards first on ties', () => {
    const plan = buildDailyQuest({
      now: day(0),
      goal: 'bcs',
      cards: [card('c', { recall: 0.6 }), card('a', { recall: 0.3 }), card('b', { recall: 0.3, bcsLinked: true }), card('later', { dueAt: day(3) })],
    });
    const reviews = plan.steps.find((s) => s.kind === 'reviews');
    expect(reviews && reviews.kind === 'reviews' && reviews.factIds).toEqual(['b', 'a', 'c']);
    expect(plan.dueCount).toBe(3);
  });

  it('caps reviews at 60% of 15 minutes (less when fixed steps need the time) and adds vault, new chunk and challenge', () => {
    const cards = Array.from({ length: 40 }, (_, i) => card(`f${String(i).padStart(2, '0')}`));
    const plan = buildDailyQuest({ now: day(0), goal: 'general', cards, vaultItem: 'v1', nextChunkId: 'ch1' });
    const kinds = plan.steps.map((s) => s.kind);
    expect(kinds).toEqual(['reviews', 'vault', 'new_chunk', 'challenge']);
    const reviews = plan.steps[0]!;
    expect(reviews.kind === 'reviews' && reviews.factIds.length).toBe(24); // min(60% of 900 s, 900 - 60 - 240 - 120 s) / 20 s
    expect(plan.totalSeconds).toBeLessThanOrEqual(15 * 60);
    expect(plan.catchUpDay).toBe(false);
  });

  it('withholds new material on a catch-up day and spends the time on reviews', () => {
    const cards = Array.from({ length: 80 }, (_, i) => card(`f${String(i).padStart(2, '0')}`));
    const plan = buildDailyQuest({ now: day(0), goal: 'general', cards, nextChunkId: 'ch1' });
    expect(plan.catchUpDay).toBe(true);
    expect(plan.steps.some((s) => s.kind === 'new_chunk')).toBe(false);
    const reviews = plan.steps[0]!;
    expect(reviews.kind === 'reviews' && reviews.factIds.length).toBe(39); // (900 - 120) / 20
  });

  it('gives challenge time back to reviews when nothing was reviewed this week', () => {
    const cards = Array.from({ length: 40 }, (_, i) => card(`f${String(i).padStart(2, '0')}`, { lastReviewAt: null }));
    const plan = buildDailyQuest({ now: day(0), goal: 'general', cards });
    expect(plan.steps.map((s) => s.kind)).toEqual(['reviews']);
    expect(plan.totalSeconds).toBe(540); // 60% of 900 s
  });

  it('never exceeds a small budget', () => {
    const cards = [card('a')];
    const tiny = buildDailyQuest({ now: day(0), goal: 'general', cards, dailyMinutes: 1, vaultItem: 'v', nextChunkId: 'ch' });
    expect(tiny.totalSeconds).toBeLessThanOrEqual(60);
    const tight = buildDailyQuest({ now: day(0), goal: 'general', cards, dailyMinutes: 6.5, vaultItem: 'v', nextChunkId: 'ch' });
    expect(tight.totalSeconds).toBeLessThanOrEqual(390);
    expect(tight.steps.some((s) => s.kind === 'new_chunk')).toBe(false);
  });

  it('ignores future-dated reviews and accepts string dates', () => {
    const iso = (d: Date) => d.toISOString() as unknown as Date;
    const plan = buildDailyQuest({
      now: day(0),
      goal: 'general',
      cards: [card('future', { dueAt: iso(day(3)), lastReviewAt: iso(day(2)) }), card('due', { dueAt: iso(day(-1)), lastReviewAt: iso(day(-1)) })],
    });
    expect(plan.dueCount).toBe(1);
    expect(plan.steps.at(-1)).toMatchObject({ kind: 'challenge', factIds: ['due'] });
  });

  it('picks the confusion challenge when recent confusions exist', () => {
    const plan = buildDailyQuest({ now: day(0), goal: 'general', cards: [card('a')], recentConfusions: true });
    expect(plan.steps.at(-1)).toMatchObject({ kind: 'challenge', mode: 'confusion' });
  });
});

describe('recommend', () => {
  it('scores with the spec weights and ignores BCS frequency for general learners', () => {
    expect(scoreCandidate({ id: 'x', kind: 'reviews', overdue: 1, weakPrereq: 1, confusion: 1, nextLesson: 1, bcsFreq: 1 }, 'bcs')).toBe(8);
    expect(scoreCandidate({ id: 'x', kind: 'reviews', bcsFreq: 1 }, 'general')).toBe(0);
    expect(scoreCandidate({ id: 'x', kind: 'reviews', overdue: 5 }, 'bcs')).toBe(3);
  });
  it('returns the best candidate, breaking ties by id', () => {
    const pick = recommend(
      [
        { id: 'b', kind: 'next_lesson', nextLesson: 1 },
        { id: 'a', kind: 'next_lesson', nextLesson: 1 },
        { id: 'c', kind: 'reviews', overdue: 0.2 },
      ],
      'bcs',
    );
    expect(pick?.id).toBe('a');
    expect(recommend([], 'bcs')).toBeNull();
  });
});
