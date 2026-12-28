import { useEffect, useRef, useState } from 'react';
import { desktop } from '../utils/desktop';

interface Entry {
  label: string;
  labelAr: string;
  run: () => void;
}

interface Target {
  id: string;
  name: string;
}

/** The right-click menu: on the empty desktop, the desktop's actions; on an item, the item's. */
export function DesktopMenu({ entries, lang, accent }: { entries: Entry[]; lang: 'en' | 'ar'; accent: string }) {
  const [at, setAt] = useState<{ x: number; y: number; item: Target | null } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const ar = lang === 'ar';

  useEffect(() => {
    const open = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      // Text boxes, dialogs and places with a menu of their own keep theirs.
      if (e.defaultPrevented || el.closest('input, textarea, [role="dialog"], [role="menu"]')) return;
      e.preventDefault();
      const item = el.closest<HTMLElement>('[data-target]');
      setAt({ x: e.clientX, y: e.clientY, item: item ? { id: item.dataset.target!, name: item.dataset.name ?? '' } : null });
    };
    window.addEventListener('contextmenu', open);
    return () => window.removeEventListener('contextmenu', open);
  }, []);

  useEffect(() => {
    if (!at) return;
    box.current?.querySelector('button')?.focus();
    const outside = (e: Event) => !box.current?.contains(e.target as Node) && setAt(null);
    const close = () => setAt(null);
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', close);
    };
  }, [at]);

  if (!at) return null;

  // Opening goes through the item itself, so it behaves exactly like a left click.
  const openItem = (id: string) => document.querySelector<HTMLElement>(`[data-target="${CSS.escape(id)}"]`)?.click();
  const item = at.item;
  const list: Entry[] = item
    ? [
        { label: 'Open', labelAr: 'فتح', run: () => openItem(item.id) },
        ...(desktop && !item.id.startsWith('web:') ? [{ label: 'Show in folder', labelAr: 'إظهار في المجلد', run: () => void desktop!.reveal(item.id) }] : []),
      ]
    : entries;

  const onKeyDown = (e: React.KeyboardEvent) => {
    const rows = Array.from(box.current?.querySelectorAll('button') ?? []);
    const here = rows.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.stopPropagation();
      setAt(null);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      rows[(here + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus();
    }
  };

  return (
    <div
      ref={box}
      role="menu"
      dir={ar ? 'rtl' : 'ltr'}
      onKeyDown={onKeyDown}
      className="vyron-glass vyron-context fixed z-[78] flex w-60 flex-col gap-0.5 rounded-2xl p-1.5"
      style={{ left: Math.max(8, Math.min(at.x, window.innerWidth - 248)), top: Math.max(8, Math.min(at.y, window.innerHeight - list.length * 34 - (item ? 44 : 20))) }}
    >
      {item && (
        <div className="truncate px-2.5 py-1 text-[11px] font-semibold" style={{ color: accent }}>
          {item.name}
        </div>
      )}
      {list.map((entry) => (
        <button
          key={entry.label}
          type="button"
          role="menuitem"
          onClick={() => {
            setAt(null);
            entry.run();
          }}
          className="vyron-text-primary cursor-pointer rounded-xl px-2.5 py-2 text-start text-[12px] outline-none hover:bg-white/10 focus:bg-white/15"
        >
          {ar ? entry.labelAr : entry.label}
        </button>
      ))}
    </div>
  );
}
