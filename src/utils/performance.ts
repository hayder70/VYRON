import { useSyncExternalStore } from 'react';

/** How much the desktop spends on looks. Balanced is how VYRON has always drawn. */
export type Profile = 'high' | 'balanced' | 'low';

export const PROFILES: Record<Profile, { frameMs: number; particles: number }> = {
  high: { frameMs: 15, particles: 1 }, // up to about 60 pictures a second
  balanced: { frameMs: 28, particles: 1 }, // about 35
  low: { frameMs: 55, particles: 0.4 }, // about 18, fewer drops, no background blur
};

const KEY = 'vyron.performance.v1';

function load(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    return raw === 'high' || raw === 'low' ? raw : 'balanced';
  } catch {
    return 'balanced';
  }
}

let current = load();
document.documentElement.dataset.perf = current;
const listeners = new Set<() => void>();

export function setProfile(next: Profile): void {
  current = next;
  document.documentElement.dataset.perf = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Kept for this visit only.
  }
  listeners.forEach((notify) => notify());
}

export function useProfile(): Profile {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => current,
  );
}
