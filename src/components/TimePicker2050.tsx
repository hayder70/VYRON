import { useEffect, useRef, useState } from 'react';
import {
  AlarmClock,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Flag,
  Pause,
  Play,
  RotateCcw,
  Timer,
  X,
} from 'lucide-react';
import { hexToRgbString, type ClockDisplayMode } from '../types/vyron';
import { getClockPartsInTimeZone } from '../utils/timezone';

export interface ParsedTime12 {
  hour24: number;
  hour12: number;
  minute: number;
  second: number;
  period: 'AM' | 'PM';
}

export function parseAlarmTime(raw: string | undefined): ParsedTime12 {
  const parts = (raw || '07:00:00').split(':').map((n) => parseInt(n, 10));
  const h24 = Number.isFinite(parts[0]) ? Math.max(0, Math.min(23, parts[0])) : 7;
  const minute = Number.isFinite(parts[1]) ? Math.max(0, Math.min(59, parts[1])) : 0;
  const second = Number.isFinite(parts[2]) ? Math.max(0, Math.min(59, parts[2])) : 0;
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour24: h24, hour12, minute, second, period };
}

export function toAlarmStorage(
  hour12: number,
  minute: number,
  second: number,
  period: 'AM' | 'PM',
): string {
  let h24 = Math.max(1, Math.min(12, hour12)) % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(Math.max(0, Math.min(59, minute))).padStart(2, '0')}:${String(Math.max(0, Math.min(59, second))).padStart(2, '0')}`;
}

export function formatTime12(
  hour24: number,
  minute: number,
  second: number,
  lang: 'en' | 'ar' = 'en',
) {
  const period: 'AM' | 'PM' = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return {
    hh: String(h12).padStart(2, '0'),
    mm: String(minute).padStart(2, '0'),
    ss: String(second).padStart(2, '0'),
    period,
    periodLabel: lang === 'ar' ? (period === 'AM' ? 'ص' : 'م') : period,
    periodFull: lang === 'ar' ? (period === 'AM' ? 'صباحاً' : 'مساءً') : period,
  };
}

export function formatAlarmDisplay12(raw: string | undefined, lang: 'en' | 'ar' = 'en') {
  const p = parseAlarmTime(raw);
  const f = formatTime12(p.hour24, p.minute, p.second, lang);
  return `${f.hh}:${f.mm}:${f.ss} ${f.periodLabel}`;
}

export function formatRaceMs(ms: number): string {
  const totalCs = Math.max(0, Math.floor(ms / 10));
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

type ConsoleTab = 'clock' | 'alarm' | 'race';

interface TimeWheelColumnProps {
  label: string;
  value: number;
  min: number;
  max: number;
  accent: string;
  onChange: (next: number) => void;
}

function TimeWheelColumn({
  label,
  value,
  min,
  max,
  accent,
  onChange,
}: TimeWheelColumnProps) {
  const span = max - min + 1;
  const step = (delta: number) => {
    const wrapped = ((((value - min) + delta) % span) + span) % span + min;
    onChange(wrapped);
  };

  const prevVal = ((((value - min) - 1) % span) + span) % span + min;
  const nextVal = ((((value - min) + 1) % span) + span) % span + min;

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    step(e.deltaY > 0 ? 1 : -1);
  };

  return (
    <div
      onWheel={handleWheel}
      className="flex flex-col items-center gap-0.5 rounded-2xl px-1.5 py-2 select-none"
      style={{
        background: 'rgba(var(--vyron-elev-rgb), 0.06)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)',
      }}
    >
      <span className="vyron-text-muted text-[9px] font-medium tracking-wider uppercase">
        {label}
      </span>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        onClick={() => step(1)}
        className="vyron-text-muted hover:vyron-text-primary grid h-5 w-full cursor-pointer place-items-center rounded-lg transition-colors hover:bg-white/10"
      >
        <ChevronUp className="h-3.5 w-3.5" />
      </button>

      <div className="flex flex-col items-center leading-none">
        <span className="vyron-text-muted font-mono text-[10px] opacity-35 tabular-nums">
          {String(prevVal).padStart(2, '0')}
        </span>
        <span
          className="my-0.5 rounded-xl px-2 py-1 font-mono text-[20px] font-light tracking-tight tabular-nums"
          style={{
            color: accent,
            background: `rgba(${hexToRgbString(accent)}, 0.14)`,
            boxShadow: `inset 0 0 0 1px rgba(${hexToRgbString(accent)}, 0.3)`,
          }}
        >
          {String(value).padStart(2, '0')}
        </span>
        <span className="vyron-text-muted font-mono text-[10px] opacity-35 tabular-nums">
          {String(nextVal).padStart(2, '0')}
        </span>
      </div>

      <button
        type="button"
        aria-label={`Decrease ${label}`}
        onClick={() => step(-1)}
        className="vyron-text-muted hover:vyron-text-primary grid h-5 w-full cursor-pointer place-items-center rounded-lg transition-colors hover:bg-white/10"
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

interface AlarmTimeTrigger2050Props {
  lang: 'en' | 'ar';
  accent: string;
  onAccent: string;
  alarmTime: string;
  alarmEnabled: boolean;
  clockMode: ClockDisplayMode;
  stopwatchMs: number;
  stopwatchRunning: boolean;
  stopwatchLaps: number[];
  timeZone?: string;
  locationLabel?: string;
  onChangeAlarmTime: (time24WithSec: string, enable?: boolean) => void;
  onChangeClockMode: (mode: ClockDisplayMode) => void;
  onToggleStopwatch: () => void;
  onResetStopwatch: () => void;
  onLapStopwatch: () => void;
}

/**
 * Futuristic 2050 Clock Console & Alarm Time Picker:
 * Replaces the primitive native browser <input type="time"> dropdown with a refined
 * glassmorphic floating deck containing the 3 primary modes requested:
 * 1) الرئيسية (Live 12-hour AM/PM clock with Hours, Minutes, Seconds)
 * 2) التنبيه (Precision 12-hour Hour / Minute / Second + AM/PM wheel picker)
 * 3) الجري (Running & Race Stopwatch with live Lap splits & fastest-lap highlight)
 */
export function AlarmTimeTrigger2050({
  lang,
  accent,
  onAccent,
  alarmTime,
  alarmEnabled,
  clockMode,
  stopwatchMs,
  stopwatchRunning,
  stopwatchLaps,
  timeZone,
  locationLabel,
  onChangeAlarmTime,
  onChangeClockMode,
  onToggleStopwatch,
  onResetStopwatch,
  onLapStopwatch,
}: AlarmTimeTrigger2050Props) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<ConsoleTab>('alarm');
  const [now, setNow] = useState(() => new Date());
  const containerRef = useRef<HTMLDivElement>(null);

  const isAr = lang === 'ar';
  const parsed = parseAlarmTime(alarmTime);
  const tzLive = getClockPartsInTimeZone(now, timeZone);
  const live = formatTime12(tzLive.hour24, tzLive.minute, tzLive.second, lang);
  const accentRgb = hexToRgbString(accent);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const setPart = (
    hour12: number,
    minute: number,
    second: number,
    period: 'AM' | 'PM',
  ) => {
    onChangeAlarmTime(toAlarmStorage(hour12, minute, second, period), true);
  };

  const applyQuickOffset = (minutesAhead: number) => {
    const target = new Date(Date.now() + minutesAhead * 60 * 1000);
    const tp = getClockPartsInTimeZone(target, timeZone);
    const val = `${String(tp.hour24).padStart(2, '0')}:${String(tp.minute).padStart(2, '0')}:${String(tp.second).padStart(2, '0')}`;
    onChangeAlarmTime(val, true);
  };

  const lapDeltas = stopwatchLaps.map((lapMs, idx) =>
    idx === 0 ? lapMs : Math.max(0, lapMs - stopwatchLaps[idx - 1]),
  );
  const fastestLapIdx =
    lapDeltas.length > 1
      ? lapDeltas.reduce(
          (best, cur, i, arr) => (cur < arr[best] ? i : best),
          0,
        )
      : -1;

  const alarmDisplay = formatTime12(
    parsed.hour24,
    parsed.minute,
    parsed.second,
    lang,
  );

  return (
    <div ref={containerRef} className="flex flex-col gap-2">
      {/* Sleek 2050 Trigger Button (replaces primitive native <input type="time">) */}
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          setTab('alarm');
        }}
        dir="ltr"
        className="vyron-inner-surface flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 transition-all hover:bg-white/10"
        style={{
          boxShadow: open
            ? `inset 0 0 0 1px ${accent}, 0 0 20px -6px ${accent}`
            : alarmEnabled
              ? `inset 0 0 0 1px rgba(${accentRgb}, 0.35)`
              : undefined,
        }}
      >
        <div className="flex items-center gap-2">
          <AlarmClock className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
          <span className="vyron-text-primary font-mono text-[13px] font-medium tracking-wide tabular-nums">
            {alarmDisplay.hh}:{alarmDisplay.mm}
            <span className="opacity-45">:</span>
            <span style={{ color: accent }}>{alarmDisplay.ss}</span>
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
            style={{
              background: `rgba(${accentRgb}, 0.2)`,
              color: accent,
            }}
          >
            {alarmDisplay.periodFull}
          </span>
          <ChevronDown
            className={`vyron-text-muted h-3.5 w-3.5 transition-transform duration-200 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {/* Bespoke 2050 Glassmorphic Clock Console Deck */}
      {open && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="flex flex-col gap-3 rounded-2xl p-3 backdrop-blur-2xl"
          style={{
            background:
              'linear-gradient(160deg, rgba(var(--vyron-elev-rgb), 0.14) 0%, rgba(var(--vyron-elev-rgb), 0.05) 100%)',
            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.18), 0 0 0 1px rgba(${accentRgb}, 0.28), 0 18px 42px -12px rgba(0,0,0,0.65)`,
          }}
        >
          {/* Header Row */}
          <div className="flex items-center justify-between">
            <span className="vyron-text-primary text-[11px] font-semibold tracking-wide">
              {isAr ? 'وحدة الساعة الذكية' : 'Chronos Console'}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="vyron-text-muted hover:vyron-text-primary grid h-5 w-5 cursor-pointer place-items-center rounded-full hover:bg-white/10"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          {/* 3 Primary 2050 Mode Buttons: Main Clock | Alarm Time | Race Stopwatch */}
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                {
                  id: 'clock' as ConsoleTab,
                  label: isAr ? 'الرئيسية' : 'Clock',
                  Icon: Clock,
                },
                {
                  id: 'alarm' as ConsoleTab,
                  label: isAr ? 'التنبيه' : 'Alarm',
                  Icon: AlarmClock,
                },
                {
                  id: 'race' as ConsoleTab,
                  label: isAr ? 'الجري' : 'Race',
                  Icon: Timer,
                },
              ]
            ).map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setTab(id);
                    if (id === 'clock') onChangeClockMode('seconds');
                    if (id === 'race') onChangeClockMode('stopwatch');
                  }}
                  className="flex cursor-pointer flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-semibold transition-all"
                  style={{
                    background: active
                      ? `rgba(${accentRgb}, 0.2)`
                      : 'rgba(var(--vyron-elev-rgb), 0.05)',
                    color: active ? accent : 'var(--vyron-muted)',
                    boxShadow: active
                      ? `inset 0 0 0 1px rgba(${accentRgb}, 0.5)`
                      : 'inset 0 0 0 1px rgba(255,255,255,0.06)',
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* ========== TAB 1: LIVE 12-HOUR CLOCK (HH:MM:SS AM/PM) ========== */}
          {tab === 'clock' && (
            <div className="flex flex-col items-center gap-3 py-1">
              <div
                dir="ltr"
                className="flex w-full items-baseline justify-center gap-1.5 rounded-2xl py-4"
                style={{
                  background: `radial-gradient(circle at 50% 0%, rgba(${accentRgb}, 0.16), rgba(var(--vyron-elev-rgb), 0.04) 70%)`,
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12)',
                }}
              >
                <span className="vyron-text-primary font-mono text-[28px] font-extralight tracking-tight tabular-nums">
                  {live.hh}
                  <span className="opacity-35">:</span>
                  {live.mm}
                  <span className="opacity-35">:</span>
                  <span style={{ color: accent }}>{live.ss}</span>
                </span>
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{
                    background: `rgba(${accentRgb}, 0.22)`,
                    color: accent,
                  }}
                >
                  {live.periodFull}
                </span>
              </div>
              {(locationLabel || timeZone) && (
                <div className="vyron-text-subtle -mt-1.5 text-[9.5px]">
                  {isAr ? 'التوقيت التلقائي: ' : 'Auto local time: '}
                  <span className="vyron-text-muted font-medium">
                    {locationLabel || timeZone}
                  </span>
                </div>
              )}

              <div className="grid w-full grid-cols-3 gap-1">
                {(
                  [
                    ['seconds', isAr ? 'س/د/ث' : 'H:M:S'],
                    ['standard', isAr ? 'س/د' : 'H:M'],
                    ['analog', isAr ? 'عقارب' : 'Analog'],
                  ] as [ClockDisplayMode, string][]
                ).map(([m, label]) => {
                  const active = clockMode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onChangeClockMode(m)}
                      className="vyron-inner-surface cursor-pointer rounded-lg py-1.5 text-[10px] font-medium transition-all hover:bg-white/10"
                      style={{
                        color: active ? accent : 'var(--vyron-muted)',
                        boxShadow: active
                          ? `inset 0 0 0 1px rgba(${accentRgb}, 0.45)`
                          : undefined,
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ========== TAB 2: PRECISION 12-HOUR ALARM (HOUR / MIN / SEC + AM/PM) ========== */}
          {tab === 'alarm' && (
            <div className="flex flex-col gap-2.5">
              {/* AM / PM Segmented Switch */}
              <div className="grid grid-cols-2 gap-1 rounded-xl p-1" style={{ background: 'rgba(var(--vyron-elev-rgb), 0.06)' }}>
                {(
                  [
                    ['AM', isAr ? 'صباحاً (AM)' : 'AM'],
                    ['PM', isAr ? 'مساءً (PM)' : 'PM'],
                  ] as const
                ).map(([p, label]) => {
                  const active = parsed.period === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() =>
                        setPart(parsed.hour12, parsed.minute, parsed.second, p)
                      }
                      className="cursor-pointer rounded-lg py-1.5 text-[10.5px] font-semibold transition-all"
                      style={{
                        backgroundColor: active ? accent : 'transparent',
                        color: active ? onAccent : 'var(--vyron-muted)',
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* 3 Optical Scroll Wheels: Hour (1-12) | Minute (00-59) | Second (00-59) */}
              <div className="grid grid-cols-3 gap-1.5" dir="ltr">
                <TimeWheelColumn
                  label={isAr ? 'ساعة' : 'HOUR'}
                  value={parsed.hour12}
                  min={1}
                  max={12}
                  accent={accent}
                  onChange={(h) =>
                    setPart(h, parsed.minute, parsed.second, parsed.period)
                  }
                />
                <TimeWheelColumn
                  label={isAr ? 'دقيقة' : 'MIN'}
                  value={parsed.minute}
                  min={0}
                  max={59}
                  accent={accent}
                  onChange={(m) =>
                    setPart(parsed.hour12, m, parsed.second, parsed.period)
                  }
                />
                <TimeWheelColumn
                  label={isAr ? 'ثانية' : 'SEC'}
                  value={parsed.second}
                  min={0}
                  max={59}
                  accent={accent}
                  onChange={(s) =>
                    setPart(parsed.hour12, parsed.minute, s, parsed.period)
                  }
                />
              </div>

              {/* Smart Quick Presets */}
              <div className="grid grid-cols-4 gap-1">
                {[
                  { label: isAr ? '+1 د' : '+1m', fn: () => applyQuickOffset(1) },
                  { label: isAr ? '+5 د' : '+5m', fn: () => applyQuickOffset(5) },
                  { label: isAr ? '7:00 ص' : '7 AM', fn: () => setPart(7, 0, 0, 'AM') },
                  { label: isAr ? '8:00 م' : '8 PM', fn: () => setPart(8, 0, 0, 'PM') },
                ].map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={q.fn}
                    className="vyron-inner-surface vyron-text-muted hover:vyron-text-primary cursor-pointer rounded-lg py-1 font-mono text-[9.5px] transition-colors hover:bg-white/10"
                  >
                    {q.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-semibold transition-transform active:scale-98"
                style={{ backgroundColor: accent, color: onAccent }}
              >
                <Check className="h-3.5 w-3.5" />
                <span>
                  {isAr ? 'تثبيت وتفعيل المنبّه' : 'Set & Arm Alarm'}
                </span>
              </button>
            </div>
          )}

          {/* ========== TAB 3: RUNNING & RACE STOPWATCH WITH LAPS ========== */}
          {tab === 'race' && (
            <div className="flex flex-col gap-2.5">
              <div
                dir="ltr"
                className="flex flex-col items-center justify-center rounded-2xl py-3.5"
                style={{
                  background: `radial-gradient(circle at 50% 0%, rgba(${accentRgb}, 0.16), rgba(var(--vyron-elev-rgb), 0.04) 70%)`,
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12)',
                }}
              >
                <span className="vyron-text-muted mb-0.5 text-[9px] font-medium tracking-[0.2em] uppercase">
                  {isAr ? 'توقيت الجري والسباقات' : 'RACE TELEMETRY'}
                </span>
                <span className="vyron-text-primary font-mono text-[26px] font-extralight tracking-tight tabular-nums">
                  {formatRaceMs(stopwatchMs).split('.')[0]}
                  <span className="text-[16px]" style={{ color: accent }}>
                    .{formatRaceMs(stopwatchMs).split('.')[1]}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onChangeClockMode('stopwatch');
                    onToggleStopwatch();
                  }}
                  className="flex cursor-pointer items-center justify-center gap-1 rounded-xl py-2 text-[10.5px] font-semibold"
                  style={{
                    backgroundColor: stopwatchRunning
                      ? 'rgba(var(--vyron-elev-rgb), 0.16)'
                      : accent,
                    color: stopwatchRunning ? 'var(--vyron-text)' : onAccent,
                  }}
                >
                  {stopwatchRunning ? (
                    <>
                      <Pause className="h-3 w-3 fill-current" />
                      <span>{isAr ? 'إيقاف' : 'Pause'}</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3 fill-current" />
                      <span>{isAr ? 'انطلاق' : 'Start'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={stopwatchMs === 0}
                  onClick={onLapStopwatch}
                  className="vyron-inner-surface vyron-text-primary flex cursor-pointer items-center justify-center gap-1 rounded-xl py-2 text-[10.5px] font-medium hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <Flag className="h-3 w-3" style={{ color: accent }} />
                  <span>{isAr ? 'دورة' : 'Lap'}</span>
                </button>

                <button
                  type="button"
                  onClick={onResetStopwatch}
                  className="vyron-inner-surface vyron-text-muted hover:vyron-text-primary flex cursor-pointer items-center justify-center gap-1 rounded-xl py-2 text-[10.5px] font-medium hover:bg-white/10"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{isAr ? 'تصفير' : 'Reset'}</span>
                </button>
              </div>

              {stopwatchLaps.length > 0 && (
                <div
                  dir="ltr"
                  className="vyron-scroll flex max-h-28 flex-col gap-1 overflow-y-auto rounded-xl p-1.5"
                  style={{ background: 'rgba(var(--vyron-elev-rgb), 0.05)' }}
                >
                  {[...stopwatchLaps].reverse().map((lapMs, revIdx) => {
                    const idx = stopwatchLaps.length - 1 - revIdx;
                    const split = lapDeltas[idx];
                    const isBest = idx === fastestLapIdx;
                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded-lg px-2 py-1 font-mono text-[10px] tabular-nums"
                        style={{
                          background: isBest
                            ? `rgba(${accentRgb}, 0.14)`
                            : 'transparent',
                          color: isBest ? accent : 'var(--vyron-text)',
                        }}
                      >
                        <span className="opacity-70">#{idx + 1}</span>
                        <span className="opacity-85">+{formatRaceMs(split)}</span>
                        <span className="font-semibold">{formatRaceMs(lapMs)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
