'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DAY_MS, type Answer, type CardState } from '@gk-quest/memory-engine';
import { bn, MASTERY_LABEL } from '@/lib/bn.ts';
import { recordAnswer, vault, type Progress } from '@/lib/progress.ts';
import { advance, current, isFirstAnswer, startSession, type SessionState } from '@/lib/session.ts';
import { getProgress, getScheduler, setProgress, useHydrated } from '@/lib/store.ts';
import type { FactView } from '@/lib/types.ts';
import { Question } from './Question.tsx';

export type ReviewMode = 'due' | 'vault' | 'confusion' | 'new' | 'practice';
const MODES: readonly ReviewMode[] = ['due', 'vault', 'confusion', 'new', 'practice'];
const SESSION_MAX = 24;

/** Picks the cards for a session from the learner's progress. */
export function pickCards(mode: ReviewMode, pool: readonly FactView[], progress: Progress, now: Date, recall: (c: CardState) => number): string[] {
  const cards = progress.cards;
  const quiz = new Set(pool.filter((f) => f.quiz).map((f) => f.id));
  const seen = Object.values(cards).filter((c) => quiz.has(c.factId) && c.mastery !== 'not_started');
  if (mode === 'due')
    return seen
      .filter((c) => c.dueAt && c.dueAt.getTime() <= now.getTime())
      .sort((a, b) => recall(a) - recall(b))
      .slice(0, SESSION_MAX)
      .map((c) => c.factId);
  if (mode === 'new') return seen.filter((c) => c.reps === 0).slice(0, SESSION_MAX).map((c) => c.factId);
  if (mode === 'vault' || mode === 'confusion') {
    const v = vault(progress);
    const pairs = v.confusionPairs.flatMap((c) => [c.a, c.b]);
    const ids = mode === 'confusion' ? pairs : [...v.stubborn, ...v.wrong, ...pairs, ...v.lowConfidence];
    return [...new Set(ids)].filter((id) => quiz.has(id)).slice(0, SESSION_MAX);
  }
  // Practice: seen cards, least recently reviewed first.
  return seen
    .sort((a, b) => (a.lastReviewAt?.getTime() ?? 0) - (b.lastReviewAt?.getTime() ?? 0))
    .slice(0, 12)
    .map((c) => c.factId);
}

/** Card ids from the address (?ids=a,b), e.g. the cards a Daily Quest step planned; unknown ids are dropped. */
export function idsFromQuery(raw: string | null, pool: readonly FactView[]): string[] | null {
  if (!raw) return null;
  const quiz = new Set(pool.filter((f) => f.quiz).map((f) => f.id));
  const ids = [...new Set(raw.split(','))].filter((id) => quiz.has(id)).slice(0, SESSION_MAX);
  return ids.length ? ids : null;
}

