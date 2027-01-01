import { uiLocale } from '../i18n/runtime';
import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Pause, SkipBack, SkipForward, Trash2 } from 'lucide-react';
import { desktop } from '../utils/desktop';
import { DefView } from '../studio/DefView';
import { useComponents } from '../studio/library';
import { useWeather } from '../utils/weather';
import { useBattery, useFigures, useNow, type Figures, type Metric } from './system';
import type { Widget, WidgetData, WidgetType } from './store';

export interface ViewProps {
  widget: Widget;
  /** False while paused or out of sight: nothing updates. */
  active: boolean;
  t: (en: string, ar: string) => string;
  locale: string;
  accent: string;
  set: (data: WidgetData, step?: string) => void;
  apps: { id: string; name: string; thumb?: string }[];
  onOpenApp: (id: string) => void;
  onWeather: () => void;
  onDetails: () => void;
  onNotify: (message: string) => void;
}

const size = (bytes: number) => (bytes >= 1e12 ? `${(bytes / 2 ** 40).toFixed(1)} TB` : bytes >= 2 ** 30 ? `${(bytes / 2 ** 30).toFixed(1)} GB` : bytes >= 2 ** 20 ? `${(bytes / 2 ** 20).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`);
const unit = (cq: number, min = 11, max = 96) => ({ fontSize: `clamp(${min}px, ${cq}cqmin, ${max}px)` });
const soft = 'opacity-70 text-[11px]';
const small = 'cursor-pointer rounded-full bg-white/10 px-2.5 py-1 text-[11px] hover:bg-white/20';
const field = 'w-full rounded-lg bg-white/10 px-2 py-1.5 text-[12px] outline-none placeholder:opacity-50';

const Center = ({ children }: { children: ReactNode }) => <div className="flex h-full flex-col items-center justify-center gap-1 text-center leading-tight">{children}</div>;
const Missing = ({ t }: { t: ViewProps['t'] }) => (
  <Center><span className={soft}>{desktop ? t('This computer does not report it.', 'هذا الحاسوب لا يوفّر هذه المعلومة.') : t('Works in the installed program.', 'تعمل في البرنامج المثبّت.')}</span></Center>
);

