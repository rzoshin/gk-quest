export type ActivityKind = 'reviews' | 'weak_prerequisite' | 'confusion' | 'next_lesson' | 'module_test';

export interface Candidate {
  id: string;
  kind: ActivityKind;
  /** Each feature is scaled to 0–1 by the caller. */
  overdue?: number;
  weakPrereq?: number;
  confusion?: number;
  nextLesson?: number;
  bcsFreq?: number;
}

/** Starting weights from the spec; to be tuned in Phase 7 against real review logs. */
export const WEIGHTS = { overdue: 3, weakPrereq: 2, confusion: 1.5, nextLesson: 1, bcsFreq: 0.5 } as const;

export function scoreCandidate(c: Candidate, goal: 'bcs' | 'general'): number {
  const f = (x: number | undefined) => Math.max(0, Math.min(1, x ?? 0));
  return (
    WEIGHTS.overdue * f(c.overdue) +
    WEIGHTS.weakPrereq * f(c.weakPrereq) +
    WEIGHTS.confusion * f(c.confusion) +
    WEIGHTS.nextLesson * f(c.nextLesson) +
    (goal === 'bcs' ? WEIGHTS.bcsFreq * f(c.bcsFreq) : 0)
  );
}

/** Highest-scoring candidate becomes the dashboard's main button. Ties break by id. */
export function recommend(candidates: readonly Candidate[], goal: 'bcs' | 'general'): Candidate | null {
  let best: { c: Candidate; s: number } | null = null;
  for (const c of candidates) {
    const s = scoreCandidate(c, goal);
    if (!best || s > best.s || (s === best.s && c.id < best.c.id)) best = { c, s };
  }
  return best?.c ?? null;
}
