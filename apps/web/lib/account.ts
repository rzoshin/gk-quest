'use client';
/**
 * Accounts and sync (Supabase). Signing in is optional: progress always lives in this browser,
 * and a signed-in learner's progress is also kept on the server and merged across devices
 * (lib/sync.ts). Loaded only when needed (components/SyncAgent.tsx, components/Account.tsx).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { setAccountState } from './account-state.ts';
import { LOG_MAX, type Progress } from './progress.ts';
import { getProgress, onProgressChange, setProgress } from './store.ts';
import { afterSync, fromRows, pushPayload, reconcile, type LogRow, type ProfileRow } from './sync.ts';

// The publishable key is meant to be public: row-level security on every table protects the data.
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://jugzdhzlefiddchadscv.supabase.co';
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_z1vPhRUbFMEafwq-Obwyjw_9Z2aCV99';
const PAGE = 1000;
/** Wait this long after the last change before syncing, so a burst of answers goes up together. */
const DEBOUNCE_MS = 4000;
/** A request that takes longer than this is abandoned, so a stalled connection cannot block sync. */
const REQUEST_TIMEOUT_MS = 20_000;
/** Retry delays after a failed sync (the error stays on screen meanwhile). */
const RETRY_MS = [5_000, 20_000, 60_000, 300_000];
/** Pushes refused because another device wrote first are re-read and retried this many times. */
const CONFLICT_RETRIES = 3;

let client: SupabaseClient | null = null;
let userId: string | null = null;
/** Bumped on every sign-in, sign-out or account switch; a sync started under another value stops. */
let authGen = 0;
let lastPushed: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let retry = 0;
let running: Promise<void> | null = null;
let again = false;

const timedFetch: typeof fetch = (input, init) => {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
};

/** Starts auth and background sync once per page load. Returns false if accounts are unavailable. */
export function start(): boolean {
  if (client) return true;
  if (typeof window === 'undefined') return false;
  try {
    new URL(SUPABASE_URL);
    // PKCE: a sign-in link only completes in the browser that asked for it, so nobody can sign a
    // visitor into another account with a crafted link.
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      global: { fetch: timedFetch },
    });
  } catch (e) {
    setAccountState({ status: 'unavailable', error: e instanceof Error ? e.message : 'accounts unavailable' });
    return false;
  }
  setAccountState({ status: 'loading' });
  client.auth.onAuthStateChange((_event, session) => {
    const id = session?.user.id ?? null;
    if (id !== userId) {
      authGen++;
      userId = id;
      lastPushed = null;
      retry = 0;
      if (timer) clearTimeout(timer);
      // Outside the auth callback, as supabase-js asks.
      if (id) setTimeout(() => void syncNow(), 0);
    }
    setAccountState({ status: id ? 'signed_in' : 'signed_out', email: session?.user.email ?? null, ...(id ? {} : { error: null, lastSync: null }) });
  });
  onProgressChange(() => {
    if (userId && JSON.stringify(getProgress()) !== lastPushed) schedule(DEBOUNCE_MS);
  });
  const soon = () => userId && void syncNow();
  window.addEventListener('online', soon);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && soon());
  return true;
}

function schedule(ms: number) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), ms);
}

async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, max = Infinity): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += PAGE) {
    const { data, error } = await page(from, Math.min(from + PAGE, max) - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

async function pull(sb: SupabaseClient, uid: string): Promise<{ remote: Progress | null; version: number }> {
  const { data: profile, error } = await sb.from('profiles').select('*').eq('user_id', uid).maybeSingle<ProfileRow>();
  if (error) throw error;
  if (!profile) return { remote: null, version: 0 };
  const cards = await all<{ fact_id: string; state: unknown }>((a, b) => sb.from('card_state').select('fact_id,state').eq('user_id', uid).order('fact_id').range(a, b));
  const log = await all<LogRow>(
    (a, b) =>
      sb.from('review_log').select('id,fact_id,at,correct,confidence,context,question_type,grade').eq('user_id', uid).order('at', { ascending: false }).order('id').range(a, b),
    LOG_MAX,
  );
  return { remote: fromRows({ profile, cards, log }, uid), version: profile.version };
}

class Stale extends Error {}
const isConflict = (e: unknown) => typeof e === 'object' && e !== null && (e as { code?: string }).code === '40001';

/** Merges this browser's progress with the server copy and stores the result in both places. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    const uid = userId;
    const gen = authGen;
    if (!uid || !client) return;
    const sb = client;
    const live = () => {
      if (gen !== authGen) throw new Stale();
    };
    setAccountState({ syncing: true });
    try {
      for (let attempt = 0; ; attempt++) {
        const { remote, version } = await pull(sb, uid);
        live();
        const { next, wipe } = reconcile(getProgress(), remote, uid);
        const { error } = await sb.rpc('sync_push', { payload: pushPayload(next, remote, version, wipe) });
        live();
        if (error && isConflict(error) && attempt < CONFLICT_RETRIES) continue;
        if (error) throw error;
        // Keep anything recorded here while the sync was running. (lastPushed first, so storing
        // the synced copy does not schedule another sync.)
        lastPushed = JSON.stringify(next);
        setProgress((cur) => afterSync(cur, next));
        break;
      }
      retry = 0;
      setAccountState({ syncing: false, error: null, lastSync: new Date().toISOString() });
    } catch (e) {
      if (e instanceof Stale) return;
      setAccountState({ syncing: false, error: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? 'sync failed') });
      schedule(RETRY_MS[Math.min(retry++, RETRY_MS.length - 1)]!);
    }
  })().finally(() => {
    running = null;
    if (again) {
      again = false;
      void syncNow();
    }
  });
  return running;
}

/**
 * Emails a sign-in link (and a 6-digit code, if the email template includes it) that brings the
 * learner back to Settings in this browser.
 */
export async function sendLink(email: string): Promise<string | null> {
  if (!start()) return 'accounts unavailable';
  const redirect = `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/settings/`;
  const { error } = await client!.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect, shouldCreateUser: true } });
  return error ? error.message : null;
}

/** Signs in with the code from the email, for when the link opens in another browser or app. */
export async function verifyCode(email: string, code: string): Promise<string | null> {
  if (!start()) return 'accounts unavailable';
  const { error } = await client!.auth.verifyOtp({ email, token: code, type: 'email' });
  return error ? error.message : null;
}

export async function signOut() {
  if (timer) clearTimeout(timer);
  await client?.auth.signOut();
}
