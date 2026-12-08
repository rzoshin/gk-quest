'use client';
import Link from 'next/link';
import { bn, MASTERY_LABEL } from '@/lib/bn.ts';
import { useHydrated, useProgress } from '@/lib/store.ts';

/** Lessons of a module with the learner's read state and card states. */
export function LessonList({ slug, lessons }: { slug: string; lessons: { id: string; title: string; summary: string; factIds: string[]; asked: number }[] }) {
  const p = useProgress();
  const hydrated = useHydrated();
  return (
    <ol className="m-0 flex list-none flex-col gap-3 p-0">
      {lessons.map((l) => {
        const done = hydrated && p.lessonsDone.includes(l.id);
        const states = l.factIds.map((id) => p.cards[id]?.mastery ?? 'not_started');
        const strong = states.filter((s) => s === 'recalling' || s === 'retained' || s === 'mastered').length;
        return (
          <li key={l.id}>
            <Link href={`/learn/${slug}/${l.id}`} className="flex gap-3 rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
              <span className={`flex h-9 min-w-12 items-center justify-center rounded-lg px-2 font-bold ${done ? 'bg-teal text-white' : 'bg-sand'}`}>{bn(l.id)}</span>
              <span className="flex flex-1 flex-col gap-0.5">
                <b className="text-[17px] leading-snug">{l.title}</b>
                <span className="text-sm text-muted">{l.summary}</span>
                <span className="text-[13px] text-muted">
                  {bn(l.factIds.length)}টি কার্ড
                  {l.asked ? ` · ${bn(l.asked)}টি বিসিএসে প্রশ্ন এসেছে` : ''}
                  {done ? ` · পড়া হয়েছে · ${bn(strong)}টি ${MASTERY_LABEL.recalling} বা তার বেশি` : ''}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
