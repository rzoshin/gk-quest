import { normAnswer } from './bn.ts';
import type { FactView } from './types.ts';

export interface Mcq {
  factId: string;
  prompt: string;
  options: { text: string; factId: string | null; correct: boolean }[];
}

/** Small deterministic hash, so a card shows the same options within a session. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function shuffle<T>(xs: T[], seed: number): T[] {
  const a = [...xs];
  let s = seed || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Rough shape of an answer, so a date is never offered among names and vice versa. */
export function answerShape(answer: string): 'time' | 'latin' | 'text' {
  if (/[০-৯0-9]|শতক|শতাব্দী|অব্দ|সাল|যুগ/.test(answer)) return 'time';
  const latin = (answer.match(/[A-Za-z]/g) ?? []).length;
  return latin > answer.replace(/\s/g, '').length / 2 ? 'latin' : 'text';
}

/**
 * A 4-option MCQ for a fact. Wrong options are the answers of other quizzable facts with the
 * same answer shape, same kind first (confusable facts first, then the same lesson, module, rest),
 * so no option is invented.
 * Returns null when fewer than 3 distinct wrong options exist.
 */
export function buildMcq(fact: FactView, pool: readonly FactView[], seed = 0): Mcq | null {
  const right = normAnswer(fact.answer);
  const taken = new Set([right, ...fact.accept.map(normAnswer)]);
  const rank = (f: FactView) =>
    fact.confusableWith.includes(f.id) || f.confusableWith.includes(fact.id) ? 0 : f.lesson === fact.lesson ? 1 : f.module === fact.module ? 2 : 3;
  const shape = answerShape(fact.answer);
  const others = pool.filter((f) => f.id !== fact.id && f.quiz && answerShape(f.answer) === shape);
  // Same kind first; other kinds of the same shape only fill what is missing.
  const candidates = [
    ...shuffle(others.filter((f) => f.kind === fact.kind), hash(fact.id) + seed).sort((a, b) => rank(a) - rank(b)),
    ...shuffle(others.filter((f) => f.kind !== fact.kind), hash(fact.id) + seed).sort((a, b) => rank(a) - rank(b)),
  ];
  const wrong: FactView[] = [];
  for (const c of candidates) {
    const n = normAnswer(c.answer);
    if (taken.has(n) || c.answer.length > fact.answer.length * 3 + 20) continue;
    taken.add(n);
    wrong.push(c);
    if (wrong.length === 3) break;
  }
  if (wrong.length < 3) return null;
  const options = shuffle(
    [{ text: fact.answer, factId: null as string | null, correct: true }, ...wrong.map((w) => ({ text: w.answer, factId: w.id, correct: false }))],
    hash(fact.id) * 7 + seed,
  );
  return { factId: fact.id, prompt: fact.prompt, options };
}

/** Checks a typed answer against the accepted answers (NFC, ignoring spaces and punctuation). */
export function checkTyped(input: string, answers: readonly string[]): boolean {
  const n = normAnswer(input);
  return n.length > 0 && answers.some((a) => normAnswer(a) === n);
}
