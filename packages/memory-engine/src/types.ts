/** Confidence the learner taps after answering. */
export type Confidence = 'sure' | 'unsure' | 'guessed';

/** FSRS grades, in the same order as ts-fsrs's Rating (1–4). */
export const Grade = { Again: 1, Hard: 2, Good: 3, Easy: 4 } as const;
export type Grade = (typeof Grade)[keyof typeof Grade];

/** The six mastery states, in order. */
export const MASTERY_STATES = [
  'not_started',
  'learning',
  'understood',
  'recalling',
  'retained',
  'mastered',
] as const;
export type MasteryState = (typeof MASTERY_STATES)[number];

export type QuestionType =
  | 'mcq'
  | 'typed_recall'
  | 'true_false'
  | 'fact_detective'
  | 'sequence'
  | 'match'
  | 'map_pin'
  | 'fill_blank'
  | 'identify_person'
  | 'confusion_pair';

/** Where an answer was given. Quick Recall (quickRecall: true) inside a lesson is the only route to "understood". */
export type AnswerContext = 'lesson' | 'quest' | 'review' | 'arena' | 'exam';

export interface Answer {
  correct: boolean;
  confidence: Confidence;
  latencyMs: number;
  questionType: QuestionType;
  context: AnswerContext;
  /** True for the lesson's Quick Recall check, the only answer that can move a card to "understood". */
  quickRecall?: boolean;
  /** The fact the learner's chosen wrong option belongs to, when known (feeds confusion pairs). */
  chosenFactId?: string;
}

/**
 * Opaque memory state owned by the scheduler adapter (ts-fsrs card fields).
 * The engine never reads inside it, so the scheduler can be swapped.
 */
export type MemoryState = Readonly<Record<string, unknown>>;

/** Per-learner, per-fact state. Mirrors the card_state table. */
export interface CardState {
  factId: string;
  memory: MemoryState | null;
  dueAt: Date | null;
  lastReviewAt: Date | null;
  reps: number;
  /** Wrong or Guessed answers that counted for scheduling. */
  lapses: number;
  mastery: MasteryState;
  formatsPassed: QuestionType[];
  /** Lapse flags of the most recent scheduled reviews, newest last (at most 2 kept). */
  recentLapses: boolean[];
  leech: boolean;
  /** Last scheduled answer, used for Memory Vault shelves. */
  lastOutcome: 'wrong' | 'low_confidence' | 'confident' | null;
}

export interface ExamSettings {
  /** Exam date; intervals never end after it, and retention rises in the final 14 days. */
  examDate: Date;
}

export const DAY_MS = 86_400_000;

/** Dates reloaded from JSON or a database arrive as ISO strings; accept both. */
export function toDate(v: Date | string): Date;
export function toDate(v: Date | string | null | undefined): Date | null;
export function toDate(v: Date | string | null | undefined): Date | null {
  if (v === null || v === undefined) return null;
  return v instanceof Date ? v : new Date(v);
}
