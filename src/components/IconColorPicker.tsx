import { useEffect } from 'react';
import { X } from 'lucide-react';

export const ICON_COLORS = ['#2563eb', '#0891b2', '#059669', '#65a30d', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#9333ea', '#4f46e5', '#475569', '#111827'];

/** Colour of one dock circle; the others keep theirs. */
export function IconColorPicker({ name, value, lang, onPick, onEachDifferent, onResetAll, onClose }: {
  name: string;
  value: string | undefined;
  lang: 'en' | 'ar';
  onPick: (color: string | undefined) => void;
  onEachDifferent: () => void;
  onResetAll: () => void;
  onClose: () => void;
}) {
  const t = (en: string, ar: string) => (lang === 'ar' ? ar : en);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const button = 'vyron-inner-surface vyron-inner-hover vyron-text-primary h-8 cursor-pointer rounded-full px-3 text-[11.5px]';

  return (
    <section
      role="dialog"
      aria-label={t('Icon colour', 'لون الأيقونة')}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="vyron-glass fixed bottom-[150px] left-1/2 z-50 flex w-[264px] -translate-x-1/2 flex-col gap-3 rounded-3xl p-4"
    >
      <header className="flex items-center justify-between">
        <span className="vyron-text-primary text-[13px] font-semibold">{t('Colour of', 'لون')} {name}</span>
        <button type="button" onClick={onClose} aria-label={t('Close', 'إغلاق')} className={`${button} grid w-8 place-items-center !px-0`}>
          <X className="h-3.5 w-3.5" />
        </button>
      </header>
      <div className="grid grid-cols-6 gap-2">
        {ICON_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={color}
            aria-pressed={value === color}
            onClick={() => onPick(color)}
            className="h-8 w-8 cursor-pointer rounded-full"
            style={{ background: color, boxShadow: value === color ? '0 0 0 2px #fff' : '0 0 0 1px rgba(255,255,255,0.25)' }}
          />
        ))}
      </div>
      <label className="vyron-text-primary flex cursor-pointer items-center justify-between text-[11.5px]">
        {t('Any colour', 'أي لون')}
        <input type="color" value={value ?? '#2563eb'} onChange={(e) => onPick(e.target.value)} className="h-7 w-10 cursor-pointer border-0 bg-transparent p-0" />
      </label>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => onPick(undefined)} className={button}>{t('Default', 'الافتراضي')}</button>
        <button type="button" onClick={onEachDifferent} className={button}>{t('A colour each', 'لون لكل واحدة')}</button>
        <button type="button" onClick={onResetAll} className={button}>{t('Reset all', 'إعادة الكل')}</button>
      </div>
    </section>
  );
}
