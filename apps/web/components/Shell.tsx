import Link from 'next/link';
import { Nav } from './Nav.tsx';
import { SaveWarning } from './SaveWarning.tsx';
import { SyncAgent } from './SyncAgent.tsx';

/** Page frame: dark header with the title, content column, and the main navigation. */
export function Shell({
  title,
  kicker,
  back,
  tone = 'navy',
  children,
  headerExtra,
}: {
  title: string;
  kicker?: string;
  back?: { href: string; label: string };
  tone?: 'navy' | 'teal';
  children: React.ReactNode;
  headerExtra?: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh pb-20 md:pb-8">
      <header className={`${tone === 'teal' ? 'bg-teal' : 'bg-navy'} text-paper`}>
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 pt-3 md:px-6">
          <Link href="/" className="font-brand text-[15px] font-semibold tracking-wider">
            GK QUEST
          </Link>
          <div className="hidden md:block">
            <Nav />
          </div>
        </div>
        <div className="mx-auto max-w-3xl px-4 pt-2 pb-5 md:px-6">
          {back ? (
            <Link href={back.href} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M15 18l-6-6 6-6" />
              </svg>
              {back.label}
            </Link>
          ) : null}
          {kicker ? <div className="text-sm">{kicker}</div> : null}
          <h1 className="m-0 text-[26px] leading-tight font-bold">{title}</h1>
          {headerExtra}
        </div>
      </header>
      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-4 md:px-6">
        <SaveWarning />
        <SyncAgent />
        {children}
      </main>
      <div className="md:hidden">
        <Nav />
      </div>
    </div>
  );
}

export function Card({ children, className = '', ...rest }: React.HTMLAttributes<HTMLElement> & { children: React.ReactNode }) {
  return (
    <section {...rest} className={`rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,27,45,0.08)] ${className}`}>
      {children}
    </section>
  );
}

export function Button({ href, children, variant = 'primary', className = '', ...rest }: { href?: string; variant?: 'primary' | 'secondary' } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const cls = `inline-flex min-h-12 items-center justify-center rounded-xl px-4 text-[17px] font-semibold disabled:opacity-50 ${
    variant === 'primary' ? 'bg-act text-white' : 'border border-navy bg-white text-navy'
  } ${className}`;
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return (
    <button type="button" {...rest} className={cls}>
      {children}
    </button>
  );
}
