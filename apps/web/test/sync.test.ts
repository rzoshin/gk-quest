import { describe, expect, it } from 'vitest';
import { emptyProgress, finishReading, recordAnswer, revive, type Progress } from '../lib/progress.ts';
import { changes, fromRows, mergeProgress, toRows } from '../lib/sync.ts';
import { fake } from './fixtures.ts';

const t0 = new Date('2026-12-08T10:00:00Z');
const at = (min: number) => new Date(t0.getTime() + min * 60_000);
const answer = (p: Progress, id: string, correct: boolean, when: Date, chosen?: string) =>
  recordAnswer(p, id, { correct, confidence: 'sure', latencyMs: 9000, questionType: 'mcq', context: 'review', ...(chosen ? { chosenFactId: chosen } : {}) }, when, fake, true)
    .progress;
const json = (p: Progress) => JSON.parse(JSON.stringify(p));

describe('mergeProgress', () => {
  // Two devices start from the same lesson, then each answers different cards.
  const base = finishReading(emptyProgress(), '1.1', ['a', 'b', 'c']);
  const phone = answer(answer(base, 'a', true, at(1)), 'b', false, at(2), 'a');
  const laptop = { ...answer(answer(base, 'a', true, at(5)), 'c', true, at(6)), lessonsDone: ['1.1', '1.2'] };

  it('keeps every answer and the most recent state of each card, in either order', () => {
    const m = mergeProgress(phone, laptop);
    expect(json(m)).toEqual(json(mergeProgress(laptop, phone)));
    expect(m.log.map((l) => `${l.factId}@${l.at}`)).toEqual([`a@${at(1).toISOString()}`, `b@${at(2).toISOString()}`, `a@${at(5).toISOString()}`, `c@${at(6).toISOString()}`]);
    expect(m.cards.a!.lastReviewAt).toEqual(at(5));
    expect(m.cards.b!.lastOutcome).toBe('wrong');
    expect(m.cards.c!.reps).toBe(1);
    expect(m.confusions).toHaveLength(1);
    expect(m.lessonsDone).toEqual(['1.1', '1.2']);
    expect(m.activeDays).toEqual(['2026-12-08']);
  });

  it('is safe to repeat', () => {
    const m = mergeProgress(phone, laptop);
    expect(json(mergeProgress(m, laptop))).toEqual(json(m));
    expect(json(mergeProgress(m, m))).toEqual(json(m));
  });

  it('takes the newer settings', () => {
    const a = { ...phone, profile: { ...phone.profile, dailyMinutes: 30, updatedAt: at(1).toISOString() } };
    const b = { ...laptop, profile: { ...laptop.profile, dailyMinutes: 10, updatedAt: at(9).toISOString() } };
    expect(mergeProgress(a, b).profile.dailyMinutes).toBe(10);
    expect(mergeProgress(b, a).profile.dailyMinutes).toBe(10);
  });

  it('lets a reset or import on one device replace the other copy', () => {
    const reset = { ...emptyProgress(), epoch: at(10).toISOString() };
    expect(mergeProgress(laptop, reset)).toBe(reset);
    expect(mergeProgress(reset, laptop)).toBe(reset);
  });
});

describe('database rows', () => {
  const p = answer(answer(finishReading(emptyProgress(), '1.1', ['a', 'b']), 'a', true, at(1)), 'b', false, at(2), 'a');

  it('round-trips progress through rows', () => {
    const rows = toRows(p, 'u1');
    expect(rows.cards).toHaveLength(2);
    expect(rows.log[1]).toMatchObject({ user_id: 'u1', fact_id: 'b', correct: false, question_type: 'mcq' });
    // The database hands timestamps back in its own format.
    const pg = (iso: string | null) => (iso ? iso.replace('T', ' ').replace('Z', '+00') : null);
    const back = fromRows({
      profile: JSON.parse(JSON.stringify({ ...rows.profile, epoch: pg(rows.profile.epoch) })),
      cards: JSON.parse(JSON.stringify(rows.cards)),
      log: rows.log.map(({ user_id: _, ...l }) => ({ ...l, at: pg(l.at)! })),
    })!;
    expect(json(back)).toEqual(json(revive(json(p))));
    expect(fromRows({ profile: null, cards: [], log: [] })).toBeNull();
  });

  it('writes only what the server does not have yet', () => {
    const next = answer(p, 'a', true, at(3));
    const c = changes(next, p, 'u1');
    expect(c.wipe).toBe(false);
    expect(c.cards.map((r) => r.fact_id)).toEqual(['a']);
    expect(c.log.map((r) => r.at)).toEqual([at(3).toISOString()]);
    expect(changes(next, null, 'u1')).toMatchObject({ wipe: false, cards: { length: 2 }, log: { length: 3 } });
  });

  it('replaces the server copy after a reset', () => {
    const reset = { ...emptyProgress(), epoch: at(10).toISOString() };
    expect(changes(reset, p, 'u1')).toMatchObject({ wipe: true, cards: [], log: [] });
  });
});
