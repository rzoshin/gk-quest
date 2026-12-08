'use client';
import { useSyncExternalStore } from 'react';
import { createFsrsScheduler, type MemoryScheduler } from '@gk-quest/memory-engine';
import { emptyProgress, revive, type Progress } from './progress.ts';

const KEY = 'gk-quest:progress:v1';
const listeners = new Set<() => void>();
let state: Progress | null = null;
const SERVER = emptyProgress();

function load(): Progress {
  if (state) return state;
  try {
    const raw = window.localStorage.getItem(KEY);
    state = raw ? revive(JSON.parse(raw) as Progress) : emptyProgress();
  } catch {
    state = emptyProgress();
  }
  return state;
}

export function getProgress(): Progress {
  return typeof window === 'undefined' ? SERVER : load();
}

export function setProgress(next: Progress | ((p: Progress) => Progress)) {
  const value = typeof next === 'function' ? next(load()) : next;
  state = value;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // Storage full or blocked: progress stays in memory for this visit.
  }
  listeners.forEach((l) => l());
}

export function resetProgress() {
  setProgress(emptyProgress());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      state = null;
      l();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', onStorage);
  };
}

/** The learner's progress, kept in this browser. Server renders see an empty profile. */
export function useProgress(): Progress {
  return useSyncExternalStore(subscribe, getProgress, () => SERVER);
}

/** True once the browser store has been read (avoids flashing empty state after hydration). */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

let scheduler: Promise<MemoryScheduler> | null = null;
export function getScheduler(): Promise<MemoryScheduler> {
  scheduler ??= createFsrsScheduler();
  return scheduler;
}
