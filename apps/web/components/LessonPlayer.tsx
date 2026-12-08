'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { Confidence } from '@gk-quest/memory-engine';
import { bn } from '@/lib/bn.ts';
import { finishReading, recordAnswer } from '@/lib/progress.ts';
import { checkTyped } from '@/lib/questions.ts';
import { getScheduler, setProgress } from '@/lib/store.ts';
import type { FactView, LessonView } from '@/lib/types.ts';
import { AskedBadges, Figure, FlagNote, Prose, Sources } from './bits.tsx';

export function LessonPlayer({ lesson }: { lesson: LessonView }) {
  const [part, setPart] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const facts = new Map(lesson.facts.map((f) => [f.id, f]));
  const total = lesson.chunks.length;
  const inRecall = part >= total;
  const visible = showAll ? lesson.chunks : lesson.chunks.slice(part, part + 1);

  const go = (n: number) => {
    if (n >= total) setProgress((p) => finishReading(p, lesson.id, lesson.facts.filter((f) => f.quiz).map((f) => f.id)));
    setPart(n);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-sm text-muted">
        <span>{inRecall ? 'দ্রুত স্মরণ' : `অংশ ${bn(part + 1)} / ${bn(total)}`}</span>
        {!inRecall ? (
          <button type="button" className="min-h-11 underline" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'এক এক করে দেখুন' : 'সব অংশ একসাথে'}
          </button>
        ) : null}
      </div>

      {!inRecall &&
        visible.map((c) => (
          <div key={c.id} className="flex flex-col gap-4">
            <section className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
              <h2 className="m-0 mb-1 text-lg font-bold text-teal">{c.title}</h2>
              <Prose text={c.body} />
              <h3 className="mt-3 mb-1.5 text-[15px] font-bold">মূল তথ্য</h3>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {c.facts.map((id) => (
                  <FactRow key={id} fact={facts.get(id)!} />
                ))}
              </ul>
            </section>
            {c.figures.map((f) => (
              <Figure key={f.id} fig={f} />
            ))}
          </div>
        ))}

      {!inRecall ? (
        <div className="flex gap-2">
          {part > 0 && !showAll ? (
            <button type="button" onClick={() => go(part - 1)} className="min-h-12 flex-1 rounded-xl border border-navy bg-white font-semibold">
              আগের অংশ
            </button>
          ) : null}
          <button type="button" onClick={() => go(showAll ? total : part + 1)} className="min-h-12 flex-[2] rounded-xl bg-act text-[17px] font-semibold text-white">
            {showAll || part + 1 === total ? 'দ্রুত স্মরণে যান' : 'পরের অংশ'}
          </button>
        </div>
      ) : (
        <QuickRecall lesson={lesson} facts={facts} />
      )}
    </div>
  );
}

function FactRow({ fact }: { fact: FactView }) {
  return (
    <li>
      <details className={`rounded-xl border px-3 py-2 ${fact.quiz ? 'border-[#e7e1d4] bg-[#fffdf8]' : 'border-[#f0b49a] bg-[#fff5ef]'}`}>
        <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-2 gap-y-1 text-[15px] leading-snug">
          <span className="font-bold text-teal">•</span>
          <span className="flex-1">{fact.statement}</span>
          <AskedBadges asked={fact.asked} />
        </summary>
        <div className="mt-2 flex flex-col gap-1.5 text-sm">
          <div>
            <span className="text-muted">প্রশ্ন:</span> {fact.prompt} <span className="text-muted">উত্তর:</span> <b>{fact.answer}</b>
          </div>
          <FlagNote fact={fact} />
          <Sources sources={fact.sources} />
        </div>
      </details>
    </li>
  );
}

