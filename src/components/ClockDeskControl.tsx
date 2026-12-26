import type { VyronTheme } from '../types/vyron';

/** How the clock on the desktop is seen: where it sits, how clear it is, and its seconds. */
export function ClockDeskControl({ theme, onUpdate, lang }: {
  theme: VyronTheme;
  onUpdate: (patch: Partial<VyronTheme>) => void;
  lang: 'en' | 'ar';
}) {
  const t = (en: string, ar: string) => (lang === 'ar' ? ar : en);
  return (
    <section aria-label={t('Desktop clock', 'ساعة سطح المكتب')} className="vyron-inner-surface vyron-text-primary flex flex-col gap-2.5 rounded-2xl p-3 text-[11.5px]">
      <span className="text-[12.5px] font-semibold">{t('Desktop clock', 'ساعة سطح المكتب')}</span>
      <div className="flex gap-1">
        {([['left', t('Left side', 'اليسار')], ['center', t('Middle', 'الوسط')], ['right', t('Right side', 'اليمين')]] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={theme.clockPosition === id}
            onClick={() => onUpdate({ clockPosition: id, clockCustomPos: undefined })}
            className={`vyron-inner-surface vyron-inner-hover h-8 flex-1 cursor-pointer rounded-full ${theme.clockPosition === id ? 'vyron-accent-ring vyron-accent-soft' : ''}`}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2">
        <span className="w-20 shrink-0">{t('Clarity', 'الوضوح')}</span>
        <input type="range" min={0} max={100} value={theme.clockClarity} onChange={(e) => onUpdate({ clockClarity: Number(e.target.value) })} className="min-w-0 flex-1 cursor-pointer" style={{ accentColor: 'var(--vyron-accent)' }} />
        <span className="w-8 text-end tabular-nums">{theme.clockClarity}</span>
      </label>
      <label className="flex cursor-pointer items-center justify-between">
        {t('Show seconds', 'إظهار الثواني')}
        <input type="checkbox" checked={theme.clockSeconds} onChange={() => onUpdate({ clockSeconds: !theme.clockSeconds })} className="h-4 w-4 cursor-pointer" />
      </label>
    </section>
  );
}
