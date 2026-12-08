import { Shell } from '@/components/Shell.tsx';

export default function NotFound() {
  return (
    <Shell title="পাতাটি পাওয়া যায়নি" back={{ href: '/learn', label: 'কোর্স' }}>
      <p>এই ঠিকানায় কিছু নেই। কোর্সের তালিকা থেকে শুরু করুন।</p>
    </Shell>
  );
}
