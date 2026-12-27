const KEY = 'vyron-panel-transparency';
export const MAX_TRANSPARENCY = 60;
const DEFAULT = 4;

export function loadTransparency(): number {
  try {
    const raw = localStorage.getItem(KEY);
    const value = raw === null ? DEFAULT : Number(raw);
    if (Number.isFinite(value)) return Math.min(MAX_TRANSPARENCY, Math.max(0, value));
  } catch {
    // Storage can be unavailable; the clear default still applies.
  }
  return DEFAULT;
}

export function applyTransparency(value: number): void {
  document.documentElement.style.setProperty('--vyron-solid', String((100 - value) / 100));
  try {
    localStorage.setItem(KEY, String(value));
  } catch {
    // Kept for this visit only.
  }
}
