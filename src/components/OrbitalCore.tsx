import { Cloud, CloudLightning, CloudRain, CloudSnow, Moon, Sun, Tornado, Wind } from 'lucide-react';
import { skyNow, useWeather } from '../utils/weather';
const SKY_ICONS = { sun: Sun, moon: Moon, cloud: Cloud, rain: CloudRain, storm: CloudLightning, snow: CloudSnow, wind: Wind, hurricane: Tornado };
import { useEffect, useRef, useState } from 'react';
import { SignatureClock } from './clock/SignatureClock';
import type { ClockDateStyle, ClockFont } from '../utils/clockFace';
import {
  Bell,
  BellOff,
  BellRing,
  Flag,
  GripHorizontal,
  Pause,
  Play,
  RotateCcw,
  Search,
  Timer,
} from 'lucide-react';
import {
  hexToRgbString,
  type ClockDisplayMode,
  type ClockPosition,
  type ClockShape,
  type StudioLang,
  type WindowPosition,
  type WorkspaceZone,
} from '../types/vyron';
import { formatAlarmDisplay12, formatRaceMs, formatTime12 } from './TimePicker2050';
import {
  formatDateLabelInTimeZone,
  getClockPartsInTimeZone,
} from '../utils/timezone';

interface OrbitalCoreProps {
  accent: string;
  isLight: boolean;
  zone: WorkspaceZone;
  secondsLeft: number;
  isRunning: boolean;
  hasActivePanel: boolean;
  clockMode: ClockDisplayMode;
  clockShape: ClockShape;
  clockColor: string;
  clockBgColor: string;
  clockBgOpacity: number;
  clockScale: number;
  clockPosition: ClockPosition;
  clockClarity: number;
  clockSeconds: boolean;
  signature: { hour24: boolean; dateStyle: ClockDateStyle; font: ClockFont; weight: number };
  clockCustomPos?: WindowPosition;
  alarmEnabled: boolean;
  alarmTime: string;
  alarmRinging: boolean;
  showClockButton: boolean;
  timerDurationSec: number;
  timerSecondsLeft: number;
  timerRunning: boolean;
  timerRinging: boolean;
  stopwatchMs: number;
  stopwatchRunning: boolean;
  stopwatchLaps?: number[];
  lang?: StudioLang;
  timeZone?: string;
  locationLabel?: string;
  layoutLocked: boolean;
  onOpenSettings: () => void;
  onToggleAlarm: () => void;
  onToggleCountdownTimer: () => void;
  onResetCountdownTimer: () => void;
  onSetTimerPreset: (sec: number) => void;
  onStopTimerRing: () => void;
  onToggleStopwatch: () => void;
  onResetStopwatch: () => void;
  onLapStopwatch?: () => void;
  onMoveClockCustom: (pos: WindowPosition) => void;
  onZoneChange: (zone: WorkspaceZone) => void;
  onOpenLauncher: () => void;
}

