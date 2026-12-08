/**
 * Pure helpers for syncing progress with the server: merging copies, deciding which copy wins,
 * and mapping progress to and from database rows (supabase/migrations). No I/O here;
 * lib/account.ts does the network part.
 */
import { MASTERY_STATES, type CardState } from '@gk-quest/memory-engine';
import { LOG_MAX, revive, type Progress } from './progress.ts';

const time = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : 0);
const dateTime = (d: Date | null) => (d ? d.getTime() : 0);

/**
 * The more advanced of two copies of one card: later review, then more reviews, then higher
 * mastery, then (only for a full tie) a fixed order on the content, so the choice never depends
 * on which copy came first.
 */
export function newerCard(a: CardState, b: CardState): CardState {
  const byTime = dateTime(a.lastReviewAt) - dateTime(b.lastReviewAt);
  if (byTime) return byTime > 0 ? a : b;
  if (a.reps !== b.reps) return a.reps > b.reps ? a : b;
  const byMastery = MASTERY_STATES.indexOf(a.mastery) - MASTERY_STATES.indexOf(b.mastery);
  if (byMastery) return byMastery > 0 ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

const unionById = <T extends { id: string }>(a: readonly T[], b: readonly T[]) => {
  const m = new Map<string, T>();
  for (const x of [...a, ...b]) if (!m.has(x.id)) m.set(x.id, x);
  return [...m.values()];
};
const byTimeThenId = (x: { at?: string; id: string }, y: { at?: string; id: string }) => time(x.at) - time(y.at) || x.id.localeCompare(y.id);

/**
 * Merges two copies of the same run of progress (same epoch). The result does not depend on the
 * order of the arguments and is safe to repeat: every card keeps its most advanced state, events
 * are joined by id, and the more recently changed settings win.
 */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const cards: Record<string, CardState> = { ...a.cards };
  for (const [id, c] of Object.entries(b.cards)) cards[id] = cards[id] ? newerCard(cards[id]!, c) : c;
  const log = unionById(a.log, b.log).sort(byTimeThenId);
  const ta = time(a.profile.updatedAt);
  const tb = time(b.profile.updatedAt);
  const profile = ta !== tb ? (ta > tb ? a.profile : b.profile) : JSON.stringify(a.profile) >= JSON.stringify(b.profile) ? a.profile : b.profile;
  return {
    version: 1,
    epoch: a.epoch,
    resetPending: false,
    owner: a.owner === b.owner ? a.owner : null,
    profile,
    cards,
    log: log.slice(Math.max(0, log.length - LOG_MAX)),
    confusions: unionById(a.confusions, b.confusions).sort(byTimeThenId),
    lessonsDone: [...new Set([...a.lessonsDone, ...b.lessonsDone])].sort(),
    activeDays: [...new Set([...a.activeDays, ...b.activeDays])].sort(),
    exams: [...new Map([...a.exams, ...b.exams].map((e) => [`${e.at}|${e.kind}`, e])).values()].sort((x, y) => time(x.at) - time(y.at)),
  };
}

/**
 * What the server and this browser should hold after a sync by account `uid`. Decided without
 * comparing device clocks:
 * - nothing on the server yet: this browser's copy;
 * - this browser was last synced with another account: the server copy (the other account's
 *   progress never flows into this one);
 * - a reset or import is waiting here: this copy replaces the server copy (`wipe`);
 * - this browser has never synced: its progress joins the server copy;
 * - the server has moved to a newer run (a reset or import elsewhere): the server copy;
 * - otherwise both are merged.
 */
export function reconcile(local: Progress, remote: Progress | null, uid: string): { next: Progress; wipe: boolean } {
  const own = (p: Progress): Progress => ({ ...p, owner: uid, resetPending: false });
  if (!remote) return { next: own(local), wipe: false };
  if (local.owner !== null && local.owner !== uid) return { next: own(remote), wipe: false };
  if (local.resetPending && local.owner === uid) return { next: own(local), wipe: true };
  if (local.owner === null) return { next: own(mergeProgress({ ...local, epoch: remote.epoch }, remote)), wipe: false };
  if (local.epoch !== remote.epoch) return { next: own(remote), wipe: false };
  return { next: own(mergeProgress(local, remote)), wipe: false };
}

/**
 * Folds a finished sync into what this browser holds now (it may have changed meanwhile).
 * Answers recorded during the sync are kept; a reset made during the sync stays pending.
 */
