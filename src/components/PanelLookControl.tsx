import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { setPanelLook, type PanelLook } from '../utils/panelLook';

const GROUNDS = ['#0c0e14', '#111c33', '#1f1a3d', '#0d2b29', '#2b1220', '#2a2118', '#f4f1ea'];
const ACCENTS = ['#e8d5a8', '#fbbf24', '#2dd4bf', '#38bdf8', '#a78bfa', '#fb7185', '#4ade80'];

/** Colour and transparency controls for an open window. Hovering a swatch previews it. */
export function PanelLookControl({ look, onPreview, lang, section }: {
  section?: string;
  look: PanelLook;
  onPreview: (patch: PanelLook | null) => void;
  lang: 'en' | 'ar';
}) {
  const t = (en: string, ar: string) => (lang === 'ar' ? ar : en);
  const [live, setLive] = useState(look.opacity ?? 96);
  const rows = [
    ['bg', t('Window', 'النافذة'), GROUNDS, look.bg],
    ['accent', t('Icons', 'الأيقونات'), ACCENTS, look.accent],
  ] as const;
  return (
    <div role="group" aria-label={t('Window look', 'مظهر النافذة')} className="vyron-inner-surface vyron-text-primary flex flex-col gap-2 rounded-2xl p-3 text-[11.5px]">
      {rows.map(([key, title, list, chosen]) => (
        <div key={key} className="flex flex-wrap items-center gap-1.5">
          <span className="vyron-text-muted w-full">{title}</span>
          {list.map((hex) => (
            <button
              key={hex}
              type="button"
              aria-label={`${title} ${hex}`}
              aria-pressed={chosen === hex}
              onMouseEnter={() => onPreview({ [key]: hex })}
              onMouseLeave={() => onPreview(null)}
              onClick={() => {
                onPreview(null);
                setPanelLook({ ...look, [key]: hex }, section);
              }}
              className="h-5 w-5 cursor-pointer rounded-full transition-transform hover:scale-115"
              style={{ background: hex, boxShadow: chosen === hex ? '0 0 0 2px var(--vyron-text)' : '0 0 0 1px rgba(127,127,127,0.55)' }}
            />
          ))}
          <input
            type="color"
            aria-label={`${title} ${t('any colour', 'أي لون')}`}
            value={chosen ?? list[0]}
            onChange={(e) => setPanelLook({ ...look, [key]: e.target.value }, section)}
            className="h-6 w-6 cursor-pointer border-0 bg-transparent p-0"
          />
        </div>
      ))}
      <div className="flex items-center gap-2">
        <span className="vyron-text-muted shrink-0">{t('Transparency', 'الشفافية')}</span>
        <input
          type="range"
          aria-label={t('Window transparency', 'شفافية النافذة')}
          min={0}
          max={70}
          value={100 - (look.opacity ?? live)}
          onChange={(e) => {
            const opacity = 100 - Number(e.target.value);
            setLive(opacity);
            setPanelLook({ ...look, opacity }, section);
          }}
          className="min-w-0 flex-1 cursor-pointer"
          style={{ accentColor: look.accent ?? 'var(--vyron-accent)' }}
        />
        <span className="vyron-text-muted shrink-0">{t('Blur', 'الضبابية')}</span>
        <input
          type="range"
          aria-label={t('Background blur', 'ضبابية الخلفية')}
          min={0}
          max={40}
          value={look.blur ?? 16}
          onChange={(e) => setPanelLook({ ...look, blur: Number(e.target.value) }, section)}
          className="w-20 cursor-pointer"
          style={{ accentColor: look.accent ?? 'var(--vyron-accent)' }}
        />
        <button
          type="button"
          onClick={() => {
            setLive(96);
            setPanelLook({}, section);
          }}
          className="vyron-inner-hover flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5"
        >
          <RotateCcw className="h-3 w-3" />
          {t('Default', 'الافتراضي')}
        </button>
      </div>
    </div>
  );
}
