import { describe, expect, it } from 'vitest';
import { emptyProgress, finishReading, recordAnswer, revive, type Progress } from '../lib/progress.ts';
import { afterSync, fromRows, mergeProgress, pushPayload, reconcile, type ProfileRow } from '../lib/sync.ts';
import { fake } from './fixtures.ts';

const t0 = new Date('2026-12-08T10:00:00Z');
const at = (min: number) => new Date(t0.getTime() + min * 60_000);
const answer = (p: Progress, id: string, correct: boolean, when: Date, chosen?: string) =>
  recordAnswer(p, id, { correct, confidence: 'sure', latencyMs: 9000, questionType: 'mcq', context: 'review', ...(chosen ? { chosenFactId: chosen } : {}) }, when, fake, true).progress;
const json = (p: Progress) => JSON.parse(JSON.stringify(p));
const U = 'user-1';

describe('mergeProgress', () => {
  // Two devices start from the same lesson, then each answers different cards.
  const base = { ...finishReading(emptyProgress(), '1.1', ['a', 'b', 'c']), owner: U };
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
  });

  it('is safe to repeat', () => {
    const m = mergeProgress(phone, laptop);
    expect(json(mergeProgress(m, laptop))).toEqual(json(m));
    expect(json(mergeProgress(m, m))).toEqual(json(m));
  });

  it('keeps two answers given at the same moment, and breaks full card ties the same way in either order', () => {
    const x = answer(base, 'a', true, at(1));
    const y = answer(base, 'a', false, at(1));
    const m = mergeProgress(x, y);
    expect(m.log).toHaveLength(2);
    expect(m.cards.a).toEqual(mergeProgress(y, x).cards.a);
  });

  it('keeps repeated confusions saved before events had ids', () => {
    const legacy = (n: number) => revive({ ...json(base), confusions: Array.from({ length: n }, () => ({ factId: 'b', chosenFactId: 'a' })) });
    expect(mergeProgress(legacy(3), legacy(2)).confusions).toHaveLength(3);
  });

  it('takes the more recently changed settings', () => {
    const a = { ...phone, profile: { ...phone.profile, dailyMinutes: 30, updatedAt: at(1).toISOString() } };
    const b = { ...laptop, profile: { ...laptop.profile, dailyMinutes: 10, updatedAt: at(9).toISOString() } };
    expect(mergeProgress(a, b).profile.dailyMinutes).toBe(10);
    expect(mergeProgress(b, a).profile.dailyMinutes).toBe(10);
  });
});

describe('reconcile', () => {
  const server = { ...answer(emptyProgress(), 'a', true, at(1)), owner: U, epoch: 'run-1' };
  const local = { ...answer(server, 'b', true, at(2)) };

  it('merges copies of the same run', () => {
    const r = reconcile(local, server, U);
    expect(r.wipe).toBe(false);
    expect(Object.keys(r.next.cards).sort()).toEqual(['a', 'b']);
  });

  it('adds a never-synced browser to the account, whatever run the server is on', () => {
    const fresh = answer(emptyProgress(), 'c', true, at(3));
    const r = reconcile(fresh, server, U);
    expect(r.next.epoch).toBe('run-1');
    expect(Object.keys(r.next.cards).sort()).toEqual(['a', 'c']);
    expect(r.next.owner).toBe(U);
  });

  it('never moves one account into another', () => {
    const other = { ...local, owner: 'user-2' };
    expect(reconcile(other, server, U).next.cards.b).toBeUndefined();
  });

  it('replaces the server after a reset here, and follows a reset made elsewhere', () => {
    const reset = { ...emptyProgress(), owner: U, epoch: 'run-2', resetPending: true };
    expect(reconcile(reset, server, U)).toMatchObject({ wipe: true, next: { epoch: 'run-2', resetPending: false, cards: {} } });
    const stale = { ...local, epoch: 'run-0' };
    expect(reconcile(stale, server, U).next).toMatchObject({ epoch: 'run-1' });
    expect(reconcile(stale, server, U).next.cards.b).toBeUndefined();
  });

  it('keeps answers and resets made while a sync was running', () => {
    const synced = reconcile(local, server, U).next;
    const meanwhile = answer(local, 'c', true, at(4));
    expect(Object.keys(afterSync(meanwhile, synced).cards).sort()).toEqual(['a', 'b', 'c']);
    const resetMeanwhile = { ...emptyProgress(), owner: U, epoch: 'run-9', resetPending: true };
    expect(afterSync(resetMeanwhile, synced)).toBe(resetMeanwhile);
  });
});

describe('database rows', () => {
  const p = { ...answer(answer(finishReading(emptyProgress(), '1.1', ['a', 'b']), 'a', true, at(1)), 'b', false, at(2), 'a'), owner: U };
  const pg = (iso: string | null) => (iso ? iso.replace('T', ' ').replace('Z', '+00') : null);

  it('round-trips progress through a push and a read', () => {
    const push = pushPayload(p, null, 0, false);
    expect(push.cards).toHaveLength(2);
    expect(push.log[1]).toMatchObject({ fact_id: 'b', correct: false, question_type: 'mcq' });
    const profile = JSON.parse(JSON.stringify({ ...push.profile, user_id: U, version: 1, profile_updated_at: pg(push.profile.profile_updated_at) })) as ProfileRow;
    const back = fromRows({ profile, cards: JSON.parse(JSON.stringify(push.cards)), log: push.log.map((l) => ({ ...l, at: pg(l.at)! })) }, U)!;
    expect(json(back)).toEqual(json(revive(json(p))));
    expect(fromRows({ profile: null, cards: [], log: [] }, U)).toBeNull();
  });

  it('sends only what the server does not have yet, or everything after a reset', () => {
    const next = answer(p, 'a', true, at(3));
    const push = pushPayload(next, p, 4, false);
    expect(push.expected_version).toBe(4);
    expect(push.cards.map((r) => r.fact_id)).toEqual(['a']);
    expect(push.log.map((r) => r.at)).toEqual([at(3).toISOString()]);
    expect(pushPayload(next, p, 4, true)).toMatchObject({ wipe: true, cards: { length: 2 }, log: { length: 3 } });
  });
});
