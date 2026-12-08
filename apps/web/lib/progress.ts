import {
  applyAnswer,
  buildVault,
  markSeen,
  newCardState,
  type Answer,
  type CardState,
  type ConfusionEvent,
  type MemoryScheduler,
} from '@gk-quest/memory-engine';

export interface Profile {
  goal: 'bcs' | 'general';
  /** ISO date (yyyy-mm-dd) of the exam, if set. */
  examDate: string | null;
  dailyMinutes: number;
  onboarded: boolean;
}

export interface LogEntry {
  factId: string;
  at: string;
  correct: boolean;
  confidence: Answer['confidence'];
  context: Answer['context'];
  questionType: Answer['questionType'];
  grade: number | null;
}

export interface Progress {
  version: 1;
  profile: Profile;
  cards: Record<string, CardState>;
  log: LogEntry[];
  confusions: ConfusionEvent[];
  /** Lessons the learner has finished reading. */
  lessonsDone: string[];
  /** Days (yyyy-mm-dd, local) with at least one answer. */
  activeDays: string[];
  /** Finished tests, newest last. */
  exams: { at: string; kind: string; score: number; outOf: number; correct: number; wrong: number; skipped: number }[];
}

export const emptyProgress = (): Progress => ({
  version: 1,
  profile: { goal: 'bcs', examDate: null, dailyMinutes: 15, onboarded: false },
  cards: {},
  log: [],
  confusions: [],
  lessonsDone: [],
  activeDays: [],
  exams: [],
});

export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Marks every fact of a lesson as seen (Not started → Learning) and records the lesson as read. */
export function finishReading(p: Progress, lessonId: string, factIds: readonly string[]): Progress {
  const cards = { ...p.cards };
  for (const id of factIds) cards[id] = markSeen(cards[id] ?? newCardState(id));
  return { ...p, cards, lessonsDone: p.lessonsDone.includes(lessonId) ? p.lessonsDone : [...p.lessonsDone, lessonId] };
}

export interface AnswerResult {
  progress: Progress;
  requeueAfter: number | null;
  becameLeech: boolean;
  state: CardState;
}

/** Records one answer: schedules it through the engine, logs it, and tracks confusions and streak days. */
export function recordAnswer(
  p: Progress,
  factId: string,
  answer: Answer,
  now: Date,
  scheduler: MemoryScheduler,
  firstInSession: boolean,
): AnswerResult {
  const current = markSeen(p.cards[factId] ?? newCardState(factId));
  const exam = p.profile.goal === 'bcs' && p.profile.examDate ? { examDate: new Date(`${p.profile.examDate}T23:59:59`) } : undefined;
  const out = applyAnswer({ state: current, answer, now, scheduler, firstInSession, ...(exam ? { exam } : {}) });
  const day = dayKey(now);
  return {
    progress: {
      ...p,
      cards: { ...p.cards, [factId]: out.state },
      log: [
        ...p.log,
        { factId, at: now.toISOString(), correct: answer.correct, confidence: answer.confidence, context: answer.context, questionType: answer.questionType, grade: out.grade },
      ],
      confusions: answer.chosenFactId ? [...p.confusions, { factId, chosenFactId: answer.chosenFactId }] : p.confusions,
      activeDays: p.activeDays.includes(day) ? p.activeDays : [...p.activeDays, day],
    },
    requeueAfter: out.requeueAfter,
    becameLeech: out.becameLeech,
    state: out.state,
  };
}

/** Consecutive active days ending today or yesterday. */
export function streak(p: Progress, now: Date): number {
  const days = new Set(p.activeDays);
  const d = new Date(now);
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function vault(p: Progress) {
  return buildVault(Object.values(p.cards), p.confusions);
}

/** Dates come back from JSON as strings; the engine accepts both, but keep them as Date in memory. */
export function revive(p: Progress): Progress {
  const cards: Record<string, CardState> = {};
  for (const [k, c] of Object.entries(p.cards))
    cards[k] = { ...c, dueAt: c.dueAt ? new Date(c.dueAt) : null, lastReviewAt: c.lastReviewAt ? new Date(c.lastReviewAt) : null };
  return { ...emptyProgress(), ...p, profile: { ...emptyProgress().profile, ...p.profile }, cards };
}
