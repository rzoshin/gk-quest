import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ReviewSession } from '@/components/ReviewSession.tsx';
import { Shell } from '@/components/Shell.tsx';
import { allFacts } from '@/lib/content.ts';

export const metadata: Metadata = { title: 'রিভিশন' };

export default function ReviewPage() {
  const pool = allFacts().filter((f) => f.quiz);
  return (
    <Shell title="রিভিশন">
      <Suspense fallback={<div className="rounded-2xl bg-white p-4 text-muted">লোড হচ্ছে…</div>}>
        <ReviewSession pool={pool} />
      </Suspense>
    </Shell>
  );
}
