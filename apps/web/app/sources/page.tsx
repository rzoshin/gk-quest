import type { Metadata } from 'next';
import { Shell } from '@/components/Shell.tsx';
import { bn } from '@/lib/bn.ts';
import { sourceDocs } from '@/lib/content.ts';

export const metadata: Metadata = { title: 'উৎস' };

export default function SourcesPage() {
  const docs = sourceDocs();
  return (
    <Shell title="উৎস" kicker="কোর্সের প্রতিটি তথ্য এই লেকচার স্লাইডগুলো থেকে" back={{ href: '/learn', label: 'কোর্স' }}>
      <p className="m-0 text-[15px]">প্রতিটি কার্ডের নিচে ডকুমেন্ট নম্বর (যেমন D01) আর পৃষ্ঠা নম্বর দেওয়া থাকে। স্লাইডগুলো প্রশিক্ষকদের নিজস্ব কাজ, তাই এখানে শুধু তালিকা দেখানো হলো।</p>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {docs.map((d) => (
          <li key={d.id} className="flex items-baseline gap-3 rounded-xl bg-white px-3 py-2 text-[15px]">
            <b className="w-10 flex-none">{d.id}</b>
            <span className="flex-1">{d.file.replace(/\.pdf$/i, '').replace(/^\d+\.\s*/, '')}</span>
            <span className="flex-none text-[13px] text-muted">
              {bn(d.pages)} পৃ.{d.citedFacts ? ` · ${bn(d.citedFacts)}টি তথ্যে` : ''}
            </span>
          </li>
        ))}
      </ul>
    </Shell>
  );
}
