import { setProfile, useProfile } from '../utils/performance';

export function PerformanceControl({ lang }: { lang: 'en' | 'ar' }) {
  const profile = useProfile();
  const t = (en: string, ar: string) => (lang === 'ar' ? ar : en);
  return (
    <section aria-label={t('Performance', 'الأداء')} className="vyron-inner-surface vyron-text-primary flex flex-col gap-2.5 rounded-2xl p-3 text-[11.5px]">
      <span className="text-[12.5px] font-semibold">{t('Performance', 'الأداء')}</span>
      <div className="flex gap-1">
        {([['high', t('High', 'عالي')], ['balanced', t('Balanced', 'متوازن')], ['low', t('Low power', 'توفير الطاقة')]] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={profile === id}
            onClick={() => setProfile(id)}
            className={`vyron-inner-surface vyron-inner-hover h-8 flex-1 cursor-pointer rounded-full ${profile === id ? 'vyron-accent-ring vyron-accent-soft' : ''}`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="vyron-text-muted text-[11px]">{t('Low power draws fewer drops, less often, and turns background blur off.', 'توفير الطاقة يقلل القطرات وسرعة الرسم ويلغي ضبابية الخلفية.')}</p>
    </section>
  );
}
