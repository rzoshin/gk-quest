'use client';
import { useSyncExternalStore } from 'react';
import { createFsrsScheduler, type MemoryScheduler } from '@gk-quest/memory-engine';
import { emptyProgress, newId, revive, type Progress } from './progress.ts';

const KEY = 'gk-quest:progress:v1';
const listeners = new Set<() => void>();
let state: Progress | null = null;
/** False while the last write to browser storage failed; unsaved progress then lives only in memory. */
let saved = true;
/** Bumped by reset and import, so work started before them (e.g. an exam being scored) can tell. */
let generation = 0;
const SERVER = emptyProgress();

function readStored(): Progress {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? revive(JSON.parse(raw)) : emptyProgress();
  } catch {
    return emptyProgress();
  }
}

function load(): Progress {
  state ??= readStored();
  return state;
}

const notify = () => listeners.forEach((l) => l());

export function getProgress(): Progress {
  return typeof window === 'undefined' ? SERVER : load();
}

export const progressGeneration = () => generation;
export const isSaved = () => saved;

/**
 * Updates progress. An updater function runs on the latest saved copy (re-read from storage), so
 * changes made in another tab since this tab last read it are kept rather than overwritten.
 * Returns false if the browser refused to store the result.
 */
export function setProgress(next: Progress | ((p: Progress) => Progress)): boolean {
  const base = saved ? readStored() : load();
  const value = typeof next === 'function' ? next(base) : next;
  state = value;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(value));
    saved = true;
  } catch {
    // Storage full or blocked: keep the progress in memory for this visit and say so.
    saved = false;
  }
  notify();
  return saved;
}

/** Replaces all progress (reset or import) and invalidates work started before it. */
export function replaceProgress(next: Progress): boolean {
  generation++;
  // A new epoch, pushed at the next sync, makes this copy replace the server copy and so the copies
  // on other devices. It stays tied to the account this browser syncs with.
  const owner = load().owner;
  return setProgress({ ...next, epoch: newId(), resetPending: true, owner });
}

/** Calls the listener after every change to progress, in this tab or another. Returns an unsubscribe function. */
export function onProgressChange(l: () => void): () => void {
  return subscribe(l);
}

export function resetProgress() {
  return replaceProgress(emptyProgress());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    // key is null when another tab cleared storage.
    if (e.key === KEY || e.key === null) {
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

/** True while the last save to browser storage failed. */
export function useSaveFailed(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => !saved,
    () => false,
  );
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
