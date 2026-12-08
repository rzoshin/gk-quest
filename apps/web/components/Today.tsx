'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { buildDailyQuest, lessonMastery, moduleMastery, type MemoryScheduler, type QuestPlan } from '@gk-quest/memory-engine';
import { bn, minutesLabel } from '@/lib/bn.ts';
import { streak, vault } from '@/lib/progress.ts';
import { getScheduler, useHydrated, useProgress } from '@/lib/store.ts';

export interface TodayLesson {
  id: string;
  title: string;
  href: string;
  firstChunk: string;
  factIds: string[];
}
export interface TodayModule {
  id: number;
  title: string;
  lessons: { id: string; factIds: string[] }[];
}

const BAR = ['#0E7C7B', '#15803D', '#1D4ED8', '#7C3AED'];

export function Today({ lessons, modules, bcsLinked, quizIds }: { lessons: TodayLesson[]; modules: TodayModule[]; bcsLinked: string[]; quizIds: string[] }) {
  const p = useProgress();
  const hydrated = useHydrated();
  const [sched, setSched] = useState<MemoryScheduler | null>(null);
  useEffect(() => {
    void getScheduler().then(setSched);
  }, []);
  if (!hydrated || !sched) return <div className="rounded-2xl bg-white p-4 text-muted">লোড হচ্ছে…</div>;

  const now = new Date();
  const linked = new Set(bcsLinked);
  const quiz = new Set(quizIds);
  const cards = Object.values(p.cards).filter((c) => quiz.has(c.factId) && c.mastery !== 'not_started');
  const v = vault(p);
  const nextLesson = lessons.find((l) => !p.lessonsDone.includes(l.id)) ?? null;
  const plan: QuestPlan = buildDailyQuest({
    now,
    goal: p.profile.goal,
    dailyMinutes: p.profile.dailyMinutes,
    cards: cards.map((c) => ({ factId: c.factId, dueAt: c.dueAt, lastReviewAt: c.lastReviewAt, recall: sched.recall(c.memory, now), bcsLinked: linked.has(c.factId) })),
    vaultItem: v.stubborn[0] ?? v.wrong[0] ?? null,
    nextChunkId: nextLesson?.firstChunk ?? null,
    recentConfusions: v.confusionPairs.length > 0,
  });
  const daysLeft = p.profile.examDate ? Math.ceil((new Date(`${p.profile.examDate}T00:00:00`).getTime() - now.getTime()) / 86_400_000) : null;

  // Each step opens exactly the cards (or challenge) the plan picked.
  const ids = (list: readonly string[]) => encodeURIComponent(list.join(','));
  const stepView = plan.steps.map((s) => {
    if (s.kind === 'reviews') return { label: `রিভিশন: ${bn(s.factIds.length)}টি কার্ড`, href: `/review?ids=${ids(s.factIds)}`, seconds: s.seconds };
    if (s.kind === 'vault') return { label: 'ভল্ট: আগে ভুল হওয়া একটি তথ্য', href: `/review?mode=vault&ids=${ids([s.factId])}`, seconds: s.seconds };
    if (s.kind === 'new_chunk') return { label: `নতুন: পাঠ ${bn(nextLesson!.id)}, ${nextLesson!.title}`, href: nextLesson!.href, seconds: s.seconds };
    if (s.mode === 'chronology') return { label: 'চ্যালেঞ্জ: কালানুক্রম সাজান', href: `/practice/chronology?ids=${ids(s.factIds)}`, seconds: s.seconds };
    return { label: 'চ্যালেঞ্জ: বিভ্রান্তি জোড়া', href: '/review?mode=confusion', seconds: s.seconds };
  });
  const first = stepView[0];

  const recallOf = (id: string) => {
    const c = p.cards[id];
    return { recall: c ? sched.recall(c.memory, now) : 0, formatsPassed: c?.formatsPassed.length ?? 0 };
  };
  const modRows = modules.map((m, i) => {
    // Only quizzable facts are cards; held facts (open flags) are not counted against the learner.
    const ls = m.lessons.map((l) => {
      const cardIds = l.factIds.filter((id) => quiz.has(id));
      return { mastery: lessonMastery(cardIds.map(recallOf)), cardCount: cardIds.length };
    });
    return { title: m.title, pct: moduleMastery(ls), color: BAR[i % BAR.length]! };
  });

  return (
    <>
      <div className="-mt-1 flex flex-wrap gap-2 text-[13px]">
        {p.profile.goal === 'bcs' ? (
          <span className="rounded-full bg-white px-3 py-1 shadow-sm">BCS প্রিলি{daysLeft !== null && daysLeft >= 0 ? ` · ${bn(daysLeft)} দিন বাকি` : ''}</span>
        ) : (
          <span className="rounded-full bg-white px-3 py-1 shadow-sm">সাধারণ জ্ঞান</span>
        )}
        <span className="rounded-full bg-white px-3 py-1 shadow-sm">আজ {bn(plan.dueCount)}টি কার্ড বাকি</span>
        <span className="rounded-full bg-white px-3 py-1 shadow-sm">{bn(streak(p, now))} দিনের ধারা</span>
        {!p.profile.onboarded ? (
          <Link href="/start" className="rounded-full bg-gold px-3 py-1 font-semibold text-navy">
            লক্ষ্য ঠিক করুন
          </Link>
        ) : null}
      </div>

      <section className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
        <div className="flex items-baseline justify-between">
          <h2 className="m-0 text-lg font-bold">{bn(p.profile.dailyMinutes)} মিনিটের পরিকল্পনা</h2>
          <span className="text-[13px] text-muted">{plan.catchUpDay ? 'আজ শুধু জমে থাকা রিভিশন' : `${bn(stepView.length)}টি ধাপ`}</span>
        </div>
        {stepView.length ? (
          <ol className="m-0 flex list-none flex-col gap-2.5 p-0 text-[15px]">
            {stepView.map((s, i) => (
              <li key={i}>
                <Link href={s.href} className="flex items-center gap-2.5">
                  <span className="flex size-[26px] flex-none items-center justify-center rounded-full bg-navy text-[13px] text-paper">{bn(i + 1)}</span>
                  <span className="flex-1">{s.label}</span>
                  <span className="text-[13px] text-muted">{minutesLabel(s.seconds)}</span>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className="m-0 text-muted">আজকের সব কাজ শেষ। চাইলে পরীক্ষা দিন বা আগের কার্ড অনুশীলন করুন।</p>
        )}
        {first ? (
          <Link href={first.href} className="flex min-h-12 items-center justify-center rounded-xl bg-act text-[17px] font-semibold text-white">
            কোয়েস্ট শুরু করুন
          </Link>
        ) : (
          <Link href="/review?mode=practice" className="flex min-h-12 items-center justify-center rounded-xl border border-navy text-[17px] font-semibold">
            অনুশীলন করুন
          </Link>
        )}
      </section>

      <section className="flex flex-col gap-2.5 rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
        <h2 className="m-0 text-base font-bold">মডিউল অনুযায়ী দক্ষতা</h2>
        {modRows.map((m) => (
          <div key={m.title} className="flex flex-col gap-1">
            <div className="flex justify-between text-sm">
              <span>{m.title}</span>
              <span className="text-muted">{bn(Math.round(m.pct * 100))}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded bg-sand">
              <div className="h-2 rounded" style={{ width: `${m.pct * 100}%`, background: m.color }} />
            </div>
          </div>
        ))}
      </section>

      <Link href="/review/vault" className="flex flex-col gap-2.5 rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
        <h2 className="m-0 text-base font-bold">মেমোরি ভল্ট</h2>
        <div className="grid grid-cols-4 gap-2 text-center">
          {(
            [
              [v.wrong.length, 'ভুল'],
              [v.lowConfidence.length, 'কম আত্মবিশ্বাস'],
              [v.stubborn.length, 'একগুঁয়ে'],
              [v.confusionPairs.length, 'বিভ্রান্তি জোড়া'],
            ] as const
          ).map(([n, l]) => (
            <div key={l} className="rounded-xl bg-paper px-1 py-2">
              <div className="text-xl font-bold">{bn(n)}</div>
              <div className="text-xs text-muted">{l}</div>
            </div>
          ))}
        </div>
      </Link>
    </>
  );
}
