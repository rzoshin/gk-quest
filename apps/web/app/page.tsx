import Link from 'next/link';
import { allFacts, modules } from '@/lib/content.ts';
import { bn } from '@/lib/bn.ts';

export default function Home() {
  const mods = modules();
  const facts = allFacts();
  const ready = mods.filter((m) => m.lessons.length);
  const asked = new Set(facts.flatMap((f) => f.asked.map((a) => a.bcs)));
  return (
    <div className="min-h-dvh">
      <header className="bg-navy text-paper">
        <div className="mx-auto max-w-3xl px-5 pt-5 pb-10">
          <div className="font-brand text-[15px] font-semibold tracking-wider">GK QUEST</div>
          <h1 className="mt-8 mb-3 text-[32px] leading-tight font-bold">বাংলাদেশ বিষয়াবলি, মনে থাকার মতো করে</h1>
          <p className="m-0 max-w-xl text-lg opacity-90">
            বিসিএস প্রিলিমিনারির জন্য: লেকচার স্লাইডের প্রতিটি তথ্য উৎসসহ, প্রতিদিনের কোয়েস্টে স্পেসড রিপিটিশন, আর বিগত প্রশ্নের সাথে মিলিয়ে মডেল টেস্ট।
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/start" className="inline-flex min-h-12 items-center rounded-xl bg-act px-5 text-[17px] font-semibold text-white">
              শুরু করুন
            </Link>
            <Link href="/learn" className="inline-flex min-h-12 items-center rounded-xl border border-paper/50 px-5 text-[17px] font-semibold">
              কোর্স দেখুন
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-5 py-6">
        <section className="grid grid-cols-3 gap-3 text-center">
          {[
            [bn(facts.length), 'তথ্য কার্ড'],
            [bn(ready.reduce((n, m) => n + m.lessons.length, 0)), 'পাঠ চালু'],
            [bn(asked.size), 'বিসিএসের প্রশ্নের সাথে যুক্ত'],
          ].map(([n, l]) => (
            <div key={l} className="rounded-2xl bg-white p-3 shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
              <div className="text-2xl font-bold">{n}</div>
              <div className="text-sm text-muted">{l}</div>
            </div>
          ))}
        </section>
        <section className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,27,45,0.08)]">
          <h2 className="m-0 mb-2 text-lg font-bold">কীভাবে কাজ করে</h2>
          <ol className="m-0 flex flex-col gap-2 pl-5">
            <li>ছোট ছোট অংশে পাঠ পড়ুন, মানচিত্র আর সময়রেখাসহ। প্রতিটি তথ্যের পাশে স্লাইডের পৃষ্ঠা নম্বর থাকে।</li>
            <li>পাঠ শেষে দ্রুত স্মরণে উত্তর লিখুন, আর বলুন কতটা নিশ্চিত ছিলেন।</li>
            <li>প্রতিদিনের কোয়েস্ট ঠিক করে কোন কার্ড কবে আবার আসবে, যাতে ভুলে যাওয়ার আগেই রিভিশন হয়।</li>
            <li>৩০ নম্বরের মডেল টেস্টে বিসিএসের মতো নেগেটিভ মার্কিং; ভুলগুলো মেমোরি ভল্টে যায়।</li>
          </ol>
        </section>
        <p className="text-sm text-muted">
          এখন চালু: {ready.map((m) => m.title).join(', ')}। বাকি {bn(mods.length - ready.length)}টি মডিউল ধাপে ধাপে আসছে। অগ্রগতি এই ব্রাউজারেই সংরক্ষিত থাকে।
        </p>
      </main>
    </div>
  );
}
