import type { Metadata } from 'next';
import { Shell } from '@/components/Shell.tsx';
import { Today } from '@/components/Today.tsx';
import { allFacts, lessonView, modules } from '@/lib/content.ts';

export const metadata: Metadata = { title: 'আজকের কোয়েস্ট' };

export default function TodayPage() {
  const mods = modules().filter((m) => m.lessons.length);
  const lessons = mods.flatMap((m) =>
    m.lessons.map((l) => ({ id: l.id, title: l.title, href: `/learn/${m.slug}/${l.id}`, firstChunk: lessonView(l.id)!.chunks[0]!.id, factIds: l.factIds })),
  );
  const facts = allFacts();
  return (
    <Shell title="আজকের কোয়েস্ট">
      <Today
        lessons={lessons}
        modules={mods.map((m) => ({ id: m.id, title: m.title, lessons: m.lessons.map((l) => ({ id: l.id, factIds: l.factIds })) }))}
        bcsLinked={facts.filter((f) => f.asked.length).map((f) => f.id)}
        quizIds={facts.filter((f) => f.quiz).map((f) => f.id)}
      />
    </Shell>
  );
}
