/** The visual builder: add parts, drag them, change them. No code needed. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Copy, Redo2, Trash2, Undo2 } from 'lucide-react';
import { DefView, ICON } from './DefView';
import type { Value } from './expr';
import { ICONS, LIMIT, PERMISSIONS, blank, check, neededPermissions, type Action, type Element, type ElementType, type WidgetDef } from './format';
import { component, freeId, save, useComponents } from './library';
import { TEMPLATES } from './templates';
import { button, card, chip, heading, hint, input, type StudioProps } from './ui';

const NAMES: Record<ElementType, [string, string]> = {
  text: ['Text', 'نص'], image: ['Picture', 'صورة'], icon: ['Icon', 'أيقونة'], button: ['Button', 'زر'], shape: ['Shape', 'شكل'], graph: ['Graph', 'رسم بياني'],
  progress: ['Progress', 'مؤشر تقدم'], clock: ['Clock', 'ساعة'], toggle: ['Checkbox', 'مربع اختيار'], slider: ['Slider', 'شريط تمرير'], use: ['My component', 'مكوّن من صنعي'],
};

const START: Record<ElementType, Partial<Element>> = {
  text: { w: 140, h: 32, text: 'Text', size: 18 },
  image: { w: 80, h: 80, radius: 12 },
  icon: { w: 40, h: 40, icon: 'star' },
  button: { w: 100, h: 34, text: 'Add', action: { do: 'add', var: 'count', by: 1 } },
  shape: { w: 100, h: 60, shape: 'rect', radius: 12, alpha: 30 },
  graph: { w: 200, h: 70, value: 'cpu', max: 100 },
  progress: { w: 200, h: 12, value: 'ram', max: 100 },
  clock: { w: 180, h: 60, size: 40, hour24: true },
  toggle: { w: 140, h: 30, text: 'Done', var: 'done' },
  slider: { w: 180, h: 26, var: 'level', min: 0, max: 100 },
  use: { w: 130, h: 90 },
};

/** A picture made small enough to travel inside the widget. */
async function shrink(file: File): Promise<string | null> {
  if (file.size > 12_000_000) return null;
  try {
    const image = await createImageBitmap(file);
    for (const edge of [480, 320, 200]) {
      const scale = Math.min(1, edge / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/webp', 0.85);
      if (data.length <= LIMIT.image) return data;
    }
  } catch {
    return null;
  }
  return null;
}

export function Builder({ draft, onDraft, past, future, onUndo, onRedo, t, locale, accent, onNotify }: StudioProps & {
  draft: WidgetDef;
  onDraft: (next: WidgetDef, step?: string) => void;
  past: boolean;
  future: boolean;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const all = useComponents();
  const [picked, setPicked] = useState<string | null>(null);
  const [vars, setVars] = useState<Record<string, Value>>({});
  const one = draft.elements.find((e) => e.id === picked);
  const area = useRef<HTMLDivElement>(null);
  const zoom = Math.min(2, Math.max(1, Math.floor((440 / draft.width) * 4) / 4));

  // In the visual builder the permissions follow what is on the canvas, and are shown.
  const put = (next: WidgetDef, step?: string) => onDraft({ ...next, permissions: neededPermissions(next) }, step);
  const change = (id: string, patch: Partial<Element>, step?: string) => put({ ...draft, elements: draft.elements.map((e) => (e.id === id ? { ...e, ...patch } : e)) }, step);

  const add = (type: ElementType, at?: { x: number; y: number }) => {
    if (draft.elements.length >= LIMIT.elements) return onNotify(t('That is as many parts as fit.', 'وصلت إلى الحد الأقصى من العناصر.'));
    const more = { ...START[type] };
    let next = draft;
    const needs = type === 'button' ? ['count', 0] : type === 'toggle' ? ['done', false] : type === 'slider' ? ['level', 50] : null;
    if (needs && !(String(needs[0]) in draft.vars)) next = { ...next, vars: { ...next.vars, [needs[0] as string]: needs[1] as Value } };
    if (type === 'use') {
      const other = all.find((c) => c.def.id !== draft.id);
      if (!other) return onNotify(t('Save another component first.', 'احفظ مكوّناً آخر أولاً.'));
      more.component = other.def.id;
    }
    let n = draft.elements.length + 1;
    while (draft.elements.some((e) => e.id === `e${n}-${type}`)) n++;
    const w = more.w!;
    const h = more.h!;
    const element = { id: `e${n}-${type}`, type, x: Math.round(at?.x ?? Math.max(0, (draft.width - w) / 2)), y: Math.round(at?.y ?? Math.max(0, (draft.height - h) / 2)), ...more, w, h } as Element;
    put({ ...next, elements: [...next.elements, element] });
    setPicked(element.id);
  };

  const drag = (e: React.PointerEvent, el: Element, how: 'move' | 'size') => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setPicked(el.id);
    const from = { x: e.clientX, y: e.clientY };
    const step = `drag-${el.id}-${Date.now()}`;
    const snap = (v: number) => Math.round(v / 2) * 2;
    const move = (m: PointerEvent) => {
      const dx = (m.clientX - from.x) / zoom;
      const dy = (m.clientY - from.y) / zoom;
      change(el.id, how === 'move'
        ? { x: snap(Math.max(0, Math.min(draft.width - el.w, el.x + dx))), y: snap(Math.max(0, Math.min(draft.height - el.h, el.y + dy))) }
        : { w: snap(Math.max(8, Math.min(720, el.w + dx))), h: snap(Math.max(2, Math.min(640, el.h + dy))) }, step);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      const nudge = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') (e.shiftKey ? onRedo : onUndo)();
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') onRedo();
      else if (one && e.key === 'Delete') put({ ...draft, elements: draft.elements.filter((x) => x.id !== one.id) });
      else if (one && nudge) change(one.id, { x: one.x + nudge[0], y: one.y + nudge[1] }, `nudge-${one.id}`);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });

  const field = (label: string, control: ReactNode) => (
    <label className="flex items-center gap-2 text-[11.5px]"><span className="w-20 shrink-0">{label}</span>{control}</label>
  );
  const number = (label: string, value: number, use: (n: number) => void) =>
    field(label, <input type="number" className={input} value={value} onChange={(e) => e.target.value !== '' && use(Number(e.target.value))} />);
  // Committed when the person is done, so a half-typed number is not pushed into range.
  const size = (label: string, value: number, min: number, max: number, use: (n: number) => void) => {
    const commit = (e: { currentTarget: HTMLInputElement }) => {
      const n = Number(e.currentTarget.value);
      if (Number.isFinite(n) && n !== value) use(Math.max(min, Math.min(max, Math.round(n))));
    };
    return field(label, <input key={value} type="number" className={input} defaultValue={value} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit(e)} />);
  };
  const text = (label: string, value: string, use: (s: string) => void) => field(label, <input className={input} dir="ltr" value={value} onChange={(e) => use(e.target.value)} />);
  const select = (label: string, value: string, options: (readonly [string, string])[], use: (s: string) => void) =>
    field(label, <select className={input} value={value} onChange={(e) => use(e.target.value)}>{options.map(([v, name]) => <option key={v} value={v} className="bg-neutral-900 text-white">{name}</option>)}</select>);
  const step = (key: string) => `${picked}-${key}`;

  const problems = check(draft).errors;
  const varNames = Object.keys(draft.vars);

  const properties = one && (
    <div className={card}>
      <h3 className={heading}>{t(...NAMES[one.type])}</h3>
      <div className="grid grid-cols-2 gap-1.5 [&_label>span]:w-9">
        {number('X', one.x, (x) => change(one.id, { x }, step('x')))}
        {number('Y', one.y, (y) => change(one.id, { y }, step('y')))}
        {number(t('Width', 'العرض'), one.w, (w) => change(one.id, { w }, step('w')))}
        {number(t('Height', 'الارتفاع'), one.h, (h) => change(one.id, { h }, step('h')))}
      </div>
      {['text', 'button', 'toggle'].includes(one.type) && text(t('Words', 'الكلام'), one.text ?? '', (v) => change(one.id, { text: v }, step('text')))}
      {one.type === 'text' && <p className={hint}>{t('Braces show a live value: {time}, {cpu}%', 'الأقواس تعرض قيمة حية: {time} و {cpu}%')}</p>}
      {(one.type === 'graph' || one.type === 'progress') && text(t('Value', 'القيمة'), one.value ?? '', (v) => change(one.id, { value: v }, step('value')))}
      {(one.type === 'graph' || one.type === 'progress' || one.type === 'slider') && number(t('Highest', 'الأعلى'), one.max ?? 100, (max) => change(one.id, { max }, step('max')))}
      {['text', 'button', 'clock'].includes(one.type) && number(t('Letter size', 'حجم الخط'), one.size ?? 14, (size) => change(one.id, { size }, step('size')))}
      {['text', 'icon', 'button', 'shape', 'graph', 'progress', 'clock', 'toggle', 'slider'].includes(one.type) && field(t('Colour', 'اللون'), <input type="color" value={one.color ?? '#ffffff'} onChange={(e) => change(one.id, { color: e.target.value }, step('color'))} className="h-7 w-10 cursor-pointer border-0 bg-transparent p-0" />)}
      {['image', 'button', 'shape'].includes(one.type) && number(t('Corners', 'الزوايا'), one.radius ?? 0, (radius) => change(one.id, { radius }, step('radius')))}
      {['image', 'button', 'shape'].includes(one.type) && number(t('Strength %', 'الكثافة %'), one.alpha ?? 100, (alpha) => change(one.id, { alpha }, step('alpha')))}
      {one.type === 'text' && select(t('Line up', 'المحاذاة'), one.align ?? 'start', [['start', t('Start', 'البداية')], ['center', t('Middle', 'الوسط')], ['end', t('End', 'النهاية')]], (v) => change(one.id, { align: v as Element['align'] }))}
      {one.type === 'text' && <button type="button" aria-pressed={!!one.bold} className={chip(!!one.bold)} onClick={() => change(one.id, { bold: !one.bold })}>{t('Bold', 'عريض')}</button>}
      {one.type === 'shape' && select(t('Shape', 'الشكل'), one.shape ?? 'rect', [['rect', t('Box', 'مستطيل')], ['circle', t('Circle', 'دائرة')], ['line', t('Line', 'خط')]], (v) => change(one.id, { shape: v as Element['shape'] }))}
      {one.type === 'progress' && select(t('Style', 'النمط'), one.style ?? 'bar', [['bar', t('Bar', 'شريط')], ['ring', t('Ring', 'حلقة')]], (v) => change(one.id, { style: v as Element['style'] }))}
      {one.type === 'clock' && (
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={chip(one.face === 'analog')} onClick={() => change(one.id, { face: one.face === 'analog' ? 'digital' : 'analog' })}>{t('Analog', 'عقارب')}</button>
          <button type="button" aria-pressed={!!one.hour24} className={chip(!!one.hour24)} onClick={() => change(one.id, { hour24: !one.hour24 })}>24h</button>
          <button type="button" aria-pressed={!!one.seconds} className={chip(!!one.seconds)} onClick={() => change(one.id, { seconds: !one.seconds })}>{t('Seconds', 'الثواني')}</button>
        </div>
      )}
      {one.type === 'icon' && (
        <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto">
          {ICONS.map((name) => {
            const Art = ICON[name];
            return <button key={name} type="button" aria-label={name} aria-pressed={one.icon === name} onClick={() => change(one.id, { icon: name })} className={`${chip(one.icon === name)} grid w-8 place-items-center !px-0`}><Art className="h-3.5 w-3.5" /></button>;
          })}
        </div>
      )}
      {one.type === 'image' && field(t('Picture', 'الصورة'), <input type="file" accept="image/png,image/jpeg,image/webp" className="min-w-0 text-[11px]" onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        const src = await shrink(file);
        if (src) change(one.id, { src });
        else onNotify(t('That picture cannot be used.', 'لا يمكن استخدام هذه الصورة.'));
      }} />)}
      {(one.type === 'toggle' || one.type === 'slider') && select(t('Keeps in', 'يحفظ في'), one.var ?? '', varNames.map((v) => [v, v]), (v) => change(one.id, { var: v }))}
      {one.type === 'use' && select(t('Component', 'المكوّن'), one.component ?? '', all.filter((c) => c.def.id !== draft.id).map((c) => [c.def.id, c.def.name]), (v) => change(one.id, { component: v }))}
      {(one.type === 'button' || one.type === 'icon') && (
        <>
          {select(t('When clicked', 'عند النقر'), one.action?.do ?? '', [...(one.type === 'icon' ? [['', t('Nothing', 'لا شيء')] as const] : []), ['add', t('Count up or down', 'عدّ للأعلى أو الأسفل')], ['toggle', t('Switch on and off', 'تشغيل وإيقاف')], ['set', t('Set a value', 'تعيين قيمة')], ['media', t('Media key', 'زر وسائط')]], (kind) => {
            const name = varNames[0] ?? 'count';
            const action: Action | undefined = kind === 'add' ? { do: 'add', var: name, by: 1 } : kind === 'toggle' ? { do: 'toggle', var: name } : kind === 'set' ? { do: 'set', var: name, value: '0' } : kind === 'media' ? { do: 'media', key: 'play' } : undefined;
            const vars = action && action.do !== 'media' && !(name in draft.vars) ? { ...draft.vars, [name]: 0 } : draft.vars;
            put({ ...draft, vars, elements: draft.elements.map((e) => (e.id === one.id ? { ...e, action } : e)) });
          })}
          {one.action && one.action.do !== 'media' && select(t('Value', 'القيمة'), one.action.var, varNames.map((v) => [v, v]), (v) => change(one.id, { action: { ...(one.action as Exclude<Action, { do: 'media' }>), var: v } }))}
          {one.action?.do === 'add' && number(t('By', 'بمقدار'), one.action.by, (by) => change(one.id, { action: { ...(one.action as Extract<Action, { do: 'add' }>), by } }, step('by')))}
          {one.action?.do === 'set' && text(t('To', 'إلى'), one.action.value, (value) => change(one.id, { action: { ...(one.action as Extract<Action, { do: 'set' }>), value } }, step('to')))}
          {one.action?.do === 'media' && select(t('Key', 'الزر'), one.action.key, [['play', t('Play or pause', 'تشغيل أو إيقاف')], ['next', t('Next', 'التالي')], ['prev', t('Previous', 'السابق')]], (key) => change(one.id, { action: { do: 'media', key: key as 'play' } }))}
        </>
      )}
      {text(t('Show if', 'يظهر إذا'), one.show ?? '', (v) => change(one.id, { show: v || undefined }, step('show')))}
      <div className="flex gap-1.5">
        {([[t('Forward', 'للأمام'), ArrowUp, 1], [t('Back', 'للخلف'), ArrowDown, -1]] as const).map(([name, Art, by]) => (
          <button key={name} type="button" aria-label={name} title={name} className={button} onClick={() => {
            const list = [...draft.elements];
            const i = list.findIndex((x) => x.id === one.id);
            const j = Math.max(0, Math.min(list.length - 1, i + by));
            [list[i], list[j]] = [list[j], list[i]];
            put({ ...draft, elements: list });
          }}><Art className="h-3.5 w-3.5" /></button>
        ))}
        <button type="button" aria-label={t('Copy part', 'نسخ العنصر')} className={button} onClick={() => {
          if (draft.elements.length >= LIMIT.elements) return;
          const id = `e${Date.now().toString(36)}`;
          put({ ...draft, elements: [...draft.elements, { ...one, id, x: one.x + 10, y: one.y + 10 }] });
          setPicked(id);
        }}><Copy className="h-3.5 w-3.5" /></button>
        <button type="button" aria-label={t('Delete part', 'حذف العنصر')} className={button} onClick={() => put({ ...draft, elements: draft.elements.filter((x) => x.id !== one.id) })}><Trash2 className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[180px_1fr_270px]">
      <div className="flex flex-col gap-3">
        <div className={card}>
          <h3 className={heading}>{t('Add', 'أضف')}</h3>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(NAMES) as ElementType[]).map((type) => (
              <button key={type} type="button" draggable onDragStart={(e) => e.dataTransfer.setData('application/x-vyron-part', type)} onClick={() => add(type)} className={button}>{t(...NAMES[type])}</button>
            ))}
          </div>
        </div>
        <div className={card}>
          <h3 className={heading}>{t('Start from', 'ابدأ من')}</h3>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={button} onClick={() => { onDraft(blank(freeId('widget'), t('My widget', 'أداتي'))); setPicked(null); }}>{t('Empty', 'فارغ')}</button>
            {TEMPLATES.map((d) => (
              <button key={d.id} type="button" className={button} data-no-translate onClick={() => { onDraft({ ...d, id: freeId(d.id), author: '' }); setPicked(null); setVars({}); }}>{d.name}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex min-w-0 flex-col items-center gap-2">
        <div className="flex w-full flex-wrap items-center gap-1.5">
          <input className={`${input} !w-44`} value={draft.name} maxLength={40} aria-label={t('Widget name', 'اسم الأداة')} dir="auto" onChange={(e) => onDraft({ ...draft, name: e.target.value }, 'name')} />
          <button type="button" className={button} disabled={!past} aria-label={t('Undo', 'تراجع')} onClick={onUndo}><Undo2 className="h-3.5 w-3.5" /></button>
          <button type="button" className={button} disabled={!future} aria-label={t('Redo', 'إعادة')} onClick={onRedo}><Redo2 className="h-3.5 w-3.5" /></button>
          <button type="button" className={`${button} vyron-accent-soft vyron-accent-ring ms-auto`} onClick={() => onNotify(save(draft) ? t('Saved. Add it from Widgets.', 'تم الحفظ. أضفها من «الأدوات».') : problems.length ? `${problems[0].at}: ${problems[0].message}` : t('There is not enough room for that.', 'لا توجد مساحة كافية لذلك.'))}>
            {component(draft.id) ? t('Save changes', 'حفظ التغييرات') : t('Save widget', 'حفظ الأداة')}
          </button>
        </div>
        <div className="max-h-[60vh] w-full overflow-auto rounded-2xl p-4" style={{ background: 'repeating-conic-gradient(#2a2d3a 0 25%, #232633 0 50%) 0 0 / 22px 22px' }}>
          <div
            ref={area}
            data-canvas
            dir="ltr"
            className="relative mx-auto rounded-[22px] border border-white/15 text-white"
            style={{ width: draft.width * zoom, height: draft.height * zoom, background: 'rgba(16,18,28,0.6)' }}
            onPointerDown={() => setPicked(null)}
            onDragOver={(e) => e.dataTransfer.types.includes('application/x-vyron-part') && e.preventDefault()}
            onDrop={(e) => {
              const type = e.dataTransfer.getData('application/x-vyron-part') as ElementType;
              if (!(type in NAMES)) return;
              e.preventDefault();
              const box = area.current!.getBoundingClientRect();
              add(type, { x: (e.clientX - box.left) / zoom - START[type].w! / 2, y: (e.clientY - box.top) / zoom - START[type].h! / 2 });
            }}
          >
            <div className="pointer-events-none h-full w-full" inert>
              <DefView def={draft} vars={vars} onVars={setVars} active locale={locale} accent={accent} />
            </div>
            {draft.elements.map((e) => (
              <div key={e.id} data-part={e.type} onPointerDown={(x) => drag(x, e, 'move')} className="absolute cursor-move rounded-md border border-dashed border-white/25 hover:border-white/60" style={{ left: e.x * zoom, top: e.y * zoom, width: e.w * zoom, height: Math.max(8, e.h * zoom), ...(picked === e.id && { borderStyle: 'solid', borderColor: accent, borderWidth: 2 }) }}>
                {picked === e.id && <span data-part-resize onPointerDown={(x) => drag(x, e, 'size')} className="absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize rounded-sm bg-white" />}
              </div>
            ))}
          </div>
        </div>
        <div className="grid w-full grid-cols-2 gap-1.5">
          {size(t('Canvas width', 'عرض اللوحة'), draft.width, 120, 720, (width) => onDraft({ ...draft, width }))}
          {size(t('Canvas height', 'ارتفاع اللوحة'), draft.height, 90, 640, (height) => onDraft({ ...draft, height }))}
        </div>
        {problems.length > 0 && <p role="alert" className="w-full text-[11.5px] text-amber-300" dir="ltr">{problems[0].at}: {problems[0].message}</p>}
      </div>

      <div className="flex flex-col gap-3">
        {properties || <p className={`${card} ${hint}`}>{t('Click a part to change it. Drag parts to move them.', 'انقر على عنصر لتعديله. اسحب العناصر لتحريكها.')}</p>}
        <div className={card}>
          <h3 className={heading}>{t('Kept values', 'القيم المحفوظة')}</h3>
          {varNames.map((name) => (
            <div key={name} className="flex items-center gap-1.5">
              <span className="w-20 truncate text-[11.5px]" data-no-translate>{name}</span>
              <input className={input} aria-label={name} dir="ltr" value={String(draft.vars[name])} onChange={(e) => {
                const raw = e.target.value;
                const value = raw === 'true' || raw === 'false' ? raw === 'true' : raw.trim() !== '' && Number.isFinite(Number(raw)) ? Number(raw) : raw;
                onDraft({ ...draft, vars: { ...draft.vars, [name]: value } }, `var-${name}`);
              }} />
            </div>
          ))}
          <form className="flex gap-1.5" onSubmit={(e) => {
            e.preventDefault();
            const box = e.currentTarget.elements.namedItem('name') as HTMLInputElement;
            const name = box.value.trim();
            if (!/^[A-Za-z_]\w{0,23}$/.test(name) || name in draft.vars) return;
            onDraft({ ...draft, vars: { ...draft.vars, [name]: 0 } });
            box.value = '';
          }}>
            <input name="name" className={input} dir="ltr" placeholder={t('New value name', 'اسم قيمة جديدة')} />
            <button type="submit" className={button}>+</button>
          </form>
        </div>
        <div className={card}>
          <h3 className={heading}>{t('This widget will ask to', 'ستطلب هذه الأداة')}</h3>
          {draft.permissions.length ? draft.permissions.map((p) => <span key={p} className="text-[11.5px]">• {t(...PERMISSIONS[p])}</span>) : <span className={hint}>{t('Nothing', 'لا شيء')}</span>}
        </div>
      </div>
    </div>
  );
}
