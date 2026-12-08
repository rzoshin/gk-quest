import type { Metadata } from 'next';
import { Figure } from '@/components/bits.tsx';
import { Shell } from '@/components/Shell.tsx';
import { figureViews } from '@/lib/content.ts';

export const metadata: Metadata = { title: 'মানচিত্র ও সময়রেখা' };

export default function ExplorePage() {
  const figs = figureViews();
  return (
    <Shell title="মানচিত্র ও সময়রেখা" back={{ href: '/learn', label: 'কোর্স' }}>
      {figs.map((f) => (
        <Figure key={f.id} fig={f} />
      ))}
    </Shell>
  );
}
