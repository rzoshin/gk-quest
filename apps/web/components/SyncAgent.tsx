'use client';
import { useEffect } from 'react';
import { hasSessionHint } from '@/lib/account-state.ts';

/** Starts background sync on every page for signed-in learners. Others never download the account code. */
export function SyncAgent() {
  useEffect(() => {
    if (hasSessionHint()) void import('@/lib/account.ts').then((m) => m.start());
  }, []);
  return null;
}