/** Start/pause and reset under the timer or stopwatch. */
function ClockButtons({ running, lang, accent, color, rgb, onToggle, onReset }: {
  running: boolean;
  lang: string;
  accent: string;
  color: string;
  rgb: string;
  onToggle: () => void;
  onReset: () => void;
}) {
  const label = running ? (lang === 'ar' ? 'إيقاف مؤقت' : 'Pause') : lang === 'ar' ? 'ابدأ' : 'Start';
  return (
    <div className="mt-4 flex items-center gap-2" onPointerDown={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={onToggle}
        className="flex h-10 cursor-pointer items-center gap-2 rounded-full px-6 text-[13px] font-semibold shadow-lg transition-transform active:scale-95"
        style={{ backgroundColor: running ? 'rgba(8, 9, 12, 0.78)' : accent, color: running ? '#ffffff' : '#050913' }}
      >
        {running ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
        <span>{label}</span>
      </button>
      <button
        type="button"
        onClick={onReset}
        title={lang === 'ar' ? 'تصفير' : 'Reset'}
        aria-label={lang === 'ar' ? 'تصفير' : 'Reset'}
        className="vyron-fluid-node grid h-10 w-10 cursor-pointer place-items-center rounded-full"
        style={{ color }}
      >
        <RotateCcw className="h-4 w-4" />
      </button>
    </div>
  );
}

function formatTimerReadout(totalSec: number) {
  const safe = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return {
    h: String(h).padStart(2, '0'),
    m: String(m).padStart(2, '0'),
    s: String(s).padStart(2, '0'),
    hasHours: h > 0,
  };
}

function formatStopwatchReadout(ms: number) {
  const totalCs = Math.max(0, Math.floor(ms / 10));
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  return {
    h: String(h).padStart(2, '0'),
    m: String(m).padStart(2, '0'),
    s: String(s).padStart(2, '0'),
    cs: String(cs).padStart(2, '0'),
    hasHours: h > 0,
  };
}

/**
 * 2050 Horizon Clock Core:
 * Supports Standard, Seconds, Analog, Alarm, live Countdown Timer (with custom ringtone),
 * and precision Stopwatch (with seconds & centiseconds).
 */
export function OrbitalCore({
  accent,
  isLight,
  zone,
  secondsLeft,
  isRunning,
  hasActivePanel,
  clockMode,
  clockShape,
  clockColor,
  clockBgColor,
  clockBgOpacity,
  clockScale,
  clockPosition,
  clockClarity,
  clockSeconds,
  signature,
  clockCustomPos,
  alarmEnabled,
  alarmTime,
  alarmRinging,
  showClockButton,
  timerDurationSec,
  timerSecondsLeft,
  timerRunning,
  timerRinging,
  stopwatchMs,
  stopwatchRunning,
  stopwatchLaps = [],
  lang = 'en',
  timeZone,
  locationLabel,
  layoutLocked,
  onOpenSettings,
  onToggleAlarm,
  onToggleCountdownTimer,
  onResetCountdownTimer,
  onSetTimerPreset,
  onStopTimerRing,
  onToggleStopwatch,
  onResetStopwatch,
  onLapStopwatch,
  onMoveClockCustom,
  onZoneChange,
  onOpenLauncher,
}: OrbitalCoreProps) {
  const [now, setNow] = useState(() => new Date());
  const [dragPos, setDragPos] = useState<WindowPosition | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // VYRON's own face keeps its own time, so the rest of this component need not redraw each second.
  const isSignature = clockShape === 'signature' && !['timer', 'stopwatch', 'analog'].includes(clockMode);
  useEffect(() => {
    if (isSignature) return;
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [isSignature]);

  const tzParts = getClockPartsInTimeZone(now, timeZone);
  const time12 = formatTime12(tzParts.hour24, tzParts.minute, tzParts.second, lang);
  const hours = time12.hh;
  const mins = time12.mm;
  const secs = time12.ss;
  const periodLabel = time12.periodLabel;
  const alarmDisplay12 = formatAlarmDisplay12(alarmTime, lang);
  const hourDeg = ((tzParts.hour24 % 12) + tzParts.minute / 60) * 30;
  const minDeg = (tzParts.minute + tzParts.second / 60) * 6;
  const secDeg = tzParts.second * 6;
  const dateLabel = formatDateLabelInTimeZone(now, timeZone, lang);

  const isTimerMode = clockMode === 'timer';
  const isStopwatchMode = clockMode === 'stopwatch';

  const timerFmt = formatTimerReadout(timerSecondsLeft);
  const swFmt = formatStopwatchReadout(stopwatchMs);

  // With weather on, the little circle that goes round the clock takes the shape of the sky.
  const weather = useWeather();
  const sky = skyNow(weather)?.sky;
  const SkyIcon = sky ? SKY_ICONS[sky] : null;
  const degrees = weather.mode === 'live' && weather.reading ? `${Math.round(weather.reading.temp)}°` : '';

  // Unified orbital ring progress calculation for active mode
  let showRingProgress = isRunning || secondsLeft < 25 * 60;
  let fraction = (25 * 60 - secondsLeft) / (25 * 60);
  if (isTimerMode) {
    showRingProgress = timerDurationSec > 0;
    fraction =
      timerDurationSec > 0
        ? (timerDurationSec - timerSecondsLeft) / timerDurationSec
        : 0;
  } else if (isStopwatchMode) {
    showRingProgress = stopwatchMs > 0 || stopwatchRunning;
    fraction = ((stopwatchMs % 60000) / 60000) % 1;
  }

  const ringSize = 376;
  const cx = ringSize / 2;
  const outerR = 178;
  const focusR = 160;
  const circumference = 2 * Math.PI * focusR;
  const activeFrac = Math.max(0.012, Math.min(1, fraction));
  const strokeDashoffset = circumference * (1 - activeFrac);
  const tipAngle = -Math.PI / 2 + activeFrac * Math.PI * 2;
  const tipX = cx + focusR * Math.cos(tipAngle);
  const tipY = cx + focusR * Math.sin(tipAngle);

  const textShadowClass = isLight ? 'vyron-float-text-light' : 'vyron-float-text';
  const colorRgb = hexToRgbString(clockColor);
  // Clarity adds contrast to lines and writing without filling the ring.
  const k = clockClarity / 100;
  const line = (base: number) => Math.min(1, base + (1 - base) * k * 0.7);
  const halo = isLight ? '255,255,255' : '0,0,0';
  const glow = k > 0 ? `drop-shadow(0 1px 2px rgba(${halo},${k})) drop-shadow(0 0 10px rgba(${halo},${k * 0.75}))` : undefined;
  const withSeconds = clockSeconds || clockMode === 'seconds' || clockMode === 'alarm';
  const bgRgb = hexToRgbString(clockBgColor);
  const bgAlpha = Math.max(0, Math.min(0.95, clockBgOpacity / 100));

  // Position styles (Left / Center / Right / Free Custom Drag)
  let positionStyle: React.CSSProperties;
  if (dragPos) {
    positionStyle = {
      left: `${dragPos.x}px`,
      top: `${dragPos.y}px`,
      transform: `translate(-50%, -50%) scale(${clockScale / 100})`,
    };
  } else if (clockPosition === 'custom' && clockCustomPos) {
    positionStyle = {
      left: `${clockCustomPos.x}px`,
      top: `${clockCustomPos.y}px`,
      transform: `translate(-50%, -50%) scale(${clockScale / 100})`,
    };
  } else if (clockPosition === 'left') {
    positionStyle = {
      left: '21%',
      top: '44%',
      transform: `translate(-50%, -50%) scale(${clockScale / 100})`,
    };
  } else if (clockPosition === 'right') {
    positionStyle = {
      left: '79%',
      top: '44%',
      transform: `translate(-50%, -50%) scale(${clockScale / 100})`,
    };
  } else {
    positionStyle = {
      left: '50%',
      top: '44%',
      transform: `translate(-50%, -50%) scale(${clockScale / 100})`,
    };
  }

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (layoutLocked || e.button !== 0) return;
    e.stopPropagation();
    const container = e.currentTarget.closest('[data-vyron-clock]') as HTMLElement | null;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left + rect.width / 2,
      origY: rect.top + rect.height / 2,
    };
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    setDragPos({
      x: Math.max(90, Math.min(window.innerWidth - 90, st.origX + dx)),
      y: Math.max(90, Math.min(window.innerHeight - 90, st.origY + dy)),
    });
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    dragRef.current = null;
    if (dragPos) {
      onMoveClockCustom(dragPos);
      setDragPos(null);
    }
  };

  const isCircle = clockShape === 'circle';
  const isSquare = clockShape === 'square';
  const isFrameless = clockShape === 'frameless' || clockShape === 'signature';

  const surfaceStyle: React.CSSProperties = clockShape === 'signature'
    ? {
        padding: '30px 34px 22px',
        minWidth: 320,
        borderRadius: 36,
        background: bgAlpha > 0.02 ? `rgba(${bgRgb}, ${bgAlpha})` : 'transparent',
        backdropFilter: bgAlpha > 0.02 ? 'blur(26px)' : 'none',
      }
    : isFrameless
    ? {
        width: 320,
        height: 250,
        background: bgAlpha > 0 ? `rgba(${bgRgb}, ${bgAlpha})` : 'transparent',
        borderRadius: '36px',
        backdropFilter: bgAlpha > 0 ? 'blur(26px)' : 'none',
      }
    : isSquare
      ? {
          width: 332,
          height: 312,
          background: `rgba(${bgRgb}, ${bgAlpha > 0 ? bgAlpha : 0.22})`,
          borderRadius: '36px',
          backdropFilter: 'blur(32px) saturate(1.25)',
          WebkitBackdropFilter: 'blur(32px) saturate(1.25)',
          border: `1px solid rgba(${colorRgb}, 0.2)`,
          boxShadow:
            '0 30px 76px -22px rgba(0,0,0,0.62), inset 0 1px 0 rgba(255,255,255,0.18)',
        }
      : {
          width: ringSize,
          height: ringSize,
          borderRadius: '9999px',
          background:
            bgAlpha > 0 ? `rgba(${bgRgb}, ${bgAlpha})` : 'transparent',
          backdropFilter: bgAlpha > 0 ? 'blur(32px) saturate(1.25)' : 'none',
          WebkitBackdropFilter:
            bgAlpha > 0 ? 'blur(32px) saturate(1.25)' : 'none',
          boxShadow:
            bgAlpha > 0.04
              ? '0 28px 72px -20px rgba(0,0,0,0.62), inset 0 1px 0 rgba(255,255,255,0.16)'
              : 'none',
        };

  return (
    <div
      data-vyron-clock
      style={positionStyle}
      className={`group/clock pointer-events-none fixed z-15 flex flex-col items-center justify-center transition-all duration-300 ${
        dragPos ? '!transition-none' : ''
      } ${hasActivePanel ? 'opacity-55' : 'opacity-100'}`}
    >
      <div
        className={`relative grid place-items-center transition-all duration-300 ${
          timerRinging && isTimerMode ? 'animate-pulse' : ''
        }`}
        style={{ ...surfaceStyle, pointerEvents: 'auto' }}
        onDoubleClick={onOpenSettings}
        data-help="clock"
      >
        {/* Subtle Drag Handle (visible on hover when unlocked) */}
        {!layoutLocked && (
          <div
            onPointerDown={handleDragStart}
            onPointerMove={handleDragMove}
            onPointerUp={handleDragEnd}
            title="Drag clock anywhere"
            className="pointer-events-auto absolute top-3 z-20 flex h-6 cursor-grab items-center justify-center rounded-full px-2.5 opacity-0 transition-opacity duration-200 group-hover/clock:opacity-80 hover:!opacity-100 active:cursor-grabbing"
            style={{
              background: 'rgba(var(--vyron-elev-rgb), 0.16)',
              color: clockColor,
            }}
          >
            <GripHorizontal className="h-3.5 w-3.5" />
          </div>
        )}

        {/* Circle Shape Precision Degree Ticks & Sweeping Progress Arc */}
        {isCircle && (
          <svg
            data-vyron-ring
            width={ringSize}
            height={ringSize}
            viewBox={`0 0 ${ringSize} ${ringSize}`}
            className="pointer-events-none absolute inset-0 overflow-visible"
            aria-hidden="true"
            style={{ filter: glow }}
          >
            {/* A soft shade under the ring only, so it reads on bright pictures. */}
            {k > 0 && <circle cx={cx} cy={cx} r={(outerR + focusR) / 2} fill="none" stroke={`rgba(${halo}, ${k * 0.3})`} strokeWidth={outerR - focusR + 8} />}
            {SkyIcon && !isTimerMode && !isStopwatchMode && (
              <g style={{ filter: `drop-shadow(0 0 8px ${accent})` }} data-vyron-orbiter={sky}>
                <circle cx={cx + outerR * Math.sin((secDeg * Math.PI) / 180)} cy={cx - outerR * Math.cos((secDeg * Math.PI) / 180)} r={14} fill="#0c0e12" stroke={accent} strokeWidth={1} />
                <SkyIcon x={cx + outerR * Math.sin((secDeg * Math.PI) / 180) - 9} y={cx - outerR * Math.cos((secDeg * Math.PI) / 180) - 9} width={18} height={18} color={accent} />
              </g>
            )}
            {!SkyIcon && clockSeconds && !isTimerMode && !isStopwatchMode && (
              <circle cx={cx + outerR * Math.sin((secDeg * Math.PI) / 180)} cy={cx - outerR * Math.cos((secDeg * Math.PI) / 180)} r={4.5} fill={accent} style={{ filter: `drop-shadow(0 0 8px ${accent})` }} />
            )}
            <g className="vyron-orbit-slow">
              {Array.from({ length: 72 }).map((_, idx) => {
                const angle = (idx / 72) * 360;
                const major = idx % 18 === 0;
                const med = idx % 6 === 0;
                return (
                  <line
                    key={idx}
                    x1={cx}
                    y1={major ? 4 : med ? 7 : 9}
                    x2={cx}
                    y2={major ? 14 : med ? 12 : 11}
                    stroke={`rgba(${colorRgb}, ${line(major ? 0.5 : med ? 0.28 : 0.15)})`}
                    strokeWidth={(major ? 1.25 : 0.75) + k * 0.8}
                    transform={`rotate(${angle} ${cx} ${cx})`}
                  />
                );
              })}
            </g>

            <circle
              cx={cx}
              cy={cx}
              r={outerR}
              fill="none"
              stroke={`rgba(${colorRgb}, ${line(0.16)})`}
              strokeWidth={0.8 + k * 1.4}
            />
            <circle
              cx={cx}
              cy={cx}
              r={focusR}
              fill="none"
              stroke={`rgba(${colorRgb}, ${line(0.1) * 0.7})`}
              strokeWidth={1 + k * 0.5}
            />

            {showRingProgress && (
              <>
                <circle
                  cx={cx}
                  cy={cx}
                  r={focusR}
                  fill="none"
                  stroke={accent}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  transform={`rotate(-90 ${cx} ${cx})`}
                  style={{
                    transition: isStopwatchMode
                      ? 'stroke-dashoffset 60ms linear'
                      : 'stroke-dashoffset 450ms linear',
                    filter: `drop-shadow(0 0 10px ${accent})`,
                  }}
                />
                <circle
                  cx={tipX}
                  cy={tipY}
                  r="4"
                  fill={accent}
                  style={{ filter: `drop-shadow(0 0 10px ${accent})` }}
                />
              </>
            )}
          </svg>
        )}

        {/* Square Shape subtle progress rim along bottom edge */}
        {isSquare && showRingProgress && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-6 bottom-4 left-6 h-[2px] overflow-hidden rounded-full"
            style={{ background: `rgba(${colorRgb}, 0.12)` }}
          >
            <div
              className="h-full rounded-full transition-all duration-150"
              style={{
                width: `${Math.max(2, activeFrac * 100)}%`,
                backgroundColor: accent,
              }}
            />
          </div>
        )}

        {/* Clock Digits / Analog Dial / Countdown Timer / Stopwatch */}
        <div className="pointer-events-auto relative z-10 flex flex-col items-center" style={{ filter: glow }}>
          {isSignature ? (
            <SignatureClock
              color={clockColor}
              accent={accent}
              {...signature}
              seconds={withSeconds}
              timeZone={timeZone}
              lang={lang === 'ar' ? 'ar' : 'en'}
              size="clamp(5rem, 10vw, 9rem)"
              extra={[locationLabel, degrees].filter(Boolean).join(' · ')}
            />
          ) : (
          <span
            style={{ color: `rgba(${colorRgb}, ${line(0.92)})` }}
            className={`mb-1 flex items-center gap-2 text-[11px] font-medium tracking-[0.18em] ${textShadowClass}`}
          >
            {isTimerMode ? (
              <span className="inline-flex items-center gap-1.5" style={{ color: accent }}>
                <Timer className="h-3 w-3" />
                <span>{timerRinging ? 'TIME UP' : 'TIMER'}</span>
              </span>
            ) : isStopwatchMode ? (
              <span className="inline-flex items-center gap-1.5" style={{ color: accent }}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: stopwatchRunning ? accent : `rgba(${colorRgb}, 0.45)` }} />
                <span>STOPWATCH</span>
              </span>
            ) : (
              <span title={timeZone || undefined} className="inline-flex items-center gap-1.5">
                <span>{dateLabel}</span>
                {locationLabel && (
                  <span className="opacity-90">· {locationLabel}</span>
                )}
                {SkyIcon && !isCircle && <SkyIcon className="h-3.5 w-3.5" />}
                {degrees && <span>{degrees}</span>}
              </span>
            )}
          </span>
          )}

          {/* MAIN DISPLAY AREA */}
          {isSignature ? null : isTimerMode ? (
            <div className="flex flex-col items-center">
              <h1
                style={{ color: timerRinging ? accent : clockColor }}
                className={`${
                  timerFmt.hasHours
                    ? 'text-[clamp(2.3rem,3.6vw,3.1rem)]'
                    : 'text-[clamp(3.2rem,5vw,4.35rem)]'
                } leading-none font-extralight tracking-[-0.04em] tabular-nums select-none ${textShadowClass}`}
              >
                {timerFmt.hasHours && (
                  <>
                    {timerFmt.h}
                    <span className="opacity-40">:</span>
                  </>
                )}
                {timerFmt.m}
                <span className="opacity-45">:</span>
                <span style={{ color: timerRinging ? accent : undefined }}>
                  {timerFmt.s}
                </span>
              </h1>

              {!timerRinging && showClockButton && (
                <ClockButtons running={timerRunning} lang={lang} accent={accent} color={clockColor} rgb={colorRgb} onToggle={onToggleCountdownTimer} onReset={onResetCountdownTimer} />
              )}
              {timerRinging && (
                <button
                  type="button"
                  onClick={onStopTimerRing}
                  className="mt-4 flex h-9 cursor-pointer items-center gap-2 rounded-full px-5 text-[12px] font-semibold shadow-lg transition-transform active:scale-95"
                  style={{ backgroundColor: accent, color: '#050913' }}
                >
                  <BellRing className="h-3.5 w-3.5 animate-bounce" />
                  <span>{lang === 'ar' ? 'إيقاف' : 'Stop'}</span>
                </button>
              )}
            </div>
          ) : isStopwatchMode ? (
            <div className="flex flex-col items-center">
              <h1
                style={{ color: clockColor }}
                className={`${
                  swFmt.hasHours
                    ? 'text-[clamp(2.2rem,3.4vw,2.9rem)]'
                    : 'text-[clamp(2.75rem,4.3vw,3.75rem)]'
                } leading-none font-extralight tracking-[-0.04em] tabular-nums select-none ${textShadowClass}`}
              >
                {swFmt.hasHours && (
                  <>
                    {swFmt.h}
                    <span className="opacity-40">:</span>
                  </>
                )}
                {swFmt.m}
                <span className="opacity-45">:</span>
                {swFmt.s}
                <span
                  className="text-[0.55em] font-light opacity-85"
                  style={{ color: accent }}
                >
                  .{swFmt.cs}
                </span>
              </h1>

              {showClockButton && (
                <ClockButtons running={stopwatchRunning} lang={lang} accent={accent} color={clockColor} rgb={colorRgb} onToggle={onToggleStopwatch} onReset={onResetStopwatch} />
              )}
            </div>
          ) : clockMode === 'analog' ? (
            <div className="flex flex-col items-center">
              <svg width="116" height="116" viewBox="0 0 120 120" aria-label="Analog clock">
                <circle
                  cx="60"
                  cy="60"
                  r="54"
                  fill="none"
                  stroke={`rgba(${colorRgb}, 0.22)`}
                  strokeWidth="1.2"
                />
                {Array.from({ length: 12 }).map((_, i) => (
                  <line
                    key={i}
                    x1="60"
                    y1={i % 3 === 0 ? 10 : 12}
                    x2="60"
                    y2={i % 3 === 0 ? 18 : 15}
                    stroke={`rgba(${colorRgb}, ${i % 3 === 0 ? 0.8 : 0.35})`}
                    strokeWidth={i % 3 === 0 ? 1.8 : 1}
                    strokeLinecap="round"
                    transform={`rotate(${i * 30} 60 60)`}
                  />
                ))}
                <line
                  x1="60"
                  y1="60"
                  x2="60"
                  y2="34"
                  stroke={clockColor}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  transform={`rotate(${hourDeg} 60 60)`}
                />
                <line
                  x1="60"
                  y1="60"
                  x2="60"
                  y2="22"
                  stroke={clockColor}
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  transform={`rotate(${minDeg} 60 60)`}
                />
                <line
                  x1="60"
                  y1="66"
                  x2="60"
                  y2="18"
                  stroke={accent}
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  transform={`rotate(${secDeg} 60 60)`}
                  style={{ filter: `drop-shadow(0 0 6px ${accent})` }}
                />
                <circle cx="60" cy="60" r="3" fill={accent} />
              </svg>
              <span
                style={{ color: `rgba(${colorRgb}, 0.82)` }}
                className="mt-1 font-mono text-[12px] tracking-[0.14em] tabular-nums"
              >
                {hours}:{mins}:{secs}{' '}
                <span className="text-[10px] font-semibold" style={{ color: accent }}>
                  {periodLabel}
                </span>
              </span>
            </div>
          ) : (
            <div className="flex items-baseline gap-2" dir="ltr">
              <h1
                style={{ color: clockColor }}
                className={`${
                  withSeconds
                    ? 'text-[clamp(2.45rem,3.9vw,3.3rem)]'
                    : 'text-[clamp(3.2rem,5vw,4.35rem)]'
                } leading-none ${k > 0.45 ? 'font-light' : 'font-extralight'} tracking-[-0.04em] tabular-nums select-none ${textShadowClass}`}
              >
                {hours}
                <span className="opacity-45">:</span>
                {mins}
                {withSeconds && (
                  <>
                    <span className="opacity-40">:</span>
                    <span className="text-[0.62em] font-light opacity-85" style={{ color: accent }}>
                      {secs}
                    </span>
                  </>
                )}
              </h1>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold tracking-wider select-none ${textShadowClass}`}
                style={{
                  background: `rgba(${hexToRgbString(accent)}, 0.16)`,
                  color: accent,
                }}
              >
                {periodLabel}
              </span>
            </div>
          )}

          {/* Calm Mode Horizon Switcher & Intent Triggers (shown on clock modes) */}
          {!isTimerMode && !isStopwatchMode && (
            <>
              <div data-clock-extra className="mt-3 flex items-center gap-5">
                {(
                  [
                    ['overview', 'Space'],
                    ['creative', 'Studio'],
                    ['focus', 'Focus'],
                  ] as [WorkspaceZone, string][]
                ).map(([id, label]) => {
                  const active = zone === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onZoneChange(id)}
                      data-help={`mode-${id}`}
                      aria-pressed={active}
                      style={{
                        color: active ? clockColor : `rgba(${colorRgb}, 0.82)`,
                      }}
                      className={`relative cursor-pointer py-0.5 text-[11.5px] whitespace-nowrap transition-all hover:opacity-100 ${textShadowClass} ${
                        active ? 'font-medium' : 'font-normal'
                      }`}
                    >
                      {label}
                      {active && (
                        <span
                          aria-hidden="true"
                          className="mx-auto mt-0.5 block h-[1.5px] w-3 rounded-full"
                          style={{
                            backgroundColor: accent,
                            boxShadow: `0 0 8px ${accent}`,
                          }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div data-clock-extra className="mt-5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenLauncher}
                  data-help="palette"
                  className="vyron-fluid-node flex h-8 cursor-pointer items-center gap-2.5 rounded-full px-4 text-[11.5px]"
                  style={{ color: clockColor, background: `rgba(${halo}, 0.45)` }}
                >
                  <Search className="h-3.5 w-3.5 opacity-75" strokeWidth={1.6} />
                  <span className="whitespace-nowrap">Ask or jump...</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
