import { describe, expect, it } from 'vitest';
import { applyAnswer, desiredRetention, markSeen, newCardState } from '../src/review.ts';
import { DAY_MS, Grade } from '../src/types.ts';
import { ans, day, fakeScheduler } from './helpers.ts';

describe('applyAnswer', () => {
  it('does not mutate the input state', () => {
    const state = markSeen(newCardState('f1'));
    const frozen = structuredClone(state);
    applyAnswer({ state, answer: ans({ context: 'lesson', quickRecall: true }), now: day(0), scheduler: fakeScheduler, firstInSession: true });
    expect(state).toEqual(frozen);
  });

  it('moves a card through the six states with spaced correct answers', () => {
    let s = markSeen(newCardState('f1'));
    expect(s.mastery).toBe('learning');
    const step = (d: number, over = {}) =>
      (s = applyAnswer({ state: s, answer: ans(over), now: day(d), scheduler: fakeScheduler, firstInSession: true }).state);
    step(0, { context: 'lesson', quickRecall: true });
    expect(s.mastery).toBe('understood');
    step(1);
    expect(s.mastery).toBe('recalling');
    step(8);
    expect(s.mastery).toBe('retained');
    step(30, { questionType: 'typed_recall' });
    expect(s.mastery).toBe('mastered');
    expect(s.formatsPassed).toEqual(['mcq', 'typed_recall']);
  });

  it('ignores repeat answers within a session for scheduling', () => {
    const s = markSeen(newCardState('f1'));
    const out = applyAnswer({ state: s, answer: ans({ correct: false }), now: day(0), scheduler: fakeScheduler, firstInSession: false });
    expect(out.grade).toBeNull();
    expect(out.state).toBe(s);
    expect(out.requeueAfter).toBe(4);
  });

  it('requeues wrong answers and fills the Wrong shelf', () => {
    const out = applyAnswer({ state: newCardState('f1'), answer: ans({ correct: false }), now: day(0), scheduler: fakeScheduler, firstInSession: true });
    expect(out.grade).toBe(Grade.Again);
    expect(out.requeueAfter).toBe(4);
    expect(out.state.lastOutcome).toBe('wrong');
  });

  it('shortens right+unsure intervals to 70%', () => {
    const now = day(0);
    const sure = applyAnswer({ state: newCardState('a'), answer: ans({ latencyMs: 20_000 }), now, scheduler: fakeScheduler, firstInSession: true });
    const unsure = applyAnswer({ state: newCardState('a'), answer: ans({ confidence: 'unsure' }), now, scheduler: fakeScheduler, firstInSession: true });
    const days = (d: Date | null) => (d!.getTime() - now.getTime()) / DAY_MS;
    expect(days(unsure.state.dueAt)).toBeCloseTo(days(sure.state.dueAt) * 0.7);
    expect(unsure.state.lastOutcome).toBe('low_confidence');
  });

  it('flags a leech on the third lapse, once', () => {
    let s = newCardState('f1');
    const flags: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      const out = applyAnswer({ state: s, answer: ans({ correct: i % 2 === 0 ? false : true, confidence: i % 2 ? 'guessed' : 'sure' }), now: day(i), scheduler: fakeScheduler, firstInSession: true });
      flags.push(out.becameLeech);
      s = out.state;
    }
    expect(s.lapses).toBe(4);
    expect(flags).toEqual([false, false, true, false]);
    expect(s.leech).toBe(true);
  });

  it('never schedules past the exam date and raises retention in the last 14 days', () => {
    const exam = { examDate: day(10) };
    const out = applyAnswer({ state: newCardState('f1'), answer: ans(), now: day(0), scheduler: { ...fakeScheduler, init: () => ({ days: 30 }) }, firstInSession: true, exam });
    expect(out.state.dueAt!.getTime()).toBe(exam.examDate.getTime());
    expect(desiredRetention(day(0), { examDate: day(30) })).toBe(0.9);
    expect(desiredRetention(day(20), { examDate: day(30) })).toBe(0.95);
    expect(desiredRetention(day(31), { examDate: day(30) })).toBe(0.9);
  });
  it('accepts card state reloaded from JSON with string dates', () => {
    let s = markSeen(newCardState('f1'));
    s = applyAnswer({ state: s, answer: ans({ context: 'lesson', quickRecall: true }), now: day(0), scheduler: fakeScheduler, firstInSession: true }).state;
    const reloaded = JSON.parse(JSON.stringify(s));
    const out = applyAnswer({ state: reloaded, answer: ans(), now: day(2), scheduler: fakeScheduler, firstInSession: true });
    expect(out.state.mastery).toBe('recalling');
    expect(out.state.dueAt).toBeInstanceOf(Date);
  });

  it('ignores an answer older than the last review (late or redelivered event)', () => {
    let s = markSeen(newCardState('f1'));
    s = applyAnswer({ state: s, answer: ans(), now: day(5), scheduler: fakeScheduler, firstInSession: true }).state;
    const late = applyAnswer({ state: s, answer: ans({ correct: false }), now: day(3), scheduler: fakeScheduler, firstInSession: true });
    expect(late.grade).toBeNull();
    expect(late.state).toBe(s);
    const dup = applyAnswer({ state: s, answer: ans({ correct: false }), now: day(5), scheduler: fakeScheduler, firstInSession: true });
    expect(dup.state.lapses).toBe(0);
  });

  it('keeps exam retention for the whole exam day and accepts a string exam date', () => {
    const exam = { examDate: day(10) };
    expect(desiredRetention(new Date(day(10).getTime() + 15 * 3600_000), exam)).toBe(0.95);
    expect(desiredRetention(day(11), exam)).toBe(0.9);
    expect(desiredRetention(day(5), { examDate: day(10).toISOString() as unknown as Date })).toBe(0.95);
  });
});
