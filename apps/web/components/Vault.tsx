'use client';
import Link from 'next/link';
import { bn } from '@/lib/bn.ts';
import { vault } from '@/lib/progress.ts';
import { useHydrated, useProgress } from '@/lib/store.ts';
import type { FactView } from '@/lib/types.ts';

const SHELVES = [
  ['wrong', 'ভুল', 'শেষবার ভুল হয়েছে'],
  ['lowConfidence', 'কম আত্মবিশ্বাস', 'সঠিক, কিন্তু অনিশ্চিত বা আন্দাজে'],
  ['stubborn', 'একগুঁয়ে তথ্য', '৩ বা তার বেশিবার ভুল'],
] as const;

export function Vault({ facts }: { facts: FactView[] }) {
  const p = useProgress();
  const hydrated = useHydrated();
  if (!hydrated) return null;
  const byId = new Map(facts.map((f) => [f.id, f]));
  const v = vault(p);
  const any = v.wrong.length + v.lowConfidence.length + v.stubborn.length + v.confusionPairs.length;
  return (
    <>
      {any ? (
        <Link href="/review?mode=vault" className="flex min-h-12 items-center justify-center rounded-xl bg-act text-[17px] font-semibold text-white">
          ভল্টের কার্ড অনুশীলন করুন
        </Link>
      ) : (
        <p className="rounded-2xl bg-white p-4 text-muted">ভল্ট এখন খালি। রিভিশনে কোনো উত্তর ভুল হলে বা অনিশ্চিত হলে তা এখানে জমা হবে।</p>
      )}
      {SHELVES.map(([key, title, hint]) =>
        v[key].length ? (
          <section key={key} className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
            <h2 className="m-0 text-base font-bold">
              {title} ({bn(v[key].length)})
            </h2>
            <p className="mt-0 mb-2 text-[13px] text-muted">{hint}</p>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[15px]">
              {v[key].map((id) => {
                const f = byId.get(id);
                return f ? (
                  <li key={id}>
                    {f.prompt} <b>{f.answer}</b>
                  </li>
                ) : null;
              })}
            </ul>
          </section>
        ) : null,
      )}
      {v.confusionPairs.length ? (
        <section className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
          <h2 className="m-0 mb-2 text-base font-bold">বিভ্রান্তি জোড়া ({bn(v.confusionPairs.length)})</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[15px]">
            {v.confusionPairs.map((c) => (
              <li key={c.a + c.b} className="rounded-xl bg-paper p-2">
                <div>{byId.get(c.a)?.statement}</div>
                <div className="text-muted">বনাম</div>
                <div>{byId.get(c.b)?.statement}</div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
