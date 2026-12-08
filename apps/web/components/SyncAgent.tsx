'use client';
import { useEffect } from 'react';

/** True if this browser holds a Supabase session, or is arriving from a sign-in link. */
function hasSession(): boolean {
  try {
    if (/access_token=|error_description=/.test(window.location.hash)) return true;
    return Object.keys(window.localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'));
  } catch {
    return false;
  }
}

/** Starts background sync on every page for signed-in learners. Others never download the account code. */
export function SyncAgent() {
  useEffect(() => {
    if (hasSession()) void import('@/lib/account.ts').then((m) => m.start());
  }, []);
  return null;
}
