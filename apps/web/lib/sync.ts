/**
 * Pure helpers for syncing progress with the server: merging two copies, and mapping progress to
 * and from database rows (supabase/migrations). No I/O here; lib/account.ts does the network part.
 */
import { MASTERY_STATES, type CardState } from '@gk-quest/memory-engine';
import { LOG_MAX, revive, type LogEntry, type Progress } from './progress.ts';

const time = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : 0);
const dateTime = (d: Date | null) => (d ? d.getTime() : 0);

/** The more advanced of two copies of one card: later review, then more reviews, then higher mastery. */
export function newerCard(a: CardState, b: CardState): CardState {
  const byTime = dateTime(a.lastReviewAt) - dateTime(b.lastReviewAt);
  if (byTime) return byTime > 0 ? a : b;
  if (a.reps !== b.reps) return a.reps > b.reps ? a : b;
  return MASTERY_STATES.indexOf(a.mastery) >= MASTERY_STATES.indexOf(b.mastery) ? a : b;
}

const logKey = (l: LogEntry) => `${l.factId}|${l.at}`;
const union = <T>(a: readonly T[], b: readonly T[], key: (x: T) => string) => {
  const m = new Map<string, T>();
  for (const x of [...a, ...b]) if (!m.has(key(x))) m.set(key(x), x);
  return [...m.values()];
};

/**
 * Merges two copies of a learner's progress (this device and the server). The result does not
 * depend on the order of the arguments. A copy with a newer epoch (after a reset or import) wins
 * outright; otherwise every card keeps its most advanced state and every list is joined.
 */
export function mergeProgress(a: Progress, b: Progress): Progress {
  if (a.epoch !== b.epoch) return time(a.epoch) > time(b.epoch) ? a : b;
  const cards: Record<string, CardState> = { ...a.cards };
  for (const [id, c] of Object.entries(b.cards)) cards[id] = cards[id] ? newerCard(cards[id]!, c) : c;
  const log = union(a.log, b.log, logKey).sort((x, y) => time(x.at) - time(y.at) || logKey(x).localeCompare(logKey(y)));
  const profile =
    time(a.profile.updatedAt) !== time(b.profile.updatedAt)
      ? time(a.profile.updatedAt) > time(b.profile.updatedAt)
        ? a.profile
        : b.profile
      : JSON.stringify(a.profile) >= JSON.stringify(b.profile)
        ? a.profile
        : b.profile;
  return {
    version: 1,
    epoch: a.epoch,
    profile,
    cards,
    log: log.slice(Math.max(0, log.length - LOG_MAX)),
    confusions: union(a.confusions, b.confusions, (c) => `${c.factId}|${c.chosenFactId}|${c.at ?? ''}`).sort(
      (x, y) => time(x.at) - time(y.at) || `${x.factId}|${x.chosenFactId}`.localeCompare(`${y.factId}|${y.chosenFactId}`),
    ),
    lessonsDone: [...new Set([...a.lessonsDone, ...b.lessonsDone])].sort(),
    activeDays: [...new Set([...a.activeDays, ...b.activeDays])].sort(),
    exams: union(a.exams, b.exams, (e) => `${e.at}|${e.kind}`).sort((x, y) => time(x.at) - time(y.at)),
  };
}

/** One row of public.profiles: settings plus the small lists. */
export interface ProfileRow {
  user_id: string;
  goal: 'bcs' | 'general';
  exam_date: string | null;
  daily_minutes: number;
  onboarded: boolean;
  profile_updated_at: string | null;
  epoch: string;
  lessons_done: string[];
  active_days: string[];
  confusions: Progress['confusions'];
  exams: Progress['exams'];
}
/** One row of public.card_state. The full card goes in `state`; the other columns are for queries. */
export interface CardRow {
  user_id: string;
  fact_id: string;
  state: unknown;
  mastery: string;
  reps: number;
  due_at: string | null;
  last_review_at: string | null;
}
/** One row of public.review_log. */
export interface LogRow {
  user_id: string;
  fact_id: string;
  at: string;
  correct: boolean;
  confidence: string;
  context: string;
  question_type: string;
  grade: number | null;
}
export interface Rows {
  profile: ProfileRow;
  cards: CardRow[];
  log: LogRow[];
}

export function toRows(p: Progress, userId: string): Rows {
  return {
    profile: {
      user_id: userId,
      goal: p.profile.goal,
      exam_date: p.profile.examDate,
      daily_minutes: p.profile.dailyMinutes,
      onboarded: p.profile.onboarded,
      profile_updated_at: p.profile.updatedAt,
      epoch: p.epoch,
      lessons_done: p.lessonsDone,
      active_days: p.activeDays,
      confusions: p.confusions,
      exams: p.exams,
    },
    cards: Object.values(p.cards).map((c) => ({
      user_id: userId,
      fact_id: c.factId,
      state: JSON.parse(JSON.stringify(c)),
      mastery: c.mastery,
      reps: c.reps,
      due_at: c.dueAt ? c.dueAt.toISOString() : null,
      last_review_at: c.lastReviewAt ? c.lastReviewAt.toISOString() : null,
    })),
    log: p.log.map((l) => ({
      user_id: userId,
      fact_id: l.factId,
      at: l.at,
      correct: l.correct,
      confidence: l.confidence,
      context: l.context,
      question_type: l.questionType,
      grade: l.grade,
    })),
  };
}

/** Postgres returns timestamps in its own format; store them as ISO strings like the app does. */
const iso = (v: string | null) => (v ? new Date(v).toISOString() : null);

/** Rebuilds progress from database rows; anything malformed is dropped (see revive). No profile row means nothing is stored yet. */
export function fromRows(rows: { profile: ProfileRow | null; cards: Pick<CardRow, 'fact_id' | 'state'>[]; log: Omit<LogRow, 'user_id'>[] }): Progress | null {
  const r = rows.profile;
  if (!r) return null;
  return revive({
    version: 1,
    epoch: iso(r.epoch),
    profile: { goal: r.goal, examDate: r.exam_date, dailyMinutes: r.daily_minutes, onboarded: r.onboarded, updatedAt: iso(r.profile_updated_at) },
    cards: Object.fromEntries(rows.cards.map((c) => [c.fact_id, c.state])),
    log: rows.log
      .map((l) => ({ factId: l.fact_id, at: iso(l.at), correct: l.correct, confidence: l.confidence, context: l.context, questionType: l.question_type, grade: l.grade }))
      .sort((x, y) => time(x.at) - time(y.at)),
    confusions: r.confusions,
    lessonsDone: r.lessons_done,
    activeDays: r.active_days,
    exams: r.exams,
  });
}

/** What has to be written so the server holds `next`, given what it holds now (`remote`, null if nothing). */
export function changes(next: Progress, remote: Progress | null, userId: string) {
  const rows = toRows(next, userId);
  const fresh = !remote || remote.epoch !== next.epoch;
  if (fresh) return { wipe: remote !== null, profile: rows.profile, cards: rows.cards, log: rows.log };
  const remoteCards = toRows(remote, userId).cards;
  const before = new Map(remoteCards.map((c) => [c.fact_id, JSON.stringify(c.state)]));
  const seen = new Set(remote.log.map((l) => `${l.factId}|${l.at}`));
  return {
    wipe: false,
    profile: rows.profile,
    cards: rows.cards.filter((c) => before.get(c.fact_id) !== JSON.stringify(c.state)),
    log: rows.log.filter((l) => !seen.has(`${l.fact_id}|${l.at}`)),
  };
}
