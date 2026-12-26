import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlarmClock, Flag, Hourglass, Settings2, Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { Column } from './TimeAdjust';
import { DigitalTime } from './DigitalTime';
import { getClockPartsInTimeZone } from '../utils/timezone';
import type { ClockColors } from '../utils/autoColors';
import { playAlarmPhrase } from '../utils/alarmSound';
import type { AlarmToneType } from '../types/vyron';
import { formatRaceMs, parseAlarmTime, toAlarmStorage } from './TimePicker2050';

/** The alarm, timer and stopwatch: each a card of its own, apart from the clock. */
export type WidgetKind = 'alarm' | 'timer' | 'stopwatch';
export type WidgetShape = 'soft' | 'capsule' | 'tile' | 'ring' | 'flip' | 'neon';
export interface WidgetState {
  scale: number;
  shape: WidgetShape;
  /** Take the colours from the desktop. */
  auto: boolean;
  color: string;
  bg: string;
  /** How solid the card is, 30 (see-through) to 100. */
  opacity: number;
}
export type Widgets = Record<WidgetKind, WidgetState>;

const KEY = 'vyron.deskWidgets.v1';
export const WIDGET_KINDS: WidgetKind[] = ['alarm', 'timer', 'stopwatch'];
const SHAPES: { id: WidgetShape; en: string; ar: string; radius: number }[] = [
  { id: 'soft', en: 'Soft', ar: 'ناعم', radius: 22 },
  { id: 'capsule', en: 'Capsule', ar: 'كبسولة', radius: 56 },
  { id: 'tile', en: 'Square', ar: 'مربع', radius: 6 },
  { id: 'ring', en: 'Ring', ar: 'حلقة', radius: 40 },
  { id: 'flip', en: 'Flip', ar: 'بطاقات', radius: 14 },
  { id: 'neon', en: 'Neon', ar: 'نيون', radius: 22 },
];
const TONES: { id: AlarmToneType; en: string; ar: string }[] = [
  { id: 'crystal', en: 'Crystal', ar: 'كريستال' },
  { id: 'horizon', en: 'Horizon', ar: 'الأفق' },
  { id: 'celestial', en: 'Celestial', ar: 'سماوية' },
  { id: 'pulse', en: 'Pulse', ar: 'نبض' },
  { id: 'marimba', en: 'Marimba', ar: 'ماريمبا' },
  { id: 'zen', en: 'Zen', ar: 'هادئة' },
];
const LOOK = {
  alarm: { en: 'Alarm', ar: 'المنبه', Icon: AlarmClock },
  timer: { en: 'Timer', ar: 'المؤقت', Icon: Hourglass },
  stopwatch: { en: 'Stopwatch', ar: 'ساعة الإيقاف', Icon: Timer },
};

export function defaultWidgets(): Widgets {
  const base = { scale: 90, shape: 'soft' as const, auto: true, color: '#fbbf24', bg: '#0c0e14', opacity: 95 };
  return { alarm: { ...base }, timer: { ...base }, stopwatch: { ...base } };
}

/** The one box that holds the clocks: all of them side by side, or one at a time. */
export interface ClockBoxState {
  view: 'all' | 'one';
  current: WidgetKind;
  /** Unset until the user moves it: it then sits under the top bar. */
  pos?: { x: number; y: number };
}

const BOX_KEY = 'vyron.clockBox.v2';

export function loadClockBox(): ClockBoxState {
  try {
    const raw = JSON.parse(localStorage.getItem(BOX_KEY) ?? 'null');
    return {
      view: raw?.view === 'all' ? 'all' : 'one',
      current: WIDGET_KINDS.includes(raw?.current) ? raw.current : 'alarm',
      pos: Number.isFinite(raw?.pos?.x) && Number.isFinite(raw?.pos?.y) ? { x: raw.pos.x, y: raw.pos.y } : undefined,
    };
  } catch {
    return { view: 'one', current: 'alarm' };
  }
}

export function saveClockBox(box: ClockBoxState): void {
  try {
    localStorage.setItem(BOX_KEY, JSON.stringify(box));
  } catch {
    // storage unavailable
  }
}

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const SWATCHES = ['#f8fafc', '#fbbf24', '#2dd4bf', '#38bdf8', '#a78bfa', '#fb7185', '#4ade80'];
const GROUNDS = ['#0c0e14', '#111827', '#1e1b4b', '#052e2b', '#3b0a1e', '#f8fafc', '#fef3c7'];