export function afterSync(current: Progress, synced: Progress): Progress {
  if (current.resetPending && current.epoch !== synced.epoch) return current;
  if (current.owner !== null && current.owner !== synced.owner) return synced;
  if (current.owner !== null && current.epoch !== synced.epoch) return synced;
  return { ...mergeProgress({ ...current, epoch: synced.epoch }, synced), owner: synced.owner };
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
  /** Bumped by every write; a write names the version it was based on (see sync_push). */
  version: number;
}
/** One row of public.card_state. The full card goes in `state`; the other columns are for queries. */
export interface CardRow {
  fact_id: string;
  state: unknown;
  mastery: string;
  reps: number;
  due_at: string | null;
  last_review_at: string | null;
}
/** One row of public.review_log. */
export interface LogRow {
  id: string;
  fact_id: string;
  at: string;
  correct: boolean;
  confidence: string;
  context: string;
  question_type: string;
  grade: number | null;
}

const cardRow = (c: CardState): CardRow => ({
  fact_id: c.factId,
  state: JSON.parse(JSON.stringify(c)),
  mastery: c.mastery,
  reps: c.reps,
  due_at: c.dueAt ? c.dueAt.toISOString() : null,
  last_review_at: c.lastReviewAt ? c.lastReviewAt.toISOString() : null,
});

/** Postgres returns timestamps in its own format; store them as ISO strings like the app does. */
const iso = (v: string | null) => (v ? new Date(v).toISOString() : null);

/** Rebuilds progress from database rows; anything malformed is dropped (see revive). No profile row means nothing is stored yet. */
export function fromRows(rows: { profile: ProfileRow | null; cards: Pick<CardRow, 'fact_id' | 'state'>[]; log: LogRow[] }, uid: string): Progress | null {
  const r = rows.profile;
  if (!r) return null;
  return revive({
    version: 1,
    epoch: r.epoch,
    owner: uid,
    profile: { goal: r.goal, examDate: r.exam_date, dailyMinutes: r.daily_minutes, onboarded: r.onboarded, updatedAt: iso(r.profile_updated_at) },
    cards: Object.fromEntries(rows.cards.map((c) => [c.fact_id, c.state])),
    log: rows.log
      .map((l) => ({ id: l.id, factId: l.fact_id, at: iso(l.at), correct: l.correct, confidence: l.confidence, context: l.context, questionType: l.question_type, grade: l.grade }))
      .sort((x, y) => time(x.at) - time(y.at)),
    confusions: r.confusions,
    lessonsDone: r.lessons_done,
    activeDays: r.active_days,
    exams: r.exams,
  });
}

/** The argument of the sync_push database function. */
export interface PushPayload {
  expected_version: number;
  wipe: boolean;
  profile: Omit<ProfileRow, 'user_id' | 'version'>;
  cards: CardRow[];
  log: LogRow[];
}

/**
 * The single atomic write that makes the server hold `next`, given what it held when read
 * (`remote`, at `version`): only cards and answers it does not have yet are sent.
 */
export function pushPayload(next: Progress, remote: Progress | null, version: number, wipe: boolean): PushPayload {
  const fresh = wipe || !remote;
  const before = new Map(Object.values(remote?.cards ?? {}).map((c) => [c.factId, JSON.stringify(cardRow(c).state)]));
  const seen = new Set((remote?.log ?? []).map((l) => l.id));
  return {
    expected_version: version,
    wipe,
    profile: {
      goal: next.profile.goal,
      exam_date: next.profile.examDate,
      daily_minutes: next.profile.dailyMinutes,
      onboarded: next.profile.onboarded,
      profile_updated_at: next.profile.updatedAt,
      epoch: next.epoch,
      lessons_done: next.lessonsDone,
      active_days: next.activeDays,
      confusions: next.confusions,
      exams: next.exams,
    },
    cards: Object.values(next.cards)
      .map(cardRow)
      .filter((c) => fresh || before.get(c.fact_id) !== JSON.stringify(c.state)),
    log: next.log
      .filter((l) => fresh || !seen.has(l.id))
      .map((l) => ({ id: l.id, fact_id: l.factId, at: l.at, correct: l.correct, confidence: l.confidence, context: l.context, question_type: l.questionType, grade: l.grade })),
  };
}
