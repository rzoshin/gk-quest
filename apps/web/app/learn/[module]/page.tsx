import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LessonList } from '@/components/LessonList.tsx';
import { Shell } from '@/components/Shell.tsx';
import { bn } from '@/lib/bn.ts';
import { moduleBySlug, modules } from '@/lib/content.ts';

export const dynamicParams = false;
export function generateStaticParams() {
  return modules()
    .filter((m) => m.slug)
    .map((m) => ({ module: m.slug! }));
}

export async function generateMetadata({ params }: { params: Promise<{ module: string }> }): Promise<Metadata> {
  const m = moduleBySlug((await params).module);
  return { title: m?.title ?? 'মডিউল' };
}

export default async function ModulePage({ params }: { params: Promise<{ module: string }> }) {
  const m = moduleBySlug((await params).module);
  if (!m) notFound();
  return (
    <Shell title={m.title} kicker={`মডিউল ${bn(m.id)}`} back={{ href: '/learn', label: 'কোর্স' }} tone="teal">
      <LessonList slug={m.slug!} lessons={m.lessons} />
    </Shell>
  );
}
