import type { VyronTheme } from '../types/vyron';
import type { ClockDateStyle, ClockFont } from '../utils/clockFace';

const PRESETS: [string, string, ClockFont, number][] = [
  ['Horizon', 'الأفق', 'sans', 400],
  ['Editorial', 'الصحيفة', 'serif', 500],
  ['Instrument', 'الآلة', 'mono', 300],
  ['Solid', 'الصلبة', 'sans', 600],
];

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
      <div className="flex gap-1" role="group" aria-label={t('Signature clock style', 'طراز الساعة المميزة')}>
        {PRESETS.map(([en, ar, clockFont, clockWeight]) => (
          <button
            key={en}
            type="button"
            aria-pressed={theme.clockShape === 'signature' && theme.clockFont === clockFont && theme.clockWeight === clockWeight}
            onClick={() => onUpdate({ clockShape: 'signature', clockFont, clockWeight })}
            className={`vyron-inner-surface vyron-inner-hover h-8 flex-1 cursor-pointer rounded-full ${theme.clockShape === 'signature' && theme.clockFont === clockFont && theme.clockWeight === clockWeight ? 'vyron-accent-ring vyron-accent-soft' : ''}`}
          >
            {t(en, ar)}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2">
        <span className="w-20 shrink-0">{t('Typeface', 'الخط')}</span>
        <select value={theme.clockFont} onChange={(e) => onUpdate({ clockShape: 'signature', clockFont: e.target.value as ClockFont })} className="vyron-inner-surface min-w-0 flex-1 cursor-pointer rounded-lg px-2 py-1">
          <option value="sans">{t('Clean', 'نظيف')}</option>
          <option value="serif">{t('Serif', 'كلاسيكي')}</option>
          <option value="mono">{t('Monospace', 'متساوي العرض')}</option>
          <option value="rounded">{t('Rounded', 'مدوّر')}</option>
        </select>
      </label>
      <label className="flex items-center gap-2">
        <span className="w-20 shrink-0">{t('Weight', 'السُمك')}</span>
        <input type="range" min={100} max={700} step={100} value={theme.clockWeight} onChange={(e) => onUpdate({ clockShape: 'signature', clockWeight: Number(e.target.value) })} className="min-w-0 flex-1 cursor-pointer" style={{ accentColor: 'var(--vyron-accent)' }} />
        <span className="w-8 text-end tabular-nums">{theme.clockWeight}</span>
      </label>
      <label className="flex items-center gap-2">
        <span className="w-20 shrink-0">{t('Size', 'الحجم')}</span>
        <input type="range" min={50} max={150} value={theme.clockScale} onChange={(e) => onUpdate({ clockScale: Number(e.target.value) })} className="min-w-0 flex-1 cursor-pointer" style={{ accentColor: 'var(--vyron-accent)' }} />
        <span className="w-8 text-end tabular-nums">{theme.clockScale}</span>
      </label>
      <label className="flex items-center gap-2">
        <span className="w-20 shrink-0">{t('Date', 'التاريخ')}</span>
        <select value={theme.clockDateStyle} onChange={(e) => onUpdate({ clockShape: 'signature', clockDateStyle: e.target.value as ClockDateStyle })} className="vyron-inner-surface min-w-0 flex-1 cursor-pointer rounded-lg px-2 py-1">
          <option value="full">{t('Day, date and year', 'اليوم والتاريخ والسنة')}</option>
          <option value="long">{t('Day and date', 'اليوم والتاريخ')}</option>
          <option value="short">{t('Short', 'مختصر')}</option>
          <option value="numeric">{t('Numbers', 'أرقام')}</option>
          <option value="off">{t('No date', 'بدون تاريخ')}</option>
        </select>
      </label>
      <label className="flex cursor-pointer items-center justify-between">
        {t('24-hour time', 'نظام 24 ساعة')}
        <input type="checkbox" checked={theme.clockHour24} onChange={() => onUpdate({ clockShape: 'signature', clockHour24: !theme.clockHour24 })} className="h-4 w-4 cursor-pointer" />
      </label>
      <label className="flex cursor-pointer items-center justify-between">
        {t('Hide the clock', 'إخفاء الساعة')}
        <input type="checkbox" checked={theme.clockHidden} onChange={() => onUpdate({ clockHidden: !theme.clockHidden })} className="h-4 w-4 cursor-pointer" />
      </label>
      <label className="flex cursor-pointer items-center justify-between">
        {t('Show seconds', 'إظهار الثواني')}
        <input type="checkbox" checked={theme.clockSeconds} onChange={() => onUpdate({ clockSeconds: !theme.clockSeconds })} className="h-4 w-4 cursor-pointer" />
      </label>
    </section>
  );
}