export function ReviewSession({ pool }: { pool: FactView[] }) {
  const hydrated = useHydrated();
  const params = useSearchParams();
  const m = params.get('mode') as ReviewMode | null;
  const mode: ReviewMode = m && MODES.includes(m) ? m : 'due';
  const idsParam = params.get('ids');
  const ids = useMemo(() => idsFromQuery(idsParam, pool), [idsParam, pool]);
  const byId = useMemo(() => new Map(pool.map((f) => [f.id, f])), [pool]);
  const [session, setSession] = useState<SessionState | null>(null);
  const [step, setStep] = useState(0);
  const [changes, setChanges] = useState<{ id: string; from: string; to: string }[]>([]);
  const last = useRef<{ requeue: number | null; state: CardState | null; correct: boolean }>({ requeue: null, state: null, correct: true });

  useEffect(() => {
    if (!hydrated) return;
    let live = true;
    void getScheduler().then((s) => {
      if (!live) return;
      const now = new Date();
      const p = getProgress();
      const list = ids ?? pickCards(mode, pool, p, now, (c) => s.recall(c.memory, now));
      setSession(startSession(list));
    });
    return () => {
      live = false;
    };
  }, [hydrated, mode, pool, ids]);

  if (!session) return <div className="rounded-2xl bg-white p-4 text-muted">লোড হচ্ছে…</div>;

  const id = current(session);
  const total = session.answered.length + session.queue.filter((q) => !session.answered.includes(q)).length;

  if (!id) {
    if (session.answered.length === 0) return <Empty mode={mode} />;
    return (
      <section className="flex flex-col gap-3 rounded-2xl bg-white p-4">
        <h2 className="m-0 text-xl font-bold">সেশন শেষ</h2>
        <p className="m-0">
          {bn(session.answered.length)}টি কার্ড · প্রথমবারে সঠিক {bn(session.correct)}টি · ভুল {bn(session.wrong)}টি
        </p>
        {changes.length ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
            {changes.map((c) => (
              <li key={c.id}>
                {byId.get(c.id)?.prompt}: <span className="text-muted">{MASTERY_LABEL[c.from]}</span> → <b>{MASTERY_LABEL[c.to]}</b>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Link href="/today" className="inline-flex min-h-12 items-center rounded-xl bg-act px-4 font-semibold text-white">
            আজকের পাতায় ফিরুন
          </Link>
          <Link href="/review/vault" className="inline-flex min-h-12 items-center rounded-xl border border-navy px-4 font-semibold">
            মেমোরি ভল্ট দেখুন
          </Link>
        </div>
      </section>
    );
  }

  const fact = byId.get(id)!;
  const onAnswered = async (a: Answer) => {
    const s = await getScheduler();
    const before = getProgress().cards[id]?.mastery ?? 'not_started';
    let r!: ReturnType<typeof recordAnswer>;
    setProgress((p) => {
      r = recordAnswer(p, id, a, new Date(), s, isFirstAnswer(session, id));
      return r.progress;
    });
    last.current = { requeue: r.requeueAfter, state: r.state, correct: a.correct };
    if (r.state.mastery !== before) setChanges((c) => [...c.filter((x) => x.id !== id), { id, from: before, to: r.state.mastery }]);
  };
  const describeNext = () => {
    const { requeue, state, correct } = last.current;
    if (!correct) return `ভুল উত্তর: এই সেশনে ${bn(requeue ?? 4)}টি কার্ড পরে আবার আসবে। ভল্টে যোগ হলো।`;
    if (!state?.dueAt) return '';
    const days = Math.max(0, Math.round((state.dueAt.getTime() - Date.now()) / DAY_MS));
    return `পরের রিভিশন: ${days < 1 ? 'আজই আবার' : `প্রায় ${bn(days)} দিন পর`} · অবস্থা: ${MASTERY_LABEL[state.mastery]}`;
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 text-sm text-muted">
        <span>
          {bn(Math.min(session.answered.length + 1, total))} / {bn(total)}
        </span>
        <div className="h-1.5 flex-1 rounded bg-sand" aria-hidden="true">
          <div className="h-1.5 rounded bg-gold" style={{ width: `${(session.answered.length / Math.max(1, total)) * 100}%` }} />
        </div>
      </div>
      <Question
        key={`${id}-${step}`}
        fact={fact}
        pool={pool}
        context="review"
        seed={step}
        onAnswered={onAnswered}
        describeNext={describeNext}
        onNext={() => {
          setSession((s) => (s ? advance(s, last.current.correct, last.current.requeue) : s));
          setStep((n) => n + 1);
        }}
      />
    </div>
  );
}

function Empty({ mode }: { mode: ReviewMode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white p-4">
      <h2 className="m-0 text-lg font-bold">{mode === 'due' ? 'এখন কোনো কার্ড বাকি নেই' : mode === 'vault' ? 'ভল্ট খালি' : 'অনুশীলনের মতো কার্ড নেই'}</h2>
      <p className="m-0 text-muted">
        {mode === 'due' ? 'পরের রিভিশনের সময় হলে কার্ডগুলো এখানে আসবে। চাইলে আগে শেখা কার্ড অনুশীলন করতে পারেন।' : 'কোনো পাঠ পড়লে তার কার্ডগুলো এখানে আসবে।'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href="/review?mode=new" className="inline-flex min-h-12 items-center rounded-xl border border-navy px-4 font-semibold">
          নতুন শেখা কার্ড
        </Link>
        <Link href="/review?mode=practice" className="inline-flex min-h-12 items-center rounded-xl border border-navy px-4 font-semibold">
          অনুশীলন
        </Link>
        <Link href="/learn" className="inline-flex min-h-12 items-center rounded-xl bg-act px-4 font-semibold text-white">
          পাঠে যান
        </Link>
      </div>
    </section>
  );
}
