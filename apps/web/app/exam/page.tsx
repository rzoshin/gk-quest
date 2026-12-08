import type { Metadata } from 'next';
import { ExamRunner } from '@/components/ExamRunner.tsx';
import { Shell } from '@/components/Shell.tsx';
import { allFacts, course } from '@/lib/content.ts';

export const metadata: Metadata = { title: 'পরীক্ষা' };

export default function ExamPage() {
  const titles = Object.fromEntries(course().bundle.lessons.map((l) => [l.id, l.title]));
  return (
    <Shell title="পরীক্ষা" kicker="বাংলাদেশ বিষয়াবলি">
      <ExamRunner pool={allFacts().filter((f) => f.quiz)} lessonTitles={titles} />
    </Shell>
  );
}
