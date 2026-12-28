import type { VyronTheme } from '../types/vyron';

/** What the top-left corner shows: automatic, the full brand, the emblem alone, or nothing. */
export function BrandingControl({ theme, onUpdate, lang }: {
  theme: VyronTheme;
  onUpdate: (patch: Partial<VyronTheme>) => void;
  lang: 'en' | 'ar';
}) {
  const t = (en: string, ar: string) => (lang === 'ar' ? ar : en);
  const mode = theme.brandingMode ?? 'auto';
  return (
    <section aria-label={t('Logo', 'الشعار')} className="vyron-inner-surface vyron-text-primary flex flex-col gap-2.5 rounded-2xl p-3 text-[11.5px]">
      <span className="text-[12.5px] font-semibold">{t('Logo', 'الشعار')}</span>
      <div className="grid grid-cols-2 gap-1">
        {([['auto', t('Auto', 'تلقائي')], ['full', t('Full brand', 'كامل')], ['emblem', t('Emblem only', 'الرمز فقط')], ['hidden', t('Hidden', 'مخفي')]] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => onUpdate({ brandingMode: id })}
            className={`vyron-inner-surface vyron-inner-hover h-8 cursor-pointer rounded-full ${mode === id ? 'vyron-accent-ring vyron-accent-soft' : ''}`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="vyron-text-muted text-[11px]">{t('Auto shows the full brand at first, then the emblem.', 'التلقائي يعرض الشعار كاملاً أولاً ثم الرمز فقط.')}</p>
    </section>
  );
}
