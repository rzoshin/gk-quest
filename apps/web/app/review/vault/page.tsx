import type { Metadata } from 'next';
import { Shell } from '@/components/Shell.tsx';
import { Vault } from '@/components/Vault.tsx';
import { allFacts } from '@/lib/content.ts';

export const metadata: Metadata = { title: 'মেমোরি ভল্ট' };

export default function VaultPage() {
  return (
    <Shell title="মেমোরি ভল্ট" back={{ href: '/review', label: 'রিভিশন' }}>
      <Vault facts={allFacts()} />
    </Shell>
  );
}
