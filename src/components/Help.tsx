import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { GUIDE, type GuideKey } from '../utils/guide';

interface Tip {
  key: GuideKey;
  x: number;
  y: number;
  below: boolean;
}

/** A short hint beside whatever carries data-help, on a resting pointer or keyboard focus. */
export function HelpTip({ lang }: { lang: 'en' | 'ar' }) {
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => {
    let timer = 0;
    let on: HTMLElement | null = null;
    const hide = () => {
      window.clearTimeout(timer);
      on?.removeAttribute('aria-describedby');
      on = null;
      setTip(null);
    };
    const show = (target: EventTarget | null, wait: number) => {
      const el = target instanceof Element ? target.closest<HTMLElement>('[data-help]') : null;
      if (el === on) return;
      hide();
      if (!el || !(el.dataset.help! in GUIDE)) return;
      on = el;
      timer = window.setTimeout(() => {
        const r = el.getBoundingClientRect();
        const below = r.top < window.innerHeight / 2;
        el.setAttribute('aria-describedby', 'vyron-tip');
        setTip({ key: el.dataset.help as GuideKey, x: Math.max(130, Math.min(window.innerWidth - 130, r.left + r.width / 2)), y: below ? r.bottom + 8 : r.top - 8, below });
      }, wait);
    };
    const over = (e: PointerEvent) => show(e.target, 650);
    const focus = (e: FocusEvent) => (e.target as Element).matches(':focus-visible') && show(e.target, 0);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    window.addEventListener('pointerover', over);
    window.addEventListener('focusin', focus);
    window.addEventListener('focusout', hide);
    window.addEventListener('pointerdown', hide, true);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('keydown', key);
    return () => {
      hide();
      window.removeEventListener('pointerover', over);
      window.removeEventListener('focusin', focus);
      window.removeEventListener('focusout', hide);
      window.removeEventListener('pointerdown', hide, true);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('keydown', key);
    };
  }, []);

  if (!tip) return null;
  const [name, text] = GUIDE[tip.key][lang];
  return (
    <div
      id="vyron-tip"
      role="tooltip"
      data-no-translate
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="vyron-glass vyron-context pointer-events-none z-[90] w-60 rounded-xl px-3 py-2"
      style={{ position: 'fixed', left: tip.x - 120, ...(tip.below ? { top: tip.y } : { bottom: window.innerHeight - tip.y }) }}
    >
      <p className="vyron-text-primary text-[11.5px] font-semibold">{name}</p>
      <p className="vyron-text-muted text-[11px] leading-snug">{text}</p>
    </div>
  );
}

/** "What does this do?": every control, in one list. */
export function HelpDrawer({ lang, onClose }: { lang: 'en' | 'ar'; onClose: () => void }) {
  const ar = lang === 'ar';
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus(), []);
  return (
    <aside
      role="dialog"
      aria-label={ar ? 'ماذا يفعل هذا؟' : 'What does this do?'}
      data-no-translate
      dir={ar ? 'rtl' : 'ltr'}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onClose();
      }}
      className={`vyron-glass vyron-context z-[76] flex w-[min(340px,92vw)] flex-col gap-2 rounded-3xl p-4 ${ar ? 'left-3' : 'right-3'}`}
      style={{ position: 'fixed', top: 12, bottom: 12 }}
    >
      <header className="flex items-center justify-between">
        <h2 className="vyron-text-primary text-[14px] font-semibold">{ar ? 'ماذا يفعل هذا؟' : 'What does this do?'}</h2>
        <button ref={close} type="button" onClick={onClose} aria-label={ar ? 'إغلاق' : 'Close'} className="vyron-inner-surface vyron-text-primary grid h-8 w-8 cursor-pointer place-items-center rounded-full">
          <X className="h-3.5 w-3.5" />
        </button>
      </header>
      <dl className="vyron-scroll flex-1 space-y-2.5 overflow-y-auto">
        {Object.entries(GUIDE).map(([key, words]) => (
          <div key={key}>
            <dt className="vyron-text-primary text-[12px] font-semibold">{words[lang][0]}</dt>
            <dd className="vyron-text-muted text-[11.5px]">{words[lang][1]}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
