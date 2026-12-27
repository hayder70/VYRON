import { useState } from 'react';
import { EFFECTS, MOODS, moodScene, setScene, useScene, type MoodId, type Scene } from '../utils/scene';

const TILE: Record<MoodId, string> = {
  original: 'linear-gradient(135deg,#3a3d46,#11131a)',
  cinema: 'linear-gradient(160deg,#0f4c5c,#1b1b1f 50%,#8a4b16)',
  dusk: 'linear-gradient(180deg,#6d2e6e,#f08a3c 70%,#ffd08a)',
  moonlight: 'linear-gradient(180deg,#0b1d51,#274690 60%,#9bb1e8)',
  noir: 'linear-gradient(135deg,#f1f1f1,#555 45%,#050505)',
  aurora: 'linear-gradient(150deg,#063b3a,#17d29b 45%,#7b4dff)',
  neon: 'linear-gradient(135deg,#ff1f8f,#3b0f6f 50%,#00c2ff)',
  dream: 'linear-gradient(160deg,#ffd9ec,#c9c4ff 60%,#bfe9ff)',
};
const AR: Record<MoodId, string> = { original: 'الأصلي', cinema: 'سينمائي', dusk: 'غروب ذهبي', moonlight: 'ضوء القمر', noir: 'أبيض وأسود', aurora: 'الشفق', neon: 'ليل النيون', dream: 'حلم' };
const EFFECT_NAMES = { none: ['None', 'بدون'], stars: ['Stars', 'نجوم'], snow: ['Snow', 'ثلج'], rain: ['Rain', 'مطر'], fireflies: ['Fireflies', 'يراعات'] } as const;

/** One tap changes the whole mood of the desktop; the sliders fine-tune it. */
export function SceneControl({ lang }: { lang: 'en' | 'ar' }) {
  const scene = useScene();
  const t = (en: string, ar: string) => (lang === 'ar' ? ar : en);
  const [before, setBefore] = useState<Scene | null>(null);
  const sliders = [
    ['brightness', t('Brightness', 'السطوع'), 40, 140],
    ['saturation', t('Colour strength', 'قوة الألوان'), 0, 200],
    ['blur', t('Background blur', 'ضبابية الخلفية'), 0, 20],
    ['vignette', t('Dark edges', 'تعتيم الحواف'), 0, 90],
  ] as const;

  return (
    <section aria-label={t('Atmosphere', 'الأجواء')} className="flex flex-col gap-2.5">
      <div className="vyron-text-primary text-[12.5px] font-semibold">{t('Atmosphere', 'الأجواء')}</div>
      <p className="vyron-text-muted text-[11px]">{t('Hover to try a mood, click to keep it.', 'مرر الماوس للتجربة وانقر للتثبيت.')}</p>
      <div className="grid grid-cols-2 gap-1.5" onMouseLeave={() => { if (before) setScene(before); setBefore(null); }}>
        {(Object.keys(MOODS) as MoodId[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={(before ?? scene).mood === id}
            onMouseEnter={() => { setBefore((b) => b ?? scene); setScene(moodScene(id)); }}
            onClick={() => { setBefore(null); setScene(moodScene(id)); }}
            className="relative h-14 cursor-pointer overflow-hidden rounded-xl transition-transform hover:scale-[1.03]"
            style={{ background: TILE[id], boxShadow: (before ?? scene).mood === id ? '0 0 0 2px var(--vyron-accent)' : '0 0 0 1px rgba(127,127,127,0.4)' }}
          >
            <span className="absolute inset-x-0 bottom-0 bg-black/55 py-0.5 text-[11px] font-semibold text-white">{t(MOODS[id].en, AR[id])}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="vyron-text-muted w-full text-[11px]">{t('Living sky', 'سماء متحركة')}</span>
        {EFFECTS.map((effect) => (
          <button
            key={effect}
            type="button"
            aria-pressed={scene.effect === effect}
            onClick={() => setScene({ ...scene, effect })}
            className={`vyron-inner-surface vyron-inner-hover vyron-text-primary h-7 cursor-pointer rounded-full px-2.5 text-[11px] ${scene.effect === effect ? 'vyron-accent-ring vyron-accent-soft' : ''}`}
          >
            {EFFECT_NAMES[effect][lang === 'ar' ? 1 : 0]}
          </button>
        ))}
      </div>
      {sliders.map(([key, label, min, max]) => (
        <label key={key} className="vyron-text-primary flex items-center gap-2 text-[11px]">
          <span className="w-24 shrink-0">{label}</span>
          <input type="range" min={min} max={max} value={scene[key]} onChange={(e) => setScene({ ...scene, [key]: Number(e.target.value) })} className="min-w-0 flex-1 cursor-pointer" style={{ accentColor: 'var(--vyron-accent)' }} />
        </label>
      ))}
    </section>
  );
}
