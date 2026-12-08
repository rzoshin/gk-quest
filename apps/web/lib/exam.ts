import { buildMcq, hash, type Mcq } from './questions.ts';
import type { FactView } from './types.ts';

export interface ExamConfig {
  items: number;
  minutes: number;
  negative: number;
}

export const FULL_MOCK: ExamConfig = { items: 30, minutes: 18, negative: 0.5 };

/**
 * Picks exam items. Facts asked in past BCS exams are drawn first (most-asked first, ties
 * broken by the seed), then the rest in seeded order. Only quizzable facts with a valid MCQ.
 */
export function buildExam(pool: readonly FactView[], cfg: ExamConfig, seed: number): Mcq[] {
  const quizzable = pool.filter((f) => f.quiz);
  const order = [...quizzable].sort((a, b) => b.asked.length - a.asked.length || (hash(a.id + seed) % 1000) - (hash(b.id + seed) % 1000));
  // Mix: half from past-question facts (if there are that many), the rest from everything else.
  const asked = order.filter((f) => f.asked.length > 0).slice(0, Math.ceil(cfg.items / 2));
  const rest = order.filter((f) => !asked.includes(f)).sort((a, b) => (hash(a.id + seed) % 1000) - (hash(b.id + seed) % 1000));
  const out: Mcq[] = [];
  for (const f of [...asked, ...rest]) {
    const q = buildMcq(f, quizzable, seed);
    if (q) out.push(q);
    if (out.length === cfg.items) break;
  }
  return out.sort((a, b) => (hash(a.factId + seed + 'o') % 1000) - (hash(b.factId + seed + 'o') % 1000));
}

export interface ExamResult {
  score: number;
  correct: number;
  wrong: number;
  skipped: number;
}

export function scoreExam(items: readonly Mcq[], picks: Readonly<Record<string, number | undefined>>, cfg: ExamConfig): ExamResult {
  let correct = 0;
  let wrong = 0;
  for (const q of items) {
    const p = picks[q.factId];
    if (p === undefined) continue;
    if (q.options[p]?.correct) correct++;
    else wrong++;
  }
  return { score: correct - wrong * cfg.negative, correct, wrong, skipped: items.length - correct - wrong };
}
