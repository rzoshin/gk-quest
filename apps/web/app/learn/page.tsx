import type { Metadata } from 'next';
import Link from 'next/link';
import { Shell } from '@/components/Shell.tsx';
import { bn } from '@/lib/bn.ts';
import { modules } from '@/lib/content.ts';

export const metadata: Metadata = { title: 'কোর্স' };

export default function LearnPage() {
  const mods = modules();
  return (
    <Shell title="কোর্স" kicker={`${bn(mods.length)}টি মডিউল · লেকচার স্লাইড থেকে`}>
      <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
        {mods.map((m) => {
          const inner = (
            <>
              <span className={`flex size-10 flex-none items-center justify-center rounded-xl font-bold ${m.slug ? 'bg-teal text-white' : 'bg-sand text-muted'}`}>{bn(m.id)}</span>
              <span className="flex flex-1 flex-col">
                <b className="text-[17px] leading-snug">{m.title}</b>
                <span className="text-[13px] text-muted">{m.slug ? `${bn(m.lessons.length)}টি পাঠ · ${bn(m.lessons.reduce((n, l) => n + l.factIds.length, 0))}টি কার্ড` : `${bn(m.plannedLessons)}টি পাঠ · শীঘ্রই আসছে`}</span>
              </span>
            </>
          );
          return (
            <li key={m.id}>
              {m.slug ? (
                <Link href={`/learn/${m.slug}`} className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
                  {inner}
                </Link>
              ) : (
                <div className="flex items-center gap-3 rounded-2xl bg-white/60 p-3.5" aria-disabled="true">
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="text-sm text-muted">
        মানচিত্র আর সময়রেখা আলাদা করে দেখতে: <Link className="underline" href="/explore">এক্সপ্লোর</Link> · উৎসের তালিকা: <Link className="underline" href="/sources">উৎস</Link>
      </p>
    </Shell>
  );
}
