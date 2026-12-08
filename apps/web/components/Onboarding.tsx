'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Profile } from '@/lib/progress.ts';
import { progressGeneration, setProgress, useHydrated, useProgress } from '@/lib/store.ts';

/** Goal, exam date and daily time. The form starts from the saved profile once the browser store is read. */
export function Onboarding() {
  const p = useProgress();
  const hydrated = useHydrated();
  if (!hydrated) return <div className="rounded-2xl bg-white p-4 text-muted">লোড হচ্ছে…</div>;
  // Keyed on the generation so a reset or import refills the form.
  return <ProfileForm key={progressGeneration()} initial={p.profile} />;
}

function ProfileForm({ initial }: { initial: Profile }) {
  const router = useRouter();
  const [goal, setGoal] = useState(initial.goal);
  const [examDate, setExamDate] = useState(initial.examDate ?? '');
  const [minutes, setMinutes] = useState(initial.dailyMinutes);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setProgress((x) => ({ ...x, profile: { goal, examDate: goal === 'bcs' && examDate ? examDate : null, dailyMinutes: minutes, onboarded: true, updatedAt: new Date().toISOString() } }));
        router.push('/today');
      }}
    >
      <fieldset className="m-0 flex flex-col gap-2 rounded-2xl border-0 bg-white p-4">
        <legend className="float-left mb-2 text-lg font-bold">আপনার লক্ষ্য</legend>
        {(
          [
            ['bcs', 'বিসিএস প্রিলিমিনারি', 'বিগত প্রশ্নে আসা তথ্য আগে, আর পরীক্ষার তারিখ ধরে রিভিশন।'],
            ['general', 'সাধারণ জ্ঞান', 'নিজের গতিতে শেখা, পরীক্ষার চাপ ছাড়া।'],
          ] as const
        ).map(([v, label, hint]) => (
          <label key={v} className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${goal === v ? 'border-2 border-teal bg-[#e6f4f3]' : 'border-line'}`}>
            <input type="radio" name="goal" value={v} checked={goal === v} onChange={() => setGoal(v)} className="mt-1.5 size-4 accent-teal" />
            <span>
              <b>{label}</b>
              <br />
              <span className="text-sm text-muted">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {goal === 'bcs' ? (
        <div className="flex flex-col gap-1.5 rounded-2xl bg-white p-4">
          <label htmlFor="exam" className="text-lg font-bold">
            পরীক্ষার তারিখ (ঐচ্ছিক)
          </label>
          <input id="exam" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} className="min-h-12 rounded-xl border border-line px-3 text-[17px]" />
          <span className="text-sm text-muted">তারিখ দিলে কোনো কার্ডের রিভিশন পরীক্ষার পরে পড়বে না, আর শেষ ১৪ দিনে রিভিশন আরও ঘন হবে।</span>
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5 rounded-2xl bg-white p-4">
        <label htmlFor="minutes" className="text-lg font-bold">
          প্রতিদিন কত মিনিট?
        </label>
        <select id="minutes" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="min-h-12 rounded-xl border border-line px-3 text-[17px]">
          {[10, 15, 20, 30, 45].map((m) => (
            <option key={m} value={m}>
              {m.toLocaleString('bn-BD')} মিনিট
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="min-h-12 rounded-xl bg-act text-[17px] font-semibold text-white">
        সংরক্ষণ করে শুরু করুন
      </button>
    </form>
  );
}
