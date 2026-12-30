import { memo } from 'react';
import { dateText, FONTS, timeParts, useNow, type ClockDateStyle, type ClockFont } from '../../utils/clockFace';

export interface SignatureClockProps {
  color: string;
  accent: string;
  font: ClockFont;
  weight: number;
  hour24: boolean;
  seconds: boolean;
  dateStyle: ClockDateStyle;
  timeZone?: string;
  lang: 'en' | 'ar';
  /** Height of the digits, any CSS length. */
  size: string;
  extra?: string;
}

/** VYRON's own clock: tall hours, minutes in the accent colour, a fine line, then the date. */
export const SignatureClock = memo(function SignatureClock({ color, accent, font, weight, hour24, seconds, dateStyle, timeZone, lang, size, extra }: SignatureClockProps) {
  const now = useNow(seconds);
  const t = timeParts(now, timeZone, hour24, lang);
  const date = dateText(now, timeZone, dateStyle, lang);
  // A soft shade behind light writing (a light one behind dark writing) keeps it readable on any picture.
  const light = !/^#[0-3]/i.test(color);
  const halo = light ? '0, 0, 0' : '255, 255, 255';
  return (
    <div
      data-vyron-signature
      className="flex flex-col items-center px-10 py-6 select-none"
      style={{ color, fontFamily: FONTS[font], textShadow: `0 2px 4px rgba(${halo}, 0.6), 0 0 22px rgba(${halo}, 0.55)`, background: `radial-gradient(closest-side, rgba(${halo}, 0.38), rgba(${halo}, 0.2) 55%, transparent)` }}
    >
      <div dir="ltr" role="timer" aria-label={`${t.hh}:${t.mm} ${t.period}`} className="flex items-start leading-none tabular-nums" style={{ fontSize: size, fontWeight: weight, letterSpacing: '-0.035em' }}>
        <span key={t.hh} className="vyron-digit">{t.hh}</span>
        <span aria-hidden="true" className="px-[0.04em] opacity-40" style={{ transform: 'translateY(-0.06em)' }}>:</span>
        <span key={t.mm} className="vyron-digit" style={{ color: accent }}>{t.mm}</span>
        {(seconds || t.period) && (
          <span className="ms-[0.12em] flex flex-col gap-[0.35em] pt-[0.14em] text-[0.17em] font-medium" style={{ letterSpacing: '0.08em' }}>
            {t.period && <span style={{ color: accent }}>{t.period}</span>}
            {seconds && <span>{t.ss}</span>}
          </span>
        )}
      </div>
      <div aria-hidden="true" className="mt-3 flex w-[min(100%,15rem)] items-center gap-2">
        <span className="h-px flex-1 opacity-25" style={{ background: color }} />
        <span className="h-1.5 w-1.5 rotate-45" style={{ background: accent }} />
        <span className="h-px flex-1 opacity-25" style={{ background: color }} />
      </div>
      {date && <span className="mt-2.5 text-[15.5px] font-semibold tracking-[0.12em] whitespace-nowrap">{date}</span>}
      {extra && <span className="mt-1 text-[13px] font-medium tracking-[0.1em] whitespace-nowrap opacity-90">{extra}</span>}
    </div>
  );
});
