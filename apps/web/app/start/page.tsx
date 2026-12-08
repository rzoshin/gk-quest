import type { Metadata } from 'next';
import { Onboarding } from '@/components/Onboarding.tsx';
import { Shell } from '@/components/Shell.tsx';

export const metadata: Metadata = { title: 'শুরু করুন' };

export default function StartPage() {
  return (
    <Shell title="শুরু করুন" kicker="তিনটি প্রশ্ন, এক মিনিট">
      <Onboarding />
    </Shell>
  );
}
