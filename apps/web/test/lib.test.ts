import { DAY_MS, type MemoryScheduler } from '@gk-quest/memory-engine';
import { describe, expect, it } from 'vitest';
import { idsFromQuery, pickCards } from '../components/ReviewSession.tsx';
import { focusEvents, pickEvents } from '../components/Chronology.tsx';
import { bn, normAnswer } from '../lib/bn.ts';
import { buildExam, scoreExam } from '../lib/exam.ts';
import { emptyProgress, finishReading, LOG_MAX, logUnscheduled, recordAnswer, revive, streak } from '../lib/progress.ts';
import { buildMcq, checkTyped } from '../lib/questions.ts';
import { advance, current, startSession } from '../lib/session.ts';
import { fact } from './fixtures.ts';

/** Deterministic scheduler: due in 1 day for Good/Easy, 10 minutes for Again. */
const fake: MemoryScheduler = {
  init: () => ({ n: 0 }),
  review: (m, grade, now) => ({ memory: { n: Number(m.n) + 1 }, dueAt: new Date(now.getTime() + (grade === 1 ? 600_000 : DAY_MS)) }),
  recall: (m) => (m ? 0.8 : 0),
};

describe('bn', () => {
  it('converts digits and normalises answers', () => {
    expect(bn(1352)).toBe('১৩৫২');
    expect(normAnswer(' খ্রিষ্টপূর্ব ১৫০০ ')).toBe(normAnswer('খ্রিস্টপূর্ব ১৫০০'));
    expect(checkTyped('ইন্দো চীন', ['ইন্দোচীন'])).toBe(true);
    expect(checkTyped('', ['x'])).toBe(false);
    expect(checkTyped('পুন্ড্র', ['পুণ্ড্র'])).toBe(false);
  });
});

describe('buildMcq', () => {
  const pool = [fact('a'), fact('b'), fact('c'), fact('d'), fact('e', { kind: 'place', answer: 'বঙ্গ' }), fact('f', { quiz: false })];
  it('uses answers of other quizzable facts of the same kind', () => {
    const q = buildMcq(pool[0]!, pool)!;
    expect(q.options).toHaveLength(4);
    expect(q.options.filter((o) => o.correct)).toEqual([{ text: 'answer a', factId: null, correct: true }]);
    const wrong = q.options.filter((o) => !o.correct).map((o) => o.factId);
    expect(wrong.sort()).toEqual(['b', 'c', 'd']);
  });
  it('never mixes dates with names', () => {
    const mixed = [fact('a', { answer: '১৩৫২' }), fact('b', { answer: '১৩৪৬' }), fact('c', { answer: 'পুণ্ড্র' }), fact('d', { answer: 'বঙ্গ' }), fact('e', { answer: 'গৌড়' }), fact('f', { answer: '৬৩০ সালে', kind: 'person' }), fact('g', { answer: 'চতুর্থ শতকে' })];
    const q = buildMcq(mixed[0]!, mixed)!;
    expect(q.options.map((o) => o.text).sort()).toEqual(['১৩৪৬', '১৩৫২', '৬৩০ সালে', 'চতুর্থ শতকে'].sort());
  });
  it('returns null without three distinct wrong answers', () => {
    expect(buildMcq(pool[4]!, pool)).toBeNull();
    expect(buildMcq(fact('x'), [fact('x'), fact('y', { answer: 'answer x' }), fact('z'), fact('w')])).toBeNull();
  });
  it('puts confusable facts first and is stable for a seed', () => {
    const big = [fact('a', { confusableWith: ['z'] }), ...'bcdefgh'.split('').map((x) => fact(x, { module: 2 })), fact('z', { module: 3 })];
    const q = buildMcq(big[0]!, big, 3)!;
    expect(q.options.some((o) => o.factId === 'z')).toBe(true);
    expect(buildMcq(big[0]!, big, 3)).toEqual(q);
  });
});

