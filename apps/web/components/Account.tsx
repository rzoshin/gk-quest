"use client";
import { useEffect, useState } from "react";
import { hasSessionHint, useAccount } from "@/lib/account-state.ts";

const when = (iso: string) =>
  new Date(iso).toLocaleString("bn-BD", {
    dateStyle: "medium",
    timeStyle: "short",
  });
/** The account code (and Supabase) is downloaded only when it is needed. */
const account = () => import("@/lib/account.ts");

/** Optional sign-in by email; once signed in, progress syncs across devices. */
export function Account() {
  const a = useAccount();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // An expired, reused or foreign link comes back with an error in the address.
    const params = new URLSearchParams(
      window.location.hash.slice(1) || window.location.search,
    );
    const err = params.get("error_description");
    if (err) setMsg(`লিংকটি কাজ করেনি (${err})। নতুন লিংক বা কোড চান।`);
    if (hasSessionHint()) void account().then((m) => m.start());
  }, []);

  const run = async (
    f: () => Promise<string | null>,
    ok: string,
    fail: string,
  ) => {
    setBusy(true);
    const err = await f();
    setBusy(false);
    setMsg(err ? `${fail}: ${err}` : ok);
    return !err;
  };

  return (
    <section
      className="flex flex-col gap-2 rounded-2xl bg-white p-4"
      aria-labelledby="account-h"
    >
      <h2 id="account-h" className="m-0 text-lg font-bold">
        অ্যাকাউন্ট ও সিঙ্ক
      </h2>
      {a.status === "loading" ? (
        <p className="m-0 text-muted">লোড হচ্ছে…</p>
      ) : null}
      {a.status === "unavailable" ? (
        <p className="m-0 text-muted">
          এখন অ্যাকাউন্ট চালু নেই। অগ্রগতি এই ব্রাউজারে সংরক্ষিত থাকছে।
        </p>
      ) : null}
      {a.status === "signed_out" ? (
        <>
          <p className="m-0 text-sm text-muted">
            ঐচ্ছিক। ইমেইলে সাইন ইন করলে অগ্রগতি সার্ভারে থাকবে আর ফোন ও
            কম্পিউটারে একসাথে চলবে। প্রতিটি ডিভাইসে একবার সাইন ইন করুন; সেই
            ডিভাইসের অগ্রগতিও যোগ হবে।
          </p>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!email.trim() || busy) return;
              const ok = await run(
                async () => (await account()).sendLink(email.trim()),
                `${email.trim()} ঠিকানায় ইমেইল গেছে। লিংকটি এই ব্রাউজারেই খুলুন।`,
                "ইমেইল পাঠানো গেল না",
              );
              if (ok) setSent(true);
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
            <button
              type="submit"
              disabled={busy}
              className="min-h-12 rounded-xl bg-act px-4 font-semibold text-white"
            >
              {busy && !sent
                ? "পাঠানো হচ্ছে…"
                : sent
                  ? "আবার পাঠান"
                  : "সাইন-ইন ইমেইল পাঠান"}
            </button>
          </form>
          {sent ? (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted">
                ইমেইলে কোড থাকলে এখানে লিখুন
              </summary>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!code.trim() || busy) return;
                  await run(
                    async () =>
                      (await account()).verifyCode(email.trim(), code.trim()),
                    "সাইন ইন হয়েছে।",
                    "কোডটি মেলেনি",
                  );
                }}
              >
                <label htmlFor="code" className="sr-only">
                  ইমেইলের কোড
                </label>
                <input
                  id="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="ইমেইলের কোড"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="min-h-12 w-40 rounded-xl border border-line px-3 text-[17px]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-12 rounded-xl border border-navy px-4 font-semibold"
                >
                  কোড দিয়ে সাইন ইন
                </button>
              </form>
            </details>
          ) : null}
        </>
      ) : null}
      {a.status === "signed_in" ? (
        <>
          <p className="m-0">
            সাইন ইন: <b>{a.email}</b>
          </p>
          <p className="m-0 text-sm text-muted" role="status">
            {a.syncing
              ? "সিঙ্ক হচ্ছে…"
              : a.lastSync
                ? `শেষ সিঙ্ক: ${when(a.lastSync)}`
                : "এখনো সিঙ্ক হয়নি।"}
          </p>
          {a.error ? (
            <p className="m-0 text-sm text-[#b91c1c]" role="alert">
              সিঙ্ক করা গেল না ({a.error})। কিছুক্ষণ পর আবার চেষ্টা হবে।
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={a.syncing}
              onClick={() => void account().then((m) => m.syncNow())}
              className="min-h-12 rounded-xl border border-navy px-4 font-semibold"
            >
              এখনই সিঙ্ক করুন
            </button>
            <button
              type="button"
              onClick={() => void account().then((m) => m.signOut())}
              className="min-h-12 rounded-xl border border-line px-4"
            >
              সাইন আউট
            </button>
          </div>
          <p className="m-0 text-[13px] text-muted">
            সাইন আউট করলেও এই ব্রাউজারের অগ্রগতি থেকে যায়, কিন্তু অন্য
            অ্যাকাউন্টে যায় না। সব মুছলে সব ডিভাইস থেকে মুছে যাবে।
          </p>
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
