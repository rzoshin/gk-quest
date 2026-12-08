import { intervalFactor, isLapse, toGrade } from './grading.ts';
import { nextMastery } from './mastery.ts';
import type { MemoryScheduler } from './scheduler.ts';
import { DAY_MS, toDate, type Answer, type CardState, type ExamSettings, type Grade } from './types.ts';

export const DEFAULT_RETENTION = 0.9;
export const EXAM_FINAL_RETENTION = 0.95;
export const EXAM_FINAL_DAYS = 14;
export const LEECH_LAPSES = 3;
/** A wrong card comes back after this many other items in the same session (spec: 3–5). */
export const REQUEUE_AFTER = 4;

export function newCardState(factId: string): CardState {
  return {
    factId,
    memory: null,
    dueAt: null,
    lastReviewAt: null,
    reps: 0,
    lapses: 0,
    mastery: 'not_started',
    formatsPassed: [],
    recentLapses: [],
    leech: false,
    lastOutcome: null,
  };
}

/** Marks a card as seen in a lesson: not_started → learning. */
export function markSeen(state: CardState): CardState {
  return state.mastery === 'not_started' ? { ...state, mastery: 'learning' } : state;
}

/** Card state reloaded from JSON or a database has ISO-string dates; this restores Dates. */
export function reviveCardState(state: CardState): CardState {
  return {
    ...state,
    dueAt: toDate(state.dueAt as Date | string | null),
    lastReviewAt: toDate(state.lastReviewAt as Date | string | null),
  };
}

/**
 * 0.95 from 14 days before the exam until the end of exam day (examDate is the day's start), else 0.9.
 */
export function desiredRetention(now: Date, exam?: ExamSettings): number {
  if (!exam) return DEFAULT_RETENTION;
  const daysLeft = (toDate(exam.examDate as Date | string).getTime() - now.getTime()) / DAY_MS;
  return daysLeft > -1 && daysLeft <= EXAM_FINAL_DAYS ? EXAM_FINAL_RETENTION : DEFAULT_RETENTION;
}

export interface ReviewInput {
  state: CardState;
  answer: Answer;
  now: Date;
  scheduler: MemoryScheduler;
  /** Only the first answer to a card in a session moves the schedule. */
  firstInSession: boolean;
  exam?: ExamSettings;
}

export interface ReviewOutcome {
  state: CardState;
  /** Grade used for scheduling, or null when the answer was practice only. */
  grade: Grade | null;
  /** Show this card again after N other items in this session, or null. */
  requeueAfter: number | null;
  /** True when the card has just become a leech (show the alternative explanation). */
  becameLeech: boolean;
}

/**
 * Applies one answer to a card. Pure: returns new state and never mutates input.
 */
export function applyAnswer(input: ReviewInput): ReviewOutcome {
  const { answer, now, scheduler, firstInSession, exam } = input;
  const state = reviveCardState(input.state);
  const requeueAfter = answer.correct ? null : REQUEUE_AFTER;

  // Practice repeats, and answers older than the card's last review (late or redelivered events),
  // never move the schedule.
  if (!firstInSession || (state.lastReviewAt !== null && now.getTime() <= state.lastReviewAt.getTime())) {
    return { state: input.state, grade: null, requeueAfter, becameLeech: false };
  }

  const grade = toGrade(answer);
  const lapse = isLapse(answer);
  const retention = desiredRetention(now, exam);
  const memory = state.memory ?? scheduler.init(now);
  const scheduled = scheduler.review(memory, grade, now, retention);

  // Unsure answers: shorten the interval. Exam mode: never schedule past the exam date.
  let dueAt = scheduled.dueAt;
  const factor = intervalFactor(answer);
  if (factor !== 1) dueAt = new Date(now.getTime() + (dueAt.getTime() - now.getTime()) * factor);
  const examDate = exam ? toDate(exam.examDate as Date | string) : null;
  if (examDate && now < examDate && dueAt > examDate) dueAt = new Date(examDate);

  const elapsedDays = state.lastReviewAt ? (now.getTime() - state.lastReviewAt.getTime()) / DAY_MS : null;
  const passed = answer.correct && answer.confidence !== 'guessed';
  const formatsPassed =
    passed && !state.formatsPassed.includes(answer.questionType)
      ? [...state.formatsPassed, answer.questionType]
      : state.formatsPassed;
  const recentLapses = [...state.recentLapses, lapse].slice(-2);
  const lapses = state.lapses + (lapse ? 1 : 0);
  const leech = state.leech || lapses >= LEECH_LAPSES;

  const mastery = nextMastery({
    current: state.mastery,
    answer,
    elapsedDays,
    formatsPassed,
    recentLapses,
  });

  const next: CardState = {
    ...state,
    memory: scheduled.memory,
    dueAt,
    lastReviewAt: now,
    reps: state.reps + 1,
    lapses,
    mastery,
    formatsPassed,
    recentLapses,
    leech,
    lastOutcome: !answer.correct ? 'wrong' : answer.confidence === 'sure' ? 'confident' : 'low_confidence',
  };
  return { state: next, grade, requeueAfter, becameLeech: leech && !state.leech };
}
