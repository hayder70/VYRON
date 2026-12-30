import { useEffect, useRef } from 'react';
import { Check, X } from 'lucide-react';
import { PRESETS, WALLPAPERS } from '../types/vyron';

/** Complete looks side by side: picture, colours, icons, clock and dock in one click. */
const rank = (id: string) => (id.startsWith('calm-') ? 0 : id.startsWith('anime-') ? 1 : 2);

export function LooksGallery({ lang, activeId, clean, onClean, iconAuto, onIconAuto, onPick, onClose }: {
  lang: 'en' | 'ar';
  activeId: string | null;
  clean: boolean;
  onClean: (next: boolean) => void;
  iconAuto: boolean;
  onIconAuto: (next: boolean) => void;
  onPick: (presetId: string) => void;
  onClose: () => void;
}) {
  const ar = lang === 'ar';
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus(), []);
  return (
    <div
      role="dialog"
      aria-label={ar ? 'المظاهر' : 'Looks'}
      data-no-translate
      dir={ar ? 'rtl' : 'ltr'}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onClose();
      }}
      className="vyron-glass vyron-context z-[74] mx-auto flex max-h-[64vh] w-[min(860px,94vw)] flex-col gap-3 rounded-3xl p-4"
      style={{ position: 'fixed', left: 0, right: 0, bottom: 20 }}
    >
      <header className="flex items-center gap-3">
        <h2 className="vyron-text-primary me-auto text-[14px] font-semibold">{ar ? 'المظاهر' : 'Looks'}</h2>
        <button type="button" role="switch" aria-checked={clean} onClick={() => onClean(!clean)} className="vyron-inner-surface vyron-text-primary flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11.5px]">
          <Check className={`h-3.5 w-3.5 ${clean ? '' : 'opacity-20'}`} />
          {ar ? 'شاشة نظيفة (الساعة وأيقونات الأسفل فقط)' : 'Clean screen (clock and bottom icons only)'}
        </button>
        <button type="button" role="switch" aria-checked={iconAuto} onClick={() => onIconAuto(!iconAuto)} className="vyron-inner-surface vyron-text-primary flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11.5px]">
          <Check className={`h-3.5 w-3.5 ${iconAuto ? '' : 'opacity-20'}`} />
          {ar ? 'ألوان الأيقونات تتبع الخلفية' : 'Icon colours follow the background'}
        </button>
        <button ref={close} type="button" onClick={onClose} aria-label={ar ? 'إغلاق' : 'Close'} className="vyron-inner-surface vyron-text-primary grid h-8 w-8 cursor-pointer place-items-center rounded-full">
          <X className="h-3.5 w-3.5" />
        </button>
      </header>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3 overflow-y-auto p-0.5">
        {/* The calm sceneries come first, then the anime ones. */}
        {[...PRESETS].sort((a, b) => rank(a.id) - rank(b.id)).map((p) => {
          const t = p.theme;
          const picture = WALLPAPERS.find((w) => w.id === t.wallpaperId)?.url;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={p.id === activeId}
              onClick={() => onPick(p.id)}
              className={`vyron-inner-surface cursor-pointer overflow-hidden rounded-2xl text-start ${p.id === activeId ? 'vyron-accent-ring' : ''}`}
            >
              <span
                className="relative block h-24 bg-cover bg-center"
                style={{ background: t.bgMode === 'wallpaper' && picture ? `center / cover url("${picture}")` : t.bgMode === 'gradient' ? `linear-gradient(160deg, ${t.bgColor}, ${t.bgColor2})` : t.bgColor }}
              >
                <span dir="ltr" className="absolute inset-0 grid place-items-center text-[22px] font-extralight [text-shadow:0_1px_8px_rgba(0,0,0,.6)]" style={{ color: t.clockColor }}>
                  10:24
                </span>
                <span dir="ltr" className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
                  {[0, 1, 2, 3].map((i) => (
                    <i key={i} className="h-3.5 w-3.5" style={{ background: i === 1 ? p.swatch : t.iconBgColor, borderRadius: t.iconShape === 'circle' ? 999 : 4, boxShadow: `0 0 0 1px ${p.secondary}66` }} />
                  ))}
                </span>
              </span>
              <span className="vyron-text-primary block px-3 py-2 text-[11.5px] font-medium">{ar ? p.labelAr : p.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
