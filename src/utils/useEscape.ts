/**
 * Window key handling with one listener for its whole life. Replacing a listener while a key is being
 * delivered loses that press: App's own Escape handler redraws first, so a window never heard it.
 */
import { useEffect, useRef } from 'react';

export function useKeyDown(handler: (e: KeyboardEvent) => void, on = true): void {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    if (!on) return;
    const keys = (e: KeyboardEvent) => latest.current(e);
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [on]);
}

/** Escape closes a window, except while typing. */
export function useEscape(onClose: () => void): void {
  useKeyDown((e) => {
    if (e.key === 'Escape' && !(e.target as HTMLElement).closest('input:not([type=file]), textarea, select')) onClose();
  });
}
