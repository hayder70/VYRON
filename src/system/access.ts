/** Text size, contrast and movement. Kept apart from the theme, so no theme can take them away. */
import { useSyncExternalStore } from 'react';
import { desktop } from '../utils/desktop';

export interface Access {
  scale: number;
  contrast: boolean;
  motion: boolean;
}
export const SCALES = [1, 1.15, 1.3, 1.5];
const KEY = 'vyron.access.v1';

function load(): Access {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return { scale: SCALES.includes(raw?.scale) ? raw.scale : 1, contrast: raw?.contrast === true, motion: raw?.motion === true };
  } catch {
    return { scale: 1, contrast: false, motion: false };
  }
}

let current = load();
const listeners = new Set<() => void>();

function show() {
  document.documentElement.dataset.contrast = current.contrast ? 'high' : '';
  document.documentElement.dataset.motion = current.motion ? 'reduced' : '';
  // Only the installed program can enlarge everything without upsetting dragging.
  void desktop?.zoom?.(current.scale);
}
show();

export function setAccess(patch: Partial<Access>): void {
  current = { ...current, ...patch };
  show();
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Kept for this visit only.
  }
  listeners.forEach((notify) => notify());
}

export const useAccess = () =>
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => current,
  );
