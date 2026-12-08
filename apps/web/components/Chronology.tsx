'use client';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { bn } from '@/lib/bn.ts';
import { hash } from '@/lib/questions.ts';

export interface ChronoEvent {
  year: number;
  when: string;
  label: string;
  facts: string[];
}

/** Events linked to the given facts, or all of them when fewer than n are linked. */
export function focusEvents(events: readonly ChronoEvent[], factIds: readonly string[], n: number): readonly ChronoEvent[] {
  const want = new Set(factIds);
  const linked = events.filter((e) => e.facts.some((f) => want.has(f)));
  return new Set(linked.map((e) => e.year)).size >= n ? linked : events;
}

/** Picks n events with distinct years, in a seeded shuffled order. */
export function pickEvents(events: readonly ChronoEvent[], n: number, seed: number): ChronoEvent[] {
  const seen = new Set<number>();
  const distinct = [...events].sort((a, b) => (hash(a.label + seed) % 997) - (hash(b.label + seed) % 997)).filter((e) => (seen.has(e.year) ? false : (seen.add(e.year), true)));
  return distinct.slice(0, n);
}

export function Chronology({ events }: { events: ChronoEvent[] }) {
  const [seed, setSeed] = useState(1);
  // A Daily Quest challenge passes the facts studied recently (?ids=a,b); prefer their events.
  const idsParam = useSearchParams().get('ids');
  const focus = useMemo(() => focusEvents(events, idsParam ? idsParam.split(',') : [], 4), [events, idsParam]);
  const round = useMemo(() => pickEvents(focus, 4, seed), [focus, seed]);
  const [order, setOrder] = useState<number[]>([]);
  const checked = order.length === round.length;
  const correct = [...round].sort((a, b) => a.year - b.year);
  const right = checked && order.every((idx, i) => round[idx]!.year === correct[i]!.year);
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[15px]">ঘটনাগুলো আগে থেকে পরে সাজাতে একে একে চাপুন।</p>
      <div className="flex flex-col gap-2">
        {round.map((e, i) => {
          const pos = order.indexOf(i);
          return (
            <button
              key={e.label}
              type="button"
              disabled={pos >= 0 || checked}
              onClick={() => setOrder((o) => [...o, i])}
              className={`flex min-h-[52px] items-center gap-3 rounded-xl border px-3 text-left text-[16px] ${pos >= 0 ? 'border-teal bg-[#e6f4f3]' : 'border-line bg-white'}`}
            >
              <span className="flex size-7 flex-none items-center justify-center rounded-full bg-navy text-sm text-paper">{pos >= 0 ? bn(pos + 1) : ''}</span>
              <span className="flex-1">{e.label}</span>
              {checked ? <span className="text-[13px] text-muted">{e.when}</span> : null}
            </button>
          );
        })}
      </div>
      {checked ? (
        <section className="flex flex-col gap-2 rounded-2xl bg-white p-4" role="status">
          <b className={right ? 'text-[#15803d]' : 'text-[#b91c1c]'}>{right ? 'সঠিক ক্রম!' : 'ক্রমটি ঠিক হয়নি। সঠিক ক্রম:'}</b>
          {!right ? (
            <ol className="m-0 pl-5">
              {correct.map((e) => (
                <li key={e.label}>
                  {e.when}: {e.label}
                </li>
              ))}
            </ol>
          ) : null}
          <button
            type="button"
            className="min-h-12 rounded-xl bg-act font-semibold text-white"
            onClick={() => {
              setSeed((s) => s + 1);
              setOrder([]);
            }}
          >
            আরেকটি
          </button>
        </section>
      ) : order.length ? (
        <button type="button" className="self-start text-sm underline" onClick={() => setOrder([])}>
          আবার শুরু
        </button>
      ) : null}
    </div>
  );
}
