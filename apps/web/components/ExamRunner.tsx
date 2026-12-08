'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { bn } from '@/lib/bn.ts';
import { buildExam, scoreExam, type ExamConfig } from '@/lib/exam.ts';
import { logUnscheduled, recordAnswer } from '@/lib/progress.ts';
import { getScheduler, progressGeneration, setProgress } from '@/lib/store.ts';
import type { FactView } from '@/lib/types.ts';
import { Sources } from './bits.tsx';

const TESTS: { key: string; name: string; cfg: ExamConfig; hint: string }[] = [
  { key: 'mock', name: 'পূর্ণ মডেল টেস্ট', cfg: { items: 30, minutes: 18, negative: 0.5 }, hint: '৩০টি প্রশ্ন · ১৮ মিনিট · ভুলে ০.৫ কাটা' },
  { key: 'drill', name: 'মিশ্র অনুশীলন', cfg: { items: 10, minutes: 0, negative: 0 }, hint: '১০টি প্রশ্ন · সময়ের চাপ নেই' },
];

export function ExamRunner({ pool, lessonTitles }: { pool: FactView[]; lessonTitles: Record<string, string> }) {
  const [test, setTest] = useState<(typeof TESTS)[number] | null>(null);
  const [negative, setNegative] = useState(true);
  const [seed, setSeed] = useState(0);
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [phase, setPhase] = useState<'answering' | 'saving' | 'done'>('answering');
  const [saveError, setSaveError] = useState<string | null>(null);
  const submitted = phase === 'done';
  const busy = useRef(false);
  const [tab, setTab] = useState<'wrong' | 'skipped'>('wrong');
  const cfg = test ? { ...test.cfg, negative: negative ? test.cfg.negative : 0 } : null;
  const items = useMemo(() => (test ? buildExam(pool, test.cfg, seed) : []), [pool, test, seed]);
  const byId = useMemo(() => new Map(pool.map((f) => [f.id, f])), [pool]);

  useEffect(() => {
    if (!endsAt || phase !== 'answering') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [endsAt, phase]);

  /**
   * Scores and saves the exam. The results appear only once it is saved; a reset or import made
   * while saving cancels it. Wrong answers lapse their cards (that is unambiguous); right answers
   * are only logged, since an exam collects no confidence or per-item time to schedule them with.
   */
  const submit = async () => {
    if (busy.current || phase !== 'answering' || !cfg || !test) return;
    busy.current = true;
    setPhase('saving');
    setSaveError(null);
    const gen = progressGeneration();
    try {
      const s = await getScheduler();
      if (gen !== progressGeneration()) {
        // Progress was reset or replaced meanwhile: drop this exam rather than write into the new data.
        setPhase('answering');
        setTest(null);
        return;
      }
      const at = new Date();
      const r = scoreExam(items, picks, cfg);
      const ok = setProgress((p0) => {
        let p = p0;
        for (const q of items) {
          const pick = picks[q.factId];
          if (pick === undefined) continue;
          const o = q.options[pick]!;
          const chosen = o.factId ? { chosenFactId: o.factId } : {};
          p = o.correct
            ? logUnscheduled(p, q.factId, { correct: true, questionType: 'mcq', context: 'exam' }, at)
            : recordAnswer(p, q.factId, { correct: false, confidence: 'sure', latencyMs: 0, questionType: 'mcq', context: 'exam', ...chosen }, at, s, true).progress;
        }
        return { ...p, exams: [...p.exams, { at: at.toISOString(), kind: test.key, outOf: items.length, ...r }] };
      });
      if (!ok) setSaveError('ফল এই ব্রাউজারে সংরক্ষণ করা গেল না (স্টোরেজ পূর্ণ বা বন্ধ)। এই পাতা বন্ধ করলে ফল হারাবে।');
      setPhase('done');
      window.scrollTo({ top: 0 });
    } catch {
      setSaveError('ফল সংরক্ষণ করা গেল না। আবার জমা দিন।');
      setPhase('answering');
    } finally {
      busy.current = false;
    }
  };

  const remaining = endsAt ? Math.max(0, endsAt - now) : null;
  useEffect(() => {
    if (remaining === 0 && phase === 'answering' && !saveError) void submit();
  });

  if (!test || !cfg)
    return (
      <div className="flex flex-col gap-3">
        {TESTS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setTest(t);
              setSeed(Date.now() % 100000);
              setPicks({});
              setPhase('answering');
              setSaveError(null);
              setEndsAt(t.cfg.minutes ? Date.now() + t.cfg.minutes * 60_000 : null);
            }}
            className="flex flex-col items-start gap-0.5 rounded-2xl bg-white p-4 text-left shadow-[0_1px_2px_rgba(15,27,45,0.08)]"
          >
            <b className="text-lg">{t.name}</b>
            <span className="text-sm text-muted">{t.hint}</span>
          </button>
        ))}
        <label className="flex min-h-12 items-center gap-3 rounded-2xl bg-white px-4">
          <input type="checkbox" checked={negative} onChange={(e) => setNegative(e.target.checked)} className="size-5 accent-teal" />
          মডেল টেস্টে নেগেটিভ মার্কিং (ভুলে ০.৫ কাটা)
        </label>
        <p className="m-0 text-sm text-muted">প্রশ্ন আসে চালু থাকা মডিউলগুলো থেকে; বিগত বিসিএসে আসা তথ্য আগে বাছাই হয়। বিতর্কিত তথ্য পরীক্ষায় আসে না।</p>
      </div>
    );

  if (submitted) {
    const r = scoreExam(items, picks, cfg);
    const byLesson = new Map<string, { right: number; total: number }>();
    for (const q of items) {
      const l = byId.get(q.factId)!.lesson;
      const row = byLesson.get(l) ?? { right: 0, total: 0 };
      row.total++;
      if (q.options[picks[q.factId] ?? -1]?.correct) row.right++;
      byLesson.set(l, row);
    }
    const wrongItems = items.filter((q) => picks[q.factId] !== undefined && !q.options[picks[q.factId]!]!.correct);
    const skipped = items.filter((q) => picks[q.factId] === undefined);
    return (
      <div className="flex flex-col gap-3">
        {saveError ? (
          <p role="alert" className="m-0 rounded-xl border border-[#b91c1c] bg-[#fef2f2] px-3 py-2 text-sm text-[#7f1d1d]">
            {saveError}
          </p>
        ) : null}
        <section className="flex items-end justify-between rounded-2xl bg-navy p-4 text-paper">
          <div>
            <div className="text-sm opacity-85">{test.name}</div>
            <div className="text-[40px] leading-none font-bold">
              {bn(r.score)}
              <span className="text-xl font-medium opacity-80"> / {bn(items.length)}</span>
            </div>
          </div>
          <div className="flex gap-3 text-center text-[13px]">
            <div>
              <div className="text-lg font-bold text-[#86efac]">{bn(r.correct)}</div>সঠিক
            </div>
            <div>
              <div className="text-lg font-bold text-[#fca5a5]">{bn(r.wrong)}</div>ভুল
            </div>
            <div>
              <div className="text-lg font-bold">{bn(r.skipped)}</div>বাদ
            </div>
          </div>
        </section>
        <section className="flex flex-col gap-1.5 rounded-2xl bg-white p-3.5" aria-label="পাঠ অনুযায়ী ফল">
          {[...byLesson.entries()].map(([l, row]) => (
            <div key={l} className="grid grid-cols-[minmax(0,10rem)_1fr_2.5rem] items-center gap-2 text-[13px]">
              <span className="truncate">
                {bn(l)} {lessonTitles[l]}
              </span>
              <div className="h-2 rounded bg-sand">
                <div className="h-2 rounded bg-teal" style={{ width: `${(row.right / row.total) * 100}%` }} />
              </div>
              <span className="text-right text-muted">
                {bn(row.right)}/{bn(row.total)}
              </span>
            </div>
          ))}
        </section>
        <div role="tablist" className="flex gap-2">
          {(['wrong', 'skipped'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`min-h-11 flex-1 rounded-xl border ${tab === t ? 'border-navy bg-navy text-paper' : 'border-line bg-white'}`}
            >
              {t === 'wrong' ? `ভুলগুলো (${bn(wrongItems.length)})` : `বাদ দেওয়া (${bn(skipped.length)})`}
            </button>
          ))}
        </div>
        {(tab === 'wrong' ? wrongItems : skipped).map((q) => {
          const f = byId.get(q.factId)!;
          const yours = picks[q.factId] !== undefined ? q.options[picks[q.factId]!]! : null;
          const yoursFact = yours?.factId ? byId.get(yours.factId) : undefined;
          return (
            <article key={q.factId} className="flex flex-col gap-1 rounded-xl bg-white px-3 py-2 text-sm leading-snug">
              <div className="text-[15px] font-semibold">{q.prompt}</div>
              <div>
                {yours ? <span className="font-semibold text-[#b91c1c]">✕ {yours.text}</span> : null}
                {yours ? ' · ' : ''}
                <span className="font-semibold text-[#15803d]">✓ {f.answer}</span>
              </div>
              {yoursFact ? <div className="text-muted">“{yours!.text}”: {yoursFact.statement}</div> : null}
              <Sources sources={f.sources} />
            </article>
          );
        })}
        <Link href="/review?mode=vault" className="flex min-h-12 items-center justify-center rounded-xl bg-act font-semibold text-white">
          ভুলগুলো ভল্টে গেছে · এখন অনুশীলন করুন
        </Link>
        <button type="button" onClick={() => setTest(null)} className="min-h-12 rounded-xl border border-navy bg-white font-semibold">
          আরেকটি পরীক্ষা
        </button>
      </div>
    );
  }

  const answered = Object.keys(picks).length;
  return (
    <div className="flex flex-col gap-3">
      <div className="sticky top-0 z-10 -mx-4 flex items-center justify-between bg-paper/95 px-4 py-2 text-sm backdrop-blur">
        <span>
          {bn(answered)} / {bn(items.length)} উত্তর দেওয়া
        </span>
        {remaining !== null ? (
          <span className={`font-bold ${remaining < 60_000 ? 'text-[#b91c1c]' : ''}`} role="timer" aria-live="off">
            {bn(Math.floor(remaining / 60000))}:{bn(String(Math.floor((remaining % 60000) / 1000)).padStart(2, '০'))}
          </span>
        ) : null}
      </div>
      {items.map((q, i) => (
        <fieldset key={q.factId} className="m-0 flex flex-col gap-2 rounded-2xl border-0 bg-white p-4">
          <legend className="float-left mb-1 text-[17px] font-semibold">
            {bn(i + 1)}. {q.prompt}
          </legend>
          {q.options.map((o, j) => (
            <label key={j} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 ${picks[q.factId] === j ? 'border-2 border-teal bg-[#e6f4f3]' : 'border-line'}`}>
              <input type="radio" name={q.factId} checked={picks[q.factId] === j} onChange={() => setPicks((p) => ({ ...p, [q.factId]: j }))} className="size-4 accent-teal" />
              {o.text}
            </label>
          ))}
          {picks[q.factId] !== undefined ? (
            <button
              type="button"
              className="self-start text-sm text-muted underline"
              onClick={() =>
                setPicks((p) => {
                  const n = { ...p };
                  delete n[q.factId];
                  return n;
                })
              }
            >
              উত্তর মুছুন
            </button>
          ) : null}
        </fieldset>
      ))}
      {saveError ? (
        <p role="alert" className="m-0 text-sm text-[#b91c1c]">
          {saveError}
        </p>
      ) : null}
      <button
        type="button"
        disabled={phase === 'saving'}
        onClick={() => void submit()}
        className="min-h-12 rounded-xl bg-act text-[17px] font-semibold text-white disabled:opacity-60"
      >
        {phase === 'saving' ? 'জমা হচ্ছে…' : 'জমা দিন'}
      </button>
    </div>
  );
}
