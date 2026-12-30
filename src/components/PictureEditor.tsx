import { FlipHorizontal2, FlipVertical2, RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';

const LONGEST = 2560; // enough for a large screen, small enough to load quickly
const MOST_PIXELS = 40_000_000; // a tiny file can claim a size that would take all the memory
const WHOLE = { x: 0, y: 0, w: 1, h: 1 };
const PLAIN = { brightness: 100, contrast: 100, saturation: 100, opacity: 100, sharpness: 0, hue: 0, warmth: 0 };

/** Sharpens edges and warms or cools the colours, pixel by pixel. */
function finish(ctx: CanvasRenderingContext2D, w: number, h: number, sharpness: number, warmth: number) {
  if (!sharpness && !warmth) return;
  const image = ctx.getImageData(0, 0, w, h);
  const d = image.data;
  const from = new Uint8ClampedArray(d);
  const k = sharpness / 100;
  const row = w * 4;
  for (let i = 0; i < d.length; i += 4) {
    const inner = k && i >= row && i < d.length - row && i % row && (i + 4) % row;
    for (let c = 0; c < 3; c++) {
      const p = i + c;
      d[p] = from[p] + (inner ? k * (4 * from[p] - from[p - 4] - from[p + 4] - from[p - row] - from[p + row]) * 0.5 : 0) + (c === 0 ? warmth * 0.5 : c === 2 ? -warmth * 0.5 : 0);
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** The chosen picture: crop, size, turn and tone it, then say what it is for. The original is never changed. */
export function PictureEditor({ data, windows, lang, accent, onUse, onClose }: {
  data: string;
  windows: boolean;
  lang: 'en' | 'ar';
  accent: string;
  onUse: (action: 'workspace' | 'wallpaper' | 'save', result: string, style: string, size: { w: number; h: number }) => void;
  onClose: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0); // quarter turns to the right
  const [flip, setFlip] = useState({ x: false, y: false });
  const [tone, setTone] = useState(PLAIN);
  const [gray, setGray] = useState(false);
  const [scale, setScale] = useState(1);
  const [crop, setCrop] = useState(WHOLE); // fractions of what is seen
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [style, setStyle] = useState('fill');
  const ar = lang === 'ar';
  const say = (en: string, arabic: string) => (ar ? arabic : en);

  const reset = () => {
    setTurn(0);
    setFlip({ x: false, y: false });
    setTone(PLAIN);
    setGray(false);
    setScale(1);
    setCrop(WHOLE);
  };

  useEffect(() => {
    setImage(null);
    setFailed(false);
    reset();
    const next = new Image();
    next.onload = () => (next.naturalWidth * next.naturalHeight > MOST_PIXELS ? setFailed(true) : setImage(next));
    next.onerror = () => setFailed(true);
    next.src = data;
  }, [data]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx || !image) return;
    const fit = Math.min(1, LONGEST / Math.max(image.naturalWidth, image.naturalHeight));
    const w = Math.round(image.naturalWidth * fit);
    const h = Math.round(image.naturalHeight * fit);
    const sideways = turn % 2 === 1;
    el.width = sideways ? h : w;
    el.height = sideways ? w : h;
    ctx.filter = `brightness(${tone.brightness}%) contrast(${tone.contrast}%) saturate(${tone.saturation}%) grayscale(${gray ? 1 : 0}) hue-rotate(${tone.hue}deg)`;
    ctx.globalAlpha = tone.opacity / 100;
    ctx.translate(el.width / 2, el.height / 2);
    ctx.scale(flip.x ? -1 : 1, flip.y ? -1 : 1); // flips what is seen, after the turn
    ctx.rotate((turn * Math.PI) / 2);
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
    finish(ctx, el.width, el.height, tone.sharpness, tone.warmth);
  }, [image, turn, flip, tone, gray]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  // Turning what is seen: a sideways flip becomes an upside-down one, and the other way round.
  const turnBy = (quarters: number) => {
    setTurn((t) => (t + quarters) % 4);
    setFlip((f) => ({ x: f.y, y: f.x }));
    setCrop(WHOLE);
  };

  const at = (e: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    return { x: Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)), y: Math.max(0, Math.min(1, (e.clientY - box.top) / box.height)) };
  };
  const select = (e: PointerEvent) => {
    if (!drag) return;
    const to = at(e);
    const next = { x: Math.min(drag.x, to.x), y: Math.min(drag.y, to.y), w: Math.abs(to.x - drag.x), h: Math.abs(to.y - drag.y) };
    if (next.w > 0.03 && next.h > 0.03) setCrop(next);
  };

  const result = (action: 'workspace' | 'wallpaper' | 'save') => {
    const from = canvas.current;
    if (!from) return;
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(from.width * crop.w * scale));
    out.height = Math.max(1, Math.round(from.height * crop.h * scale));
    out.getContext('2d')!.drawImage(from, from.width * crop.x, from.height * crop.y, from.width * crop.w, from.height * crop.h, 0, 0, out.width, out.height);
    // PNG only when the picture is see-through; JPEG has no transparency.
    const made = tone.opacity < 100 ? out.toDataURL('image/png') : out.toDataURL('image/jpeg', 0.95);
    onUse(action, made, style, { w: out.width, h: out.height });
  };

  const tools = [
    { label: say('Turn left', 'تدوير لليسار'), Icon: RotateCcw, run: () => turnBy(3) },
    { label: say('Turn right', 'تدوير لليمين'), Icon: RotateCw, run: () => turnBy(1) },
    { label: say('Flip sideways', 'قلب أفقي'), Icon: FlipHorizontal2, run: () => { setFlip((f) => ({ ...f, x: !f.x })); setCrop(WHOLE); } },
    { label: say('Flip upside down', 'قلب عمودي'), Icon: FlipVertical2, run: () => { setFlip((f) => ({ ...f, y: !f.y })); setCrop(WHOLE); } },
    { label: say('Reset', 'إعادة'), Icon: Undo2, run: reset },
  ];
  const sliders = [
    ['brightness', say('Brightness', 'السطوع'), 20, 180],
    ['contrast', say('Contrast', 'التباين'), 20, 180],
    ['saturation', say('Saturation', 'التشبع'), 0, 200],
    ['opacity', say('Opacity', 'العتامة'), 15, 100],
    ['sharpness', say('Sharpness', 'الوضوح (الحدة)'), 0, 100],
    ['hue', say('Change colours', 'تغيير الألوان'), -180, 180],
    ['warmth', say('Warmth', 'دفء اللون'), -60, 60],
  ] as const;
  const field = 'vyron-inner-surface vyron-text-primary h-8 rounded-full px-2 text-[11.5px]';
  const action = 'vyron-inner-surface vyron-text-primary h-9 cursor-pointer rounded-full px-4 text-[12px] disabled:opacity-40';
  const whole = crop === WHOLE;

  return (
    <div dir={ar ? 'rtl' : 'ltr'} role="dialog" aria-modal="true" aria-label={say('Adjust the picture', 'تعديل الصورة')} className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4">
      <div className="vyron-glass relative flex max-h-full w-[min(760px,100%)] flex-col items-center gap-2.5 overflow-y-auto rounded-2xl p-4">
        <span className="vyron-text-primary text-[14px] font-semibold">{say('Adjust the picture', 'تعديل الصورة')}</span>
        {failed ? (
          <p className="vyron-text-muted py-8 text-[12px]">{say('That picture could not be read.', 'تعذّر قراءة هذه الصورة.')}</p>
        ) : (
          <div
            dir="ltr"
            className="relative shrink-0 cursor-crosshair touch-none"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag(at(e));
            }}
            onPointerMove={select}
            onPointerUp={() => setDrag(null)}
          >
            <canvas ref={canvas} data-vyron-preview className="block max-h-[44vh] max-w-full rounded-lg" />
            {!whole && (
              <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg">
                <div data-vyron-crop className="absolute border border-dashed border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.6)]" style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }} />
              </div>
            )}
          </div>
        )}
        <span className="vyron-text-muted text-[11px]">{say('Drag on the picture to crop it.', 'اسحب على الصورة لقصها.')}</span>
        <div className="flex flex-wrap justify-center gap-1.5">
          {tools.map(({ label, Icon, run }) => (
            <button key={label} type="button" onClick={run} disabled={!image} className="vyron-inner-surface vyron-inner-hover vyron-text-primary flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11.5px] disabled:opacity-40">
              <Icon className="h-4 w-4" style={{ color: accent }} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="grid w-full max-w-[560px] grid-cols-2 gap-x-4 gap-y-1">
          {sliders.map(([key, label, min, max]) => (
            <label key={key} className="vyron-text-primary flex items-center gap-2 text-[11px]">
              <span className="w-20 shrink-0">{label}</span>
              <input type="range" min={min} max={max} value={tone[key]} disabled={!image} onChange={(e) => setTone((t) => ({ ...t, [key]: Number(e.target.value) }))} className="min-w-0 flex-1" style={{ accentColor: accent }} />
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <label className="vyron-text-primary flex cursor-pointer items-center gap-1.5 text-[11.5px]">
            <input type="checkbox" checked={gray} onChange={(e) => setGray(e.target.checked)} />
            {say('Grayscale', 'أبيض وأسود')}
          </label>
          <label className="vyron-text-primary flex items-center gap-1.5 text-[11.5px]">
            {say('Size', 'الحجم')}
            <select value={scale} onChange={(e) => setScale(Number(e.target.value))} className={field}>
              {[1, 0.75, 0.5, 0.25].map((s) => <option key={s} value={s}>{s * 100}%</option>)}
            </select>
          </label>
          {windows && (
            <label className="vyron-text-primary flex items-center gap-1.5 text-[11.5px]">
              {say('Wallpaper position', 'وضع الخلفية')}
              <select value={style} onChange={(e) => setStyle(e.target.value)} className={field}>
                {[['fill', 'Fill', 'ملء'], ['fit', 'Fit', 'احتواء'], ['stretch', 'Stretch', 'تمديد'], ['center', 'Center', 'توسيط'], ['tile', 'Tile', 'تجانب'], ['span', 'Span', 'امتداد']].map(([v, en, arabic]) => <option key={v} value={v}>{say(en, arabic)}</option>)}
              </select>
            </label>
          )}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" autoFocus disabled={!image} onClick={() => result('workspace')} className="h-9 cursor-pointer rounded-full px-5 text-[12px] font-semibold disabled:opacity-40" style={{ background: accent, color: '#050913' }}>
            {say('Add to desktop workspace', 'أضفها على سطح المكتب')}
          </button>
          <button type="button" disabled={!image} onClick={() => result('wallpaper')} className={action}>{say('Download and set as wallpaper', 'نزّلها واجعلها خلفية')}</button>
          <button type="button" disabled={!image} onClick={() => result('save')} className={action}>{say('Save image locally', 'احفظها على الجهاز')}</button>
          <button type="button" onClick={onClose} className={action}>{say('Cancel', 'إلغاء')}</button>
        </div>
      </div>
    </div>
  );
}
