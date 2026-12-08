'use client';
import { useEffect, useState } from 'react';
import { lessonMastery, MASTERY_STATES, type MemoryScheduler } from '@gk-quest/memory-engine';
import { bn, MASTERY_LABEL } from '@/lib/bn.ts';
import { getScheduler, useHydrated, useProgress } from '@/lib/store.ts';

const COLORS: Record<string, string> = {
  not_started: '#d8cfbe',
  learning: '#f5c46b',
  understood: '#1d4ed8',
  recalling: '#15803d',
  retained: '#0e7c7b',
  mastered: '#0f1b2d',
};

export function ProgressView({ lessons, quizIds }: { lessons: { id: string; title: string; factIds: string[] }[]; quizIds: string[] }) {
  const p = useProgress();
  const hydrated = useHydrated();
  const [s, setS] = useState<MemoryScheduler | null>(null);
  useEffect(() => {
    void getScheduler().then(setS);
  }, []);
  if (!hydrated || !s) return null;
  const now = new Date();
  // Only quizzable facts are cards; held facts are left out of every count.
  const quiz = new Set(quizIds);
  const all = lessons.flatMap((l) => l.factIds).filter((id) => quiz.has(id));
  const counts = Object.fromEntries(MASTERY_STATES.map((m) => [m, 0])) as Record<string, number>;
  for (const id of all) counts[p.cards[id]?.mastery ?? 'not_started']!++;
  const reviews = p.log.filter((l) => l.grade !== null);
  const right = reviews.filter((l) => l.correct).length;
  return (
    <>
      <section className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
        <h2 className="m-0 mb-2 text-base font-bold">কার্ডের অবস্থা</h2>
        <div className="flex h-4 overflow-hidden rounded" role="img" aria-label="মাস্টারি অবস্থা অনুযায়ী কার্ডের ভাগ">
          {MASTERY_STATES.map((m) => (counts[m] ? <div key={m} style={{ width: `${(counts[m]! / all.length) * 100}%`, background: COLORS[m] }} /> : null))}
        </div>
        <ul className="mt-2 mb-0 grid list-none grid-cols-2 gap-1 p-0 text-sm sm:grid-cols-3">
          {MASTERY_STATES.map((m) => (
            <li key={m} className="flex items-center gap-1.5">
              <i className="inline-block size-3 rounded-sm" style={{ background: COLORS[m] }} aria-hidden="true" />
              {MASTERY_LABEL[m]}: {bn(counts[m]!)}
            </li>
          ))}
        </ul>
      </section>
      <section className="grid grid-cols-3 gap-2 text-center">
        {(
          [
            [bn(reviews.length), 'রিভিশন'],
            [reviews.length ? `${bn(Math.round((right / reviews.length) * 100))}%` : '—', 'সঠিকতা'],
            [bn(p.activeDays.length), 'সক্রিয় দিন'],
          ] as const
        ).map(([n, l]) => (
          <div key={l} className="rounded-2xl bg-white p-3">
            <div className="text-xl font-bold">{n}</div>
            <div className="text-xs text-muted">{l}</div>
          </div>
        ))}
      </section>
      <section className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
        <h2 className="m-0 text-base font-bold">পাঠ অনুযায়ী দক্ষতা</h2>
        <p className="m-0 text-[13px] text-muted">স্মরণের সম্ভাবনা আর কত ধরনের প্রশ্নে পেরেছেন, দুটো মিলিয়ে। রিভিশন না করলে ধীরে ধীরে কমে।</p>
        {lessons.map((l) => {
          const m = lessonMastery(l.factIds.filter((id) => quiz.has(id)).map((id) => ({ recall: p.cards[id] ? s.recall(p.cards[id]!.memory, now) : 0, formatsPassed: p.cards[id]?.formatsPassed.length ?? 0 })));
          return (
            <div key={l.id} className="grid grid-cols-[minmax(0,1fr)_6rem_2.5rem] items-center gap-2 text-sm">
              <span className="truncate">
                {bn(l.id)} {l.title}
              </span>
              <div className="h-2 rounded bg-sand">
                <div className="h-2 rounded bg-teal" style={{ width: `${m * 100}%` }} />
              </div>
              <span className="text-right text-muted">{bn(Math.round(m * 100))}%</span>
            </div>
          );
        })}
      </section>
      {p.exams.length ? (
        <section className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
          <h2 className="m-0 mb-2 text-base font-bold">পরীক্ষার ফল</h2>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
            {[...p.exams].reverse().map((e) => (
              <li key={e.at} className="flex justify-between">
                <span>{new Date(e.at).toLocaleDateString('bn-BD')}</span>
                <b>
                  {bn(e.score)} / {bn(e.outOf)}
                </b>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
