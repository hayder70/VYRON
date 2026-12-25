import { useEffect, useRef, useState } from 'react';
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
  clockCustomPos?: WindowPosition;
  alarmEnabled: boolean;
  alarmTime: string;
  alarmRinging: boolean;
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
  clockCustomPos,
  alarmEnabled,
  alarmTime,
  alarmRinging,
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

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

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
  const isFrameless = clockShape === 'frameless';

  const surfaceStyle: React.CSSProperties = isFrameless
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
        style={surfaceStyle}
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
            width={ringSize}
            height={ringSize}
            viewBox={`0 0 ${ringSize} ${ringSize}`}
            className="pointer-events-none absolute inset-0 overflow-visible"
            aria-hidden="true"
          >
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
                    stroke={`rgba(${colorRgb}, ${major ? 0.5 : med ? 0.28 : 0.15})`}
                    strokeWidth={major ? 1.25 : 0.75}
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
              stroke={`rgba(${colorRgb}, 0.16)`}
              strokeWidth="0.8"
            />
            <circle
              cx={cx}
              cy={cx}
              r={focusR}
              fill="none"
              stroke={`rgba(${colorRgb}, 0.1)`}
              strokeWidth="1"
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
        <div className="pointer-events-auto relative z-10 flex flex-col items-center">
          <span
            style={{ color: `rgba(${colorRgb}, 0.65)` }}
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
                  <span className="opacity-70">· {locationLabel}</span>
                )}
              </span>
            )}
            {!isTimerMode && !isStopwatchMode && (alarmEnabled || alarmRinging || clockMode === 'alarm') && (
              <button
                type="button"
                onClick={onToggleAlarm}
                title={alarmEnabled ? `Alarm ${alarmDisplay12} (Click to turn off)` : 'Turn alarm on'}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[9.5px] tracking-normal transition-all ${
                  alarmRinging ? 'animate-pulse' : ''
                }`}
                style={{
                  background: alarmRinging
                    ? accent
                    : alarmEnabled
                      ? `rgba(${hexToRgbString(accent)}, 0.22)`
                      : `rgba(${colorRgb}, 0.1)`,
                  color: alarmRinging ? '#050913' : alarmEnabled ? accent : `rgba(${colorRgb}, 0.6)`,
                }}
              >
                {alarmEnabled || alarmRinging ? (
                  <Bell className="h-2.5 w-2.5" />
                ) : (
                  <BellOff className="h-2.5 w-2.5" />
                )}
                <span>{alarmDisplay12}</span>
              </button>
            )}
          </span>

          {/* MAIN DISPLAY AREA */}
          {isTimerMode ? (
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

              {/* Quick Preset Chips */}
              <div className="mt-3 flex items-center gap-1.5">
                {[
                  { label: '1m', sec: 60 },
                  { label: '5m', sec: 300 },
                  { label: '10m', sec: 600 },
                  { label: '25m', sec: 1500 },
                ].map((p) => {
                  const active = timerDurationSec === p.sec && !timerRunning;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => onSetTimerPreset(p.sec)}
                      className="cursor-pointer rounded-full px-2.5 py-0.5 font-mono text-[10px] font-medium transition-all hover:bg-white/15"
                      style={{
                        background: active
                          ? `rgba(${hexToRgbString(accent)}, 0.24)`
                          : `rgba(${colorRgb}, 0.08)`,
                        color: active ? accent : `rgba(${colorRgb}, 0.78)`,
                      }}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              {/* Start / Pause / Reset / Stop Ringing */}
              <div className="mt-4 flex items-center gap-2">
                {timerRinging ? (
                  <button
                    type="button"
                    onClick={onStopTimerRing}
                    className="flex h-9 cursor-pointer items-center gap-2 rounded-full px-5 text-[12px] font-semibold shadow-lg transition-transform active:scale-95"
                    style={{ backgroundColor: accent, color: '#050913' }}
                  >
                    <BellRing className="h-3.5 w-3.5 animate-bounce" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onToggleCountdownTimer}
                    className="flex h-9 cursor-pointer items-center gap-2 rounded-full px-5 text-[12px] font-semibold transition-transform active:scale-95"
                    style={{
                      backgroundColor: timerRunning
                        ? `rgba(${colorRgb}, 0.16)`
                        : accent,
                      color: timerRunning ? clockColor : '#050913',
                    }}
                  >
                    {timerRunning ? (
                      <>
                        <Pause className="h-3.5 w-3.5 fill-current" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Start</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onResetCountdownTimer}
                  title="Reset Timer"
                  aria-label="Reset Timer"
                  className="vyron-fluid-node grid h-9 w-9 cursor-pointer place-items-center rounded-full"
                  style={{ color: clockColor }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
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

              {/* Start / Pause / Lap / Reset */}
              <div className="mt-5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleStopwatch}
                  className="flex h-9 cursor-pointer items-center gap-2 rounded-full px-5 text-[12px] font-semibold transition-transform active:scale-95"
                  style={{
                    backgroundColor: stopwatchRunning
                      ? `rgba(${colorRgb}, 0.16)`
                      : accent,
                    color: stopwatchRunning ? clockColor : '#050913',
                  }}
                >
                  {stopwatchRunning ? (
                    <>
                      <Pause className="h-3.5 w-3.5 fill-current" />
                      <span>{lang === 'ar' ? 'إيقاف' : 'Pause'}</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>{lang === 'ar' ? 'انطلاق' : 'Start'}</span>
                    </>
                  )}
                </button>

                {onLapStopwatch && (
                  <button
                    type="button"
                    disabled={stopwatchMs === 0}
                    onClick={onLapStopwatch}
                    title={lang === 'ar' ? 'تسجيل دورة' : 'Record Lap'}
                    aria-label={lang === 'ar' ? 'تسجيل دورة' : 'Record Lap'}
                    className="vyron-fluid-node grid h-9 w-9 cursor-pointer place-items-center rounded-full disabled:cursor-not-allowed disabled:opacity-35"
                    style={{ color: accent }}
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onResetStopwatch}
                  title="Reset Stopwatch"
                  aria-label="Reset Stopwatch"
                  className="vyron-fluid-node grid h-9 w-9 cursor-pointer place-items-center rounded-full"
                  style={{ color: clockColor }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>

              {stopwatchLaps.length > 0 && (
                <div
                  className="mt-2.5 flex items-center gap-2 rounded-full px-3 py-0.5 font-mono text-[10px] tabular-nums"
                  style={{
                    background: `rgba(${colorRgb}, 0.1)`,
                    color: `rgba(${colorRgb}, 0.85)`,
                  }}
                >
                  <span style={{ color: accent }}>#{stopwatchLaps.length}</span>
                  <span>{formatRaceMs(stopwatchLaps[stopwatchLaps.length - 1])}</span>
                </div>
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
                  clockMode === 'seconds' || clockMode === 'alarm'
                    ? 'text-[clamp(2.45rem,3.9vw,3.3rem)]'
                    : 'text-[clamp(3.2rem,5vw,4.35rem)]'
                } leading-none font-extralight tracking-[-0.04em] tabular-nums select-none ${textShadowClass}`}
              >
                {hours}
                <span className="opacity-45">:</span>
                {mins}
                {(clockMode === 'seconds' || clockMode === 'alarm') && (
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
              <div className="mt-3 flex items-center gap-5">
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
                      style={{
                        color: active ? clockColor : `rgba(${colorRgb}, 0.52)`,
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

              <div className="mt-5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenLauncher}
                  className="vyron-fluid-node flex h-8 cursor-pointer items-center gap-2.5 rounded-full px-4 text-[11.5px]"
                  style={{ color: clockColor }}
                >
                  <Search className="h-3.5 w-3.5 opacity-75" strokeWidth={1.6} />
                  <span className="whitespace-nowrap opacity-85">Ask or jump...</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