describe('session', () => {
  it('requeues a wrong card after N items and counts only first answers', () => {
    let s = startSession(['a', 'b', 'c', 'd', 'e', 'f']);
    s = advance(s, false, 4);
    expect(s.queue).toEqual(['b', 'c', 'd', 'e', 'a', 'f']);
    for (let i = 0; i < 4; i++) s = advance(s, true, null);
    expect(current(s)).toBe('a');
    s = advance(s, true, null);
    expect(s).toMatchObject({ correct: 4, wrong: 1, answered: ['a', 'b', 'c', 'd', 'e'] });
  });
  it('ends instead of repeating a missed last card at once', () => {
    let s = startSession(['a']);
    s = advance(s, false, 4);
    expect(current(s)).toBeNull();
    expect(s).toMatchObject({ wrong: 1, done: ['a'] });
  });
});

describe('progress', () => {
  const now = new Date('2026-12-08T10:00:00');
  it('marks a read lesson as learning and records answers', () => {
    let p = finishReading(emptyProgress(), '1.1', ['a', 'b']);
    expect(p.cards.a!.mastery).toBe('learning');
    expect(p.lessonsDone).toEqual(['1.1']);
    const r = recordAnswer(p, 'a', { correct: true, confidence: 'sure', latencyMs: 4000, questionType: 'typed_recall', context: 'lesson', quickRecall: true }, now, fake, true);
    p = r.progress;
    expect(p.cards.a!.mastery).toBe('understood');
    expect(p.log).toHaveLength(1);
    expect(p.activeDays).toEqual(['2026-12-08']);
    const w = recordAnswer(p, 'b', { correct: false, confidence: 'sure', latencyMs: 4000, questionType: 'mcq', context: 'review', chosenFactId: 'a' }, now, fake, true);
    expect(w.requeueAfter).toBe(4);
    expect(w.progress.confusions).toEqual([{ factId: 'b', chosenFactId: 'a' }]);
  });
  it('survives a JSON round trip', () => {
    const p = recordAnswer(emptyProgress(), 'a', { correct: true, confidence: 'sure', latencyMs: 1, questionType: 'mcq', context: 'review' }, now, fake, true).progress;
    const back = revive(JSON.parse(JSON.stringify(finishReading(p, '1.1', ['b']))));
    expect(back.cards.b!.mastery).toBe('learning');
    expect(back.cards.a!.dueAt).toBeInstanceOf(Date);
    expect(back.cards.a!.dueAt!.getTime()).toBe(p.cards.a!.dueAt!.getTime());
    expect(back.exams).toEqual([]);
  });
  it('refuses files that are not progress and drops malformed entries', () => {
    expect(() => revive(null)).toThrow();
    expect(() => revive({ version: 2, cards: {} })).toThrow();
    expect(() => revive({ version: 1 })).toThrow();
    const good = recordAnswer(emptyProgress(), 'a', { correct: true, confidence: 'sure', latencyMs: 1, questionType: 'mcq', context: 'review' }, now, fake, true).progress;
    const raw = JSON.parse(JSON.stringify(good));
    raw.cards.b = { factId: 'zzz' };
    raw.cards.c = 'oops';
    raw.log.push({ nope: 1 });
    raw.activeDays.push(42);
    raw.exams = 'x';
    raw.profile = { goal: 'other', dailyMinutes: -3, examDate: 'soon' };
    const back = revive(raw);
    expect(Object.keys(back.cards)).toEqual(['a']);
    expect(back.log).toHaveLength(1);
    expect(back.activeDays).toEqual(['2026-12-08']);
    expect(back.exams).toEqual([]);
    expect(back.profile).toEqual({ goal: 'bcs', examDate: null, dailyMinutes: 15, onboarded: false });
  });
  it('keeps the answer log bounded', () => {
    let p = emptyProgress();
    for (let i = 0; i < LOG_MAX + 5; i++) p = logUnscheduled(p, 'a', { correct: true, questionType: 'mcq', context: 'exam' }, now);
    expect(p.log).toHaveLength(LOG_MAX);
    expect(p.log.every((l) => l.grade === null)).toBe(true);
    expect(p.cards).toEqual({});
  });
  it('counts a streak that ends today or yesterday', () => {
    const p = { ...emptyProgress(), activeDays: ['2026-12-05', '2026-12-06', '2026-12-07'] };
    expect(streak(p, now)).toBe(3);
    expect(streak({ ...p, activeDays: ['2026-12-01'] }, now)).toBe(0);
  });
  it('picks due cards, lowest recall first, and skips held facts', () => {
    const pool = [fact('a'), fact('b'), fact('c', { quiz: false })];
    let p = finishReading(emptyProgress(), '1.1', ['a', 'b', 'c']);
    for (const id of ['a', 'b', 'c']) p = recordAnswer(p, id, { correct: true, confidence: 'sure', latencyMs: 1, questionType: 'mcq', context: 'review' }, now, fake, true).progress;
    const later = new Date(now.getTime() + 2 * DAY_MS);
    const recall = (c: { factId: string }) => (c.factId === 'b' ? 0.1 : 0.5);
    expect(pickCards('due', pool, p, later, recall as never)).toEqual(['b', 'a']);
    expect(pickCards('due', pool, p, now, recall as never)).toEqual([]);
  });
  it('practises confusion pairs from the vault and reads planned ids from the address', () => {
    const pool = [fact('a'), fact('b'), fact('c', { quiz: false })];
    let p = finishReading(emptyProgress(), '1.1', ['a', 'b']);
    for (let i = 0; i < 2; i++)
      p = recordAnswer(p, 'a', { correct: i === 1, confidence: 'sure', latencyMs: 1, questionType: 'mcq', context: 'review', ...(i === 0 ? { chosenFactId: 'b' } : {}) }, now, fake, true).progress;
    p = { ...p, confusions: [...p.confusions, { factId: 'b', chosenFactId: 'a' }] };
    expect(pickCards('confusion', pool, p, now, (() => 0.5) as never).sort()).toEqual(['a', 'b']);
    expect(pickCards('vault', pool, p, now, (() => 0.5) as never)).toContain('b');
    expect(idsFromQuery('b,c,x,b', pool)).toEqual(['b']);
    expect(idsFromQuery('', pool)).toBeNull();
  });
});