function Meter({ label, percent, note, accent, onClick }: { label: string; percent: number; note?: string; accent: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex h-full w-full cursor-pointer flex-col justify-center gap-1.5 text-start">
      <span className={soft}>{label}</span>
      <span className="font-light tabular-nums" style={unit(30, 18, 72)}>{percent}%</span>
      <span className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
        <span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${percent}%`, background: accent }} />
      </span>
      {note && <span className={soft}>{note}</span>}
    </button>
  );
}

/** A monitoring widget: waits for its first reading, and says so plainly when there is none. */
function Monitor<M extends Metric>({ metric, props, children }: { metric: M; props: ViewProps; children: (value: NonNullable<Figures[M]>) => ReactNode }) {
  const value = useFigures([metric], props.active)[metric];
  if (!desktop || value === null) return <Missing t={props.t} />;
  if (value === undefined) return <Center><span className={soft}>…</span></Center>;
  return <>{children(value as NonNullable<Figures[M]>)}</>;
}

function Clock({ widget, active, locale }: ViewProps) {
  const seconds = widget.data.seconds === true;
  const now = useNow(seconds ? 'second' : 'minute', active);
  if (widget.data.face === 'analog') {
    const hand = (turn: number, length: number, width: number, colour: string) => (
      <line x1="50" y1="50" x2={50 + length * Math.sin(turn * 2 * Math.PI)} y2={50 - length * Math.cos(turn * 2 * Math.PI)} stroke={colour} strokeWidth={width} strokeLinecap="round" />
    );
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full" role="timer" aria-label={now.toLocaleTimeString(locale)}>
        <circle cx="50" cy="50" r="47" fill="none" stroke="currentColor" strokeOpacity="0.25" />
        {Array.from({ length: 12 }, (_, i) => <line key={i} x1="50" y1="6" x2="50" y2={i % 3 ? 9 : 12} stroke="currentColor" strokeOpacity="0.6" transform={`rotate(${i * 30} 50 50)`} />)}
        {hand(((now.getHours() % 12) + now.getMinutes() / 60) / 12, 24, 3.5, 'currentColor')}
        {hand((now.getMinutes() + now.getSeconds() / 60) / 60, 36, 2.2, 'var(--w-accent)')}
        {seconds && hand(now.getSeconds() / 60, 40, 0.8, 'currentColor')}
        <circle cx="50" cy="50" r="2.4" fill="var(--w-accent)" />
      </svg>
    );
  }
  return (
    <Center>
      <span dir="ltr" role="timer" className="font-light tabular-nums whitespace-nowrap" style={unit(seconds ? 22 : 30, 18)}>
        {now.toLocaleTimeString(uiLocale(), { hour: '2-digit', minute: '2-digit', ...(seconds && { second: '2-digit' }), hour12: !widget.data.hour24 })}
      </span>
      <span className={soft}>{now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
    </Center>
  );
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function Calendar({ widget, active, t, locale, set }: ViewProps) {
  const now = useNow('minute', active);
  const [shift, setShift] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const days = widget.data.days ?? {};
  if (open) {
    const date = new Date(`${open}T12:00:00`);
    return (
      <div className="flex h-full flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold">{date.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <button type="button" className={small} onClick={() => setOpen(null)}>{t('Back', 'رجوع')}</button>
        </div>
        <textarea
          autoFocus
          value={days[open] ?? ''}
          maxLength={500}
          placeholder={t('Write something for this day', 'اكتب شيئاً لهذا اليوم')}
          onChange={(e) => {
            const next = { ...days, [open]: e.target.value };
            if (!e.target.value) delete next[open];
            set({ days: next }, `day-${widget.id}-${open}`);
          }}
          className={`${field} min-h-0 flex-1 resize-none`}
        />
      </div>
    );
  }
  const month = new Date(now.getFullYear(), now.getMonth() + shift, 1);
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const arrow = 'grid h-5 w-5 cursor-pointer place-items-center rounded-full hover:bg-white/15';
  return (
    <div className="flex h-full flex-col gap-1">
      <div className="flex items-center justify-between text-[12px] font-semibold">
        <button type="button" className={arrow} aria-label={t('Previous month', 'الشهر السابق')} onClick={() => setShift(shift - 1)}><ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" /></button>
        <button type="button" className="cursor-pointer" onClick={() => setShift(0)}>{month.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</button>
        <button type="button" className={arrow} aria-label={t('Next month', 'الشهر التالي')} onClick={() => setShift(shift + 1)}><ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" /></button>
      </div>
      <div className="grid flex-1 grid-cols-7 place-items-center text-[11px] tabular-nums">
        {Array.from({ length: 7 }, (_, i) => <span key={`h${i}`} className="opacity-50">{new Date(2026, 1, 1 + i).toLocaleDateString(locale, { weekday: 'narrow' })}</span>)}
        {Array.from({ length: month.getDay() }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length }, (_, i) => {
          const day = iso(new Date(month.getFullYear(), month.getMonth(), i + 1));
          const today = day === iso(now);
          return (
            <button key={day} type="button" onClick={() => setOpen(day)} aria-label={day} className="relative grid aspect-square h-full max-h-7 cursor-pointer place-items-center rounded-full hover:bg-white/15" style={today ? { background: 'var(--w-accent)', color: '#10121c', fontWeight: 700 } : undefined}>
              {i + 1}
              {days[day] && <span className="absolute bottom-0 h-1 w-1 rounded-full" style={{ background: today ? '#10121c' : 'var(--w-accent)' }} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Weather({ t, onWeather }: ViewProps) {
  const weather = useWeather();
  const live = weather.mode === 'live' && weather.city && weather.reading;
  return (
    <button type="button" onClick={onWeather} className="h-full w-full cursor-pointer">
      <Center>
        {live ? (
          <>
            <span className="font-light tabular-nums" style={unit(34, 20)}>{Math.round(weather.reading!.temp)}°</span>
            <span className="text-[12px]">{weather.city!.name}</span>
            <span className={soft}>{t('Wind', 'الرياح')} {Math.round(weather.reading!.wind)} km/h · Open-Meteo</span>
          </>
        ) : (
          <>
            <span className="text-[12px] font-semibold">{t('Weather is not connected', 'الطقس غير متصل')}</span>
            <span className={soft}>{t('Nothing is sent until you choose a city and turn on live weather.', 'لا يُرسل شيء حتى تختار مدينة وتشغّل الطقس المباشر.')}</span>
          </>
        )}
      </Center>
    </button>
  );
}

function Notes({ widget, t, set }: ViewProps) {
  return (
    <textarea
      value={widget.data.text ?? ''}
      maxLength={4000}
      placeholder={t('Click and write…', 'انقر واكتب…')}
      aria-label={t('Note', 'ملاحظة')}
      onChange={(e) => set({ text: e.target.value }, `note-${widget.id}`)}
      className="h-full w-full resize-none bg-transparent text-[13px] leading-relaxed outline-none placeholder:opacity-50"
      dir="auto"
    />
  );
}

function TodoList({ widget, t, set }: ViewProps) {
  const [text, setText] = useState('');
  const todos = widget.data.todos ?? [];
  return (
    <div className="flex h-full flex-col gap-1.5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim() || todos.length >= 100) return;
          set({ todos: [...todos, { id: Date.now().toString(36), text: text.trim(), done: false }] });
          setText('');
        }}
      >
        <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder={t('New task, then Enter', 'مهمة جديدة ثم Enter')} aria-label={t('New task', 'مهمة جديدة')} className={field} dir="auto" />
      </form>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {todos.map((todo) => (
          <li key={todo.id} className="group/todo flex items-center gap-2 py-0.5 text-[12.5px]">
            <input type="checkbox" checked={todo.done} aria-label={todo.text} onChange={() => set({ todos: todos.map((x) => (x.id === todo.id ? { ...x, done: !x.done } : x)) })} className="cursor-pointer" style={{ accentColor: 'var(--w-accent)' }} />
            <bdi className={`min-w-0 flex-1 truncate ${todo.done ? 'line-through opacity-50' : ''}`} data-no-translate>{todo.text}</bdi>
            <button type="button" aria-label={t('Remove', 'إزالة')} onClick={() => set({ todos: todos.filter((x) => x.id !== todo.id) })} className="cursor-pointer opacity-0 group-hover/todo:opacity-70 focus:opacity-100"><Trash2 className="h-3 w-3" /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Battery({ active, t }: ViewProps) {
  const power = useBattery(active);
  if (power === null) return <Missing t={t} />;
  if (!power) return <Center><span className={soft}>…</span></Center>;
  return (
    <Center>
      <span className="font-light tabular-nums" style={unit(32, 20)}>{Math.round(power.level * 100)}%</span>
      <span className="h-2 w-3/4 overflow-hidden rounded-full bg-white/15"><span className="block h-full" style={{ width: `${power.level * 100}%`, background: 'var(--w-accent)' }} /></span>
      <span className={soft}>{power.charging ? t('Plugged in', 'موصول بالكهرباء') : t('On battery', 'على البطارية')}</span>
    </Center>
  );
}

function Music({ t, onNotify }: ViewProps) {
  const press = async (action: 'prev' | 'play' | 'next') => {
    if (!desktop?.media || !(await desktop.media(action))) onNotify(t('Media keys are not available here.', 'أزرار الوسائط غير متاحة هنا.'));
  };
  const button = 'grid cursor-pointer place-items-center rounded-full bg-white/10 p-[9cqmin] hover:bg-white/20';
  const icon = { width: '14cqmin', height: '14cqmin', minWidth: 14, minHeight: 14 };
  return (
    <Center>
      <div dir="ltr" className="flex items-center gap-[5cqmin]">
        <button type="button" className={button} aria-label={t('Previous track', 'السابق')} onClick={() => void press('prev')}><SkipBack style={icon} /></button>
        <button type="button" className={button} aria-label={t('Play or pause', 'تشغيل أو إيقاف')} onClick={() => void press('play')} style={{ background: 'var(--w-accent)', color: '#10121c' }}><Pause style={icon} /></button>
        <button type="button" className={button} aria-label={t('Next track', 'التالي')} onClick={() => void press('next')}><SkipForward style={icon} /></button>
      </div>
      <span className={soft}>{t('Controls what is already playing', 'تتحكم بما يعمل الآن')}</span>
    </Center>
  );
}

function Shortcuts({ widget, t, apps, onOpenApp, set }: ViewProps) {
  const [choosing, setChoosing] = useState(false);
  const chosen = widget.data.items ?? [];
  const shown = choosing ? apps : chosen.map((id) => apps.find((a) => a.id === id)).filter((a): a is ViewProps['apps'][number] => !!a);
  return (
    <div className="flex h-full flex-col gap-1.5">
      <div className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(64px,1fr))] content-start gap-1.5 overflow-y-auto">
        {shown.map((a) => (
          <button
            key={a.id}
            type="button"
            title={a.name}
            aria-pressed={choosing ? chosen.includes(a.id) : undefined}
            onClick={() => (choosing ? set({ items: chosen.includes(a.id) ? chosen.filter((i) => i !== a.id) : [...chosen, a.id] }) : onOpenApp(a.id))}
            className="flex cursor-pointer flex-col items-center gap-1 rounded-xl p-1.5 hover:bg-white/15"
            style={choosing && chosen.includes(a.id) ? { boxShadow: 'inset 0 0 0 2px var(--w-accent)' } : undefined}
          >
            {a.thumb ? <img src={a.thumb} alt="" className="h-8 w-8 rounded-lg object-cover" /> : <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/15 text-[14px] font-semibold">{a.name.slice(0, 1).toUpperCase()}</span>}
            <span className="w-full truncate text-center text-[10.5px]" data-no-translate>{a.name}</span>
          </button>
        ))}
        {!shown.length && <span className={`${soft} col-span-full self-center text-center`}>{t('Choose programs and files from your library.', 'اختر برامج وملفات من مكتبتك.')}</span>}
      </div>
      <button type="button" className={`${small} self-center`} onClick={() => setChoosing(!choosing)}>{choosing ? t('Done', 'تم') : t('Choose', 'اختيار')}</button>
    </div>
  );
}

/** A widget made in VYRON Studio or installed from a package. */
function Custom({ widget, t, locale, accent, active, set, onNotify }: ViewProps) {
  const all = useComponents();
  const made = all.find((c) => c.def.id === widget.data.def);
  if (!made) return <Center><span className={soft}>{t('This widget was removed.', 'أُزيلت هذه الأداة.')}</span></Center>;
  if (!made.enabled) return <Center><span className={soft}>{t('This widget is turned off in Studio.', 'هذه الأداة موقوفة في الاستوديو.')}</span></Center>;
  return (
    <DefView
      def={made.def}
      vars={widget.data.vars ?? {}}
      onVars={(vars) => set({ vars: vars as WidgetData['vars'] }, `vars-${widget.id}`)}
      active={active}
      locale={locale}
      accent={accent}
      onMedia={async (key) => {
        if (!desktop?.media || !(await desktop.media(key))) onNotify(t('Media keys are not available here.', 'أزرار الوسائط غير متاحة هنا.'));
      }}
    />
  );
}

export interface Kind {
  en: string;
  ar: string;
  w: number;
  h: number;
  View: (props: ViewProps) => ReactNode;
}

const percent = (used: number, total: number) => (total ? Math.round((100 * used) / total) : 0);

export const KINDS: Record<WidgetType, Kind> = {
  clock: { en: 'Clock', ar: 'ساعة', w: 240, h: 150, View: Clock },
  calendar: { en: 'Calendar', ar: 'تقويم', w: 260, h: 260, View: Calendar },
  weather: { en: 'Weather', ar: 'الطقس', w: 220, h: 150, View: Weather },
  notes: { en: 'Note', ar: 'ملاحظة', w: 240, h: 200, View: Notes },
  todo: { en: 'To-do list', ar: 'المهام', w: 260, h: 240, View: TodoList },
  cpu: { en: 'Processor', ar: 'المعالج', w: 180, h: 130, View: (p) => <Monitor metric="cpu" props={p}>{(v) => <Meter label={p.t('Processor', 'المعالج')} percent={v.percent} accent={p.accent} onClick={p.onDetails} />}</Monitor> },
  gpu: {
    en: 'Graphics', ar: 'كرت الشاشة', w: 180, h: 130,
    View: (p) => <Monitor metric="gpu" props={p}>{(v) => (v.waiting ? <Center><span className={soft}>…</span></Center> : <Meter label={p.t('Graphics (3D)', 'كرت الشاشة (3D)')} percent={v.percent ?? 0} accent={p.accent} onClick={p.onDetails} />)}</Monitor>,
  },
  ram: { en: 'Memory', ar: 'الذاكرة', w: 180, h: 130, View: (p) => <Monitor metric="ram" props={p}>{(v) => <Meter label={p.t('Memory', 'الذاكرة')} percent={percent(v.used, v.total)} note={`${size(v.used)} / ${size(v.total)}`} accent={p.accent} onClick={p.onDetails} />}</Monitor> },
  storage: {
    en: 'Storage', ar: 'التخزين', w: 240, h: 160,
    View: (p) => (
      <Monitor metric="storage" props={p}>
        {(disks) => (
          <button type="button" onClick={p.onDetails} className="flex h-full w-full cursor-pointer flex-col gap-2 overflow-y-auto text-start">
            {disks.map((d) => (
              <span key={d.name} className="flex flex-col gap-1">
                <span className="flex justify-between text-[11.5px]"><bdi>{d.name}</bdi><bdi className="opacity-70">{size(d.total - d.used)} {p.t('free', 'متاح')}</bdi></span>
                <span className="h-1.5 overflow-hidden rounded-full bg-white/15"><span className="block h-full" style={{ width: `${percent(d.used, d.total)}%`, background: p.accent }} /></span>
              </span>
            ))}
          </button>
        )}
      </Monitor>
    ),
  },
  network: {
    en: 'Network', ar: 'الشبكة', w: 220, h: 140,
    View: (p) => (
      <Monitor metric="net" props={p}>
        {(v) => (
          <Center>
            <span className="text-[13px] font-semibold">{navigator.onLine ? p.t('Connected', 'متصل') : p.t('Not connected', 'غير متصل')}</span>
            <span className={soft}>{p.t('Since the computer started', 'منذ تشغيل الحاسوب')}</span>
            <span dir="ltr" className="text-[12px] tabular-nums">↓ {size(v.totalDown)} · ↑ {size(v.totalUp)}</span>
          </Center>
        )}
      </Monitor>
    ),
  },
  speed: {
    en: 'Internet speed', ar: 'سرعة الإنترنت', w: 200, h: 130,
    View: (p) => (
      <Monitor metric="net" props={p}>
        {(v) => (
          <Center>
            <span dir="ltr" className="font-light tabular-nums" style={unit(19, 15, 44)}>↓ {size(v.down)}/s</span>
            <span dir="ltr" className="tabular-nums opacity-80" style={unit(13, 12, 30)}>↑ {size(v.up)}/s</span>
            <span className={soft}>{p.t('In use right now', 'المستخدم الآن')}</span>
          </Center>
        )}
      </Monitor>
    ),
  },
  battery: { en: 'Battery', ar: 'البطارية', w: 180, h: 130, View: Battery },
  music: { en: 'Music controls', ar: 'التحكم بالموسيقى', w: 240, h: 120, View: Music },
  info: {
    en: 'System', ar: 'النظام', w: 260, h: 150,
    View: (p) => (
      <Monitor metric="info" props={p}>
        {(v) => (
          <button type="button" onClick={p.onDetails} className="flex h-full w-full cursor-pointer flex-col justify-center gap-1 text-start text-[11.5px]">
            <bdi className="text-[13px] font-semibold">{v.system}</bdi>
            <bdi className="truncate opacity-80">{v.processor}</bdi>
            <span className="opacity-70">{v.cores} {p.t('cores', 'نواة')} · {size(v.memory)}</span>
            <span className="opacity-70">{p.t('On for', 'يعمل منذ')} {Math.floor(v.uptime / 3600)}h {Math.floor((v.uptime % 3600) / 60)}m</span>
          </button>
        )}
      </Monitor>
    ),
  },
  shortcuts: { en: 'Shortcuts', ar: 'اختصارات', w: 260, h: 190, View: Shortcuts },
  custom: { en: 'My widget', ar: 'أداتي', w: 260, h: 160, View: Custom },
};

/** Everything at once, opened by clicking a monitoring widget. */
export function Details({ t, onClose }: { t: ViewProps['t']; onClose: () => void }) {
  const f = useFigures(['cpu', 'ram', 'storage', 'net', 'info'], true);
  const none = t('not available', 'غير متاح');
  const rows: [string, string][] = [
    [t('System', 'النظام'), f.info?.system ?? '…'],
    [t('Processor', 'المعالج'), f.info?.processor || '…'],
    [t('Processor in use', 'استخدام المعالج'), f.cpu ? `${f.cpu.percent}%` : '…'],
    [t('Memory in use', 'الذاكرة المستخدمة'), f.ram ? `${size(f.ram.used)} / ${size(f.ram.total)}` : '…'],
    ...(f.storage ?? []).map((d): [string, string] => [d.name, `${size(d.total - d.used)} ${t('free of', 'متاح من')} ${size(d.total)}`]),
    ...(f.storage === null ? [[t('Storage', 'التخزين'), none] as [string, string]] : []),
    [t('Network now', 'الشبكة الآن'), f.net ? `↓ ${size(f.net.down)}/s ↑ ${size(f.net.up)}/s` : f.net === null ? none : '…'],
    [t('VYRON uses', 'يستهلك VYRON'), f.info ? `${size(f.info.ownMemory)} · ${f.info.ownCpu}% CPU` : '…'],
  ];
  return (
    <section role="dialog" aria-label={t('This computer', 'هذا الحاسوب')} className="vyron-glass vyron-text-primary fixed top-1/2 left-1/2 z-[61] w-[min(420px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-3xl p-4">
      <header className="mb-2 flex items-center justify-between">
        <h2 className="text-[14px] font-semibold">{t('This computer', 'هذا الحاسوب')}</h2>
        <button type="button" autoFocus onClick={onClose} className={small}>{t('Close', 'إغلاق')}</button>
      </header>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[12px]">
        {rows.map(([name, value]) => (
          <div key={name} className="contents"><dt className="opacity-70">{name}</dt><dd><bdi>{value}</bdi></dd></div>
        ))}
      </dl>
      <p className="mt-3 text-[10.5px] opacity-60">{t('VYRON’s own share counts all of its processes; shared memory is counted more than once.', 'حصة VYRON تشمل كل عملياته، والذاكرة المشتركة تُحسب أكثر من مرة.')}</p>
    </section>
  );
}