export function loadWidgets(): Widgets {
  const widgets = defaultWidgets();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    for (const kind of WIDGET_KINDS) {
      const saved = raw?.[kind];
      if (!saved) continue;
      const w = widgets[kind];
      widgets[kind] = {
        scale: Number.isFinite(saved.scale) ? Math.max(70, Math.min(150, saved.scale)) : w.scale,
        shape: SHAPES.some((s) => s.id === saved.shape) ? saved.shape : w.shape,
        auto: saved.auto !== false,
        color: isHex(saved.color) ? saved.color : w.color,
        bg: isHex(saved.bg) ? saved.bg : w.bg,
        opacity: Number.isFinite(saved.opacity) ? Math.max(30, Math.min(100, saved.opacity)) : w.opacity,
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
  box: ClockBoxState;
  onBoxChange: (patch: Partial<ClockBoxState>) => void;
  onClose: () => void;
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
  stopwatchLaps: number[];
  onLap: () => void;
  autoColors: ClockColors;
  alarmTone: AlarmToneType;
  timerTone: AlarmToneType;
  onSetTone: (kind: 'alarm' | 'timer', tone: AlarmToneType) => void;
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

  const [hover, setHover] = useState<({ kind: WidgetKind } & Partial<ClockColors>) | null>(null);
  const colorsOf = (kind: WidgetKind): ClockColors => {
    const w = props.widgets[kind];
    const chosen = w.auto ? props.autoColors : { digits: w.color, bg: w.bg };
    return hover?.kind === kind ? { digits: hover.digits ?? chosen.digits, bg: hover.bg ?? chosen.bg } : chosen;
  };
  const face = (kind: WidgetKind, value: string, progress: number, note?: ReactNode) => (
    <Face shape={props.widgets[kind].shape} colors={colorsOf(kind)} value={value} progress={progress} note={note} />
  );

  const body: Record<WidgetKind, ReactNode> = {
    alarm: props.alarmEnabled ? (
      <>
        {face('alarm', `${two(alarm.hour12)}:${two(alarm.minute)}:${two(alarm.second)}`, 1 - until / 86400, (
          <>
            {period} · {t('rings in', 'يرن بعد')} <span dir="ltr" className="font-mono">{clock(until)}</span>
          </>
        ))}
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
          <WidgetButton filled tint={colorsOf('alarm')} onClick={() => props.onSetAlarm(props.alarmTime, true)}>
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
          face('timer', clock(left), duration > 0 ? left / duration : 0)
        )}
        <div className="flex gap-1.5">
          <WidgetButton filled tint={colorsOf('timer')} onClick={() => duration > 0 && props.onToggleTimer()}>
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
        {face('stopwatch', formatRaceMs(props.stopwatchMs), (props.stopwatchMs % 60000) / 60000)}
        {props.stopwatchLaps.length > 0 && (
          <span dir="ltr" className="font-mono text-[11px] opacity-75">
            {props.stopwatchLaps.slice(0, 3).map((lap) => formatRaceMs(lap)).join('  ·  ')}
          </span>
        )}
        <div className="flex gap-1.5">
          <WidgetButton filled tint={colorsOf('stopwatch')} onClick={props.onToggleStopwatch}>
            {props.stopwatchRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {props.stopwatchRunning ? t('Pause', 'إيقاف مؤقت') : t('Start', 'ابدأ')}
          </WidgetButton>
          <WidgetButton label={t('Lap', 'لفة')} onClick={() => props.stopwatchRunning && props.onLap()}>
            <Flag className="h-3.5 w-3.5" />
          </WidgetButton>
          <WidgetButton label={t('Reset stopwatch', 'إعادة ساعة الإيقاف')} onClick={props.onResetStopwatch}>
            <RotateCcw className="h-3.5 w-3.5" />
          </WidgetButton>
        </div>
      </>
    ),
  };

  const shown = props.box.view === 'all' ? WIDGET_KINDS : [props.box.current];

  return (
    <ClockBox box={props.box} locked={props.locked} lang={lang} onChange={props.onBoxChange} onClose={props.onClose}>
      {shown.map((kind) => (
        <Card
          key={kind}
          kind={kind}
          state={props.widgets[kind]}
          colors={colorsOf(kind)}
          lang={lang}
          onPreview={(colors) => setHover(colors && { kind, ...colors })}
          preview={face(kind, kind === 'stopwatch' ? '00:12.34' : '12:34:56', 0.65)}
          onChange={(patch) => props.onChange(kind, patch)}
          extra={
            kind === 'stopwatch' ? null : (
              <>
                <Row title={t('Ringtone', 'النغمة')}>
                  <select
                    aria-label={t('Ringtone', 'النغمة')}
                    value={kind === 'alarm' ? props.alarmTone : props.timerTone}
                    onChange={(e) => {
                      const tone = e.target.value as AlarmToneType;
                      props.onSetTone(kind, tone);
                      playAlarmPhrase(tone);
                    }}
                    className="h-8 flex-1 cursor-pointer rounded-lg bg-white/10 px-2 text-[11.5px] outline-none"
                  >
                    {TONES.map((tone) => (
                      <option key={tone.id} value={tone.id} className="bg-slate-900 text-white">
                        {tone[lang]}
                      </option>
                    ))}
                  </select>
                  <WidgetButton label={t('Play tone', 'تشغيل النغمة')} onClick={() => playAlarmPhrase(kind === 'alarm' ? props.alarmTone : props.timerTone)}>
                    <Play className="h-3.5 w-3.5" />
                  </WidgetButton>
                </Row>
                {kind === 'timer' && (
                  <div className="grid grid-cols-3 gap-1">
                    {[1, 5, 10, 15, 25, 60].map((min) => (
                      <WidgetButton key={min} onClick={() => props.onSetTimer(min * 60)}>
                        {min}m
                      </WidgetButton>
                    ))}
                  </div>
                )}
              </>
            )
          }
        >
          {body[kind]}
        </Card>
      ))}
    </ClockBox>
  );
}

/** The face of a running card, in the shape the user picked. */
function Face({ shape, colors, value, progress, note }: {
  shape: WidgetShape;
  colors: ClockColors;
  value: string;
  progress: number;
  note?: ReactNode;
}) {
  const { digits } = colors;
  const caption = note && <span className="text-[11px] opacity-80">{note}</span>;
  if (shape === 'ring') {
    const length = 2 * Math.PI * 82;
    return (
      <div className="flex flex-col items-center gap-1.5">
        <div dir="ltr" className="relative grid h-[184px] w-[184px] place-items-center">
          <svg viewBox="0 0 184 184" className="absolute inset-0" aria-hidden="true">
            <circle cx="92" cy="92" r="82" fill="none" stroke={digits} strokeOpacity="0.16" strokeWidth="9" />
            <circle cx="92" cy="92" r="82" fill="none" stroke={digits} strokeWidth="9" strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - Math.max(0, Math.min(1, progress)))} transform="rotate(-90 92 92)" />
          </svg>
          <div className="w-[132px] text-center"><DigitalTime value={value} color={digits} height={24} /></div>
        </div>
        {caption}
      </div>
    );
  }
  if (shape === 'flip') {
    return (
      <div className="flex w-full flex-col items-center gap-2 py-2">
        <div dir="ltr" role="img" aria-label={value} className="flex items-center gap-[2px] font-mono text-[27px] font-semibold" style={{ color: digits }}>
          {[...value].map((char, i) =>
            char === ':' || char === '.' ? (
              <span key={i} className="px-px">{char}</span>
            ) : (
              <span key={i} className="relative grid h-11 w-[21px] place-items-center rounded-md" style={{ background: `linear-gradient(${digits}2e 50%, ${digits}17 50%)` }}>
                {char}
                <span className="absolute inset-x-0 top-1/2 h-px bg-black/60" />
              </span>
            ),
          )}
        </div>
        {caption}
      </div>
    );
  }
  const neon = shape === 'neon';
  return (
    <div
      dir="ltr"
      className="flex w-full flex-col items-center gap-2 px-3 py-4"
      style={{
        borderRadius: shape === 'capsule' ? 999 : shape === 'tile' ? 4 : 16,
        boxShadow: neon ? undefined : `inset 0 0 0 1px ${digits}40, inset 0 0 22px ${digits}22`,
      }}
    >
      <span className="w-full text-center" style={{ filter: neon ? `drop-shadow(0 0 6px ${digits}) drop-shadow(0 0 14px ${digits}88)` : undefined }}>
        <DigitalTime value={value} color={digits} />
      </span>
      {caption}
    </div>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <span className="mt-1 flex items-center gap-2 text-[10px] font-bold tracking-[0.14em] uppercase opacity-60">
      {children}
      <span className="h-px flex-1 bg-current opacity-30" />
    </span>
  );
}

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="w-12 shrink-0 text-[11px] opacity-75">{title}</span>
      {children}
    </div>
  );
}