describe('exam', () => {
  const pool = 'abcdefghijkl'.split('').map((x, i) => fact(x, { asked: i < 3 ? [{ bcs: 44, kind: 'prelim' }] : [] }));
  it('builds the requested number of items, past-question facts included', () => {
    const items = buildExam(pool, { items: 6, minutes: 0, negative: 0.5 }, 7);
    expect(items).toHaveLength(6);
    expect(new Set(items.map((q) => q.factId)).size).toBe(6);
    for (const id of ['a', 'b', 'c']) expect(items.some((q) => q.factId === id)).toBe(true);
  });
  it('scores with negative marking', () => {
    const items = buildExam(pool, { items: 4, minutes: 0, negative: 0.5 }, 1);
    const right = (i: number) => items[i]!.options.findIndex((o) => o.correct);
    const wrongIdx = (i: number) => items[i]!.options.findIndex((o) => !o.correct);
    const picks = { [items[0]!.factId]: right(0), [items[1]!.factId]: right(1), [items[2]!.factId]: wrongIdx(2) };
    expect(scoreExam(items, picks, { items: 4, minutes: 0, negative: 0.5 })).toEqual({ score: 1.5, correct: 2, wrong: 1, skipped: 1 });
  });
});

describe('chronology', () => {
  it('picks events with distinct years', () => {
    const ev = [1, 1, 2, 3, 4, 5].map((y, i) => ({ year: y, when: String(y), label: `e${i}`, facts: [] }));
    const r = pickEvents(ev, 4, 2);
    expect(r).toHaveLength(4);
    expect(new Set(r.map((e) => e.year)).size).toBe(4);
  });
  it('focuses on events of the planned facts when there are enough', () => {
    const ev = [1, 2, 3, 4, 5].map((y) => ({ year: y, when: String(y), label: `e${y}`, facts: [`f${y}`] }));
    expect(focusEvents(ev, ['f1', 'f2', 'f3', 'f4'], 4).map((e) => e.year)).toEqual([1, 2, 3, 4]);
    expect(focusEvents(ev, ['f1'], 4)).toHaveLength(5);
  });
});
