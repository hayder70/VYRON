import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlarmClock, Hourglass, Palette, Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { Column } from './TimeAdjust';
import { DigitalTime } from './DigitalTime';
import { getClockPartsInTimeZone } from '../utils/timezone';
import { formatRaceMs, parseAlarmTime, toAlarmStorage } from './TimePicker2050';

/** The alarm, timer and stopwatch: each a card of its own, apart from the clock. */
export type WidgetKind = 'alarm' | 'timer' | 'stopwatch';
export type WidgetShape = 'soft' | 'capsule' | 'tile';
export interface WidgetState {
  visible: boolean;
  x: number;
  y: number;
  scale: number;
  shape: WidgetShape;
}
export type Widgets = Record<WidgetKind, WidgetState>;

const KEY = 'vyron.deskWidgets.v1';
export const WIDGET_KINDS: WidgetKind[] = ['alarm', 'timer', 'stopwatch'];
const SHAPES: { id: WidgetShape; en: string; ar: string; radius: number }[] = [
  { id: 'soft', en: 'Soft', ar: 'ناعم', radius: 22 },
  { id: 'capsule', en: 'Capsule', ar: 'كبسولة', radius: 56 },
  { id: 'tile', en: 'Square', ar: 'مربع', radius: 6 },
];
const LOOK = {
  alarm: { en: 'Alarm', ar: 'المنبه', Icon: AlarmClock, rgb: '251, 191, 36' },
  timer: { en: 'Timer', ar: 'المؤقت', Icon: Hourglass, rgb: '45, 212, 191' },
  stopwatch: { en: 'Stopwatch', ar: 'ساعة الإيقاف', Icon: Timer, rgb: '167, 139, 250' },
};

export function defaultWidgets(): Widgets {
  const right = Math.max(16, window.innerWidth - 256);
  const base = { visible: true, scale: 90, shape: 'soft' as const };
  return {
    alarm: { ...base, x: 16, y: 92 },
    timer: { ...base, x: right, y: 92 },
    stopwatch: { ...base, x: 16, y: 400 },
  };
}

export function loadWidgets(): Widgets {
  const widgets = defaultWidgets();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    for (const kind of WIDGET_KINDS) {
      const saved = raw?.[kind];
      if (!saved) continue;
      const w = widgets[kind];
      widgets[kind] = {
        visible: saved.visible !== false,
        x: Number.isFinite(saved.x) ? saved.x : w.x,
        y: Number.isFinite(saved.y) ? saved.y : w.y,
        scale: Number.isFinite(saved.scale) ? Math.max(70, Math.min(150, saved.scale)) : w.scale,
        shape: SHAPES.some((s) => s.id === saved.shape) ? saved.shape : w.shape,
      };
    }
  } catch {
    // ignore unreadable storage
  }
  return widgets;
}

export function saveWidgets(widgets: Widgets): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(widgets));
  } catch {
    // storage unavailable
  }
}

interface Props {
  widgets: Widgets;
  onChange: (kind: WidgetKind, patch: Partial<WidgetState>) => void;
  locked: boolean;
  lang: 'en' | 'ar';
  alarmTime: string;
  alarmEnabled: boolean;
  timeZone: string;
  onSetAlarm: (time: string, enabled: boolean) => void;
  timerDurationSec: number;
  timerSecondsLeft: number;
  timerRunning: boolean;
  onSetTimer: (sec: number) => void;
  onToggleTimer: () => void;
  stopwatchMs: number;
  stopwatchRunning: boolean;
  onToggleStopwatch: () => void;
  onResetStopwatch: () => void;
}

