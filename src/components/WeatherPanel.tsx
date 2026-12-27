import { useState } from 'react';
import { X } from 'lucide-react';
import { findCities, refreshWeather, setWeather, SKIES, skyNow, useWeather, type City, type WeatherMode } from '../utils/weather';

const NAMES: Record<WeatherMode, [string, string]> = {
  off: ['Off', 'إيقاف'],
  live: ['Live', 'طقس حي'],
  sun: ['Sunny', 'مشمس'],
  moon: ['Night', 'ليل'],
  cloud: ['Cloudy', 'غائم'],
  rain: ['Rain', 'مطر'],
  storm: ['Storm', 'عاصفة'],
  snow: ['Snow', 'ثلج'],
  wind: ['Wind', 'رياح'],
  hurricane: ['Hurricane', 'إعصار'],
};

export function WeatherPanel({ lang, accent, onClose }: { lang: 'en' | 'ar'; accent: string; onClose: () => void }) {
  const weather = useWeather();
  const t = (en: string, ar: string) => (lang === 'ar' ? ar : en);
  // The city in the computer's time zone is only a suggestion; nothing is sent until "Search".
  const [query, setQuery] = useState(() => weather.city?.name ?? Intl.DateTimeFormat().resolvedOptions().timeZone?.split('/').pop()?.replace(/_/g, ' ') ?? '');
  const [found, setFound] = useState<City[]>([]);
  const [note, setNote] = useState('');
  const now = skyNow(weather);

  const chip = (mode: WeatherMode) => (
    <button
      key={mode}
      type="button"
      aria-pressed={weather.mode === mode}
      onClick={() => {
        setWeather({ mode });
        if (mode === 'live') void refreshWeather(true).catch(() => setNote(t('No answer. Check the internet connection.', 'لا يوجد رد. تأكد من الإنترنت.')));
      }}
      className={`h-7 cursor-pointer rounded-full border px-2.5 text-[11px] ${weather.mode === mode ? 'border-white/70 bg-white/20' : 'border-white/15 hover:bg-white/10'}`}
    >
      {NAMES[mode][lang === 'ar' ? 1 : 0]}
    </button>
  );

  const search = async () => {
    setNote('');
    setFound([]);
    try {
      const cities = await findCities(query.trim());
      setFound(cities);
      if (!cities.length) setNote(t('No city found.', 'لم يتم العثور على المدينة.'));
    } catch {
      setNote(t('No answer. Check the internet connection.', 'لا يوجد رد. تأكد من الإنترنت.'));
    }
  };

  return (
    <section
      aria-label={t('Weather', 'الطقس')}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="fixed right-6 top-20 z-50 max-h-[calc(100vh-190px)] w-[310px] overflow-y-auto rounded-2xl border border-white/12 bg-[#0c0e12]/95 p-3.5 text-white shadow-2xl"
    >
      <div className="mb-2 flex items-center">
        <h2 className="flex-1 text-[13px] font-semibold" style={{ color: accent }}>
          {t('Weather', 'الطقس')}
        </h2>
        <button type="button" onClick={onClose} aria-label={t('Close', 'إغلاق')} className="grid h-6 w-6 cursor-pointer place-items-center rounded-full hover:bg-white/10">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex flex-wrap gap-1">{(['off', ...SKIES] as WeatherMode[]).map(chip)}</div>

      <div className="mt-3 border-t border-white/10 pt-3">
        <p className="text-[11px] text-white/60">{t('Live weather of your city. It uses the internet: the name you search and the city position go to Open-Meteo.', 'الطقس الحي لمدينتك. يستخدم الإنترنت: يُرسل اسم المدينة وموقعها إلى Open-Meteo.')}</p>
        <form
          className="mt-2 flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void search();
          }}
        >
          <input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={60} aria-label={t('City', 'المدينة')} placeholder={t('City', 'المدينة')} className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-[12px] outline-none" />
          <button type="submit" disabled={query.trim().length < 2} className="cursor-pointer rounded-lg border border-white/20 px-2.5 text-[11px] hover:bg-white/10 disabled:opacity-40">
            {t('Search', 'بحث')}
          </button>
        </form>
        {found.map((city) => (
          <button
            key={`${city.lat},${city.lon}`}
            type="button"
            onClick={() => {
              setWeather({ city, mode: 'live', reading: undefined });
              setFound([]);
              void refreshWeather(true).catch(() => setNote(t('No answer. Check the internet connection.', 'لا يوجد رد. تأكد من الإنترنت.')));
            }}
            className="mt-1 block w-full cursor-pointer truncate rounded-lg px-2 py-1 text-start text-[12px] hover:bg-white/10"
          >
            {city.name} · {city.country}
          </button>
        ))}
        {weather.mode === 'live' && weather.city && (
          <p className="mt-2 text-[12px]">
            {weather.city.name}
            {weather.reading && now ? ` · ${Math.round(weather.reading.temp)}°C · ${NAMES[now.sky][lang === 'ar' ? 1 : 0]}` : ''}
          </p>
        )}
        {weather.mode === 'live' && !weather.city && <p className="mt-2 text-[11px] text-amber-200">{t('Search for your city first.', 'ابحث عن مدينتك أولاً.')}</p>}
        {note && <p className="mt-2 text-[11px] text-amber-200">{note}</p>}
      </div>

      <div className="mt-3 border-t border-white/10 pt-3">
        <label className="flex items-center gap-2 text-[11px]">
          <span className="w-24 shrink-0">{t('Rain / snow', 'شدة المطر والثلج')}</span>
          <input type="range" min={1} max={100} value={weather.strength} onChange={(e) => setWeather({ strength: Number(e.target.value) })} className="min-w-0 flex-1 cursor-pointer" style={{ accentColor: accent }} />
        </label>
        <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px]">
          <input type="checkbox" checked={weather.lightning} onChange={(e) => setWeather({ lightning: e.target.checked })} style={{ accentColor: accent }} />
          {t('Lightning with rain (flashing light)', 'برق مع المطر (ضوء وامض)')}
        </label>
        <p className="mt-2 text-[10px] text-white/45">Weather data by Open-Meteo.com (CC BY 4.0)</p>
      </div>
    </section>
  );
}
