'use client';
import { useMemo, useRef, useState } from 'react';
import type { Answer, Confidence } from '@gk-quest/memory-engine';
import { bn } from '@/lib/bn.ts';
import { buildMcq, checkTyped } from '@/lib/questions.ts';
import type { FactView } from '@/lib/types.ts';
import { AskedBadges, FlagNote, Sources } from './bits.tsx';

const OPT = 'flex min-h-[52px] w-full items-center gap-2 rounded-xl px-3.5 text-left text-[17px]';

/**
 * One review question for a fact: a 4-option MCQ when enough same-kind answers exist,
 * otherwise typed recall. After a right answer it asks for confidence; then it reports.
 */
export function Question({
  fact,
  pool,
  context,
  seed = 0,
  onAnswered,
  onNext,
  nextLabel = 'পরের কার্ড',
  describeNext,
}: {
  fact: FactView;
  pool: readonly FactView[];
  context: Answer['context'];
  seed?: number;
  onAnswered: (a: Answer) => void | Promise<void>;
  onNext: () => void;
  nextLabel?: string;
  /** Text about when the card comes back, shown after scheduling. */
  describeNext?: () => string;
}) {
  const mcq = useMemo(() => buildMcq(fact, pool, seed), [fact, pool, seed]);
  const shownAt = useRef(Date.now());
  const [picked, setPicked] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const [typedResult, setTypedResult] = useState<boolean | null>(null);
  const [latency, setLatency] = useState(0);
  const [done, setDone] = useState(false);

  const answered = mcq ? picked !== null : typedResult !== null;
  const correct = mcq ? picked !== null && mcq.options[picked]!.correct : typedResult === true;
  const chosen = mcq && picked !== null ? mcq.options[picked]! : null;
  const chosenFact = chosen?.factId ? pool.find((f) => f.id === chosen.factId) : undefined;

  const finish = async (confidence: Confidence) => {
    const a: Answer = {
      correct,
      confidence,
      latencyMs: latency,
      questionType: mcq ? 'mcq' : 'typed_recall',
      context,
      ...(chosen?.factId ? { chosenFactId: chosen.factId } : {}),
    };
    await onAnswered(a);
    setDone(true);
  };

  const pick = (i: number) => {
    if (answered) return;
    setLatency(Date.now() - shownAt.current);
    setPicked(i);
    if (!mcq!.options[i]!.correct) void finishWrong(i);
  };
  const finishWrong = async (i: number) => {
    const opt = mcq!.options[i]!;
    await onAnswered({ correct: false, confidence: 'sure', latencyMs: Date.now() - shownAt.current, questionType: 'mcq', context, ...(opt.factId ? { chosenFactId: opt.factId } : {}) });
    setDone(true);
  };
  const check = async () => {
    if (!typed.trim()) return;
    const ok = checkTyped(typed, [fact.answer, ...fact.accept]);
    setLatency(Date.now() - shownAt.current);
    setTypedResult(ok);
    if (!ok) {
      await onAnswered({ correct: false, confidence: 'sure', latencyMs: Date.now() - shownAt.current, questionType: 'typed_recall', context });
      setDone(true);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <section className="flex flex-col gap-3 rounded-2xl bg-white p-[18px] shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
        <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
          পাঠ {bn(fact.lesson)} <AskedBadges asked={fact.asked} />
        </div>
        <h2 className="m-0 text-[21px] leading-snug font-bold">{fact.prompt}</h2>
        {mcq ? (
          <div className="flex flex-col gap-2" role="group" aria-label="উত্তর বাছুন">
            {mcq.options.map((o, i) => {
              let cls = `${OPT} border border-line bg-white`;
              let badge = '';
              if (answered && o.correct) {
                cls = `${OPT} border-2 border-[#15803d] bg-[#e7f5ec] text-[#14532d]`;
                badge = 'সঠিক';
              } else if (answered && i === picked) {
                cls = `${OPT} border-2 border-[#b91c1c] bg-[#fdecec] text-[#7f1d1d]`;
                badge = 'আপনার উত্তর';
              }
              return (
                <button key={i} type="button" className={cls} disabled={answered} onClick={() => pick(i)}>
                  <span className="flex-1">{o.text}</span>
                  {badge ? <span className="text-[13px] font-semibold">{badge}</span> : null}
                </button>
              );
            })}
          </div>
        ) : (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void check();
            }}
          >
            <label className="sr-only" htmlFor={`typed-${fact.id}`}>
              উত্তর
            </label>
            <input
              id={`typed-${fact.id}`}
              value={typed}
              disabled={answered}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="উত্তর লিখুন"
              autoComplete="off"
              className="min-h-12 min-w-0 flex-1 rounded-xl border border-line px-3 text-[17px]"
            />
            <button type="submit" disabled={answered} className="min-h-12 rounded-xl bg-act px-4 font-semibold text-white disabled:opacity-50">
              যাচাই
            </button>
          </form>
        )}
      </section>

      {answered ? (
        <section className="flex flex-col gap-2 rounded-2xl bg-white p-4 text-[15px] leading-normal">
          <p className="m-0" role="status">
            <b className={correct ? 'text-[#15803d]' : 'text-[#b91c1c]'}>{correct ? 'সঠিক।' : `সঠিক উত্তর: ${fact.answer}`}</b> {fact.statement}
          </p>
          {!correct && chosenFact ? (
            <p className="m-0 text-sm text-muted">
              “{chosen!.text}” আসলে: {chosenFact.statement}
            </p>
          ) : null}
          <FlagNote fact={fact} />
          <Sources sources={fact.sources} />
        </section>
      ) : null}

      {answered && correct && !done ? (
        <section className="flex flex-col gap-2">
          <div className="text-[15px] font-semibold">উত্তরটা কতটা নিশ্চিত ছিলেন?</div>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={() => void finish('sure')} className="min-h-12 rounded-xl border border-navy bg-navy text-paper">
              নিশ্চিত
            </button>
            <button type="button" onClick={() => void finish('unsure')} className="min-h-12 rounded-xl border border-navy bg-white text-navy">
              অনিশ্চিত
            </button>
            <button type="button" onClick={() => void finish('guessed')} className="min-h-12 rounded-xl border border-navy bg-white text-navy">
              আন্দাজে
            </button>
          </div>
        </section>
      ) : null}

      {done ? <NextBar text={describeNext?.() ?? ''} label={nextLabel} onNext={onNext} /> : null}
    </div>
  );
}

function NextBar({ text, label, onNext }: { text: string; label: string; onNext: () => void }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-2xl bg-navy p-4 text-paper">
      {text ? <div className="text-[15px]">{text}</div> : null}
      <button type="button" onClick={onNext} autoFocus className="min-h-12 rounded-xl bg-act text-[17px] font-semibold text-white">
        {label}
      </button>
    </section>
  );
}