function WidgetButton({ children, onClick, label, filled, pressed, tint }: {
  children: ReactNode;
  onClick: () => void;
  label?: string;
  filled?: boolean;
  pressed?: boolean;
  tint?: ClockColors;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="flex h-8 min-w-8 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold"
      style={filled && tint ? { background: tint.digits, color: tint.bg } : { background: 'rgba(127,127,127,0.24)' }}
    >
      {children}
    </button>
  );
}

/** The movable box around the clocks. */
function ClockBox({ box, locked, lang, onChange, onClose, children }: {
  box: ClockBoxState;
  locked: boolean;
  lang: 'en' | 'ar';
  onChange: (patch: Partial<ClockBoxState>) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const tr = (en: string, ar: string) => (lang === 'ar' ? ar : en);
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
    x: Math.max(0, Math.min(view.w - 160, x)),
    y: Math.max(0, Math.min(view.h - 120, y)),
  });
  const at = dragging ?? (box.pos && inside(box.pos.x, box.pos.y));
  const tab = 'flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11.5px]';
  const chosen = 'vyron-accent-ring vyron-accent-soft';

  const one = box.view === 'one';
  return (
    <div
      role="dialog"
      aria-label={tr('Clocks', 'الساعات')}
      className={`fixed z-45 flex w-max max-w-[94vw] flex-col items-center gap-2 ${one ? '' : 'vyron-glass rounded-3xl p-3'}`}
      style={{ ...(at ? { left: at.x, top: at.y } : { right: 16, top: 64 }), maxHeight: view.h - (at?.y ?? 64) - 8 }}
    >
      <header
        className={`vyron-text-primary flex items-center justify-between gap-2 ${one ? 'vyron-glass relative rounded-full px-2 py-1.5' : 'w-full'} ${locked ? '' : 'cursor-grab active:cursor-grabbing'}`}
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          if (locked || e.button !== 0 || (e.target as Element).closest('button')) return;
          const rect = e.currentTarget.parentElement!.getBoundingClientRect();
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = { px: e.clientX, py: e.clientY, x: rect.left, y: rect.top };
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (s) setDragging(inside(s.x + e.clientX - s.px, s.y + e.clientY - s.py));
        }}
        onPointerUp={() => {
          start.current = null;
          if (dragging) onChange({ pos: dragging });
          setDragging(null);
        }}
      >
        {one ? (
          <span className="flex items-center gap-1">
            {WIDGET_KINDS.map((kind) => {
              const { Icon } = LOOK[kind];
              return (
                <button key={kind} type="button" aria-label={LOOK[kind][lang]} title={LOOK[kind][lang]} aria-pressed={box.current === kind} onClick={() => onChange({ current: kind })} className={`${tab} ${box.current === kind ? chosen : ''}`}>
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
          </span>
        ) : (
          <span className="px-1 text-[12.5px] font-semibold">{tr('Clocks', 'الساعات')}</span>
        )}
        <span className="flex items-center gap-1">
          <button type="button" onClick={() => onChange({ view: one ? 'all' : 'one' })} className={`${tab} hover:bg-white/15`}>
            {one ? tr('All', 'الكل') : tr('One', 'واحدة')}
          </button>
          <button type="button" aria-label={tr('Close clocks', 'إغلاق الساعات')} onClick={onClose} className={`${tab} hover:bg-white/15`}>
            <X className="h-3.5 w-3.5" />
          </button>
        </span>
      </header>
      <div className="flex min-h-0 flex-wrap items-start justify-center gap-3 overflow-auto p-1">{children}</div>
    </div>
  );
}

function Card({ kind, state, colors, lang, onPreview, preview, onChange, extra, children }: {
  kind: WidgetKind;
  state: WidgetState;
  colors: ClockColors;
  extra: ReactNode;
  onPreview: (colors: Partial<ClockColors> | null) => void;
  preview: ReactNode;
  lang: 'en' | 'ar';
  onChange: (patch: Partial<WidgetState>) => void;
  children: ReactNode;
}) {
  const { Icon } = LOOK[kind];
  const { digits, bg } = colors;
  const tr = (en: string, ar: string) => (lang === 'ar' ? ar : en);
  const name = LOOK[kind][lang];
  const [styling, setStyling] = useState(false);
  const alpha = Math.round((state.opacity / 100) * 255).toString(16).padStart(2, '0');
  const tool = 'grid h-6 w-6 cursor-pointer place-items-center rounded-full opacity-70 hover:opacity-100 hover:bg-white/15';

  return (
    <section
      aria-label={name}
      className="flex w-[248px] shrink-0 flex-col items-center gap-2 px-4 pb-4"
      style={{
        zoom: state.scale / 100,
        borderRadius: SHAPES.find((s) => s.id === state.shape)!.radius,
        color: digits,
        background: `linear-gradient(165deg, ${digits}30, transparent 55%), ${bg}${alpha}`,
        backdropFilter: 'blur(18px) saturate(1.15)',
        border: `1.5px solid ${digits}a6`,
        boxShadow: state.shape === 'neon' ? `0 0 22px ${digits}66` : '0 14px 34px -14px rgba(0,0,0,0.7)',
      }}
    >
      <header className="flex w-full items-center justify-between pt-3" style={{ paddingInline: state.shape === 'capsule' ? 14 : 0 }}>
        <span className="flex items-center gap-1.5 text-[12px] font-semibold">
          <Icon className="h-4 w-4" />
          {name}
        </span>
        <span className="flex gap-0.5">
          <button type="button" className={tool} aria-expanded={styling} aria-label={`${name}: ${tr('settings', 'الإعدادات')}`} onClick={() => setStyling(!styling)}>
            <Settings2 className="h-3.5 w-3.5" />
          </button>
        </span>
      </header>

      {!styling && children}
      {styling && (
        <div className="flex w-full flex-col gap-2">
          {preview}
          <Heading>{tr('Shape', 'الشكل')}</Heading>
          <div className="grid grid-cols-3 gap-1">
            {SHAPES.map((s) => (
              <WidgetButton key={s.id} filled={state.shape === s.id} tint={colors} pressed={state.shape === s.id} onClick={() => onChange({ shape: s.id })}>
                {s[lang]}
              </WidgetButton>
            ))}
          </div>
          <Heading>{tr('Colours', 'الألوان')}</Heading>
          <label className="flex cursor-pointer items-center justify-between text-[11.5px] font-semibold">
            {tr('Automatic colours', 'ألوان تلقائية')}
            <input type="checkbox" checked={state.auto} onChange={() => onChange(state.auto ? { auto: false, color: digits, bg } : { auto: true })} className="h-4 w-4 cursor-pointer" />
          </label>
          {([['color', tr('Digits', 'الأرقام'), SWATCHES, digits], ['bg', tr('Ground', 'الخلفية'), GROUNDS, bg]] as const).map(([key, title, list, current]) => (
            <Row key={key} title={title}>
              {list.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`${title} ${hex}`}
                  onMouseEnter={() => onPreview(key === 'color' ? { digits: hex } : { bg: hex })}
                  onMouseLeave={() => onPreview(null)}
                  onClick={() => {
                    onPreview(null);
                    onChange({ auto: false, color: state.auto ? digits : state.color, bg: state.auto ? bg : state.bg, [key]: hex });
                  }}
                  className="h-4 w-4 shrink-0 cursor-pointer rounded-full"
                  style={{ background: hex, boxShadow: current === hex ? `0 0 0 2px ${digits}` : '0 0 0 1px rgba(127,127,127,0.6)' }}
                />
              ))}
              <input type="color" aria-label={`${title} ${tr('any colour', 'أي لون')}`} value={current} onChange={(e) => onChange({ auto: false, color: digits, bg, [key]: e.target.value })} className="h-5 w-5 shrink-0 cursor-pointer border-0 bg-transparent p-0" />
            </Row>
          ))}
          <Heading>{tr('Look', 'المظهر')}</Heading>
          <Row title={tr('Clear', 'الشفافية')}>
            <input type="range" aria-label={tr('Transparency', 'الشفافية')} min={0} max={70} value={100 - state.opacity} onChange={(e) => onChange({ opacity: 100 - Number(e.target.value) })} className="w-full cursor-pointer" style={{ accentColor: digits }} />
          </Row>
          <Row title={tr('Size', 'الحجم')}>
            <input type="range" aria-label={tr('Size', 'الحجم')} min={70} max={150} value={state.scale} onChange={(e) => onChange({ scale: Number(e.target.value) })} className="w-full cursor-pointer" style={{ accentColor: digits }} />
          </Row>
          {extra && <Heading>{tr('Sound', 'الصوت')}</Heading>}
          {extra}
          <WidgetButton filled tint={colors} onClick={() => setStyling(false)}>
            {tr('Done', 'تم')}
          </WidgetButton>
        </div>
      )}
    </section>
  );
}
