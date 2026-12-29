import { Check, MoreHorizontal, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface MoreItem {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Present for switches: whether it is on now. */
  on?: boolean;
  busy?: boolean;
  run: () => void;
}

/** The less-used buttons, one click away, each with its name. */
export function MoreMenu({ items, accent, lang, dot }: { items: MoreItem[]; accent: string; lang: 'en' | 'ar'; dot: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const ar = lang === 'ar';
  const rows = () => Array.from(box.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]') ?? []);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    rows()[0]?.focus();
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', outside, true);
    return () => window.removeEventListener('pointerdown', outside, true);
  }, [open]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === 'Tab') return setOpen(false);
    const list = rows();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : null;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // Escape closes this menu only, not what is open behind it
      close(true);
    } else if (next !== null) {
      e.preventDefault();
      list[(next + list.length) % list.length]?.focus();
    }
  };

  return (
    <div ref={box} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        data-help="more"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`vyron-fluid-node flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-medium ${
          open ? 'vyron-accent-ring vyron-accent-soft' : 'vyron-text-primary hover:bg-white/10'
        }`}
      >
        <MoreHorizontal className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
        <span className="whitespace-nowrap">{ar ? 'المزيد' : 'More'}</span>
        {dot && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ background: accent }} />}
      </button>
      {open && (
        <div
          role="menu"
          aria-label={ar ? 'المزيد' : 'More'}
          dir={ar ? 'rtl' : 'ltr'}
          className="vyron-glass vyron-menu absolute top-10 right-0 flex max-h-[calc(100vh-84px)] w-56 flex-col gap-0.5 overflow-y-auto rounded-2xl p-1.5"
        >
          {items.map(({ id, label, icon: Icon, on, busy, run }) => (
            <button
              key={id}
              type="button"
              role={on === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={on}
              tabIndex={-1}
              data-item={id}
              onClick={() => {
                close(true);
                run();
              }}
              className={`flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-start text-[12px] outline-none hover:bg-white/10 focus:bg-white/15 ${
                on ? 'vyron-accent-soft' : ''
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
              <span className="vyron-text-primary flex-1 whitespace-nowrap">{label}</span>
              {busy && <span aria-label={ar ? 'تعمل' : 'running'} className="h-1.5 w-1.5 rounded-full" style={{ background: accent }} />}
              {on && <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
