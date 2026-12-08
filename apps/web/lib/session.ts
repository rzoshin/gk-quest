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
  const queue = requeueAfter !== null ? [...rest.slice(0, requeueAfter), id, ...rest.slice(requeueAfter)] : rest;
  return {
    queue,
    done: requeueAfter === null ? [...s.done, id] : s.done,
    answered: first ? [...s.answered, id] : s.answered,
    correct: s.correct + (first && correct ? 1 : 0),
    wrong: s.wrong + (first && !correct ? 1 : 0),
  };
}
