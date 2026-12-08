import { describe, expect, it } from 'vitest';
import { createFsrsScheduler } from '../src/fsrs.ts';
import { applyAnswer, markSeen, newCardState } from '../src/review.ts';
import { DAY_MS, Grade } from '../src/types.ts';
import { ans, day } from './helpers.ts';

describe('FSRS adapter (ts-fsrs)', () => {
  it('schedules Easy further out than Good, Good further than Again', async () => {
    const s = await createFsrsScheduler();
    const now = day(0);
    const m = s.init(now);
    const due = (g: Grade) => s.review(m, g, now, 0.9).dueAt.getTime() - now.getTime();
    expect(due(Grade.Easy)).toBeGreaterThan(due(Grade.Good));
    expect(due(Grade.Good)).toBeGreaterThan(due(Grade.Again));
  });

  it('gives higher retention shorter intervals', async () => {
    const s = await createFsrsScheduler();
    const now = day(0);
    const m = s.review(s.init(now), Grade.Good, now, 0.9).memory;
    const later = day(5);
    const i90 = s.review(m, Grade.Good, later, 0.9).dueAt.getTime();
    const i95 = s.review(m, Grade.Good, later, 0.95).dueAt.getTime();
    expect(i95).toBeLessThan(i90);
  });

  it('reports recall that falls over time and is 0 for unseen cards', async () => {
    const s = await createFsrsScheduler();
    const m = s.review(s.init(day(0)), Grade.Good, day(0), 0.9).memory;
    expect(s.recall(null, day(1))).toBe(0);
    expect(s.recall(m, day(1))).toBeGreaterThan(s.recall(m, day(30)));
    expect(s.recall(m, day(30))).toBeGreaterThan(0);
  });

  it('runs a full card lifecycle through applyAnswer', async () => {
    const scheduler = await createFsrsScheduler();
    let st = markSeen(newCardState('f1'));
    let now = day(0);
    st = applyAnswer({ state: st, answer: ans({ context: 'lesson', quickRecall: true }), now, scheduler, firstInSession: true }).state;
    expect(st.mastery).toBe('understood');
    for (let i = 0; i < 6 && st.mastery !== 'mastered'; i++) {
      now = new Date(Math.max(st.dueAt!.getTime(), now.getTime() + DAY_MS));
      st = applyAnswer({ state: st, answer: ans({ questionType: i % 2 ? 'mcq' : 'typed_recall' }), now, scheduler, firstInSession: true }).state;
    }
    expect(['retained', 'mastered']).toContain(st.mastery);
    expect(st.reps).toBeGreaterThan(2);
  });
});

describe('FSRS adapter storage round-trip', () => {
  it('accepts memory that went through JSON (dates as strings)', async () => {
    const s = await createFsrsScheduler();
    const m = s.review(s.init(day(0)), Grade.Good, day(0), 0.9).memory;
    const stored = JSON.parse(JSON.stringify(m));
    expect(() => s.review(stored, Grade.Good, day(5), 0.9)).not.toThrow();
    expect(s.recall(stored, day(5))).toBeGreaterThan(0);
  });
  it('always prepares the retentions applyAnswer uses and rejects an empty list', async () => {
    const s = await createFsrsScheduler({ retentions: [0.9] });
    expect(() => s.review(s.init(day(0)), Grade.Good, day(0), 0.95)).not.toThrow();
    await expect(createFsrsScheduler({ retentions: [] })).rejects.toThrow();
  });
});
