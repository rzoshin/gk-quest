import {
  MASTERY_STATES,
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
  /** When the learner last changed these settings (ISO); decides which device wins when syncing. */
  updatedAt: string | null;
}

/** A confusion, with when it happened so synced copies can be told apart. */
export type Confusion = ConfusionEvent & { at?: string };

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
  confusions: Confusion[];
  /** Lessons the learner has finished reading. */
  lessonsDone: string[];
  /** Days (yyyy-mm-dd, local) with at least one answer. */
  activeDays: string[];
  /** Finished tests, newest last. */
  exams: { at: string; kind: string; score: number; outOf: number; correct: number; wrong: number; skipped: number }[];
  /**
   * When this progress began (ISO): set on reset and import. When syncing, a copy with a newer
   * epoch replaces older ones instead of being merged with them.
   */
  epoch: string;
}

export const EPOCH_ZERO = '1970-01-01T00:00:00.000Z';

export const emptyProgress = (): Progress => ({
  version: 1,
  profile: { goal: 'bcs', examDate: null, dailyMinutes: 15, onboarded: false, updatedAt: null },
  cards: {},
  log: [],
  confusions: [],
  lessonsDone: [],
  activeDays: [],
  exams: [],
  epoch: EPOCH_ZERO,
});

/** The answer log keeps only the most recent entries so the saved progress stays small. */
export const LOG_MAX = 2000;
const capLog = (log: LogEntry[]) => (log.length > LOG_MAX ? log.slice(log.length - LOG_MAX) : log);

export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Marks the given (quizzable) facts of a lesson as seen (Not started → Learning) and records the lesson as read. */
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
      log: capLog([
        ...p.log,
        { factId, at: now.toISOString(), correct: answer.correct, confidence: answer.confidence, context: answer.context, questionType: answer.questionType, grade: out.grade },
      ]),
      confusions: answer.chosenFactId ? [...p.confusions, { factId, chosenFactId: answer.chosenFactId, at: now.toISOString() }] : p.confusions,
      activeDays: p.activeDays.includes(day) ? p.activeDays : [...p.activeDays, day],
    },
    requeueAfter: out.requeueAfter,
    becameLeech: out.becameLeech,
    state: out.state,
  };
}

/**
 * Logs an answer without moving its schedule (grade null), e.g. a correct exam answer, where the
 * learner gave no confidence and no per-item time. The day still counts towards the streak.
 */
export function logUnscheduled(p: Progress, factId: string, answer: Pick<Answer, 'correct' | 'context' | 'questionType' | 'chosenFactId'>, now: Date): Progress {
  const day = dayKey(now);
  return {
    ...p,
    log: capLog([...p.log, { factId, at: now.toISOString(), correct: answer.correct, confidence: 'unsure', context: answer.context, questionType: answer.questionType, grade: null }]),
    confusions: answer.chosenFactId ? [...p.confusions, { factId, chosenFactId: answer.chosenFactId, at: now.toISOString() }] : p.confusions,
    activeDays: p.activeDays.includes(day) ? p.activeDays : [...p.activeDays, day],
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

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isDay = (v: unknown): v is string => isStr(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
const toDate = (v: unknown): Date | null => {
  if (!isStr(v) && !(v instanceof Date)) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Reads saved or imported progress. Throws if it is not GK Quest progress at all; otherwise keeps
 * every well-formed entry, drops malformed ones, and turns date strings back into Dates.
 */
export function revive(input: unknown): Progress {
  if (!isObj(input) || input.version !== 1 || !isObj(input.cards)) throw new Error('not GK Quest progress (version 1)');
  const base = emptyProgress();
  const prof = isObj(input.profile) ? input.profile : {};
  const profile: Profile = {
    goal: prof.goal === 'general' ? 'general' : 'bcs',
    examDate: isDay(prof.examDate) ? prof.examDate : null,
    dailyMinutes: isNum(prof.dailyMinutes) && prof.dailyMinutes > 0 && prof.dailyMinutes <= 240 ? prof.dailyMinutes : base.profile.dailyMinutes,
    onboarded: prof.onboarded === true,
    updatedAt: isStr(prof.updatedAt) && toDate(prof.updatedAt) ? prof.updatedAt : null,
  };
  const cards: Record<string, CardState> = {};
  for (const [k, c] of Object.entries(input.cards)) {
    if (!isObj(c) || c.factId !== k || (c.memory !== null && !isObj(c.memory)) || !MASTERY_STATES.includes(c.mastery as never) || !Array.isArray(c.formatsPassed)) continue;
    cards[k] = { ...(c as unknown as CardState), dueAt: toDate(c.dueAt), lastReviewAt: toDate(c.lastReviewAt) };
  }
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const log = arr(input.log).filter((e): e is LogEntry => isObj(e) && isStr(e.factId) && isStr(e.at) && typeof e.correct === 'boolean');
  const confusions = arr(input.confusions)
    .filter((e): e is Confusion => isObj(e) && isStr(e.factId) && isStr(e.chosenFactId))
    .map((e) => (isStr(e.at) ? { factId: e.factId, chosenFactId: e.chosenFactId, at: e.at } : { factId: e.factId, chosenFactId: e.chosenFactId }));
  const exams = arr(input.exams).filter(
    (e): e is Progress['exams'][number] => isObj(e) && isStr(e.at) && isStr(e.kind) && [e.score, e.outOf, e.correct, e.wrong, e.skipped].every(isNum),
  );
  return {
    version: 1,
    profile,
    cards,
    log: capLog(log),
    confusions,
    lessonsDone: arr(input.lessonsDone).filter(isStr),
    activeDays: arr(input.activeDays).filter(isDay),
    exams,
    epoch: isStr(input.epoch) && toDate(input.epoch) ? input.epoch : EPOCH_ZERO,
  };
}
