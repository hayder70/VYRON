import { AlarmClock, Bell, FolderOpen, Home, Hourglass, LayoutGrid, Palette, Play, Plus, Settings, SlidersHorizontal, Timer, Wallpaper, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { dateText, greeting, timeParts, useNow } from '../utils/clockFace';
import { DEFAULT_HOME, type HomePrefs } from '../utils/home';
import { SignatureClock, type SignatureClockProps } from './clock/SignatureClock';
import type { WidgetKind } from './DeskWidgets';
import type { WorkspaceZone } from '../types/vyron';

const WIDGETS: { kind: WidgetKind; en: string; ar: string; Icon: typeof Timer }[] = [
  { kind: 'alarm', en: 'Alarm', ar: 'المنبه', Icon: AlarmClock },
  { kind: 'timer', en: 'Timer', ar: 'المؤقت', Icon: Hourglass },
  { kind: 'stopwatch', en: 'Stopwatch', ar: 'ساعة الإيقاف', Icon: Timer },
];
const LAYOUTS: [WorkspaceZone, string, string][] = [['overview', 'Space', 'المساحة'], ['creative', 'Studio', 'الاستوديو'], ['focus', 'Focus', 'التركيز']];

export interface HomeProps {
  clock: Omit<SignatureClockProps, 'size' | 'extra'>;
  prefs: HomePrefs;
  onPrefs: (next: HomePrefs) => void;
  isLight: boolean;
  zone: WorkspaceZone;
  paused: boolean;
  shown: WidgetKind[];
  recent: WidgetKind;
  alarm: string;
  timerLeft: string;
  weather: string;
  openSections: number;
  /** Where things sit on the desktop, as fractions of the screen. */
  places: { clock: { x: number; y: number }; widgets?: { x: number; y: number } };
  onClose: () => void;
  onZone: (zone: WorkspaceZone) => void;
  onShowWidget: (kind: WidgetKind) => void;
  onHideWidgets: () => void;
  onClockSettings: () => void;
  onLibrary: () => void;
  onThemes: () => void;
  onSettings: () => void;
  onCustomize: () => void;
  onResume?: () => void;
}

export function HomeDashboard(p: HomeProps) {
  const [tab, setTab] = useState<'home' | 'widgets' | 'layouts'>('home');
  const [alerts, setAlerts] = useState(false);
  const [options, setOptions] = useState(false);
  const now = useNow(false);
  const { lang } = p.clock;
  const say = (en: string, ar: string) => (lang === 'ar' ? ar : en);
  const { prefs, onPrefs, onClose } = p;

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  const layoutName = say(...(LAYOUTS.find(([id]) => id === p.zone)!.slice(1) as [string, string]));
  const card = 'vyron-inner-surface rounded-2xl p-3';
  const pill = 'vyron-inner-surface vyron-inner-hover flex h-9 cursor-pointer items-center gap-2 rounded-full px-3.5 text-[12px]';
  const icon = 'vyron-inner-surface vyron-inner-hover grid h-9 w-9 cursor-pointer place-items-center rounded-full';
  const on = 'vyron-accent-ring vyron-accent-soft';
  const addWidget = () => setTab('widgets');

  const nav = [
    { label: say('Home', 'الرئيسية'), Icon: Home, run: () => setTab('home'), active: tab === 'home' },
    { label: say('Widget library', 'مكتبة الأدوات'), Icon: Plus, run: addWidget, active: tab === 'widgets' },
    { label: say('Desktop layouts', 'ترتيبات سطح المكتب'), Icon: LayoutGrid, run: () => setTab('layouts'), active: tab === 'layouts' },
    { label: say('Files and apps', 'الملفات والبرامج'), Icon: FolderOpen, run: p.onLibrary, active: false },
    { label: say('Themes and appearance', 'المظهر'), Icon: Palette, run: p.onThemes, active: false },
    { label: say('Settings', 'الإعدادات'), Icon: Settings, run: p.onSettings, active: false },
  ];

  const layouts = (
    <div className="flex flex-wrap justify-center gap-2">
      {LAYOUTS.map(([id, en, ar]) => (
        <button key={id} type="button" aria-pressed={p.zone === id} onClick={() => p.onZone(id)} className={`${pill} ${p.zone === id ? on : ''}`}>{say(en, ar)}</button>
      ))}
    </div>
  );

  const at = (spot: { x: number; y: number }) => ({ left: `${Math.max(8, Math.min(92, spot.x * 100))}%`, top: `${Math.max(10, Math.min(90, spot.y * 100))}%` });

  return (
    <div
      role="region"
      aria-label={say('VYRON home', 'واجهة VYRON')}
      data-vyron-home
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="vyron-text-primary fixed inset-0 z-[60] flex flex-col gap-3 overflow-y-auto p-4"
      style={{ background: p.isLight ? 'rgba(244,242,238,0.95)' : 'radial-gradient(120% 90% at 50% 0%, rgba(30,32,40,0.96), rgba(8,9,12,0.97))' }}
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[15px] font-semibold tracking-[0.34em]">VYRON</span>
          <p className="vyron-text-muted text-[12px]">{greeting(timeParts(now, p.clock.timeZone, true, lang).hour, lang)} · {dateText(now, p.clock.timeZone, 'long', lang)}</p>
        </div>
        <div className="relative flex gap-1.5">
          <button type="button" className={icon} aria-expanded={alerts} title={say('Alerts', 'التنبيهات')} aria-label={say('Alerts', 'التنبيهات')} onClick={() => { setAlerts(!alerts); setOptions(false); }}>
            <Bell className="h-4 w-4" />
          </button>
          <button type="button" className={icon} aria-expanded={options} title={say('Customize this page', 'خصّص هذه الصفحة')} aria-label={say('Customize this page', 'خصّص هذه الصفحة')} onClick={() => { setOptions(!options); setAlerts(false); }}>
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <button type="button" className={icon} title={say('Settings', 'الإعدادات')} aria-label={say('Open settings', 'افتح الإعدادات')} onClick={p.onSettings}>
            <Settings className="h-4 w-4" />
          </button>
          <button type="button" autoFocus className={icon} data-home-close title={say('Back to the desktop', 'العودة إلى سطح المكتب')} aria-label={say('Back to the desktop', 'العودة إلى سطح المكتب')} onClick={onClose}>
            <X className="h-4 w-4" />
          </button>
          {alerts && (
            <div className="vyron-glass absolute end-0 top-11 z-10 w-64 rounded-2xl p-3 text-[12px]">
              {!p.alarm && !p.timerLeft && !p.paused && <p>{say('Nothing is scheduled.', 'لا يوجد شيء مجدول.')}</p>}
              {p.alarm && <p>{say('Alarm at', 'المنبه عند')} <bdi>{p.alarm}</bdi></p>}
              {p.timerLeft && <p>{say('Timer running:', 'المؤقت يعمل:')} <bdi>{p.timerLeft}</bdi></p>}
              {p.paused && <p>{say('Widgets are paused.', 'الأدوات متوقفة مؤقتاً.')}</p>}
            </div>
          )}
          {options && (
            <div className="vyron-glass absolute end-0 top-11 z-10 flex w-72 flex-col gap-2 rounded-2xl p-3 text-[12px]">
              <span className="font-semibold">{say('Clock on this page', 'الساعة في هذه الصفحة')}</span>
              <div className="flex gap-1">
                {(['large', 'compact', 'hidden'] as const).map((v) => (
                  <button key={v} type="button" aria-pressed={prefs.clock === v} onClick={() => onPrefs({ ...prefs, clock: v })} className={`${pill} flex-1 justify-center ${prefs.clock === v ? on : ''}`}>
                    {v === 'large' ? say('Large', 'كبيرة') : v === 'compact' ? say('Compact', 'صغيرة') : say('Hidden', 'مخفية')}
                  </button>
                ))}
              </div>
              <div className="flex gap-1">
                {(['center', 'start'] as const).map((v) => (
                  <button key={v} type="button" aria-pressed={prefs.place === v} onClick={() => onPrefs({ ...prefs, place: v })} className={`${pill} flex-1 justify-center ${prefs.place === v ? on : ''}`}>
                    {v === 'center' ? say('In the middle', 'في الوسط') : say('To the side', 'إلى الجانب')}
                  </button>
                ))}
              </div>
              <label className="flex cursor-pointer items-center justify-between">{say('Show the status column', 'إظهار عمود المعلومات')}<input type="checkbox" checked={prefs.side} onChange={() => onPrefs({ ...prefs, side: !prefs.side })} /></label>
              <label className="flex cursor-pointer items-center justify-between">{say('Show the desktop preview', 'إظهار معاينة سطح المكتب')}<input type="checkbox" checked={prefs.preview} onChange={() => onPrefs({ ...prefs, preview: !prefs.preview })} /></label>
              <button type="button" className={`${pill} justify-center`} onClick={() => onPrefs(DEFAULT_HOME)}>{say('Restore the default page', 'استعادة الصفحة الافتراضية')}</button>
            </div>
          )}
        </div>
      </header>

      {p.paused && (
        <div role="status" className={`${card} flex shrink-0 items-center justify-between gap-2 text-[12px]`}>
          <span>{say('Widgets are paused: the desktop clock, floating pictures and weather effects rest.', 'الأدوات متوقفة: ساعة سطح المكتب والصور العائمة وتأثيرات الطقس.')}</span>
          {p.onResume && <button type="button" className={pill} onClick={p.onResume}><Play className="h-3.5 w-3.5" />{say('Resume', 'استئناف')}</button>}
        </div>
      )}

      <div className="flex min-h-0 flex-1 gap-3">
        <nav aria-label={say('Sections of VYRON', 'أقسام VYRON')} className="flex shrink-0 flex-col gap-1">
          {nav.map(({ label, Icon, run, active }) => (
            <button key={label} type="button" onClick={run} title={label} aria-label={label} aria-current={active ? 'page' : undefined} className={`vyron-inner-hover flex h-10 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-start text-[12px] ${active ? on : ''}`}>
              <Icon className="h-4 w-4 shrink-0" style={{ color: p.clock.accent }} />
              <span className="hidden min-[900px]:inline">{label}</span>
            </button>
          ))}
        </nav>

        <div className="flex min-w-0 flex-1 flex-col gap-3 lg:flex-row">
          <main className={`flex min-w-0 flex-1 flex-col justify-center gap-5 ${prefs.place === 'start' && tab === 'home' ? 'items-start ps-4' : 'items-center'}`}>
            {tab === 'home' && (
              <>
                {prefs.clock !== 'hidden' && <SignatureClock {...p.clock} size={prefs.clock === 'large' ? 'clamp(4rem, 14vw, 11rem)' : 'clamp(2.6rem, 6vw, 4.5rem)'} extra={p.weather} />}
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" className={pill} onClick={() => p.onShowWidget('timer')}><Hourglass className="h-3.5 w-3.5" />{say('Start a timer', 'ابدأ مؤقتاً')}</button>
                  <button type="button" className={pill} onClick={() => p.onShowWidget('alarm')}><AlarmClock className="h-3.5 w-3.5" />{say('Set an alarm', 'اضبط منبهاً')}</button>
                  <button type="button" className={pill} onClick={p.onLibrary}><FolderOpen className="h-3.5 w-3.5" />{say('Open files', 'افتح الملفات')}</button>
                </div>
                {!p.shown.length && <p className="vyron-text-muted text-[12px]">{say('No widgets on the desktop yet. ', 'لا توجد أدوات على سطح المكتب. ')}<button type="button" className="cursor-pointer underline" onClick={addWidget}>{say('Open the widget library', 'افتح مكتبة الأدوات')}</button></p>}
                {prefs.preview && (
                  <div className={`${card} w-[min(100%,30rem)]`}>
                    <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                      <span>{say('Desktop preview', 'معاينة سطح المكتب')}</span>
                      <button type="button" className="cursor-pointer underline" onClick={() => setTab('layouts')}>{say('Layouts', 'الترتيبات')}</button>
                    </div>
                    <div dir="ltr" className="relative aspect-[16/9] rounded-lg border border-white/15 bg-black/30 text-white">
                      <button type="button" onClick={p.onClockSettings} title={say('Clock settings', 'إعدادات الساعة')} className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-md border border-white/30 px-2 py-1 text-[11px]" style={at(p.places.clock)}>{say('Clock', 'الساعة')}</button>
                      {p.places.widgets && (
                        <button type="button" onClick={() => p.onShowWidget(p.shown[0])} title={say('Widget settings', 'إعدادات الأداة')} className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-md border border-white/30 px-2 py-1 text-[11px]" style={at(p.places.widgets)}>{p.shown.map((k) => { const w = WIDGETS.find((x) => x.kind === k)!; return say(w.en, w.ar); }).join(' · ')}</button>
                      )}
                      <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[10px] tracking-[0.5em] opacity-60">••••••</span>
                    </div>
                  </div>
                )}
              </>
            )}
            {tab === 'widgets' && (
              <div className="grid w-[min(100%,36rem)] grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
                {WIDGETS.map(({ kind, en, ar, Icon }) => (
                  <div key={kind} className={`${card} flex flex-col items-center gap-2`}>
                    <Icon className="h-7 w-7" style={{ color: p.clock.accent }} />
                    <span className="text-[12.5px] font-semibold">{say(en, ar)}</span>
                    <span className="vyron-text-muted text-[11px]">{p.shown.includes(kind) ? say('On the desktop', 'على سطح المكتب') : say('Not shown', 'غير ظاهرة')}</span>
                    <button type="button" className={pill} onClick={() => p.onShowWidget(kind)}>{p.shown.includes(kind) ? say('Settings', 'الإعدادات') : say('Add', 'أضف')}</button>
                  </div>
                ))}
                {!!p.shown.length && <button type="button" className={`${pill} justify-center`} onClick={p.onHideWidgets}>{say('Remove widgets from the desktop', 'أزل الأدوات من سطح المكتب')}</button>}
              </div>
            )}
            {tab === 'layouts' && (
              <div className={`${card} flex w-[min(100%,30rem)] flex-col gap-3 text-center text-[12px]`}>
                <p>{say('Each layout remembers which sections are open.', 'كل ترتيب يتذكر الأقسام المفتوحة فيه.')}</p>
                {layouts}
              </div>
            )}
          </main>

          {prefs.side && (
            <aside aria-label={say('Status', 'الحالة')} className="flex shrink-0 flex-row flex-wrap content-center gap-2 text-[12px] lg:w-56 lg:flex-col lg:justify-center">
              <div className={`${card} flex-1 lg:flex-none`}><span className="vyron-text-muted">{say('Active widgets', 'الأدوات النشطة')}</span><p className="text-[22px] font-light tabular-nums">{p.shown.length}</p></div>
              <div className={`${card} flex-1 lg:flex-none`}><span className="vyron-text-muted">{say('Layout', 'الترتيب')}</span><p>{layoutName} · {p.openSections} {say('open', 'مفتوحة')}</p></div>
              <div className={`${card} flex-1 lg:flex-none`}><span className="vyron-text-muted">{say('Workspace', 'مساحة العمل')}</span><p>{p.paused ? say('Paused', 'متوقفة') : say('Running', 'تعمل')}</p></div>
              <button type="button" className={`${card} vyron-inner-hover flex-1 cursor-pointer text-start lg:flex-none`} onClick={() => p.onShowWidget(p.recent)}><span className="vyron-text-muted">{say('Recently used', 'آخر أداة')}</span><p>{say(WIDGETS.find((w) => w.kind === p.recent)!.en, WIDGETS.find((w) => w.kind === p.recent)!.ar)}</p></button>
              <div className={`${card} flex-1 lg:flex-none`}><span className="vyron-text-muted">{say('Screen', 'الشاشة')}</span><p dir="ltr" className="tabular-nums">{window.screen.width}×{window.screen.height} · {Math.round(window.devicePixelRatio * 100)}%</p></div>
            </aside>
          )}
        </div>
      </div>

      <footer className="flex shrink-0 flex-wrap justify-center gap-2">
        <button type="button" className={pill} onClick={addWidget}><Plus className="h-4 w-4" />{say('Add widget', 'أضف أداة')}</button>
        <button type="button" className={pill} onClick={p.onCustomize}><SlidersHorizontal className="h-4 w-4" />{say('Customize desktop', 'خصّص سطح المكتب')}</button>
        <button type="button" className={pill} onClick={() => setTab('layouts')}><LayoutGrid className="h-4 w-4" />{say('Change layout', 'غيّر الترتيب')}</button>
        <button type="button" className={pill} onClick={p.onThemes}><Wallpaper className="h-4 w-4" />{say('Manage appearance', 'إدارة المظهر')}</button>
      </footer>
    </div>
  );
}
