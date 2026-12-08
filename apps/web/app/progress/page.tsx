import type { Metadata } from 'next';
import Link from 'next/link';
import { ProgressView } from '@/components/ProgressView.tsx';
import { Shell } from '@/components/Shell.tsx';
import { modules } from '@/lib/content.ts';

export const metadata: Metadata = { title: 'অগ্রগতি' };

export default function ProgressPage() {
  const lessons = modules().flatMap((m) => m.lessons.map((l) => ({ id: l.id, title: l.title, factIds: l.factIds })));
  return (
    <Shell title="অগ্রগতি">
      <ProgressView lessons={lessons} />
      <Link href="/settings" className="text-sm text-muted underline">
        সেটিংস ও ডেটা
      </Link>
    </Shell>
  );
}
