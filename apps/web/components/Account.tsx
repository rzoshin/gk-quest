'use client';
import { useEffect, useState } from 'react';
import { sendLink, signOut, start, syncNow, useAccount } from '@/lib/account.ts';

const when = (iso: string) => new Date(iso).toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short' });

/** Optional sign-in by email link; once signed in, progress syncs across devices. */
export function Account() {
  const a = useAccount();
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);
  useEffect(() => {
    // An expired or reused link comes back with an error in the address.
    const err = new URLSearchParams(window.location.hash.slice(1)).get('error_description');
    if (err) setMsg(`লিংকটি কাজ করেনি (${err})। নতুন লিংক চান।`);
    start();
  }, []);

  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-white p-4" aria-labelledby="account-h">
      <h2 id="account-h" className="m-0 text-lg font-bold">
        অ্যাকাউন্ট ও সিঙ্ক
      </h2>
      {a.status === 'loading' ? <p className="m-0 text-muted">লোড হচ্ছে…</p> : null}
      {a.status === 'signed_out' ? (
        <>
          <p className="m-0 text-sm text-muted">
            ঐচ্ছিক। ইমেইলে পাঠানো লিংকে সাইন ইন করলে অগ্রগতি সার্ভারে থাকবে আর ফোন ও কম্পিউটারে একসাথে চলবে। এই ব্রাউজারের অগ্রগতিও সঙ্গে যাবে।
          </p>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!email.trim() || sending) return;
              setSending(true);
              const err = await sendLink(email.trim());
              setSending(false);
              setMsg(err ? `লিংক পাঠানো গেল না: ${err}` : `${email.trim()} ঠিকানায় লিংক পাঠানো হয়েছে। ইমেইল খুলে লিংকে চাপুন।`);
            }}
          >
            <label htmlFor="email" className="sr-only">
              ইমেইল
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-12 min-w-0 flex-1 rounded-xl border border-line px-3 text-[17px]"
            />
            <button type="submit" disabled={sending} className="min-h-12 rounded-xl bg-act px-4 font-semibold text-white">
              {sending ? 'পাঠানো হচ্ছে…' : 'লিংক পাঠান'}
            </button>
          </form>
        </>
      ) : null}
      {a.status === 'signed_in' ? (
        <>
          <p className="m-0">
            সাইন ইন: <b>{a.email}</b>
          </p>
          <p className="m-0 text-sm text-muted" role="status">
            {a.syncing ? 'সিঙ্ক হচ্ছে…' : a.lastSync ? `শেষ সিঙ্ক: ${when(a.lastSync)}` : 'এখনো সিঙ্ক হয়নি।'}
          </p>
          {a.error ? (
            <p className="m-0 text-sm text-[#b91c1c]" role="alert">
              সিঙ্ক করা গেল না: {a.error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={a.syncing} onClick={() => void syncNow()} className="min-h-12 rounded-xl border border-navy px-4 font-semibold">
              এখনই সিঙ্ক করুন
            </button>
            <button type="button" onClick={() => void signOut()} className="min-h-12 rounded-xl border border-line px-4">
              সাইন আউট
            </button>
          </div>
          <p className="m-0 text-[13px] text-muted">সাইন আউট করলেও এই ব্রাউজারের অগ্রগতি থেকে যায়। সব মুছলে অন্য ডিভাইসেও মুছে যাবে।</p>
        </>
      ) : null}
      {msg ? (
        <p className="m-0 text-sm" role="status">
          {msg}
        </p>
      ) : null}
    </section>
  );
}
