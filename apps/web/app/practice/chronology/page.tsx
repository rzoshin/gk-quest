import type { Metadata } from 'next';
import { Chronology } from '@/components/Chronology.tsx';
import { Shell } from '@/components/Shell.tsx';
import { allFacts, course } from '@/lib/content.ts';

export const metadata: Metadata = { title: 'কালানুক্রম চ্যালেঞ্জ' };

export default function ChronologyPage() {
  const quiz = new Set(allFacts().filter((f) => f.quiz).map((f) => f.id));
  const events = course().bundle.figures.flatMap((g) => (g.kind === 'timeline' ? g.events.filter((e) => e.facts.every((f) => quiz.has(f))) : []));
  return (
    <Shell title="কালানুক্রম চ্যালেঞ্জ" back={{ href: '/today', label: 'আজ' }}>
      <Chronology events={events.map((e) => ({ year: e.year, when: e.when, label: e.label }))} />
    </Shell>
  );
}
