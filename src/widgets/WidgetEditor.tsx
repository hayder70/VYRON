import { useEffect, useState, type ReactNode } from 'react';
import { Copy, Eye, EyeOff, Power, Redo2, Trash2, Undo2, X } from 'lucide-react';
import { DEFAULT_STYLE, LIMITS, TYPES, add, change, edit, forgetWidget, keepWidget, redo, savedWidgets, undo, useWidgets, type Widget, type WidgetStyle, type WidgetType } from './store';
import { KINDS } from './views';
import { useComponents } from '../studio/library';
import { DRAG_WIDGET, freeSpot } from './WidgetLayer';

/** The one place widgets are added and changed. Every change shows at once and can be undone. */
export function WidgetEditor({ selected, onSelect, onClose, onNotify, t, lang }: {
  selected: string | null;
  onSelect: (id: string | null) => void;
  onClose: () => void;
  onNotify: (message: string) => void;
  t: (en: string, ar: string) => string;
  lang: 'en' | 'ar';
}) {
  const { widgets, canUndo, canRedo } = useWidgets();
  const [saved, setSaved] = useState(savedWidgets);
  const [name, setName] = useState('');
  const made = useComponents();
  const one = widgets.find((w) => w.id === selected);

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      if (e.key === 'Escape') onClose();
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') (e.shiftKey ? redo : undo)();
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') redo();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [onClose]);

  const put = (type: WidgetType, from?: (typeof saved)[number]) => {
    const size = from ?? KINDS[type];
    const id = add(type, { w: size.w, h: size.h }, freeSpot(widgets, size.w, size.h), from);
    if (id) onSelect(id);
    else onNotify(t('That is as many widgets as fit.', 'وصلت إلى الحد الأقصى من الأدوات.'));
  };

  const button = 'vyron-inner-surface vyron-inner-hover vyron-text-primary h-8 cursor-pointer rounded-full px-3 text-[11.5px] disabled:cursor-default disabled:opacity-40';
  const icon = `${button} grid w-8 place-items-center !px-0`;
  const chip = (on: boolean) => `${button} ${on ? 'vyron-accent-soft vyron-accent-ring' : ''}`;
  const title = (w: Widget) => made.find((c) => c.def.id === w.data.def)?.def.name ?? t(KINDS[w.type].en, KINDS[w.type].ar);
  const style = (patch: Partial<WidgetStyle>) => one && edit(one.id, { style: { ...one.style, ...patch } }, `style-${one.id}-${Object.keys(patch)[0]}`);

  const slider = (label: string, value: number, min: number, max: number, use: (n: number) => void) => (
    <label className="flex items-center gap-2 text-[11.5px]">
      <span className="w-24 shrink-0">{label}</span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => use(Number(e.target.value))} className="min-w-0 flex-1" />
      <span className="w-8 text-end tabular-nums opacity-70">{value}</span>
    </label>
  );
  const colour = (label: string, value: string, use: (hex: string) => void) => (
    <label className="flex items-center justify-between gap-2 text-[11.5px]">
      {label}
      <input type="color" value={value} onChange={(e) => use(e.target.value)} className="h-6 w-9 cursor-pointer border-0 bg-transparent p-0" />
    </label>
  );
  const group = (heading: string, children: ReactNode) => (
    <div className="vyron-hairline flex flex-col gap-2 border-t pt-3">
      <h3 className="text-[12px] font-semibold">{heading}</h3>
      {children}
    </div>
  );

  return (
    <aside
      role="dialog"
      aria-label={t('Widget editor', 'محرر الأدوات')}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="vyron-glass vyron-text-primary fixed top-3 right-3 bottom-3 z-[55] flex w-[min(300px,90vw)] flex-col gap-3 overflow-y-auto rounded-3xl p-4"
    >
      <header className="flex items-center gap-1.5">
        <h2 className="me-auto text-[14px] font-semibold">{t('Widgets', 'الأدوات')}</h2>
        <button type="button" onClick={undo} disabled={!canUndo} aria-label={t('Undo', 'تراجع')} title="Ctrl+Z" className={icon}><Undo2 className="h-3.5 w-3.5" /></button>
        <button type="button" onClick={redo} disabled={!canRedo} aria-label={t('Redo', 'إعادة')} title="Ctrl+Y" className={icon}><Redo2 className="h-3.5 w-3.5" /></button>
        <button type="button" onClick={onClose} aria-label={t('Close', 'إغلاق')} className={icon}><X className="h-3.5 w-3.5" /></button>
      </header>

      <p className="text-[11px] opacity-70">{t('Click to add, or drag onto the desktop.', 'انقر للإضافة، أو اسحب إلى سطح المكتب.')}</p>
      <div className="flex flex-wrap gap-1.5">
        {TYPES.filter((type) => type !== 'custom').map((type) => (
          <button key={type} type="button" draggable onDragStart={(e) => e.dataTransfer.setData(DRAG_WIDGET, type)} onClick={() => put(type)} className={button}>
            {t(KINDS[type].en, KINDS[type].ar)}
          </button>
        ))}
      </div>
      {made.some((c) => c.enabled) && group(t('My Studio widgets', 'أدوات الاستوديو'), (
        <div className="flex flex-wrap gap-1.5">
          {made.filter((c) => c.enabled).map(({ def }) => (
            <button key={def.id} type="button" className={button} data-no-translate onClick={() => {
              const id = add('custom', { w: def.width, h: def.height }, freeSpot(widgets, def.width, def.height), { data: { def: def.id } });
              if (id) onSelect(id);
              else onNotify(t('That is as many widgets as fit.', 'وصلت إلى الحد الأقصى من الأدوات.'));
            }}>{def.name}</button>
          ))}
        </div>
      ))}
      {saved.length > 0 && group(t('My saved widgets', 'أدواتي المحفوظة'), (
        <div className="flex flex-wrap gap-1.5">
          {saved.map((s) => (
            <span key={s.name} className="flex">
              <button type="button" draggable onDragStart={(e) => e.dataTransfer.setData(DRAG_WIDGET, `saved:${s.name}`)} onClick={() => put(s.type, s)} className={`${button} !rounded-e-none`} data-no-translate>{s.name}</button>
              <button type="button" aria-label={`${t('Forget', 'حذف المحفوظ')} ${s.name}`} onClick={() => { forgetWidget(s.name); setSaved(savedWidgets()); }} className={`${button} !rounded-s-none !px-2`}><X className="h-3 w-3" /></button>
            </span>
          ))}
        </div>
      ))}

      {widgets.length > 0 && group(t('On this desktop', 'على سطح المكتب'), (
        <ul className="flex flex-col gap-1">
          {widgets.map((w) => (
            <li key={w.id} className="flex items-center gap-1">
              <button type="button" onClick={() => onSelect(w.id)} className={`${chip(w.id === selected)} min-w-0 flex-1 truncate text-start`}>{title(w)}</button>
              <button type="button" aria-label={`${w.hidden ? t('Show', 'إظهار') : t('Hide', 'إخفاء')} ${title(w)}`} onClick={() => edit(w.id, { hidden: !w.hidden })} className={icon}>{w.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</button>
              <button type="button" aria-pressed={w.enabled} aria-label={`${w.enabled ? t('Turn off', 'إيقاف') : t('Turn on', 'تشغيل')} ${title(w)}`} onClick={() => edit(w.id, { enabled: !w.enabled })} className={`${icon} ${w.enabled ? '' : 'opacity-40'}`}><Power className="h-3.5 w-3.5" /></button>
              <button type="button" aria-label={`${t('Remove', 'إزالة')} ${title(w)}`} onClick={() => change((list) => list.filter((o) => o.id !== w.id))} className={icon}><Trash2 className="h-3.5 w-3.5" /></button>
            </li>
          ))}
        </ul>
      ))}

      {one && (
        <>
          {one.type === 'clock' && group(t('Clock', 'الساعة'), (
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={chip(one.data.face !== 'analog')} onClick={() => edit(one.id, { data: { ...one.data, face: 'digital' } })}>{t('Digital', 'رقمية')}</button>
              <button type="button" className={chip(one.data.face === 'analog')} onClick={() => edit(one.id, { data: { ...one.data, face: 'analog' } })}>{t('Analog', 'عقارب')}</button>
              <button type="button" aria-pressed={!!one.data.hour24} className={chip(!!one.data.hour24)} onClick={() => edit(one.id, { data: { ...one.data, hour24: !one.data.hour24 } })}>24h</button>
              <button type="button" aria-pressed={!!one.data.seconds} className={chip(!!one.data.seconds)} onClick={() => edit(one.id, { data: { ...one.data, seconds: !one.data.seconds } })}>{t('Seconds', 'الثواني')}</button>
            </div>
          ))}
          {group(`${t('Look of', 'شكل')} ${title(one)}`, (
            <>
              {slider(t('Width', 'العرض'), one.w, LIMITS.w[0], LIMITS.w[1], (n) => edit(one.id, { w: n }, `w-${one.id}`))}
              {slider(t('Height', 'الارتفاع'), one.h, LIMITS.h[0], LIMITS.h[1], (n) => edit(one.id, { h: n }, `h-${one.id}`))}
              {colour(t('Background', 'الخلفية'), one.style.bg, (bg) => style({ bg }))}
              {slider(t('Background strength', 'كثافة الخلفية'), one.style.alpha, 0, 100, (alpha) => style({ alpha }))}
              {colour(t('Text', 'النص'), one.style.color, (color) => style({ color }))}
              {colour(t('Highlight', 'لون التمييز'), one.style.accent || '#ffc4d8', (accent) => style({ accent }))}
              {slider(t('Corners', 'استدارة الزوايا'), one.style.radius, 0, 40, (radius) => style({ radius }))}
              {slider(t('Border', 'الإطار'), one.style.border, 0, 4, (border) => style({ border }))}
              {colour(t('Border colour', 'لون الإطار'), one.style.borderColor, (borderColor) => style({ borderColor }))}
              {slider(t('Spacing', 'المسافة الداخلية'), one.style.pad, 4, 32, (pad) => style({ pad }))}
              <div className="flex items-center gap-1.5 text-[11.5px]">
                <span className="me-auto">{t('Letters', 'الخط')}</span>
                {([['default', 'Standard', 'العادي'], ['serif', 'Serif', 'كلاسيكي'], ['mono', 'Mono', 'ثابت']] as const).map(([id, en, ar]) => (
                  <button key={id} type="button" aria-pressed={one.style.font === id} className={chip(one.style.font === id)} onClick={() => style({ font: id })}>{t(en, ar)}</button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" className={button} onClick={() => edit(one.id, { style: DEFAULT_STYLE })}>{t('Default look', 'الشكل الأصلي')}</button>
                <button type="button" className={button} onClick={() => change((list) => list.map((o) => ({ ...o, style: one.style })))}><Copy className="me-1 inline h-3 w-3" />{t('Use on all', 'تطبيق على الكل')}</button>
              </div>
              <form
                className="flex gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!name.trim()) return;
                  onNotify(keepWidget(name.trim(), one) ? t('Saved', 'تم الحفظ') : t('There is not enough room for that.', 'لا توجد مساحة كافية لذلك.'));
                  setSaved(savedWidgets());
                  setName('');
                }}
              >
                <input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder={t('Name to save it as', 'اسم للحفظ')} aria-label={t('Name to save it as', 'اسم للحفظ')} className="vyron-inner-surface h-8 min-w-0 flex-1 rounded-lg px-3 text-[11.5px] outline-none" />
                <button type="submit" className={button} disabled={!name.trim()}>{t('Save', 'حفظ')}</button>
              </form>
            </>
          ))}
        </>
      )}
    </aside>
  );
}