export function DeskWidgets(props: Props) {
  const { lang, timerDurationSec: duration, timerSecondsLeft: left, timerRunning } = props;
  const ar = lang === 'ar';
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const alarm = parseAlarmTime(props.alarmTime);
  const saveAlarm = (h: number, m: number, s: number, period: 'AM' | 'PM') =>
    props.onSetAlarm(toAlarmStorage(h, m, s, period), props.alarmEnabled);

  // An armed alarm says how long is left until it rings.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!props.alarmEnabled) return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [props.alarmEnabled]);
  const tz = getClockPartsInTimeZone(now, props.timeZone);
  const until =
    (alarm.hour24 * 3600 + alarm.minute * 60 + alarm.second - (tz.hour24 * 3600 + tz.minute * 60 + tz.second) + 86400) %
    86400;
  const two = (n: number) => String(n).padStart(2, '0');
  const period = ar ? (alarm.period === 'AM' ? 'ص' : 'م') : alarm.period;

  // Editable while the timer is at rest; a counting timer shows only what is left.
  const resting = !timerRunning && left === duration;
  const parts = [Math.floor(duration / 3600), Math.floor((duration % 3600) / 60), duration % 60];
  const labels = ['H', 'M', 'S'];
  const clock = (sec: number) =>
    [Math.floor(sec / 3600), Math.floor((sec % 3600) / 60), sec % 60].map((n) => String(n).padStart(2, '0')).join(':');

  const body: Record<WidgetKind, ReactNode> = {
    alarm: props.alarmEnabled ? (
      <>
        <Screen rgb={LOOK.alarm.rgb}>
          <DigitalTime value={`${two(alarm.hour12)}:${two(alarm.minute)}:${two(alarm.second)}`} rgb={LOOK.alarm.rgb} />
          <span className="text-[11px] opacity-80">
            {period} · {t('rings in', 'يرن بعد')} <span dir="ltr" className="font-mono">{clock(until)}</span>
          </span>
        </Screen>
        <div className="flex gap-1.5">
          <WidgetButton onClick={() => props.onSetAlarm(props.alarmTime, false)}>
            <Pause className="h-3.5 w-3.5" />
            {t('Stop', 'إيقاف')}
          </WidgetButton>
          <WidgetButton label={t('Reset alarm', 'إعادة المنبه')} onClick={() => props.onSetAlarm('00:00:00', false)}>
            <RotateCcw className="h-3.5 w-3.5" />
          </WidgetButton>
        </div>
      </>
    ) : (
      <>
        <div dir="ltr" className="flex items-center gap-1.5">
          <Column label="H" value={alarm.hour12} min={1} max={12} onChange={(v) => saveAlarm(v, alarm.minute, alarm.second, alarm.period)} />
          <Column label="M" value={alarm.minute} min={0} max={59} onChange={(v) => saveAlarm(alarm.hour12, v, alarm.second, alarm.period)} />
          <Column label="S" value={alarm.second} min={0} max={59} onChange={(v) => saveAlarm(alarm.hour12, alarm.minute, v, alarm.period)} />
        </div>
        <div className="flex gap-1.5">
          <WidgetButton onClick={() => saveAlarm(alarm.hour12, alarm.minute, alarm.second, alarm.period === 'AM' ? 'PM' : 'AM')}>
            {period}
          </WidgetButton>
          <WidgetButton filled rgb={LOOK.alarm.rgb} onClick={() => props.onSetAlarm(props.alarmTime, true)}>
            <Play className="h-3.5 w-3.5" />
            {t('Start', 'ابدأ')}
          </WidgetButton>
          <WidgetButton label={t('Reset alarm', 'إعادة المنبه')} onClick={() => props.onSetAlarm('00:00:00', false)}>
            <RotateCcw className="h-3.5 w-3.5" />
          </WidgetButton>
        </div>
      </>
    ),
    timer: (
      <>
        {resting ? (
          <div dir="ltr" className="flex items-center gap-1.5">
            {parts.map((value, at) => (
              <Column
                key={labels[at]}
                label={labels[at]}
                value={value}
                min={0}
                max={at === 0 ? 23 : 59}
                onChange={(next) => {
                  const [h, m, s] = parts.map((v, i) => (i === at ? next : v));
                  props.onSetTimer(h * 3600 + m * 60 + s);
                }}
              />
            ))}
          </div>
        ) : (
          <Screen rgb={LOOK.timer.rgb}>
            <DigitalTime value={clock(left)} rgb={LOOK.timer.rgb} />
          </Screen>
        )}
        <div className="flex gap-1.5">
          <WidgetButton filled rgb={LOOK.timer.rgb} onClick={() => duration > 0 && props.onToggleTimer()}>
            {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {timerRunning ? t('Pause', 'إيقاف مؤقت') : t('Start', 'ابدأ')}
          </WidgetButton>
          <WidgetButton label={t('Reset timer', 'إعادة المؤقت')} onClick={() => props.onSetTimer(0)}>
            <RotateCcw className="h-3.5 w-3.5" />
          </WidgetButton>
        </div>
      </>
    ),
    stopwatch: (
      <>
        <Screen rgb={LOOK.stopwatch.rgb}>
          <DigitalTime value={formatRaceMs(props.stopwatchMs)} rgb={LOOK.stopwatch.rgb} />
        </Screen>
        <div className="flex gap-1.5">
          <WidgetButton filled rgb={LOOK.stopwatch.rgb} onClick={props.onToggleStopwatch}>
            {props.stopwatchRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {props.stopwatchRunning ? t('Pause', 'إيقاف مؤقت') : t('Start', 'ابدأ')}
          </WidgetButton>
          <WidgetButton label={t('Reset stopwatch', 'إعادة ساعة الإيقاف')} onClick={props.onResetStopwatch}>
            <RotateCcw className="h-3.5 w-3.5" />
          </WidgetButton>
        </div>
      </>
    ),
  };

  return (
    <>
      {WIDGET_KINDS.filter((kind) => props.widgets[kind].visible).map((kind) => (
        <Card key={kind} kind={kind} state={props.widgets[kind]} locked={props.locked} lang={lang} onChange={(patch) => props.onChange(kind, patch)}>
          {body[kind]}
        </Card>
      ))}
    </>
  );
}

/** The face of a running card. */
function Screen({ rgb, children }: { rgb: string; children: ReactNode }) {
  return (
    <div
      dir="ltr"
      className="flex w-full flex-col items-center gap-2 rounded-2xl px-3 py-4"
      style={{ background: 'rgba(2, 4, 8, 0.7)', boxShadow: `inset 0 0 0 1px rgba(${rgb}, 0.25), inset 0 0 22px rgba(${rgb}, 0.12)` }}
    >
      {children}
    </div>
  );
}

function WidgetButton({ children, onClick, label, filled, pressed, rgb }: {
  children: ReactNode;
  onClick: () => void;
  label?: string;
  filled?: boolean;
  pressed?: boolean;
  rgb?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="flex h-8 min-w-8 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold"
      style={filled ? { background: `rgb(${rgb})`, color: '#0b0f19' } : { background: 'rgba(255,255,255,0.12)' }}
    >
      {children}
    </button>
  );
}

function Card({ kind, state, locked, lang, onChange, children }: {
  kind: WidgetKind;
  state: WidgetState;
  locked: boolean;
  lang: 'en' | 'ar';
  onChange: (patch: Partial<WidgetState>) => void;
  children: ReactNode;
}) {
  const { Icon, rgb } = LOOK[kind];
  const name = LOOK[kind][lang];
  const [styling, setStyling] = useState(false);
  const [dragging, setDragging] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const [view, setView] = useState({ w: window.innerWidth, h: window.innerHeight });

  useEffect(() => {
    const resize = () => setView({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  // Always leave the header reachable, whatever the window size.
  const inside = (x: number, y: number) => ({
    x: Math.max(0, Math.min(view.w - 120, x)),
    y: Math.max(0, Math.min(view.h - 60, y)),
  });
  const at = dragging ?? inside(state.x, state.y);
  const tool = 'grid h-6 w-6 cursor-pointer place-items-center rounded-full opacity-70 hover:opacity-100 hover:bg-white/15';

  return (
    <section
      aria-label={name}
      className="fixed z-33 flex w-[232px] flex-col items-center gap-2 px-4 pb-4 text-slate-50"
      style={{
        left: at.x,
        top: at.y,
        transform: `scale(${state.scale / 100})`,
        transformOrigin: 'top left',
        borderRadius: SHAPES.find((s) => s.id === state.shape)!.radius,
        background: `linear-gradient(165deg, rgba(${rgb}, 0.30), rgba(12, 14, 20, 0.94) 55%)`,
        border: `1.5px solid rgba(${rgb}, 0.65)`,
        boxShadow: '0 14px 34px -14px rgba(0,0,0,0.7)',
      }}
    >
      <header
        className={`flex w-full items-center justify-between pt-3 ${locked ? '' : 'cursor-grab active:cursor-grabbing'}`}
        style={{ touchAction: 'none', paddingInline: state.shape === 'capsule' ? 14 : 0 }}
        onPointerDown={(e) => {
          if (locked || e.button !== 0 || (e.target as Element).closest('button')) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = { px: e.clientX, py: e.clientY, x: at.x, y: at.y };
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (s) setDragging(inside(s.x + e.clientX - s.px, s.y + e.clientY - s.py));
        }}
        onPointerUp={() => {
          start.current = null;
          if (dragging) onChange(dragging);
          setDragging(null);
        }}
      >
        <span className="flex items-center gap-1.5 text-[12px] font-semibold">
          <Icon className="h-4 w-4" style={{ color: `rgb(${rgb})` }} />
          {name}
        </span>
        <span className="flex gap-0.5">
          <button type="button" className={tool} aria-expanded={styling} aria-label={`${name}: ${lang === 'ar' ? 'الشكل والحجم' : 'shape and size'}`} onClick={() => setStyling(!styling)}>
            <Palette className="h-3.5 w-3.5" />
          </button>
          <button type="button" className={tool} aria-label={`${name}: ${lang === 'ar' ? 'إخفاء' : 'hide'}`} onClick={() => onChange({ visible: false })}>
            <X className="h-3.5 w-3.5" />
          </button>
        </span>
      </header>

      {styling && (
        <div className="flex w-full flex-col gap-2 rounded-xl bg-white/8 p-2">
          <div className="flex justify-center gap-1">
            {SHAPES.map((s) => (
              <WidgetButton key={s.id} filled={state.shape === s.id} rgb={rgb} pressed={state.shape === s.id} onClick={() => onChange({ shape: s.id })}>
                {s[lang]}
              </WidgetButton>
            ))}
          </div>
          <label className="flex items-center gap-2 text-[11px]">
            {lang === 'ar' ? 'الحجم' : 'Size'}
            <input type="range" min={70} max={150} value={state.scale} onChange={(e) => onChange({ scale: Number(e.target.value) })} className="w-full cursor-pointer" style={{ accentColor: `rgb(${rgb})` }} />
          </label>
        </div>
      )}
      {children}
    </section>
  );
}
