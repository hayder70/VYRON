/* The clock's time and date logic, apart from how it looks. */
import { useEffect, useState } from 'react';

export type ClockDateStyle = 'full' | 'long' | 'short' | 'numeric' | 'off';
export type ClockFont = 'sans' | 'serif' | 'mono' | 'rounded';

export const FONTS: Record<ClockFont, string> = {
  sans: '"Segoe UI Variable Display", "Segoe UI", Inter, system-ui, sans-serif',
  serif: 'Constantia, Georgia, "Times New Roman", serif',
  mono: '"Cascadia Code", Consolas, "DejaVu Sans Mono", monospace',
  rounded: '"Arial Rounded MT Bold", "Nunito", "Segoe UI", sans-serif',
};

const DATES: Record<Exclude<ClockDateStyle, 'off'>, Intl.DateTimeFormatOptions> = {
  full: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  long: { weekday: 'long', day: 'numeric', month: 'long' },
  short: { weekday: 'short', day: 'numeric', month: 'short' },
  numeric: { day: '2-digit', month: '2-digit', year: 'numeric' },
};

const locale = (lang: 'en' | 'ar') => (lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB');
const zoneOf = (timeZone?: string) => {
  try {
    if (timeZone) new Intl.DateTimeFormat('en', { timeZone });
    return timeZone || undefined;
  } catch {
    return undefined;
  }
};

export function timeParts(now: Date, timeZone: string | undefined, hour24: boolean, lang: 'en' | 'ar') {
  const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: zoneOf(timeZone) }).formatToParts(now);
  const of = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const hour = of('hour');
  return {
    hour,
    hh: hour24 ? String(hour).padStart(2, '0') : String(hour % 12 || 12),
    mm: String(of('minute')).padStart(2, '0'),
    ss: String(of('second')).padStart(2, '0'),
    period: hour24 ? '' : hour < 12 ? (lang === 'ar' ? 'ص' : 'AM') : lang === 'ar' ? 'م' : 'PM',
  };
}

export const dateText = (now: Date, timeZone: string | undefined, style: ClockDateStyle, lang: 'en' | 'ar') =>
  style === 'off' ? '' : new Intl.DateTimeFormat(locale(lang), { ...(DATES[style] ?? DATES.long), timeZone: zoneOf(timeZone) }).format(now);

export const greeting = (hour: number, lang: 'en' | 'ar') =>
  hour >= 5 && hour < 12 ? (lang === 'ar' ? 'صباح الخير' : 'Good morning') : hour >= 12 && hour < 18 ? (lang === 'ar' ? 'طاب يومك' : 'Good afternoon') : lang === 'ar' ? 'مساء الخير' : 'Good evening';

/** The time now, renewed on the second or on the minute; nothing runs while the window is hidden. */
export function useNow(everySecond: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const next = new Date();
      setNow(next);
      const step = everySecond ? 1000 : 60000;
      timer = window.setTimeout(tick, step - (next.getTime() % step) + 15);
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [everySecond]);
  return now;
}
