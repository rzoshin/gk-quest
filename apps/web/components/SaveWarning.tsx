'use client';
import Link from 'next/link';
import { useSaveFailed } from '@/lib/store.ts';

/** Shown while the browser refuses to store progress, so the learner knows it will not survive a reload. */
export function SaveWarning() {
  const failed = useSaveFailed();
  if (!failed) return null;
  return (
    <p role="alert" className="m-0 rounded-xl border border-[#b91c1c] bg-[#fef2f2] px-3 py-2 text-sm text-[#7f1d1d]">
      এই ব্রাউজারে অগ্রগতি সংরক্ষণ করা যাচ্ছে না (স্টোরেজ পূর্ণ বা বন্ধ)। পাতা বন্ধ করলে আজকের অগ্রগতি হারাবে।{' '}
      <Link href="/settings" className="underline">
        ফাইল হিসেবে নামিয়ে রাখুন
      </Link>
    </p>
  );
}
