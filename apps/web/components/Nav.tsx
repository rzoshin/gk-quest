'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS = [
  { href: '/today', label: 'আজ', icon: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { href: '/learn', label: 'শিখুন', icon: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5' },
  { href: '/review', label: 'রিভিশন', icon: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5' },
  { href: '/exam', label: 'পরীক্ষা', icon: 'M9 3h6v3H9zM6 5h12v16H6zM9 12l2 2 4-4' },
  { href: '/progress', label: 'অগ্রগতি', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="প্রধান মেনু" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:static md:inset-auto md:flex md:gap-1 md:border-0 md:bg-transparent md:pb-0">
      {ITEMS.map((it) => {
        const active = path === it.href || path.startsWith(it.href + '/');
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 text-xs md:flex-row md:gap-2 md:rounded-full md:px-3 md:text-sm ${
              active ? 'font-semibold text-act md:bg-white/10 md:text-gold' : 'text-muted md:text-paper/80'
            }`}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d={it.icon} />
            </svg>
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
