import { Component, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { GripHorizontal } from 'lucide-react';
import { LIMITS, add, edit, savedWidgets, useWidgets, type Widget, type WidgetData, type WidgetType } from './store';
import { Details, KINDS, type ViewProps } from './views';

export const DRAG_WIDGET = 'application/x-vyron-widget';
const FONTS = { default: undefined, serif: 'Georgia, "Times New Roman", serif', mono: 'Consolas, "Cascadia Mono", "DejaVu Sans Mono", monospace' };

/** One widget that fails shows a way to try again; the others and the program carry on. */
class Fence extends Component<{ children: ReactNode; retry: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex h-full items-center justify-center">
        <button type="button" onClick={() => this.setState({ failed: false })} className="cursor-pointer rounded-full bg-white/15 px-3 py-1.5 text-[12px]">{this.props.retry}</button>
      </div>
    );
  }
}

type Box = Pick<Widget, 'x' | 'y' | 'w' | 'h'>;

function Frame({ widget, editing, locked, selected, onSelect, view, front, onFront }: {
  front: boolean;
  onFront: () => void;
  widget: Widget;
  editing: boolean;
  locked: boolean;
  selected: boolean;
  onSelect: () => void;
  view: Omit<ViewProps, 'widget' | 'set' | 'accent'> & { themeAccent: string };
}) {
  const [live, setLive] = useState<Box | null>(null);
  const { themeAccent, ...shared } = view;
  const kind = KINDS[widget.type];
  const s = widget.style;
  const accent = s.accent || themeAccent;
  const box = live ?? widget;
  // A smaller screen than the one it was placed on: it is shown inside, and the saved place is kept.
  const x = Math.max(0, Math.min(box.x, window.innerWidth - box.w));
  const y = Math.max(0, Math.min(box.y, window.innerHeight - box.h));

  const drag = (e: React.PointerEvent, how: 'move' | 'size') => {
    if (e.button !== 0 || locked) return;
    e.preventDefault();
    e.stopPropagation();
    onSelect();
    const from = { px: e.clientX, py: e.clientY, x, y, w: widget.w, h: widget.h };
    let next: Box = { x, y, w: widget.w, h: widget.h };
    const snap = (v: number) => Math.round(v / 8) * 8;
    const move = (m: PointerEvent) => {
      const dx = m.clientX - from.px;
      const dy = m.clientY - from.py;
      next = how === 'move'
        ? { ...next, x: Math.max(0, Math.min(snap(from.x + dx), window.innerWidth - from.w)), y: Math.max(0, Math.min(snap(from.y + dy), window.innerHeight - from.h)) }
        : { ...next, w: Math.max(LIMITS.w[0], Math.min(LIMITS.w[1], snap(from.w + dx))), h: Math.max(LIMITS.h[0], Math.min(LIMITS.h[1], snap(from.h + dy))) };
      setLive(next);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setLive(null);
      if (next.x !== x || next.y !== y || next.w !== widget.w || next.h !== widget.h) edit(widget.id, next);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const rgb = [1, 3, 5].map((i) => parseInt(s.bg.slice(i, i + 2), 16)).join(', ');
  const edge = [1, 3, 5].map((i) => parseInt(s.borderColor.slice(i, i + 2), 16)).join(', ');
  const set = (data: WidgetData, step?: string) => edit(widget.id, { data: { ...widget.data, ...data } }, step);
  return (
    <section
      data-widget={widget.type}
      onPointerDownCapture={onFront}
      aria-label={shared.t(kind.en, kind.ar)}
      onPointerDown={editing ? (e) => drag(e, 'move') : undefined}
      className={`group/widget pointer-events-auto absolute ${editing ? 'cursor-move' : ''}`}
      style={{ left: x, top: y, width: box.w, height: box.h, zIndex: selected || live ? 2 : front ? 1 : undefined, outline: selected ? `2px solid ${accent}` : undefined, outlineOffset: 3, borderRadius: s.radius }}
    >
      <div
        className={`h-full w-full overflow-hidden ${editing ? 'pointer-events-none' : ''} ${widget.enabled ? '' : 'opacity-50 grayscale'}`}
        inert={!widget.enabled || editing}
        style={{
          containerType: 'size',
          background: `rgba(${rgb}, ${s.alpha / 100})`,
          border: s.border ? `${s.border}px solid rgba(${edge}, 0.22)` : 'none',
          borderRadius: s.radius,
          color: s.color,
          fontFamily: FONTS[s.font],
          padding: s.pad,
          '--w-accent': accent,
        } as CSSProperties}
      >
        <Fence retry={shared.t('This widget stopped. Try again', 'توقفت هذه الأداة. أعد المحاولة')}>
          <kind.View {...shared} widget={widget} active={shared.active && widget.enabled} accent={accent} set={set} />
        </Fence>
      </div>
      {!locked && (
        <>
          {!editing && (
            <button type="button" aria-label={shared.t('Move widget', 'تحريك الأداة')} onPointerDown={(e) => drag(e, 'move')} className="absolute -top-2.5 left-1/2 grid h-5 w-9 -translate-x-1/2 cursor-move place-items-center rounded-full bg-black/75 text-white opacity-0 group-hover/widget:opacity-100">
              <GripHorizontal className="h-3.5 w-3.5" />
            </button>
          )}
          <span aria-hidden="true" data-resize onPointerDown={(e) => drag(e, 'size')} className={`absolute -right-1 -bottom-1 h-4 w-4 cursor-nwse-resize rounded-br-xl border-r-2 border-b-2 border-white/80 ${editing ? '' : 'opacity-0 group-hover/widget:opacity-100'}`} />
        </>
      )}
    </section>
  );
}

/** A free spot: rows from the top left, stepping past the widgets already there. */
export function freeSpot(widgets: Widget[], w: number, h: number) {
  // The middle belongs to the main clock.
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  const clear = (x: number, y: number) => x + w < cx - 290 || x > cx + 290 || y + h < cy - 220 || y > cy + 200;
  const free = (x: number, y: number) => !widgets.some((o) => !o.hidden && x < o.x + o.w + 12 && x + w + 12 > o.x && y < o.y + o.h + 12 && y + h + 12 > o.y);
  // Off the clock first; on a small screen, over the clock rather than over another widget.
  for (const allowed of [clear, () => true])
    for (let y = 24; y + h < window.innerHeight - 16; y += 16)
      for (let x = 24; x + w < window.innerWidth - 340; x += 16) {
        // The dock keeps the middle of the bottom.
        const onDock = y + h > window.innerHeight - 130 && x + w > cx - 220 && x < cx + 220;
        if (!onDock && allowed(x, y) && free(x, y)) return { x, y };
      }
  return { x: 40 + widgets.length * 16, y: 90 + widgets.length * 16 };
}

export function WidgetLayer({ editing, locked, paused, selected, onSelect, ...view }: {
  editing: boolean;
  locked: boolean;
  paused: boolean;
  selected: string | null;
  onSelect: (id: string | null) => void;
} & Pick<ViewProps, 't' | 'locale' | 'apps' | 'onOpenApp' | 'onWeather' | 'onNotify'> & { themeAccent: string }) {
  const { widgets } = useWidgets();
  const [details, setDetails] = useState(false);
  // The widget last touched comes to the front.
  const [front, setFront] = useState('');
  const [hidden, setHidden] = useState(document.hidden);
  const [, setSize] = useState('');

  useEffect(() => {
    const seen = () => setHidden(document.hidden);
    const resized = () => setSize(`${window.innerWidth}x${window.innerHeight}`);
    document.addEventListener('visibilitychange', seen);
    window.addEventListener('resize', resized);
    return () => {
      document.removeEventListener('visibilitychange', seen);
      window.removeEventListener('resize', resized);
    };
  }, []);

  // A widget dragged out of the editor lands where it is let go.
  useEffect(() => {
    if (!editing) return;
    const over = (e: DragEvent) => e.dataTransfer?.types.includes(DRAG_WIDGET) && e.preventDefault();
    const drop = (e: DragEvent) => {
      const wanted = e.dataTransfer?.getData(DRAG_WIDGET);
      if (!wanted) return;
      e.preventDefault();
      const saved = wanted.startsWith('saved:') ? savedWidgets().find((s) => s.name === wanted.slice(6)) : undefined;
      const type = (saved?.type ?? wanted) as WidgetType;
      if (!KINDS[type]) return;
      const size = saved ?? KINDS[type];
      onSelect(add(type, { w: size.w, h: size.h }, { x: e.clientX - size.w / 2, y: e.clientY - 20 }, saved));
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [editing, onSelect]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[20]">
      {widgets.filter((w) => !w.hidden).map((w) => (
        <Frame key={w.id} front={front === w.id} onFront={() => setFront(w.id)} widget={w} editing={editing} locked={locked} selected={editing && selected === w.id} onSelect={() => onSelect(w.id)} view={{ ...view, active: !paused && !hidden, onDetails: () => setDetails(true) }} />
      ))}
      {/* Outside this layer, so it opens above the dock. */}
      {details && createPortal(<Details t={view.t} onClose={() => setDetails(false)} />, document.body)}
    </div>
  );
}