function QuickRecall({ lesson, facts }: { lesson: LessonView; facts: Map<string, FactView> }) {
  const [i, setI] = useState(0);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<boolean | null>(null);
  const [needConf, setNeedConf] = useState(false);
  const shownAt = useRef(Date.now());
  /** Time from showing the prompt to checking the typed answer (not including the confidence tap). */
  const latency = useRef(0);
  const [score, setScore] = useState(0);
  const items = lesson.quickRecall.filter((q) => facts.get(q.fact)?.quiz);
  const q = items[i];
  useEffect(() => {
    shownAt.current = Date.now();
  }, [i]);

  const record = async (correct: boolean, confidence: Confidence) => {
    const s = await getScheduler();
    const answer = { correct, confidence, latencyMs: latency.current, questionType: 'typed_recall', context: 'lesson', quickRecall: true } as const;
    setProgress((p) => recordAnswer(p, q!.fact, answer, new Date(), s, true).progress);
  };

  if (!q)
    return (
      <section className="flex flex-col gap-3 rounded-2xl bg-white p-4">
        <h2 className="m-0 text-xl font-bold">পাঠ শেষ</h2>
        <p className="m-0">
          {bn(lesson.facts.filter((f) => f.quiz).length)}টি কার্ড এখন আপনার রিভিশনে আছে। দ্রুত স্মরণে {bn(score)} / {bn(items.length)} সঠিক।
        </p>
        <div className="flex flex-wrap gap-2">
          {lesson.next ? (
            <Link href={`/learn/${lesson.moduleSlug}/${lesson.next.id}`} className="inline-flex min-h-12 items-center rounded-xl bg-act px-4 font-semibold text-white">
              পরের পাঠ: {lesson.next.title}
            </Link>
          ) : null}
          <Link href="/review?mode=new" className="inline-flex min-h-12 items-center rounded-xl border border-navy px-4 font-semibold">
            এই কার্ডগুলো অনুশীলন করুন
          </Link>
        </div>
      </section>
    );

  const fact = facts.get(q.fact)!;
  return (
    <section className="flex flex-col gap-2.5 rounded-2xl bg-navy p-4 text-paper">
      <div className="text-[13px] font-semibold tracking-wide text-gold">
        দ্রুত স্মরণ · {bn(i + 1)} / {bn(items.length)}
      </div>
      <form
        className="flex flex-col gap-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (result !== null || !typed.trim()) return;
          const ok = checkTyped(typed, [...q.answers, fact.answer, ...fact.accept]);
          latency.current = Date.now() - shownAt.current;
          setResult(ok);
          if (ok) setNeedConf(true);
          else void record(false, 'sure');
        }}
      >
        <label htmlFor="recall" className="text-[17px] leading-snug font-semibold">
          {q.prompt}
        </label>
        <div className="flex gap-2">
          <input
            id="recall"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            disabled={result !== null}
            placeholder="উত্তর লিখুন"
            autoComplete="off"
            className="min-h-12 min-w-0 flex-1 rounded-xl border border-[#3a4a63] bg-[#17263d] px-3 text-[17px] text-paper"
          />
          <button type="submit" disabled={result !== null} className="min-h-12 rounded-xl bg-act px-4 font-semibold text-white disabled:opacity-50">
            যাচাই
          </button>
        </div>
      </form>
      {result === false ? <div className="text-[15px] text-[#fca5a5]">সঠিক উত্তর: {q.answers[0]}। কার্ডটি শিগগির রিভিশনে আসবে।</div> : null}
      {needConf ? (
        <div className="flex flex-col gap-2">
          <div className="text-[15px] text-[#86efac]">সঠিক! উত্তরটা কতটা নিশ্চিত ছিলেন?</div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['sure', 'নিশ্চিত'],
                ['unsure', 'অনিশ্চিত'],
                ['guessed', 'আন্দাজে'],
              ] as const
            ).map(([c, label]) => (
              <button
                key={c}
                type="button"
                className="min-h-12 rounded-xl border border-paper/60 text-paper"
                onClick={() => {
                  void record(true, c);
                  setNeedConf(false);
                  if (c !== 'guessed') setScore((n) => n + 1);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {result !== null && !needConf ? (
        <button
          type="button"
          autoFocus
          className="min-h-12 rounded-xl bg-act font-semibold text-white"
          onClick={() => {
            setI((n) => n + 1);
            setTyped('');
            setResult(null);
          }}
        >
          {i + 1 < items.length ? 'পরের প্রশ্ন' : 'শেষ করুন'}
        </button>
      ) : null}
    </section>
  );
}
