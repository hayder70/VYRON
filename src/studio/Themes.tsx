/** Theme creator. The preview is a small model of a desktop; the real one changes only on Apply. */
import { useState, type CSSProperties, type ReactNode } from 'react';
import { WALLPAPERS, type VyronTheme } from '../types/vyron';
import { setPanelLook, usePanelLook } from '../utils/panelLook';
import { DEFAULT_STYLE, change, type WidgetStyle } from '../widgets/store';
import { download, pack } from './packageFile';
import { RULES, cleanLook, forgetTheme, saveTheme, useThemes, type ThemeKey, type ThemeLook, type ThemePack } from './themeStore';
import { button, card, chip, heading, hint, input, type StudioProps } from './ui';

type Props = StudioProps & { theme: VyronTheme; onUpdateTheme: (patch: Partial<VyronTheme>) => void };

export function Themes({ t, onNotify, theme, onUpdateTheme }: Props) {
  const panelNow = usePanelLook();
  const saved = useThemes();
  const now = (): ThemePack => ({ name: '', theme: cleanLook({ appearance: 'dark', uiFont: 'default', ...theme }), panel: panelNow });
  const [draft, setDraft] = useState<ThemePack>(now);
  const [before, setBefore] = useState<{ theme: ThemeLook; panel: ThemePack['panel'] } | null>(null);
  const look = draft.theme;
  const set = (patch: ThemeLook) => setDraft((d) => ({ ...d, theme: { ...d.theme, ...patch } }));
  const panel = (patch: ThemePack['panel']) => setDraft((d) => ({ ...d, panel: { ...d.panel, ...patch } }));
  const widget = (patch: Partial<WidgetStyle>) => setDraft((d) => ({ ...d, widgets: { ...(d.widgets ?? DEFAULT_STYLE), ...patch } }));

  const colour = (label: string, value: string | undefined, use: (hex: string) => void) => (
    <label className="flex items-center justify-between gap-2 text-[11.5px]">{label}<input type="color" value={value ?? '#101220'} onChange={(e) => use(e.target.value)} className="h-6 w-9 cursor-pointer border-0 bg-transparent p-0" /></label>
  );
  const slider = (label: string, key: ThemeKey, step = 1) => {
    const [min, max] = RULES[key] as [number, number];
    return (
      <label className="flex items-center gap-2 text-[11.5px]"><span className="w-24 shrink-0">{label}</span>
        <input type="range" min={min} max={max} step={step} value={Number(look[key] ?? min)} onChange={(e) => set({ [key]: Number(e.target.value) })} className="min-w-0 flex-1" />
        <span className="w-9 text-end tabular-nums opacity-70">{Number(look[key] ?? min)}</span>
      </label>
    );
  };
  const choice = (label: string, key: ThemeKey, names?: Record<string, string>) => (
    <label className="flex items-center gap-2 text-[11.5px]"><span className="w-24 shrink-0">{label}</span>
      <select className={input} value={String(look[key] ?? '')} onChange={(e) => set({ [key]: e.target.value } as ThemeLook)}>
        {(RULES[key] as readonly string[]).map((v) => <option key={v} value={v} className="bg-neutral-900 text-white">{names?.[v] ?? v}</option>)}
      </select>
    </label>
  );
  const group = (title: string, children: ReactNode) => <div className={card}><h3 className={heading}>{title}</h3>{children}</div>;

  const apply = () => {
    setBefore({ theme: cleanLook({ appearance: 'dark', uiFont: 'default', ...theme }), panel: panelNow });
    // A chosen background replaces a picture of one's own only when it was changed here.
    const own = look.wallpaperId !== theme.wallpaperId || look.bgMode !== theme.bgMode;
    onUpdateTheme({ ...look, ...(own && { customWallpaperUrl: undefined }) });
    setPanelLook(draft.panel);
    if (draft.widgets) change((list) => list.map((w) => ({ ...w, style: draft.widgets! })));
    onNotify(t('Theme applied', 'تم تطبيق الثيم'));
  };

  const wallpaper = WALLPAPERS.find((w) => w.id === look.wallpaperId) ?? WALLPAPERS[0];
  const ground: CSSProperties = look.bgMode === 'solid' ? { background: look.bgColor } : look.bgMode === 'gradient' ? { background: `linear-gradient(150deg, ${look.bgColor}, ${look.bgColor2})` } : { backgroundImage: `url("${(wallpaper as { url?: string }).url ?? ''}")`, backgroundSize: 'cover', backgroundColor: look.bgColor };
  const w = draft.widgets ?? DEFAULT_STYLE;
  const round = look.iconShape === 'circle' ? '50%' : look.iconShape === 'square' ? '28%' : '38%';
  const side = look.dockPosition?.startsWith('left') || look.dockPosition === 'right';
  const dockPlace: CSSProperties = side
    ? { top: '50%', transform: 'translateY(-50%)', flexDirection: 'column', [look.dockPosition === 'right' ? 'right' : 'left']: 8 }
    : { left: '50%', transform: 'translateX(-50%)', [look.dockPosition?.startsWith('top') ? 'top' : 'bottom']: 8 };

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[1fr_minmax(320px,480px)]">
      <div className="grid gap-3 sm:grid-cols-2">
        {group(t('Colours', 'الألوان'), <>
          {colour(t('Highlight', 'لون التمييز'), look.accent, (accent) => set({ accent }))}
          {colour(t('Second highlight', 'اللون الثاني'), look.violet, (violet) => set({ violet }))}
          {choice(t('Panels', 'اللوحات'), 'appearance')}
          {choice(t('Surface', 'السطح'), 'surface')}
          {choice(t('Letters', 'الخط'), 'uiFont')}
        </>)}
        {group(t('Background', 'الخلفية'), <>
          {choice(t('Kind', 'النوع'), 'bgMode')}
          {choice(t('Wallpaper', 'الخلفية'), 'wallpaperId', Object.fromEntries(WALLPAPERS.map((x) => [x.id, x.label])))}
          {colour(t('Colour', 'اللون'), look.bgColor, (bgColor) => set({ bgColor }))}
          {colour(t('Second colour', 'اللون الثاني'), look.bgColor2, (bgColor2) => set({ bgColor2 }))}
        </>)}
        {group(t('Icons', 'الأيقونات'), <>
          {choice(t('Style', 'النمط'), 'iconStyle')}
          {choice(t('Shape', 'الشكل'), 'iconShape')}
          {colour(t('Circle', 'الدائرة'), look.iconBgColor, (iconBgColor) => set({ iconBgColor }))}
          {colour(t('Sign', 'الرمز'), look.iconGlyphColor, (iconGlyphColor) => set({ iconGlyphColor }))}
          {slider(t('Size', 'الحجم'), 'iconSize')}
        </>)}
        {group(t('Dock', 'الشريط'), <>
          {choice(t('Place', 'المكان'), 'dockPosition')}
          {choice(t('Shape', 'الشكل'), 'dockArrangement')}
          {slider(t('Size %', 'الحجم %'), 'dockScale')}
          {slider(t('Gap', 'التباعد'), 'dockGap')}
        </>)}
        {group(t('Panels and transparency', 'اللوحات والشفافية'), <>
          {colour(t('Panel colour', 'لون اللوحة'), draft.panel.bg, (bg) => panel({ bg }))}
          {colour(t('Panel highlight', 'تمييز اللوحة'), draft.panel.accent, (accent) => panel({ accent }))}
          {slider(t('Transparency', 'الشفافية'), 'opacity')}
          {slider(t('Blur', 'الضبابية'), 'blur')}
          {slider(t('Corners', 'الزوايا'), 'radius')}
          {choice(t('Top brand', 'الشعار العلوي'), 'brandingMode')}
          <button type="button" className={button} onClick={() => setDraft((d) => ({ ...d, panel: {} }))}>{t('Panel colours as the theme', 'ألوان اللوحة حسب الثيم')}</button>
        </>)}
        {group(t('Widgets', 'الأدوات'), <>
          <button type="button" aria-pressed={!!draft.widgets} className={chip(!!draft.widgets)} onClick={() => setDraft((d) => ({ ...d, widgets: d.widgets ? undefined : { ...DEFAULT_STYLE } }))}>{t('This theme styles widgets', 'هذا الثيم يغيّر شكل الأدوات')}</button>
          {draft.widgets && <>
            {colour(t('Background', 'الخلفية'), w.bg, (bg) => widget({ bg }))}
            {colour(t('Text', 'النص'), w.color, (color) => widget({ color }))}
            <label className="flex items-center gap-2 text-[11.5px]"><span className="w-24">{t('Strength', 'الكثافة')}</span><input type="range" min={0} max={100} value={w.alpha} onChange={(e) => widget({ alpha: Number(e.target.value) })} className="min-w-0 flex-1" /></label>
            <label className="flex items-center gap-2 text-[11.5px]"><span className="w-24">{t('Corners', 'الزوايا')}</span><input type="range" min={0} max={40} value={w.radius} onChange={(e) => widget({ radius: Number(e.target.value) })} className="min-w-0 flex-1" /></label>
          </>}
        </>)}
      </div>

      <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-0">
        <div data-theme-preview dir="ltr" className="relative aspect-video w-full overflow-hidden rounded-2xl" style={ground}>
          <div className="absolute top-[12%] left-[8%] h-[34%] w-[30%] p-2 text-[10px]" style={{ background: `${w.bg}${Math.round((w.alpha / 100) * 255).toString(16).padStart(2, '0')}`, color: w.color, borderRadius: w.radius / 2 }}>{t('Widget', 'أداة')}<div className="mt-2 h-1.5 w-2/3 rounded-full" style={{ background: look.accent }} /></div>
          <div className="absolute top-[18%] right-[8%] h-[42%] w-[36%] border border-white/20 p-2 text-[10px]" style={{ background: `${draft.panel.bg ?? (look.appearance === 'light' ? '#e8ecf4' : '#10121c')}${Math.round(((look.opacity ?? 70) / 100) * 255).toString(16).padStart(2, '0')}`, color: look.appearance === 'light' && !draft.panel.bg ? '#111827' : '#fff', borderRadius: (look.radius ?? 20) / 2 }}>{t('Panel', 'لوحة')}<div className="mt-2 h-1.5 w-1/2 rounded-full" style={{ background: draft.panel.accent ?? look.accent }} /></div>
          <div className="absolute flex" style={{ ...dockPlace, gap: (look.dockGap ?? 8) / 2 }}>
            {[0, 1, 2, 3].map((i) => <span key={i} className="grid place-items-center" style={{ width: 0.18 * (look.dockScale ?? 100), height: 0.18 * (look.dockScale ?? 100), borderRadius: round, background: look.iconBgColor }}><span className="h-1/3 w-1/3 rounded-full" style={{ background: look.iconGlyphColor }} /></span>)}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={`${button} vyron-accent-soft vyron-accent-ring`} onClick={apply}>{t('Apply to my desktop', 'طبّقه على سطح مكتبي')}</button>
          <button type="button" className={button} disabled={!before} onClick={() => { onUpdateTheme(before!.theme); setPanelLook(before!.panel); setBefore(null); }}>{t('Undo apply', 'تراجع عن التطبيق')}</button>
          <button type="button" className={button} onClick={() => setDraft(now())}>{t('Start from my desktop', 'ابدأ من سطح مكتبي')}</button>
        </div>
        <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (draft.name.trim()) onNotify(saveTheme(draft) ? t('Saved', 'تم الحفظ') : t('There is not enough room for that.', 'لا توجد مساحة كافية لذلك.')); }}>
          <input className={input} dir="auto" value={draft.name} maxLength={40} placeholder={t('Theme name', 'اسم الثيم')} aria-label={t('Theme name', 'اسم الثيم')} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <button type="submit" className={button} disabled={!draft.name.trim()}>{t('Save theme', 'حفظ الثيم')}</button>
        </form>
        <p className={hint}>{t('A theme holds looks only: no sections, files or notes.', 'الثيم يحمل الشكل فقط: لا أقسام ولا ملفات ولا ملاحظات.')}</p>
        {saved.map((s) => (
          <div key={s.name} className="flex items-center gap-1.5">
            <button type="button" className={`${button} min-w-0 flex-1 truncate text-start`} data-no-translate onClick={() => setDraft(s)}>{s.name}</button>
            <button type="button" className={button} onClick={async () => download(s.name, await pack({ kind: 'theme', name: s.name, author: '', license: '', components: [], theme: s }))}>{t('Export', 'تصدير')}</button>
            <button type="button" className={button} aria-label={`${t('Remove', 'إزالة')} ${s.name}`} onClick={() => forgetTheme(s.name)}>×</button>
          </div>
        ))}
      </div>
    </div>
  );
}
