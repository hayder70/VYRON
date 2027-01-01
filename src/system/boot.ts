/**
 * Runs before anything reads a setting. A setting that no longer parses is set aside (never
 * deleted), and three starts in a row that did not get going lead to Safe Mode.
 */
import { isSetting } from './store';

const COUNT = 'vyron.boot';
export const damaged: string[] = [];
export let safeMode = false;
let healthy = true;

try {
  for (const key of Object.keys(localStorage)) {
    if (!isSetting(key)) continue;
    const value = localStorage.getItem(key)!;
    if (!/^\s*[[{]/.test(value)) continue;
    try {
      JSON.parse(value);
    } catch {
      localStorage.setItem(`vyron.damaged.${key}`, value);
      localStorage.removeItem(key);
      damaged.push(key);
    }
  }
  const starts = Number(localStorage.getItem(COUNT)) || 0;
  safeMode = starts >= 3 || location.hash === '#safe';
  if (!safeMode) localStorage.setItem(COUNT, String(starts + 1));
} catch {
  // Storage is off: nothing to check.
}

export function started(): void {
  if (!healthy) return;
  try {
    localStorage.setItem(COUNT, '0');
  } catch {
    // Storage is off.
  }
}

/** Called when the screen could not be drawn, so that closing it does not count as a good start. */
export const failed = () => {
  healthy = false;
};

export function askSafeMode(): void {
  healthy = false; // the reload below must not count as a good start
  localStorage.setItem(COUNT, '3');
  location.reload();
}

// A normal close counts as a good start, even a quick one.
if (!safeMode) addEventListener('pagehide', started);
