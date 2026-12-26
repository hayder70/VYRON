import { useState } from 'react';
import {
  Bell,
  Clock,
  Copy,
  Download,
  EyeOff,
  X,
  Globe,
  Hourglass,
  History,
  Watch,
  LayoutGrid,
  Lock,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shapes,
  SlidersHorizontal,
  Timer,
  Trash2,
  Unlock,
  Volume2,
} from 'lucide-react';
import {
  ACCENT_SWATCHES,
  BG_COLOR_SWATCHES,
  CLOCK_THEMES,
  FREE_COLOR_SWATCHES,
  PRESETS,
  STUDIO_COPY,
  SURFACES,
  VIOLET_SWATCHES,
  WALLPAPERS,
  getReadableOnAccent,
  type AlarmToneType,
  type BackgroundMode,
  type ClockDisplayMode,
  type ClockPosition,
  type ClockShape,
  type CustomWallpaper,
  type DesktopGroup,
  type DockArrangement,
  type DockPosition,
  type IconShape,
  type IconStyle,
  type StudioLang,
  type SurfaceMode,
  type VyronChromeVisibility,
  type VyronTheme,
} from '../types/vyron';
import { playAlarmPhrase } from '../utils/alarmSound';
import { applyTransparency, loadTransparency, MAX_TRANSPARENCY } from '../utils/panelTransparency';
import { COMMON_TIMEZONES } from '../utils/timezone';
import { AlarmTimeTrigger2050 } from './TimePicker2050';

// A drawing and a sentence for each clock mode.
const MODE_GUIDE: Record<ClockDisplayMode, { Icon: typeof Clock; en: string; ar: string }> = {
  standard: { Icon: Clock, en: 'Hours and minutes.', ar: 'الساعة والدقائق.' },
  seconds: { Icon: History, en: 'The time with seconds.', ar: 'الوقت مع الثواني.' },
  analog: { Icon: Watch, en: 'A dial with hands.', ar: 'ساعة بعقارب.' },
  alarm: { Icon: Bell, en: 'Rings at the time you set.', ar: 'يرن في الوقت الذي تحدده.' },
  timer: { Icon: Hourglass, en: 'Counts down, then rings.', ar: 'يعد تنازلياً ثم يرن.' },
  stopwatch: { Icon: Timer, en: 'Measures how long something takes.', ar: 'يقيس المدة التي يستغرقها شيء.' },
};

// What each tab is for, with its picture.
const TAB_GUIDE = {
  icons: { Icon: Shapes, en: 'Shape, size and colour of the dock icons, and where the dock sits.', ar: 'شكل أيقونات الشريط وحجمها ولونها ومكانه.' },
  clock: { Icon: Clock, en: 'Choose what the centre shows: time, alarm, timer or stopwatch.', ar: 'اختر ما يظهر في الوسط: الوقت أو المنبه أو المؤقت.' },
  themes: { Icon: Palette, en: 'Ready-made looks, colours and wallpapers.', ar: 'مظاهر جاهزة وألوان وخلفيات.' },
  layout: { Icon: LayoutGrid, en: 'Show, hide and arrange what is on the desktop.', ar: 'أظهر ورتب ما على سطح المكتب أو أخفه.' },
} as const;

type StudioTab = 'icons' | 'clock' | 'themes' | 'layout';

interface VisualStudioProps {
  /** Show only the clock settings, opened from the clock itself. */
  clockOnly?: boolean;
  open: boolean;
  lang: StudioLang;
  theme: VyronTheme;
  activePresetId: string | null;
  groups: DesktopGroup[];
  chrome: VyronChromeVisibility;
  timerSecondsLeft: number;
  timerRunning: boolean;
  stopwatchMs: number;
  stopwatchRunning: boolean;
  stopwatchLaps: number[];
  customWallpapers: CustomWallpaper[];
  timeZone?: string;
  locationLabel?: string;
  onOpenWallpaperHub: () => void;
  onApplyCustomWallpaper: (wp: CustomWallpaper) => void;
  onSetTimerDuration: (sec: number) => void;
  onToggleCountdownTimer: () => void;
  onResetCountdownTimer: () => void;
  onToggleStopwatch: () => void;
  onResetStopwatch: () => void;
  onLapStopwatch: () => void;
  onToggleOpen: () => void;
  onToggleLang: () => void;
  onUpdateTheme: (patch: Partial<VyronTheme>) => void;
  onPreviewTheme: (patch: Partial<VyronTheme>) => void;
  onClearPreview: () => void;
  onApplyPreset: (presetId: string) => void;
  onToggleGroupVisible: (groupId: string) => void;
  onDeleteGroup: (groupId: string) => void;
  onAddGroup: () => void;
  onToggleChrome: (key: keyof VyronChromeVisibility) => void;
  onArrangeGrid: () => void;
  onResetDefaults: () => void;
  onExportTheme: () => void;
  onDownloadProject: () => void;
}

