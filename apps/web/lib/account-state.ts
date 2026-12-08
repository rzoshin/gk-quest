'use client';
/** Account status for the UI. Kept apart from lib/account.ts so showing it does not load Supabase. */
import { useSyncExternalStore } from 'react';

export interface AccountState {
  status: 'loading' | 'signed_out' | 'signed_in' | 'unavailable';
  email: string | null;
  syncing: boolean;
  lastSync: string | null;
  error: string | null;
}

let state: AccountState = { status: 'signed_out', email: null, syncing: false, lastSync: null, error: null };
const listeners = new Set<() => void>();

export const getAccountState = () => state;
export function setAccountState(patch: Partial<AccountState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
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

/** True if this browser holds a Supabase session, or is returning from a sign-in link. */
export function hasSessionHint(): boolean {
  try {
    if (/[?&]code=/.test(window.location.search) || /error_description=/.test(window.location.hash + window.location.search)) return true;
    return Object.keys(window.localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'));
  } catch {
    return false;
  }
}
