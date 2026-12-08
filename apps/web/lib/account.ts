'use client';
/**
 * Accounts and sync (Supabase). Signing in is optional: progress always lives in this browser,
 * and a signed-in learner's progress is also kept on the server and merged across devices
 * (lib/sync.ts). This module is loaded only when it is needed (see components/SyncAgent.tsx).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import { LOG_MAX, type Progress } from './progress.ts';
import { getProgress, onProgressChange, setProgress } from './store.ts';
import { changes, fromRows, mergeProgress, type ProfileRow } from './sync.ts';

// The publishable key is meant to be public: row-level security on every table protects the data.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://jugzdhzlefiddchadscv.supabase.co';
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_z1vPhRUbFMEafwq-Obwyjw_9Z2aCV99';
const PAGE = 1000;
const BATCH = 500;
/** Wait this long after the last change before syncing, so a burst of answers goes up together. */
const DEBOUNCE_MS = 4000;

export interface AccountState {
  status: 'loading' | 'signed_out' | 'signed_in';
  email: string | null;
  syncing: boolean;
  lastSync: string | null;
  error: string | null;
}

let client: SupabaseClient | null = null;
let state: AccountState = { status: 'loading', email: null, syncing: false, lastSync: null, error: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<AccountState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

function supabase(): SupabaseClient {
  client ??= createClient(SUPABASE_URL, SUPABASE_KEY, {
    // Implicit flow: the sign-in link works even when it opens in a different browser (e.g. a mail app's).
    auth: { flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}

let started = false;
let userId: string | null = null;
let lastPushed: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let running: Promise<void> | null = null;
let again = false;

/** Starts auth and background sync once per page load. */
export function start() {
  if (started || typeof window === 'undefined') return;
  started = true;
  const sb = supabase();
  sb.auth.onAuthStateChange((_event, session) => {
    const id = session?.user.id ?? null;
    const changed = id !== userId;
    userId = id;
    set({ status: id ? 'signed_in' : 'signed_out', email: session?.user.email ?? null });
    if (id && changed) {
      lastPushed = null;
      // Outside the auth callback, as supabase-js asks.
      setTimeout(() => void syncNow(), 0);
    }
  });
  onProgressChange(() => {
    if (!userId || JSON.stringify(getProgress()) === lastPushed) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), DEBOUNCE_MS);
  });
  const soon = () => userId && void syncNow();
  window.addEventListener('online', soon);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && soon());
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

async function pull(sb: SupabaseClient, uid: string): Promise<Progress | null> {
  const { data: profile, error } = await sb.from('profiles').select('*').eq('user_id', uid).maybeSingle<ProfileRow>();
  if (error) throw error;
  if (!profile) return null;
  const cards = await all((a, b) => sb.from('card_state').select('fact_id,state').eq('user_id', uid).order('fact_id').range(a, b));
  const log = await all(
    (a, b) => sb.from('review_log').select('fact_id,at,correct,confidence,context,question_type,grade').eq('user_id', uid).order('at', { ascending: false }).range(a, b),
    LOG_MAX,
  );
  return fromRows({ profile, cards, log });
}

async function check(p: PromiseLike<{ error: unknown }>) {
  const { error } = await p;
  if (error) throw error;
}

async function push(sb: SupabaseClient, uid: string, c: ReturnType<typeof changes>) {
  if (c.wipe) {
    // A reset or import on some device: the server copy is replaced, not merged.
    await check(sb.from('card_state').delete().eq('user_id', uid));
    await check(sb.from('review_log').delete().eq('user_id', uid));
  }
  await check(sb.from('profiles').upsert(c.profile, { onConflict: 'user_id' }));
  for (let i = 0; i < c.cards.length; i += BATCH) await check(sb.from('card_state').upsert(c.cards.slice(i, i + BATCH), { onConflict: 'user_id,fact_id' }));
  for (let i = 0; i < c.log.length; i += BATCH)
    await check(sb.from('review_log').upsert(c.log.slice(i, i + BATCH), { onConflict: 'user_id,fact_id,at', ignoreDuplicates: true }));
}

/** Merges this browser's progress with the server copy and stores the result in both places. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    const uid = userId;
    if (!uid) return;
    const sb = supabase();
    set({ syncing: true, error: null });
    try {
      const remote = await pull(sb, uid);
      const merged = remote ? mergeProgress(getProgress(), remote) : getProgress();
      await push(sb, uid, changes(merged, remote, uid));
      lastPushed = JSON.stringify(merged);
      // Keep anything recorded here while the sync was running; merging is safe to repeat.
      setProgress((cur) => mergeProgress(cur, merged));
      set({ syncing: false, lastSync: new Date().toISOString() });
    } catch (e) {
      set({ syncing: false, error: e instanceof Error ? e.message : 'sync failed' });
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

/** Emails a sign-in link that brings the learner back to the Settings page. */
export async function sendLink(email: string): Promise<string | null> {
  start();
  const redirect = `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/settings/`;
  const { error } = await supabase().auth.signInWithOtp({ email, options: { emailRedirectTo: redirect, shouldCreateUser: true } });
  return error ? error.message : null;
}

export async function signOut() {
  if (timer) clearTimeout(timer);
  await supabase().auth.signOut();
  lastPushed = null;
}

export function useAccount(): AccountState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}
