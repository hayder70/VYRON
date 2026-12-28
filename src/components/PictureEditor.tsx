import { FlipHorizontal2, FlipVertical2, RotateCcw, RotateCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const LONGEST = 2560; // enough for a large screen, small enough to load quickly
const MOST_PIXELS = 40_000_000; // a tiny file can claim a size that would take all the memory

/** The chosen picture, to be turned or flipped before it goes on the desktop. */
export function PictureEditor({ data, lang, accent, onUse, onClose }: {
  data: string;
  lang: 'en' | 'ar';
  accent: string;
  onUse: (jpeg: string) => void;
  onClose: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0); // quarter turns to the right
  const [flip, setFlip] = useState({ x: false, y: false });
  const ar = lang === 'ar';

  useEffect(() => {
    setImage(null);
    setFailed(false);
    setTurn(0);
    setFlip({ x: false, y: false });
    const next = new Image();
    next.onload = () => (next.naturalWidth * next.naturalHeight > MOST_PIXELS ? setFailed(true) : setImage(next));
    next.onerror = () => setFailed(true);
    next.src = data;
  }, [data]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx || !image) return;
    const scale = Math.min(1, LONGEST / Math.max(image.naturalWidth, image.naturalHeight));
    const w = Math.round(image.naturalWidth * scale);
    const h = Math.round(image.naturalHeight * scale);
    const sideways = turn % 2 === 1;
    el.width = sideways ? h : w;
    el.height = sideways ? w : h;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, el.width, el.height);
    ctx.translate(el.width / 2, el.height / 2);
    ctx.scale(flip.x ? -1 : 1, flip.y ? -1 : 1); // flips what is seen, after the turn
    ctx.rotate((turn * Math.PI) / 2);
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
  }, [image, turn, flip]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  // Turning what is seen: a sideways flip becomes an upside-down one, and the other way round.
  const turnBy = (quarters: number) => {
    setTurn((t) => (t + quarters) % 4);
    setFlip((f) => ({ x: f.y, y: f.x }));
  };

  const tools = [
    { label: ar ? 'تدوير لليسار' : 'Turn left', Icon: RotateCcw, run: () => turnBy(3) },
    { label: ar ? 'تدوير لليمين' : 'Turn right', Icon: RotateCw, run: () => turnBy(1) },
    { label: ar ? 'قلب أفقي' : 'Flip sideways', Icon: FlipHorizontal2, run: () => setFlip((f) => ({ ...f, x: !f.x })) },
    { label: ar ? 'قلب عمودي' : 'Flip upside down', Icon: FlipVertical2, run: () => setFlip((f) => ({ ...f, y: !f.y })) },
  ];

  return (
    <div dir={ar ? 'rtl' : 'ltr'} role="dialog" aria-modal="true" aria-label={ar ? 'تعديل الصورة' : 'Adjust the picture'} className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4">
      <div className="vyron-glass relative flex max-h-full w-[min(760px,100%)] flex-col items-center gap-3 rounded-2xl p-4">
        <span className="vyron-text-primary text-[14px] font-semibold">{ar ? 'تعديل الصورة' : 'Adjust the picture'}</span>
        {failed ? (
          <p className="vyron-text-muted py-8 text-[12px]">{ar ? 'تعذّر قراءة هذه الصورة.' : 'That picture could not be read.'}</p>
        ) : (
          <canvas ref={canvas} data-vyron-preview className="max-h-[56vh] max-w-full rounded-lg object-contain" />
        )}
        <div className="flex flex-wrap justify-center gap-1.5">
          {tools.map(({ label, Icon, run }) => (
            <button key={label} type="button" onClick={run} disabled={!image} className="vyron-inner-surface vyron-inner-hover vyron-text-primary flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11.5px] disabled:opacity-40">
              <Icon className="h-4 w-4" style={{ color: accent }} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" autoFocus onClick={() => canvas.current && onUse(canvas.current.toDataURL('image/jpeg', 0.9))} disabled={!image} className="h-9 cursor-pointer rounded-full px-5 text-[12px] font-semibold disabled:opacity-40" style={{ background: accent, color: '#050913' }}>
            {ar ? 'ضعها على سطح المكتب' : 'Put on desktop'}
          </button>
          <button type="button" onClick={onClose} className="vyron-inner-surface vyron-text-primary h-9 cursor-pointer rounded-full px-5 text-[12px]">
            {ar ? 'إلغاء' : 'Cancel'}
          </button>
        </div>
      </div>
    </div>
  );
}
