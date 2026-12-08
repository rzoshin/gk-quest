/**
 * A review session queue. Wrong answers come back after N other items (the engine's requeue rule);
 * only the first answer to each card moves the schedule.
 */
export interface SessionState {
  queue: string[];
  done: string[];
  answered: string[];
  correct: number;
  wrong: number;
}

export const startSession = (ids: readonly string[]): SessionState => ({ queue: [...ids], done: [], answered: [], correct: 0, wrong: 0 });

export const current = (s: SessionState) => s.queue[0] ?? null;

export const isFirstAnswer = (s: SessionState, id: string) => !s.answered.includes(id);

export function advance(s: SessionState, correct: boolean, requeueAfter: number | null): SessionState {
  const [id, ...rest] = s.queue;
  if (id === undefined) return s;
  const first = isFirstAnswer(s, id);
  // A missed card comes back after others; if it was the last one, there is nothing to space it with,
  // so the session ends and the card stays due (it is already in the Vault) instead of repeating at once.
  const requeue = requeueAfter !== null && rest.length > 0;
  const queue = requeue ? [...rest.slice(0, requeueAfter), id, ...rest.slice(requeueAfter)] : rest;
  return {
    queue,
    done: requeue ? s.done : [...s.done, id],
    answered: first ? [...s.answered, id] : s.answered,
    correct: s.correct + (first && correct ? 1 : 0),
    wrong: s.wrong + (first && !correct ? 1 : 0),
  };
}
