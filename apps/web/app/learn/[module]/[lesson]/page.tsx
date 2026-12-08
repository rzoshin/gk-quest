import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Sources } from '@/components/bits.tsx';
import { LessonPlayer } from '@/components/LessonPlayer.tsx';
import { Shell } from '@/components/Shell.tsx';
import { bn } from '@/lib/bn.ts';
import { lessonView, modules } from '@/lib/content.ts';

export const dynamicParams = false;
export function generateStaticParams() {
  return modules().flatMap((m) => (m.slug ? m.lessons.map((l) => ({ module: m.slug!, lesson: l.id })) : []));
}

export async function generateMetadata({ params }: { params: Promise<{ lesson: string }> }): Promise<Metadata> {
  const l = lessonView((await params).lesson);
  return { title: l ? `${l.id} ${l.title}` : 'পাঠ' };
}

export default async function LessonPage({ params }: { params: Promise<{ module: string; lesson: string }> }) {
  const { module, lesson } = await params;
  const l = lessonView(lesson);
  if (!l || l.moduleSlug !== module) notFound();
  return (
    <Shell
      title={`${bn(l.id)} ${l.title}`}
      kicker={`মডিউল ${bn(l.module)} · ${l.moduleTitle}`}
      back={{ href: `/learn/${l.moduleSlug}`, label: 'পাঠের তালিকা' }}
      tone="teal"
      headerExtra={<p className="mt-1.5 mb-0 text-sm">{l.summary}</p>}
    >
      <LessonPlayer lesson={l} />
      <section className="flex flex-col gap-2 text-sm text-muted">
        <span>এই পাঠের উৎস:</span>
        <Sources sources={l.sources} />
      </section>
    </Shell>
  );
}
