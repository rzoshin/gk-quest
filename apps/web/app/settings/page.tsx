import type { Metadata } from 'next';
import { Settings } from '@/components/Settings.tsx';
import { Shell } from '@/components/Shell.tsx';

export const metadata: Metadata = { title: 'সেটিংস' };

export default function SettingsPage() {
  return (
    <Shell title="সেটিংস" back={{ href: '/progress', label: 'অগ্রগতি' }}>
      <Settings />
    </Shell>
  );
}