export function VisualStudio({
  open,
  lang,
  theme,
  activePresetId,
  groups,
  chrome,
  timerSecondsLeft,
  timerRunning,
  stopwatchMs,
  stopwatchRunning,
  stopwatchLaps,
  customWallpapers,
  timeZone,
  locationLabel,
  onOpenWallpaperHub,
  onApplyCustomWallpaper,
  onSetTimerDuration,
  onToggleCountdownTimer,
  onResetCountdownTimer,
  onToggleStopwatch,
  onResetStopwatch,
  onLapStopwatch,
  onToggleOpen,
  onToggleLang,
  onUpdateTheme,
  onPreviewTheme,
  onClearPreview,
  onApplyPreset,
  onToggleGroupVisible,
  onDeleteGroup,
  onAddGroup,
  onToggleChrome,
  onArrangeGrid,
  onResetDefaults,
  onExportTheme,
  onDownloadProject,
  clockOnly = false,
}: VisualStudioProps) {
  const [chosenTab, setActiveTab] = useState<StudioTab>('icons');
  const activeTab: StudioTab = clockOnly ? 'clock' : chosenTab;
  const [transparency, setTransparency] = useState(loadTransparency);
  const [failedWalls, setFailedWalls] = useState<Record<string, boolean>>({});
  const t = STUDIO_COPY[lang];
  const isRtl = lang === 'ar';
  const onAccent = getReadableOnAccent(theme.accent);

  if (!open) return null;

  const tabs: { id: StudioTab; label: string; Icon: typeof Shapes }[] = [
    { id: 'icons', label: t.tabIcons, Icon: Shapes },
    { id: 'themes', label: t.tabThemes, Icon: Palette },
    { id: 'layout', label: t.tabLayout, Icon: LayoutGrid },
  ];

  return (
    <aside
      dir={isRtl ? 'rtl' : 'ltr'}
      aria-label={clockOnly ? t.tabClock : t.title}
      className={`vyron-glass fixed z-50 flex w-[min(324px,calc(100vw-24px))] flex-col overflow-hidden ${
        clockOnly
          ? `top-1/2 max-h-[min(600px,calc(100vh-110px))] -translate-y-1/2 rounded-3xl ${
              theme.clockPosition === 'right' ? 'left-6' : 'right-6'
            }`
          : 'top-[64px] right-6 max-h-[calc(100vh-110px)]'
      }`}
    >
      {/* Header */}
      <div className="vyron-hairline flex items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <SlidersHorizontal
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: theme.accent }}
          />
          <h2 className="vyron-text-primary truncate text-[12.5px] font-semibold whitespace-nowrap">
            {clockOnly ? (lang === 'ar' ? 'إعدادات الساعة' : 'Clock settings') : t.title}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleLang}
            className="vyron-inner-surface vyron-text-muted hover:vyron-text-primary cursor-pointer px-2 py-0.5 text-[10.5px] font-medium whitespace-nowrap hover:bg-white/10"
          >
            {lang === 'en' ? 'عربي' : 'EN'}
          </button>
          <button
            type="button"
            onClick={onToggleOpen}
            title={t.cleanPreview}
            aria-label={t.cleanPreview}
            className="vyron-inner-surface vyron-text-muted hover:vyron-text-primary grid h-6 w-6 cursor-pointer place-items-center hover:bg-white/10"
          >
            {clockOnly ? <X className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
          </button>
        </div>
      </div>

      {/* Clear 4-Section Category Tabs */}
      {!clockOnly && <div className="vyron-hairline grid grid-cols-3 gap-1 border-b px-2.5 py-2">
        {tabs.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-medium transition-all ${
                active
                  ? 'vyron-accent-soft vyron-accent-ring vyron-text-primary'
                  : 'vyron-text-muted hover:vyron-text-primary hover:bg-white/6'
              }`}
            >
              <Icon
                className="h-3.5 w-3.5"
                style={{ color: active ? theme.accent : undefined }}
              />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>}

      {/* Always in sight: how see-through the panels are */}
      {!clockOnly && <label className="vyron-hairline vyron-text-primary flex flex-col gap-1.5 border-b px-4 py-2.5 text-[12px] font-medium">
        <span className="flex justify-between">
          <span>{lang === 'ar' ? 'شفافية اللوحات' : 'Panel transparency'}</span>
          <span className="font-mono">{transparency}%</span>
        </span>
        <input
          type="range"
          min={0}
          max={MAX_TRANSPARENCY}
          value={transparency}
          onChange={(e) => {
            const value = Number(e.target.value);
            setTransparency(value);
            applyTransparency(value);
          }}
          className="w-full cursor-pointer"
          style={{ accentColor: theme.accent }}
        />
      </label>}

      {/* Organized Tab Body */}
      <div className="vyron-scroll flex flex-col gap-3.5 overflow-y-auto p-3.5">
        {(() => {
          const { Icon, [lang]: text } = TAB_GUIDE[activeTab];
          return (
            <div className="vyron-accent-soft flex items-center gap-3 rounded-xl p-2.5">
              <Icon className="h-8 w-8 shrink-0" strokeWidth={1.2} style={{ color: theme.accent }} />
              <span className="vyron-text-primary text-[11px] leading-snug">{text}</span>
            </div>
          );
        })()}

        {/* ================= TAB 1: ALL ICONS & DOCK SETTINGS IN ONE PLACE ================= */}
        {activeTab === 'icons' && (
          <>
            {/* Icon Finish */}
            <div className="flex items-center justify-between gap-2">
              <span className="vyron-text-primary text-[11.5px] font-semibold">
                {t.iconStyle}
              </span>
              <div className="flex gap-1 rounded-lg bg-black/20 p-0.5">
                {(['mono', 'color'] as IconStyle[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onUpdateTheme({ iconStyle: st })}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-[10.5px] font-medium transition-all ${
                      theme.iconStyle === st
                        ? 'vyron-accent-soft vyron-accent-ring'
                        : 'vyron-text-muted hover:vyron-text-primary'
                    }`}
                  >
                    {st === 'mono' ? t.iconMono : t.iconColor}
                  </button>
                ))}
              </div>
            </div>

            {/* Geometric Icon Shape */}
            <section className="vyron-hairline flex flex-col gap-1.5 border-t pt-3">
              <span className="vyron-text-primary text-[11.5px] font-semibold">
                {t.iconShape}
              </span>
              <div className="grid grid-cols-5 gap-1">
                {(
                  [
                    ['circle', t.shapeCircle],
                    ['square', t.shapeSquare],
                    ['triangle', t.shapeTriangle],
                    ['hexagon', t.shapeHexagon],
                    ['octagon', t.shapeOctagon],
                  ] as [IconShape, string][]
                ).map(([sh, label]) => {
                  const active = theme.iconShape === sh;
                  return (
                    <button
                      key={sh}
                      type="button"
                      onClick={() => onUpdateTheme({ iconShape: sh })}
                      className={`vyron-inner-surface flex cursor-pointer flex-col items-center justify-center gap-1 py-1.5 text-[9.5px] font-medium transition-all hover:bg-white/10 ${
                        active ? 'vyron-accent-soft vyron-accent-ring' : 'vyron-text-muted'
                      }`}
                    >
                      <ShapeMiniGlyph
                        shape={sh}
                        active={active}
                        color={active ? theme.accent : 'currentColor'}
                      />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Bottom Icon Arrangement (Straight / Smile / Arch / Crescent) */}
            <section className="vyron-hairline flex flex-col gap-1.5 border-t pt-3">
              <span className="vyron-text-primary text-[11.5px] font-semibold">
                {t.dockArrangement}
              </span>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ['straight', t.arrStraight],
                    ['smile', t.arrSmile],
                    ['arch', t.arrArch],
                    ['crescent', t.arrCrescent],
                  ] as [DockArrangement, string][]
                ).map(([arr, label]) => {
                  const active = theme.dockArrangement === arr;
                  return (
                    <button
                      key={arr}
                      type="button"
                      onClick={() => onUpdateTheme({ dockArrangement: arr })}
                      className={`vyron-inner-surface flex cursor-pointer flex-col items-center justify-center gap-1 py-1.5 text-[9.5px] font-medium transition-all hover:bg-white/10 ${
                        active ? 'vyron-accent-soft vyron-accent-ring' : 'vyron-text-muted'
                      }`}
                    >
                      <ArrangementMiniGlyph
                        arrangement={arr}
                        color={active ? theme.accent : 'currentColor'}
                      />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 8-Way Orbital Dock Screen Position Matrix (Directly below Arrangement, with mini screen diagrams!) */}
            <section className="vyron-hairline flex flex-col gap-2 border-t pt-3">
              <span className="vyron-text-primary text-[11.5px] font-semibold">
                {t.dockLayout}
              </span>
              <div
                dir="ltr"
                className="vyron-inner-surface grid grid-cols-3 gap-1.5 rounded-xl p-2"
              >
                {(
                  [
                    { id: 'top-left', label: t.topLeft },
                    { id: 'top', label: t.top },
                    { id: 'top-right', label: t.topRight },
                    { id: 'left', label: t.left },
                    { id: null, label: '' },
                    { id: 'right', label: t.right },
                    { id: 'bottom-left', label: t.bottomLeft },
                    { id: 'bottom', label: t.bottom },
                    { id: 'bottom-right', label: t.bottomRight },
                  ] as { id: DockPosition | null; label: string }[]
                ).map((cell, idx) => {
                  if (!cell.id) {
                    return (
                      <div
                        key={`center-${idx}`}
                        className="grid place-items-center py-1"
                        title={theme.dockCustomPos ? t.resetDockPos : undefined}
                      >
                        <span
                          className="h-2 w-2 rounded-full transition-colors"
                          style={{
                            backgroundColor: theme.dockCustomPos
                              ? theme.accent
                              : 'rgba(var(--vyron-border-rgb), 0.35)',
                            boxShadow: theme.dockCustomPos
                              ? `0 0 8px ${theme.accent}`
                              : undefined,
                          }}
                        />
                      </div>
                    );
                  }
                  const pos = cell.id;
                  const active =
                    !theme.dockCustomPos &&
                    theme.dockRailPos === undefined &&
                    theme.dockPosition === pos;
                  return (
                    <button
                      key={pos}
                      type="button"
                      onClick={() =>
                        onUpdateTheme({
                          dockPosition: pos,
                          dockCustomPos: undefined,
                          dockRailPos: undefined,
                        })
                      }
                      className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border py-1.5 text-[9.5px] font-medium transition-all hover:bg-white/10 ${
                        active
                          ? 'vyron-accent-soft vyron-accent-ring vyron-text-primary'
                          : 'vyron-text-muted border-transparent'
                      }`}
                    >
                      <DockPosMiniGlyph
                        pos={pos}
                        arrangement={theme.dockArrangement}
                        color={active ? theme.accent : 'currentColor'}
                      />
                      <span className="truncate px-0.5">{cell.label}</span>
                    </button>
                  );
                })}
              </div>
              {(theme.dockCustomPos || theme.dockRailPos !== undefined) && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTheme({
                      dockCustomPos: undefined,
                      dockRailPos: undefined,
                    })
                  }
                  className="vyron-inner-surface vyron-text-muted hover:vyron-text-primary cursor-pointer py-1.5 text-[10.5px] font-medium hover:bg-white/10"
                >
                  {t.resetDockPos}
                </button>
              )}
            </section>

            {/* Size, Overall Scale & Tight/Wide Spacing */}
            <section className="vyron-hairline flex flex-col gap-2.5 border-t pt-3">
              <SliderRow
                label={t.iconSize}
                valueText={`${theme.iconSize}px`}
                min={32}
                max={74}
                value={theme.iconSize}
                onChange={(v) => onUpdateTheme({ iconSize: v })}
              />
              <SliderRow
                label={t.dockSize}
                valueText={`${theme.dockScale}%`}
                min={65}
                max={150}
                value={theme.dockScale}
                onChange={(v) => onUpdateTheme({ dockScale: v })}
              />
              <SliderRow
                label={t.dockGap}
                valueText={`${theme.dockGap}px`}
                min={-22}
                max={44}
                value={theme.dockGap}
                onChange={(v) => onUpdateTheme({ dockGap: v })}
              />
              <SliderRow
                label={t.dockRotation}
                valueText={`${theme.dockRotation}°`}
                min={-180}
                max={180}
                value={theme.dockRotation}
                onChange={(v) => onUpdateTheme({ dockRotation: v })}
              />
              <SliderRow
                label={t.dockCurve}
                valueText={`${theme.dockCurve}%`}
                min={-100}
                max={150}
                value={theme.dockCurve}
                onChange={(v) => onUpdateTheme({ dockCurve: v })}
              />
            </section>

            {/* All Icon Colors & Transparency (Live Hover Preview + Click to Lock) */}
            <section className="vyron-hairline flex flex-col gap-2.5 border-t pt-3">
              <ColorSwatchRow
                label={t.iconBg}
                value={theme.iconBgColor}
                swatches={FREE_COLOR_SWATCHES.slice(0, 6)}
                onPreview={(hex) =>
                  onPreviewTheme({ iconStyle: 'mono', iconBgColor: hex })
                }
                onLeave={onClearPreview}
                onSelect={(hex) =>
                  onUpdateTheme({ iconStyle: 'mono', iconBgColor: hex })
                }
              />
              <ColorSwatchRow
                label={t.iconGlyph}
                value={theme.iconGlyphColor}
                swatches={FREE_COLOR_SWATCHES.slice(2, 8)}
                onPreview={(hex) =>
                  onPreviewTheme({ iconStyle: 'mono', iconGlyphColor: hex })
                }
                onLeave={onClearPreview}
                onSelect={(hex) =>
                  onUpdateTheme({ iconStyle: 'mono', iconGlyphColor: hex })
                }
              />
              <SliderRow
                label={t.iconOpacity}
                valueText={`${theme.iconOpacity}%`}
                min={10}
                max={100}
                value={theme.iconOpacity}
                onChange={(v) => onUpdateTheme({ iconOpacity: v })}
              />
            </section>
          </>
        )}

        {/* ================= TAB 2: ALL CLOCK & ALARM SETTINGS IN ONE PLACE ================= */}
        {activeTab === 'clock' && (
          <>
            {/* Clock Display Mode (6 Modes: Standard, Seconds, Analog, Alarm, Timer, Stopwatch) */}
            <section className="flex flex-col gap-1.5">
              <span className="vyron-text-primary text-[11.5px] font-semibold">
                {t.clockMode}
              </span>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['standard', t.cmStandard],
                    ['seconds', t.cmSeconds],
                    ['analog', t.cmAnalog],
                    ['alarm', t.cmAlarm],
                    ['timer', t.cmTimer],
                    ['stopwatch', t.cmStopwatch],
                  ] as [ClockDisplayMode, string][]
                ).map(([cm, label]) => {
                  const { Icon } = MODE_GUIDE[cm];
                  return (
                  <button
                    key={cm}
                    type="button"
                    onClick={() => onUpdateTheme({ clockMode: cm })}
                    className={`vyron-inner-surface flex cursor-pointer flex-col items-center gap-1 px-1 py-2 text-[10.5px] font-medium whitespace-nowrap hover:bg-white/10 ${
                      theme.clockMode === cm
                        ? 'vyron-accent-soft vyron-accent-ring'
                        : 'vyron-text-muted'
                    }`}
                  >
                    <Icon className="h-6 w-6" strokeWidth={1.4} style={{ color: theme.clockMode === cm ? theme.accent : undefined }} />
                    {label}
                  </button>
                  );
                })}
              </div>
              <p className="vyron-text-muted text-[11px]">{MODE_GUIDE[theme.clockMode][lang]}</p>

              {/* The Start button on the desktop, with a picture of where it sits */}
              <label className="vyron-inner-surface flex cursor-pointer items-center gap-3 rounded-lg p-2.5">
                <svg width="56" height="40" viewBox="0 0 56 40" aria-hidden="true" className="shrink-0">
                  <rect x="1" y="1" width="54" height="38" rx="5" fill="none" stroke="currentColor" strokeOpacity="0.45" />
                  <text x="28" y="18" textAnchor="middle" fontSize="11" fill="currentColor">05:00</text>
                  {theme.showClockButton && (
                    <>
                      <rect x="16" y="24" width="24" height="9" rx="4.5" fill={theme.accent} />
                      <path d="M26 26.2 L31 28.5 L26 30.8 Z" fill="#050913" />
                    </>
                  )}
                </svg>
                <span className="vyron-text-primary flex-1 text-[11px]">
                  {lang === 'ar' ? 'إظهار زر التشغيل على سطح المكتب (المؤقت وساعة الإيقاف)' : 'Show Start button on the desktop (Timer and Stopwatch)'}
                </span>
                <input
                  type="checkbox"
                  checked={theme.showClockButton}
                  onChange={(e) => onUpdateTheme({ showClockButton: e.target.checked })}
                  className="h-4 w-4 cursor-pointer"
                  style={{ accentColor: theme.accent }}
                />
              </label>
            </section>

            {/* Countdown Timer Section (Independent Duration & Ringtone) */}
            <section className="vyron-hairline flex flex-col gap-2.5 border-t pt-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Timer className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                  <span className="vyron-text-primary text-[11.5px] font-semibold">
                    {t.timerSection}
                  </span>
                </div>
                <span className="vyron-text-primary font-mono text-[11px] tabular-nums">
                  {String(Math.floor(timerSecondsLeft / 3600)).padStart(2, '0')}:
                  {String(Math.floor((timerSecondsLeft % 3600) / 60)).padStart(2, '0')}:
                  {String(timerSecondsLeft % 60).padStart(2, '0')}
                </span>
              </div>

              {/* H / M / S Inputs */}
              <div className="grid grid-cols-3 gap-1.5" dir="ltr">
                {(
                  [
                    {
                      label: t.timerHours,
                      value: Math.floor(theme.timerDurationSec / 3600),
                      max: 23,
                      onVal: (v: number) => {
                        const m = Math.floor((theme.timerDurationSec % 3600) / 60);
                        const s = theme.timerDurationSec % 60;
                        onSetTimerDuration(v * 3600 + m * 60 + s);
                      },
                    },
                    {
                      label: t.timerMinutes,
                      value: Math.floor((theme.timerDurationSec % 3600) / 60),
                      max: 59,
                      onVal: (v: number) => {
                        const h = Math.floor(theme.timerDurationSec / 3600);
                        const s = theme.timerDurationSec % 60;
                        onSetTimerDuration(h * 3600 + v * 60 + s);
                      },
                    },
                    {
                      label: t.timerSeconds,
                      value: theme.timerDurationSec % 60,
                      max: 59,
                      onVal: (v: number) => {
                        const h = Math.floor(theme.timerDurationSec / 3600);
                        const m = Math.floor((theme.timerDurationSec % 3600) / 60);
                        onSetTimerDuration(Math.max(1, h * 3600 + m * 60 + v));
                      },
                    },
                  ] as const
                ).map((field) => (
                  <label
                    key={field.label}
                    className="vyron-inner-surface flex items-center justify-between gap-1 rounded-md px-2 py-1 text-[10px]"
                  >
                    <span className="vyron-text-muted">{field.label}</span>
                    <input
                      type="number"
                      min={0}
                      max={field.max}
                      value={field.value}
                      onChange={(e) => {
                        const n = Math.max(
                          0,
                          Math.min(field.max, Number(e.target.value) || 0),
                        );
                        field.onVal(n);
                      }}
                      className="vyron-text-primary w-9 bg-transparent text-right font-mono text-[11.5px] outline-none"
                    />
                  </label>
                ))}
              </div>

              {/* Quick Duration Presets */}
              <div className="grid grid-cols-6 gap-1">
                {[
                  { label: '1m', sec: 60 },
                  { label: '5m', sec: 300 },
                  { label: '10m', sec: 600 },
                  { label: '15m', sec: 900 },
                  { label: '25m', sec: 1500 },
                  { label: '1h', sec: 3600 },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => onSetTimerDuration(p.sec)}
                    className={`vyron-inner-surface cursor-pointer py-1 font-mono text-[9.5px] hover:bg-white/10 ${
                      theme.timerDurationSec === p.sec
                        ? 'vyron-accent-soft vyron-accent-ring'
                        : 'vyron-text-muted'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Start / Pause + Reset */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateTheme({ clockMode: 'timer' });
                    onToggleCountdownTimer();
                  }}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: timerRunning
                      ? 'rgba(var(--vyron-elev-rgb), 0.14)'
                      : theme.accent,
                    color: timerRunning ? 'var(--vyron-text)' : onAccent,
                  }}
                >
                  {timerRunning ? (
                    <>
                      <Pause className="h-3 w-3 fill-current" />
                      <span>{t.timerPause}</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3 fill-current" />
                      <span>{t.timerStart}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onResetCountdownTimer}
                  className="vyron-inner-surface vyron-text-primary flex cursor-pointer items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium hover:bg-white/10"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{t.timerReset}</span>
                </button>
              </div>

              {/* Independent Timer Ringtone Selector */}
              <div className="flex flex-col gap-1.5">
                <span className="vyron-text-muted text-[11px]">{t.timerTone}</span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['crystal', t.toneCrystal],
                      ['horizon', t.toneHorizon],
                      ['celestial', t.toneCelestial],
                      ['pulse', t.tonePulse],
                      ['marimba', t.toneMarimba],
                      ['zen', t.toneZen],
                    ] as [AlarmToneType, string][]
                  ).map(([toneId, label]) => (
                    <button
                      key={`timer-${toneId}`}
                      type="button"
                      onClick={() => {
                        onUpdateTheme({ timerTone: toneId });
                        playAlarmPhrase(toneId);
                      }}
                      className={`vyron-inner-surface cursor-pointer py-1.5 text-[9.5px] font-medium hover:bg-white/10 ${
                        theme.timerTone === toneId
                          ? 'vyron-accent-soft vyron-accent-ring'
                          : 'vyron-text-muted'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => playAlarmPhrase(theme.timerTone)}
                className="vyron-inner-surface vyron-text-primary flex cursor-pointer items-center justify-center gap-1.5 py-1.5 text-[10.5px] font-medium hover:bg-white/10"
              >
                <Volume2 className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                <span>{t.timerTest}</span>
              </button>
            </section>

            {/* Stopwatch Quick Controls */}
            <section className="vyron-hairline flex flex-col gap-2 border-t pt-3">
              <div className="flex items-center justify-between">
                <span className="vyron-text-primary text-[11.5px] font-semibold">
                  {t.stopwatchSection}
                </span>
                <span className="vyron-text-primary font-mono text-[11.5px] tabular-nums">
                  {String(Math.floor(stopwatchMs / 60000)).padStart(2, '0')}:
                  {String(Math.floor((stopwatchMs % 60000) / 1000)).padStart(2, '0')}.
                  {String(Math.floor((stopwatchMs % 1000) / 10)).padStart(2, '0')}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateTheme({ clockMode: 'stopwatch' });
                    onToggleStopwatch();
                  }}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: stopwatchRunning
                      ? 'rgba(var(--vyron-elev-rgb), 0.14)'
                      : theme.accent,
                    color: stopwatchRunning ? 'var(--vyron-text)' : onAccent,
                  }}
                >
                  {stopwatchRunning ? (
                    <>
                      <Pause className="h-3 w-3 fill-current" />
                      <span>{t.swPause}</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3 fill-current" />
                      <span>{t.swStart}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onResetStopwatch}
                  className="vyron-inner-surface vyron-text-primary flex cursor-pointer items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium hover:bg-white/10"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{t.swReset}</span>
                </button>
              </div>
            </section>

            {/* Beautiful Melodic Alarm Controls */}
            <section className="vyron-hairline flex flex-col gap-2.5 border-t pt-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Bell className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                  <span className="vyron-text-primary text-[11.5px] font-semibold">
                    {t.alarmSection}
                  </span>
                </div>
                <SwitchButton
                  label={t.alarmEnable}
                  checked={theme.alarmEnabled}
                  accent={theme.accent}
                  onToggle={() =>
                    onUpdateTheme({ alarmEnabled: !theme.alarmEnabled })
                  }
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="vyron-text-muted text-[11px]">
                    {lang === 'ar' ? 'توقيت الدولة (تلقائي)' : 'Country Timezone'}
                  </span>
                  {(locationLabel || timeZone) && (
                    <span
                      className="truncate text-[9.5px] font-medium"
                      style={{ color: theme.accent }}
                    >
                      {locationLabel || timeZone}
                    </span>
                  )}
                </div>
                <select
                  aria-label={lang === 'ar' ? 'المنطقة الزمنية' : 'Timezone'}
                  value={theme.clockTimezone || 'auto'}
                  onChange={(e) =>
                    onUpdateTheme({ clockTimezone: e.target.value })
                  }
                  className="vyron-inner-surface vyron-text-primary h-8 w-full cursor-pointer rounded-lg px-2.5 text-[11px] outline-none"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option
                      key={tz.value}
                      value={tz.value}
                      className="bg-slate-900 text-white"
                    >
                      {lang === 'ar' ? tz.labelAr : tz.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="vyron-text-muted text-[11px]">{t.alarmTime}</span>
                <AlarmTimeTrigger2050
                  lang={lang}
                  accent={theme.accent}
                  onAccent={onAccent}
                  alarmTime={theme.alarmTime}
                  alarmEnabled={theme.alarmEnabled}
                  clockMode={theme.clockMode}
                  stopwatchMs={stopwatchMs}
                  stopwatchRunning={stopwatchRunning}
                  stopwatchLaps={stopwatchLaps}
                  timeZone={timeZone}
                  locationLabel={locationLabel}
                  onChangeAlarmTime={(time24WithSec, enable = true) =>
                    onUpdateTheme({
                      alarmTime: time24WithSec,
                      alarmEnabled: enable,
                    })
                  }
                  onChangeClockMode={(mode) => onUpdateTheme({ clockMode: mode })}
                  onToggleStopwatch={onToggleStopwatch}
                  onResetStopwatch={onResetStopwatch}
                  onLapStopwatch={onLapStopwatch}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="vyron-text-muted text-[11px]">{t.alarmTone}</span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['crystal', t.toneCrystal],
                      ['horizon', t.toneHorizon],
                      ['celestial', t.toneCelestial],
                      ['pulse', t.tonePulse],
                      ['marimba', t.toneMarimba],
                      ['zen', t.toneZen],
                    ] as [AlarmToneType, string][]
                  ).map(([toneId, label]) => (
                    <button
                      key={toneId}
                      type="button"
                      onClick={() => {
                        onUpdateTheme({ alarmTone: toneId });
                        playAlarmPhrase(toneId);
                      }}
                      className={`vyron-inner-surface cursor-pointer py-1.5 text-[9.5px] font-medium hover:bg-white/10 ${
                        theme.alarmTone === toneId
                          ? 'vyron-accent-soft vyron-accent-ring'
                          : 'vyron-text-muted'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => playAlarmPhrase(theme.alarmTone)}
                className="vyron-inner-surface vyron-text-primary flex cursor-pointer items-center justify-center gap-1.5 py-2 text-[11px] font-medium hover:bg-white/10"
              >
                <Volume2 className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                <span>{t.alarmTest}</span>
              </button>
            </section>

            {/* Clock Themes Gallery */}
            <section className="vyron-hairline flex flex-col gap-1.5 border-t pt-3">
              <span className="vyron-text-primary text-[11.5px] font-semibold">
                {t.clockThemes}
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {CLOCK_THEMES.map((ct) => {
                  const active = theme.clockThemeId === ct.id;
                  return (
                    <button
                      key={ct.id}
                      type="button"
                      onClick={() =>
                        onUpdateTheme({
                          clockThemeId: ct.id,
                          clockShape: ct.clockShape,
                          clockColor: ct.clockColor,
                          clockBgColor: ct.clockBgColor,
                          clockBgOpacity: ct.clockBgOpacity,
                        })
                      }
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-all hover:brightness-115 ${
                        active ? 'vyron-accent-ring' : ''
                      }`}
                      style={{
                        background: ct.previewBg,
                        borderColor: active
                          ? theme.accent
                          : 'rgba(255,255,255,0.14)',
                      }}
                    >
                      <span
                        className="h-3.5 w-3.5 shrink-0 border"
                        style={{
                          borderRadius:
                            ct.clockShape === 'circle' ? '9999px' : '4px',
                          borderColor: ct.accentHint,
                          backgroundColor:
                            ct.clockBgOpacity > 0 ? ct.clockBgColor : 'transparent',
                        }}
                      />
                      <span
                        className="truncate text-[10px] font-medium"
                        style={{ color: ct.clockColor }}
                      >
                        {lang === 'ar' ? ct.labelAr : ct.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Shape, Position & Size */}
            <section className="vyron-hairline flex flex-col gap-2.5 border-t pt-3">
              <div className="flex flex-col gap-1.5">
                <span className="vyron-text-muted text-[11px]">{t.clockShape}</span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['circle', t.clockCircle],
                      ['square', t.clockSquare],
                      ['frameless', t.clockFrameless],
                    ] as [ClockShape, string][]
                  ).map(([cs, label]) => (
                    <button
                      key={cs}
                      type="button"
                      onClick={() => onUpdateTheme({ clockShape: cs })}
                      className={`vyron-inner-surface cursor-pointer py-1.5 text-[10.5px] font-medium hover:bg-white/10 ${
                        theme.clockShape === cs
                          ? 'vyron-accent-soft vyron-accent-ring'
                          : 'vyron-text-muted'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="vyron-text-muted text-[11px]">{t.clockPos}</span>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      ['left', t.clockLeft],
                      ['center', t.clockCenter],
                      ['right', t.clockRight],
                      ['custom', t.clockFree],
                    ] as [ClockPosition, string][]
                  ).map(([cp, label]) => (
                    <button
                      key={cp}
                      type="button"
                      onClick={() => {
                        if (cp === 'custom' && !theme.clockCustomPos) {
                          onUpdateTheme({
                            clockPosition: 'custom',
                            clockCustomPos: {
                              x: Math.round(window.innerWidth / 2),
                              y: Math.round(window.innerHeight * 0.44),
                            },
                          });
                        } else {
                          onUpdateTheme({ clockPosition: cp });
                        }
                      }}
                      className={`vyron-inner-surface cursor-pointer px-1 py-1.5 text-[10px] font-medium whitespace-nowrap hover:bg-white/10 ${
                        theme.clockPosition === cp
                          ? 'vyron-accent-soft vyron-accent-ring'
                          : 'vyron-text-muted'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <SliderRow
                label={t.clockSize}
                valueText={`${theme.clockScale}%`}
                min={55}
                max={145}
                value={theme.clockScale}
                onChange={(v) => onUpdateTheme({ clockScale: v })}
              />
            </section>

            {/* Clock Colors & Opacity */}
            <section className="vyron-hairline flex flex-col gap-2.5 border-t pt-3">
              <ColorSwatchRow
                label={t.clockTextColor}
                value={theme.clockColor}
                swatches={FREE_COLOR_SWATCHES.slice(2, 8)}
                onPreview={(hex) => onPreviewTheme({ clockColor: hex })}
                onLeave={onClearPreview}
                onSelect={(hex) => onUpdateTheme({ clockColor: hex })}
              />
              <ColorSwatchRow
                label={t.clockFillColor}
                value={theme.clockBgColor}
                swatches={FREE_COLOR_SWATCHES.slice(0, 6)}
                onPreview={(hex) =>
                  onPreviewTheme({
                    clockBgColor: hex,
                    clockBgOpacity:
                      theme.clockBgOpacity === 0 ? 48 : theme.clockBgOpacity,
                  })
                }
                onLeave={onClearPreview}
                onSelect={(hex) =>
                  onUpdateTheme({
                    clockBgColor: hex,
                    clockBgOpacity:
                      theme.clockBgOpacity === 0 ? 48 : theme.clockBgOpacity,
                  })
                }
              />
              <SliderRow
                label={t.clockFillOpacity}
                valueText={`${theme.clockBgOpacity}%`}
                min={0}
                max={95}
                value={theme.clockBgOpacity}
                onChange={(v) => onUpdateTheme({ clockBgOpacity: v })}
              />
            </section>
          </>
        )}

        {/* ================= TAB 3: ALL THEMES, BACKGROUNDS & GLASS MATERIAL ================= */}
        {activeTab === 'themes' && (
          <>
            {/* Quick Access: Pinterest & Any Website Wallpapers */}
            <button
              type="button"
              onClick={onOpenWallpaperHub}
              className="vyron-inner-surface vyron-text-primary flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[11.5px] font-semibold transition-all hover:bg-white/12"
              style={{
                boxShadow: `inset 0 0 0 1px ${theme.accent}70`,
                background: `linear-gradient(120deg, ${theme.accent}20, transparent 70%)`,
              }}
            >
              <span className="flex items-center gap-2">
                <Globe className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                <span>
                  {lang === 'ar'
                    ? 'بنترست وأي موقع / رفع صورة'
                    : 'Images & Web / Upload Image'}
                </span>
              </span>
              <span
                className="rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold"
                style={{ backgroundColor: `${theme.accent}28`, color: theme.accent }}
              >
                {lang === 'ar' ? 'فتح' : 'Open'}
              </span>
            </button>

            {/* All 12 Editions / Themes */}
            <section className="flex flex-col gap-2">
              <div className="vyron-text-primary text-[11.5px] font-semibold">
                {t.presets}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {PRESETS.map((preset) => {
                  const active = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onApplyPreset(preset.id)}
                      className={`vyron-inner-surface vyron-inner-hover flex cursor-pointer items-center justify-between gap-1.5 px-2.5 py-2 text-[10.5px] font-medium ${
                        active ? 'vyron-accent-ring vyron-accent-soft' : ''
                      }`}
                    >
                      <span className="truncate">
                        {lang === 'ar' ? preset.labelAr : preset.label}
                      </span>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-white/25"
                          style={{ backgroundColor: preset.swatch }}
                        />
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-white/25"
                          style={{ backgroundColor: preset.secondary }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Environment / Custom Background Colors & Wallpapers */}
            <section className="vyron-hairline flex flex-col gap-2.5 border-t pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="vyron-text-primary text-[11.5px] font-semibold">
                  {t.wallpaper}
                </span>
                <div className="flex items-center gap-1.5 text-[10.5px]">
                  <span className="vyron-text-muted">{t.showBgToggle}</span>
                  <SwitchButton
                    label={t.showBgToggle}
                    checked={theme.showBackground}
                    accent={theme.accent}
                    onToggle={() =>
                      onUpdateTheme({ showBackground: !theme.showBackground })
                    }
                  />
                </div>
              </div>
              {!theme.showBackground ? (
                <div className="vyron-inner-surface vyron-text-muted px-3 py-2.5 text-center text-[11px]">
                  {t.toolsOnlyNote}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['wallpaper', t.bgWallpaper],
                    ['solid', t.bgSolid],
                    ['gradient', t.bgGradient],
                  ] as [BackgroundMode, string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onUpdateTheme({ bgMode: mode })}
                    className={`vyron-inner-surface cursor-pointer py-1.5 text-[10.5px] font-medium hover:bg-white/10 ${
                      theme.bgMode === mode
                        ? 'vyron-accent-soft vyron-accent-ring'
                        : 'vyron-text-muted'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {theme.bgMode !== 'wallpaper' && (
                <div className="flex flex-col gap-2">
                  <ColorSwatchRow
                    label={t.bgColor1}
                    value={theme.bgColor}
                    swatches={BG_COLOR_SWATCHES.slice(0, 6)}
                    onPreview={(hex) => onPreviewTheme({ bgColor: hex })}
                    onLeave={onClearPreview}
                    onSelect={(hex) => onUpdateTheme({ bgColor: hex })}
                  />
                  {theme.bgMode === 'gradient' && (
                    <ColorSwatchRow
                      label={t.bgColor2}
                      value={theme.bgColor2}
                      swatches={BG_COLOR_SWATCHES.slice(1, 7)}
                      onPreview={(hex) => onPreviewTheme({ bgColor2: hex })}
                      onLeave={onClearPreview}
                      onSelect={(hex) => onUpdateTheme({ bgColor2: hex })}
                    />
                  )}
                </div>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                {WALLPAPERS.map((wp) => {
                  const active =
                    theme.bgMode === 'wallpaper' &&
                    !theme.customWallpaperUrl &&
                    theme.wallpaperId === wp.id;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() =>
                        onUpdateTheme({
                          bgMode: 'wallpaper',
                          wallpaperId: wp.id,
                          customWallpaperUrl: undefined,
                          customWallpaperIsLight: undefined,
                        })
                      }
                      className="group relative aspect-video cursor-pointer overflow-hidden rounded-lg border transition-all"
                      style={{
                        borderColor: active
                          ? theme.accent
                          : 'rgba(var(--vyron-border-rgb), 0.14)',
                      }}
                    >
                      {failedWalls[wp.id] ? (
                        <div
                          className="h-full w-full"
                          style={{ background: wp.fallbackGradient }}
                        />
                      ) : (
                        <img
                          src={wp.url}
                          alt={wp.label}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedWalls((prev) => ({ ...prev, [wp.id]: true }))
                          }
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent px-1.5 pt-2.5 pb-1 text-left">
                        <span className="block truncate text-[10px] font-medium text-white">
                          {lang === 'ar' ? wp.labelAr : wp.label}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Saved Pinterest / Web / Uploaded Custom Wallpapers */}
              {customWallpapers.length > 0 && (
                <div className="flex flex-col gap-1.5 pt-1">
                  <span className="vyron-text-muted text-[10px] font-medium">
                    {lang === 'ar'
                      ? `خلفياتك المحفوظة (${customWallpapers.length})`
                      : `Your Saved Wallpapers (${customWallpapers.length})`}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {customWallpapers.slice(0, 6).map((cw) => {
                      const active =
                        theme.bgMode === 'wallpaper' &&
                        theme.customWallpaperUrl === cw.url;
                      return (
                        <button
                          key={cw.id}
                          type="button"
                          title={cw.title}
                          onClick={() => onApplyCustomWallpaper(cw)}
                          className="group relative aspect-video cursor-pointer overflow-hidden rounded-lg border transition-all"
                          style={{
                            borderColor: active
                              ? theme.accent
                              : 'rgba(var(--vyron-border-rgb), 0.14)',
                          }}
                        >
                          <img
                            src={cw.url}
                            alt={cw.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Open 2050 Pinterest & Any-Website Wallpaper Hub */}
              <button
                type="button"
                onClick={onOpenWallpaperHub}
                className="vyron-inner-surface vyron-text-primary flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl py-2.5 text-[11px] font-semibold transition-all hover:bg-white/12"
                style={{
                  boxShadow: `inset 0 0 0 1px ${theme.accent}66`,
                }}
              >
                <Globe className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                <span>
                  {lang === 'ar'
                    ? 'بنترست وأي موقع / رفع صورة'
                    : 'Images & Web / Upload Image'}
                </span>
              </button>
                </>
              )}
            </section>

            {/* Accent, Alloy & Glass Surface (Live Hover Preview + Click to Lock) */}
            <section className="vyron-hairline flex flex-col gap-2.5 border-t pt-3">
              <ColorSwatchRow
                label={t.accent}
                value={theme.accent}
                swatches={ACCENT_SWATCHES}
                onPreview={(hex) => onPreviewTheme({ accent: hex })}
                onLeave={onClearPreview}
                onSelect={(hex) => onUpdateTheme({ accent: hex })}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="vyron-text-muted text-[11px]">{t.secondary}</span>
                <div
                  className="flex items-center gap-1.5"
                  onMouseLeave={onClearPreview}
                >
                  {VIOLET_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      title={sw.name}
                      onMouseEnter={() => onPreviewTheme({ violet: sw.hex })}
                      onClick={() => onUpdateTheme({ violet: sw.hex })}
                      className="h-4 w-4 cursor-pointer rounded-full border border-white/25 transition-transform hover:scale-115"
                      style={{
                        backgroundColor: sw.hex,
                        boxShadow:
                          theme.violet.toLowerCase() === sw.hex.toLowerCase()
                            ? `0 0 0 1.5px rgba(var(--vyron-bg-rgb), 0.9), 0 0 0 3px ${sw.hex}`
                            : undefined,
                      }}
                    />
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(Object.keys(SURFACES) as SurfaceMode[]).map((sKey) => {
                  const s = SURFACES[sKey];
                  const active = theme.surface === sKey;
                  return (
                    <button
                      key={sKey}
                      type="button"
                      onClick={() => onUpdateTheme({ surface: sKey })}
                      className={`vyron-inner-surface cursor-pointer px-1.5 py-1.5 text-[10.5px] font-medium whitespace-nowrap hover:bg-white/10 ${
                        active ? 'vyron-accent-soft vyron-accent-ring' : 'vyron-text-muted'
                      }`}
                    >
                      {lang === 'ar' ? s.labelAr : s.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Optical Glass Depth Sliders */}
            <section className="vyron-hairline flex flex-col gap-2.5 border-t pt-3">
              <div className="vyron-text-primary text-[11.5px] font-semibold">
                {t.glass}
              </div>
              <SliderRow label={t.opacity} valueText={`${theme.opacity}%`} min={18} max={94} value={theme.opacity} onChange={(v) => onUpdateTheme({ opacity: v })} />
              <SliderRow label={t.blur} valueText={`${theme.blur}px`} min={0} max={44} value={theme.blur} onChange={(v) => onUpdateTheme({ blur: v })} />
              <SliderRow label={t.border} valueText={`${theme.borderAlpha}%`} min={0} max={40} value={theme.borderAlpha} onChange={(v) => onUpdateTheme({ borderAlpha: v })} />
              <SliderRow label={t.shadow} valueText={`${theme.shadowAlpha}%`} min={0} max={75} value={theme.shadowAlpha} onChange={(v) => onUpdateTheme({ shadowAlpha: v })} />
              <SliderRow label={t.radius} valueText={`${theme.radius}px`} min={6} max={28} value={theme.radius} onChange={(v) => onUpdateTheme({ radius: v })} />
            </section>
          </>
        )}

        {/* ================= TAB 4: MOUSE MOVE/PIN, GROUPS, LAYERS & ACTIONS ================= */}
        {activeTab === 'layout' && (
          <>
            {/* Prominent Free Mouse Move & Pin Lock Control */}
            <section className="flex flex-col gap-2">
              <span className="vyron-text-primary text-[11.5px] font-semibold">
                {t.layoutLockTitle}
              </span>
              <p className="vyron-text-muted text-[11px] leading-relaxed">
                {theme.layoutLocked ? t.layoutLocked : t.layoutUnlocked}
              </p>
              <button
                type="button"
                onClick={() =>
                  onUpdateTheme({ layoutLocked: !theme.layoutLocked })
                }
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl py-2.5 text-[11.5px] font-semibold transition-all ${
                  theme.layoutLocked
                    ? 'vyron-accent-soft vyron-accent-ring vyron-text-primary'
                    : 'vyron-inner-surface vyron-text-primary hover:bg-white/10'
                }`}
              >
                {theme.layoutLocked ? (
                  <>
                    <Unlock className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                    <span>{t.unlockAll}</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                    <span>{t.lockAll}</span>
                  </>
                )}
              </button>

              {(theme.dockCustomPos || theme.logoCustomPos) && (
                <div className="grid grid-cols-2 gap-1.5">
                  {theme.dockCustomPos && (
                    <button
                      type="button"
                      onClick={() => onUpdateTheme({ dockCustomPos: undefined })}
                      className="vyron-inner-surface vyron-text-muted hover:vyron-text-primary cursor-pointer py-1.5 text-[10px] hover:bg-white/10"
                    >
                      {t.resetDockPos}
                    </button>
                  )}
                  {theme.logoCustomPos && (
                    <button
                      type="button"
                      onClick={() => onUpdateTheme({ logoCustomPos: undefined })}
                      className="vyron-inner-surface vyron-text-muted hover:vyron-text-primary cursor-pointer py-1.5 text-[10px] hover:bg-white/10"
                    >
                      {t.resetLogoPos}
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Desktop Groups Manager */}
            <section className="vyron-hairline flex flex-col gap-2 border-t pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="vyron-text-primary text-[11.5px] font-semibold">
                  {t.groups}
                </span>
                <button
                  type="button"
                  onClick={onAddGroup}
                  className="vyron-accent-soft flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-medium hover:opacity-90"
                >
                  <Plus className="h-3 w-3" />
                  <span>{t.addGroup}</span>
                </button>
              </div>
              {groups.length === 0 ? (
                <div className="vyron-inner-surface vyron-text-subtle px-3 py-3 text-center text-[11px]">
                  {t.noGroups}
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {groups.map((grp) => (
                    <div
                      key={grp.id}
                      className="vyron-inner-surface flex items-center justify-between gap-2 px-2.5 py-1.5"
                    >
                      <span className="vyron-text-primary min-w-0 flex-1 truncate text-[11.5px] font-medium">
                        {grp.title}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          title={`Delete ${grp.title}`}
                          aria-label={`Delete ${grp.title}`}
                          onClick={() => onDeleteGroup(grp.id)}
                          className="vyron-text-subtle cursor-pointer rounded p-0.5 hover:bg-rose-500/20 hover:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                        <SwitchButton
                          label={`Toggle ${grp.title}`}
                          checked={grp.visible}
                          accent={theme.accent}
                          onToggle={() => onToggleGroupVisible(grp.id)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* System Layers */}
            <section className="vyron-hairline flex flex-col gap-2 border-t pt-3">
              <span className="vyron-text-primary text-[11.5px] font-semibold">
                {t.shell}
              </span>
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="vyron-text-muted">{t.showBgToggle}</span>
                <SwitchButton
                  label={t.showBgToggle}
                  checked={theme.showBackground}
                  accent={theme.accent}
                  onToggle={() =>
                    onUpdateTheme({ showBackground: !theme.showBackground })
                  }
                />
              </div>
              {(
                [
                  ['topBar', t.tTopBar],
                  ['dock', t.tDock],
                  ['taskbar', t.tTaskbar],
                ] as [keyof VyronChromeVisibility, string][]
              ).map(([key, label]) => (
                <div
                  key={key}
                  className="flex items-center justify-between text-[11.5px]"
                >
                  <span className="vyron-text-muted">{label}</span>
                  <SwitchButton
                    label={label}
                    checked={chrome[key]}
                    accent={theme.accent}
                    onToggle={() => onToggleChrome(key)}
                  />
                </div>
              ))}
            </section>

            {/* Actions & Download */}
            <div className="vyron-hairline flex flex-col gap-1.5 border-t pt-3">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onArrangeGrid}
                  className="vyron-inner-surface vyron-text-primary flex cursor-pointer items-center justify-center gap-1.5 py-2 text-[11px] font-medium hover:bg-white/10"
                >
                  <LayoutGrid className="h-3 w-3" />
                  <span>{t.arrangeGrid}</span>
                </button>
                <button
                  type="button"
                  onClick={onResetDefaults}
                  className="vyron-inner-surface vyron-text-primary flex cursor-pointer items-center justify-center gap-1.5 py-2 text-[11px] font-medium hover:bg-white/10"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{t.resetAll}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={onExportTheme}
                className="vyron-inner-surface vyron-text-primary flex cursor-pointer items-center justify-center gap-1.5 py-2 text-[11px] font-medium hover:bg-white/10"
              >
                <Copy className="h-3 w-3" />
                <span>{t.exportTheme}</span>
              </button>
              <button
                type="button"
                onClick={onDownloadProject}
                className="flex cursor-pointer items-center justify-center gap-1.5 py-2.5 text-[11.5px] font-semibold active:scale-95"
                style={{
                  backgroundColor: theme.accent,
                  color: onAccent,
                  borderRadius: 'max(8px, calc(var(--vyron-radius) - 8px))',
                }}
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.downloadZip}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

function SliderRow({
  label,
  valueText,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  valueText: string;
  min: number;
  max: number;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="vyron-text-muted">{label}</span>
        <span className="vyron-text-primary font-mono tabular-nums">
          {valueText}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="vyron-slider"
      />
    </div>
  );
}

function SwitchButton({
  label,
  checked,
  accent,
  onToggle,
}: {
  label: string;
  checked: boolean;
  accent: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="relative h-4 w-8 shrink-0 cursor-pointer rounded-full transition-colors duration-200"
      style={{
        backgroundColor: checked
          ? accent
          : 'rgba(var(--vyron-border-rgb), 0.22)',
      }}
    >
      <span
        className="block h-3 w-3 rounded-full bg-white shadow-sm transition-transform duration-200"
        style={{
          transform: checked ? 'translateX(17px)' : 'translateX(2.5px)',
        }}
      />
    </button>
  );
}

function ColorSwatchRow({
  label,
  value,
  swatches,
  onSelect,
  onPreview,
  onLeave,
}: {
  label: string;
  value: string;
  swatches: { hex: string; name: string }[];
  onSelect: (hex: string) => void;
  onPreview?: (hex: string) => void;
  onLeave?: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="vyron-text-muted truncate text-[11px]">{label}</span>
      <div
        className="flex shrink-0 items-center gap-1"
        onMouseLeave={onLeave}
      >
        {swatches.map((sw) => (
          <button
            key={sw.hex}
            type="button"
            title={sw.name}
            onMouseEnter={() => onPreview?.(sw.hex)}
            onClick={() => onSelect(sw.hex)}
            className="h-4 w-4 cursor-pointer rounded-full border border-white/25 transition-transform hover:scale-115"
            style={{
              backgroundColor: sw.hex,
              boxShadow:
                value.toLowerCase() === sw.hex.toLowerCase()
                  ? `0 0 0 1.5px rgba(var(--vyron-bg-rgb), 0.9), 0 0 0 3px ${sw.hex}`
                  : undefined,
            }}
          />
        ))}
        <input
          type="color"
          aria-label={label}
          value={value}
          onInput={(e) => onPreview?.((e.target as HTMLInputElement).value)}
          onChange={(e) => onSelect(e.target.value)}
          className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
        />
      </div>
    </div>
  );
}

function ShapeMiniGlyph({
  shape,
  active,
  color,
}: {
  shape: IconShape;
  active: boolean;
  color: string;
}) {
  const sw = active ? 2 : 1.5;
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {shape === 'circle' && <circle cx="12" cy="12" r="8" stroke={color} strokeWidth={sw} />}
      {shape === 'square' && <rect x="4" y="4" width="16" height="16" rx="4" stroke={color} strokeWidth={sw} />}
      {shape === 'triangle' && <polygon points="12,4 21,19 3,19" stroke={color} strokeWidth={sw} strokeLinejoin="round" />}
      {shape === 'hexagon' && <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" stroke={color} strokeWidth={sw} strokeLinejoin="round" />}
      {shape === 'octagon' && <polygon points="8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8" stroke={color} strokeWidth={sw} strokeLinejoin="round" />}
    </svg>
  );
}

function ArrangementMiniGlyph({
  arrangement,
  color,
}: {
  arrangement: DockArrangement;
  color: string;
}) {
  const pts =
    arrangement === 'straight'
      ? [12, 12, 12, 12]
      : arrangement === 'smile'
        ? [8, 15, 15, 8]
        : arrangement === 'arch'
          ? [16, 9, 9, 16]
          : [5, 16, 16, 5];
  const xs = [4, 9.3, 14.7, 20];
  return (
    <svg width="20" height="14" viewBox="0 0 24 20" fill="none" aria-hidden="true">
      {xs.map((x, i) => (
        <circle key={i} cx={x} cy={pts[i]} r="1.9" fill={color} />
      ))}
    </svg>
  );
}

function DockPosMiniGlyph({
  pos,
  arrangement,
  color,
}: {
  pos: DockPosition;
  arrangement: DockArrangement;
  color: string;
}) {
  // Miniature screen frame showing exact dock anchor & curve orientation
  const strokePath =
    pos === 'top'
      ? arrangement === 'straight'
        ? 'M 6 6 H 18'
        : 'M 6 5 Q 12 8.5 18 5'
      : pos === 'bottom'
        ? arrangement === 'straight'
          ? 'M 6 14 H 18'
          : 'M 6 15 Q 12 11.5 18 15'
        : pos === 'left'
          ? arrangement === 'straight'
            ? 'M 5 5 V 15'
            : 'M 4.5 5 Q 8 10 4.5 15'
          : pos === 'right'
            ? arrangement === 'straight'
              ? 'M 19 5 V 15'
              : 'M 19.5 5 Q 16 10 19.5 15'
            : pos === 'top-left'
              ? arrangement === 'straight'
                ? 'M 4.5 11.5 L 11.5 4.5'
                : 'M 4.5 12 Q 10.5 10.5 12 4.5'
              : pos === 'top-right'
                ? arrangement === 'straight'
                  ? 'M 12.5 4.5 L 19.5 11.5'
                  : 'M 12 4.5 Q 13.5 10.5 19.5 12'
                : pos === 'bottom-left'
                  ? arrangement === 'straight'
                    ? 'M 4.5 8.5 L 11.5 15.5'
                    : 'M 4.5 8 Q 10.5 9.5 12 15.5'
                  : arrangement === 'straight'
                    ? 'M 12.5 15.5 L 19.5 8.5'
                    : 'M 12 15.5 Q 13.5 9.5 19.5 8';

  return (
    <svg width="24" height="16" viewBox="0 0 24 20" fill="none" aria-hidden="true">
      <rect
        x="2"
        y="2"
        width="20"
        height="16"
        rx="3.2"
        stroke="currentColor"
        strokeOpacity="0.32"
        strokeWidth="1.2"
      />
      <path
        d={strokePath}
        stroke={color}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  );
}
