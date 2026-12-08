'use client';
import { useState } from 'react';
import { revive } from '@/lib/progress.ts';
import { replaceProgress, resetProgress, useProgress } from '@/lib/store.ts';
import { Account } from './Account.tsx';
import { Onboarding } from './Onboarding.tsx';

export function Settings() {
  const p = useProgress();
  const [msg, setMsg] = useState('');
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <Onboarding />
      <Account />
      <section className="flex flex-col gap-2 rounded-2xl bg-white p-4">
        <h2 className="m-0 text-lg font-bold">আপনার ডেটা</h2>
        <p className="m-0 text-sm text-muted">অগ্রগতি এই ব্রাউজারে সংরক্ষিত থাকে। অন্য ডিভাইসে নিতে ফাইল হিসেবে নামিয়ে সেখানে তুলুন।</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="min-h-12 rounded-xl border border-navy px-4 font-semibold"
            onClick={() => {
              const url = URL.createObjectURL(new Blob([JSON.stringify(p)], { type: 'application/json' }));
              const a = document.createElement('a');
              a.href = url;
              a.download = 'gk-quest-progress.json';
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            ফাইল নামান
          </button>
          <label className="inline-flex min-h-12 cursor-pointer items-center rounded-xl border border-navy px-4 font-semibold">
            ফাইল তুলুন
            <input
              type="file"
              accept="application/json"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  // revive() refuses anything that is not GK Quest progress and drops malformed entries.
                  const data = revive(JSON.parse(await f.text()));
                  setMsg(replaceProgress(data) ? 'অগ্রগতি তোলা হয়েছে।' : 'অগ্রগতি তোলা হয়েছে, কিন্তু এই ব্রাউজারে সংরক্ষণ করা গেল না।');
                } catch {
                  setMsg('ফাইলটি পড়া গেল না। এটি GK Quest থেকে নামানো অগ্রগতির ফাইল কি না দেখুন।');
                } finally {
                  e.target.value = '';
                }
              }}
            />
          </label>
          {confirm ? (
            <button
              type="button"
              className="min-h-12 rounded-xl bg-[#b91c1c] px-4 font-semibold text-white"
              onClick={() => {
                resetProgress();
                setConfirm(false);
                setMsg('সব অগ্রগতি মুছে ফেলা হয়েছে।');
              }}
            >
              নিশ্চিত, মুছে ফেলুন
            </button>
          ) : (
            <button type="button" className="min-h-12 rounded-xl border border-[#b91c1c] px-4 font-semibold text-[#b91c1c]" onClick={() => setConfirm(true)}>
              সব অগ্রগতি মুছুন
            </button>
          )}
        </div>
        {msg ? (
          <p className="m-0 text-sm" role="status">
            {msg}
          </p>
        ) : null}
      </section>
    </>
  );
}
