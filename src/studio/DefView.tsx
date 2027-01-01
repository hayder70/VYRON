/** Draws a widget definition. The same renderer is used on the desktop and in the Studio preview. */
import { uiLocale } from '../i18n/runtime';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { BatteryMedium, Bell, BookOpen, Calendar, Check, Clock, Cloud, Coffee, Cpu, Flag, Folder, HardDrive, Heart, Home, Leaf, MemoryStick, Minus, Moon, Music, Pause, Play, Plus, SkipBack, SkipForward, Star, Sun, Wifi, Zap } from 'lucide-react';
import { useBattery, useFigures, useNow, type Metric } from '../widgets/system';
import { evaluate, template, type Scope, type Value } from './expr';
import { LIMIT, type Action, type Element, type IconName, type WidgetDef } from './format';
import { component } from './library';

export const ICON: Record<IconName, typeof Star> = {
  star: Star, heart: Heart, sun: Sun, moon: Moon, cloud: Cloud, bell: Bell, clock: Clock, calendar: Calendar, check: Check, plus: Plus, minus: Minus,
  play: Play, pause: Pause, next: SkipForward, prev: SkipBack, cpu: Cpu, memory: MemoryStick, disk: HardDrive, wifi: Wifi, battery: BatteryMedium,
  music: Music, folder: Folder, home: Home, zap: Zap, flag: Flag, coffee: Coffee, book: BookOpen, leaf: Leaf,
};

const METRIC: Record<string, Metric> = { 'system.cpu': 'cpu', 'system.ram': 'ram', 'system.gpu': 'gpu', 'system.storage': 'storage', 'system.net': 'net' };

/** Only what the widget has permission for is read at all. */
function useValues(permissions: string[], active: boolean, seconds: boolean, locale: string, test?: Record<string, Value>): Record<string, Value> {
  const now = useNow(seconds ? 'second' : 'minute', active);
  const metrics = test ? [] : permissions.flatMap((p) => (METRIC[p] ? [METRIC[p]] : []));
  const f = useFigures(metrics, active && metrics.length > 0);
  const power = useBattery(active && !test && permissions.includes('system.battery'));
  const values: Record<string, Value> = {
    hour: now.getHours(), minute: now.getMinutes(), second: now.getSeconds(), day: now.getDate(), month: now.getMonth() + 1, year: now.getFullYear(),
    time: now.toLocaleTimeString(uiLocale(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
    weekday: now.toLocaleDateString(locale, { weekday: 'long' }),
    date: now.toLocaleDateString(locale, { day: 'numeric', month: 'long' }),
  };
  const may = (p: string) => permissions.includes(p);
  if (may('system.cpu')) values.cpu = f.cpu?.percent ?? null;
  if (may('system.ram')) values.ram = f.ram?.total ? Math.round((100 * f.ram.used) / f.ram.total) : null;
  if (may('system.gpu')) values.gpu = f.gpu?.percent ?? null;
  if (may('system.storage')) values.disk = f.storage?.[0]?.total ? Math.round((100 * f.storage[0].used) / f.storage[0].total) : null;
  if (may('system.net')) {
    values.down = f.net?.down ?? null;
    values.up = f.net?.up ?? null;
  }
  if (may('system.battery')) {
    values.battery = power ? Math.round(power.level * 100) : null;
    values.charging = power ? power.charging : null;
  }
  if (test) for (const [name, v] of Object.entries(test)) if (name in values || ['cpu', 'ram', 'gpu', 'disk', 'down', 'up', 'battery', 'charging'].includes(name)) values[name] = v;
  // Test values still obey permissions, so the preview shows what the desktop will.
  if (test) for (const [name, p] of [['cpu', 'system.cpu'], ['ram', 'system.ram'], ['gpu', 'system.gpu'], ['disk', 'system.storage'], ['down', 'system.net'], ['up', 'system.net'], ['battery', 'system.battery'], ['charging', 'system.battery']]) if (!may(p)) delete values[name];
  return values;
}

function Graph({ value, max, color, active }: { value: Value; max: number; color: string; active: boolean }) {
  const [points, setPoints] = useState<number[]>([]);
  const latest = useRef(value);
  latest.current = value;
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => {
      const v = Number(latest.current);
      if (latest.current !== null && Number.isFinite(v)) setPoints((p) => [...p.slice(-39), v]);
    }, 2000);
    return () => window.clearInterval(id);
  }, [active]);
  const shown = points.length ? points : [Number(value) || 0];
  const top = max > 0 ? max : Math.max(1, ...shown);
  const line = shown.map((v, i) => `${(i / 39) * 100},${40 - Math.max(0, Math.min(1, v / top)) * 38}`).join(' ');
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
      <polyline points={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export interface DefViewProps {
  def: WidgetDef;
  vars: Record<string, Value>;
  onVars: (next: Record<string, Value>) => void;
  active: boolean;
  locale: string;
  /** Used by elements that have no colour of their own. */
  accent: string;
  onMedia?: (key: 'prev' | 'play' | 'next') => void;
  /** Studio preview: these replace the computer's figures. */
  test?: Record<string, Value>;
  /** Studio preview: collects what each expression gives, for debugging. */
  onScope?: (scope: Scope) => void;
  depth?: number;
}

export function DefView(props: DefViewProps) {
  const { def, active, locale, accent, depth = 0 } = props;
  // Redrawn each second only when something on it shows seconds.
  const seconds = def.elements.some((e) => (e.type === 'clock' && e.seconds) || /\bsecond\b/.test(`${e.text ?? ''} ${e.value ?? ''} ${e.show ?? ''}`));
  const values = useValues(def.permissions, active, seconds, locale, props.test);
  const scope: Scope = { values, vars: { ...def.vars, ...props.vars } };
  props.onScope?.(scope);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const fit = () => setScale(Math.min(node.clientWidth / def.width, node.clientHeight / def.height) || 1);
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(node);
    return () => watch.disconnect();
  }, [def.width, def.height]);

  const act = (a: Action) => {
    if (a.do === 'media') return def.permissions.includes('media') ? props.onMedia?.(a.key) : undefined;
    const now = scope.vars[a.var];
    const next = a.do === 'add' ? (Number(now) || 0) + a.by : a.do === 'toggle' ? !now : evaluate(a.value, scope);
    if (next !== null) props.onVars({ ...props.vars, [a.var]: typeof next === 'string' ? next.slice(0, 200) : next });
  };

  const draw = (e: Element): ReactNode => {
    const color = e.color ?? accent;
    const fade = (e.alpha ?? 100) / 100;
    switch (e.type) {
      case 'text':
        return (
          <bdi dir="auto" data-no-translate className="flex h-full w-full items-center overflow-hidden leading-tight whitespace-pre-wrap" style={{ fontSize: e.size ?? 14, color: e.color, fontWeight: e.bold ? 700 : undefined, justifyContent: e.align === 'center' ? 'center' : e.align === 'end' ? 'flex-end' : 'flex-start', textAlign: e.align ?? 'start' }}>
            {template(e.text ?? '', scope)}
          </bdi>
        );
      case 'image':
        return e.src ? <img src={e.src} alt="" draggable={false} className="h-full w-full object-cover" style={{ borderRadius: e.radius, opacity: fade }} /> : <span className="block h-full w-full rounded-lg border border-dashed border-current opacity-40" />;
      case 'icon': {
        const Icon = ICON[e.icon ?? 'star'];
        const art = <Icon className="h-full w-full" style={{ color }} />;
        return e.action ? <button type="button" aria-label={e.icon} onClick={() => act(e.action!)} className="h-full w-full cursor-pointer">{art}</button> : art;
      }
      case 'button':
        return (
          <button type="button" onClick={() => e.action && act(e.action)} className="relative h-full w-full cursor-pointer overflow-hidden" style={{ borderRadius: e.radius ?? 999, fontSize: e.size ?? 13 }}>
            <span className="absolute inset-0" style={{ background: color, opacity: e.alpha === undefined ? 0.28 : fade }} />
            <bdi className="relative" data-no-translate>{template(e.text ?? '', scope)}</bdi>
          </button>
        );
      case 'shape':
        return <span className="block w-full" style={{ height: e.shape === 'line' ? 2 : '100%', background: color, opacity: fade, borderRadius: e.shape === 'circle' ? '50%' : e.radius }} />;
      case 'graph':
        return <Graph value={evaluate(e.value ?? '', scope)} max={e.max ?? 0} color={color} active={active} />;
      case 'progress': {
        const v = Number(evaluate(e.value ?? '', scope)) || 0;
        const part = Math.max(0, Math.min(1, v / (e.max || 100)));
        if (e.style === 'ring')
          return (
            <svg viewBox="0 0 40 40" className="h-full w-full -rotate-90" role="progressbar" aria-valuenow={Math.round(part * 100)}>
              <circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="4" />
              <circle cx="20" cy="20" r="17" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" pathLength="100" strokeDasharray={`${part * 100} 100`} />
            </svg>
          );
        return (
          <span role="progressbar" aria-valuenow={Math.round(part * 100)} className="block h-full w-full overflow-hidden rounded-full bg-white/15">
            <span className="block h-full transition-[width] duration-500" style={{ width: `${part * 100}%`, background: color }} />
          </span>
        );
      }
      case 'clock': {
        const h = Number(values.hour);
        const m = Number(values.minute);
        const s = Number(values.second);
        if (e.face === 'analog') {
          const hand = (turn: number, length: number, width: number) => <line x1="50" y1="50" x2={50 + length * Math.sin(turn * 2 * Math.PI)} y2={50 - length * Math.cos(turn * 2 * Math.PI)} stroke={color} strokeWidth={width} strokeLinecap="round" />;
          return (
            <svg viewBox="0 0 100 100" className="h-full w-full" role="timer">
              <circle cx="50" cy="50" r="47" fill="none" stroke="currentColor" strokeOpacity="0.25" />
              {hand(((h % 12) + m / 60) / 12, 24, 4)}
              {hand(m / 60, 36, 2.4)}
              {e.seconds && hand(s / 60, 40, 0.8)}
            </svg>
          );
        }
        const two = (n: number) => String(n).padStart(2, '0');
        return (
          <span dir="ltr" role="timer" className="flex h-full w-full items-center justify-center font-light tabular-nums" style={{ fontSize: e.size ?? 40, color: e.color }}>
            {two(e.hour24 ? h : h % 12 || 12)}:{two(m)}{e.seconds ? `:${two(s)}` : ''}
          </span>
        );
      }
      case 'toggle':
        return (
          <label className="flex h-full w-full cursor-pointer items-center gap-2 text-[13px]">
            <input type="checkbox" checked={!!scope.vars[e.var!]} onChange={(x) => props.onVars({ ...props.vars, [e.var!]: x.target.checked })} style={{ accentColor: color }} />
            <bdi data-no-translate>{template(e.text ?? '', scope)}</bdi>
          </label>
        );
      case 'slider':
        return <input type="range" aria-label={e.var} min={e.min ?? 0} max={e.max ?? 100} value={Number(scope.vars[e.var!]) || 0} onChange={(x) => props.onVars({ ...props.vars, [e.var!]: Number(x.target.value) })} className="h-full w-full cursor-pointer" style={{ accentColor: color }} />;
      case 'use': {
        const inner = e.component ? component(e.component) : undefined;
        if (!inner?.enabled || depth >= LIMIT.depth) return <span className="grid h-full w-full place-items-center rounded-lg border border-dashed border-current text-[10px] opacity-50">{e.component}</span>;
        // The part keeps its own values under its own name.
        const mine = Object.fromEntries(Object.entries(props.vars).filter(([k]) => k.startsWith(`${e.id}/`)).map(([k, v]) => [k.slice(e.id.length + 1), v]));
        return <DefView {...props} def={inner.def} depth={depth + 1} onScope={undefined} vars={mine} onVars={(next) => props.onVars({ ...props.vars, ...Object.fromEntries(Object.entries(next).map(([k, v]) => [`${e.id}/${k}`, v])) })} />;
      }
    }
  };

  return (
    <div ref={box} className="relative h-full w-full overflow-hidden">
      <div dir="ltr" className="absolute top-1/2 left-1/2" style={{ width: def.width, height: def.height, transform: `translate(-50%, -50%) scale(${scale})` }}>
        {def.elements.map((e) =>
          e.show && !evaluate(e.show, scope) ? null : (
            <div key={e.id} data-element={e.id} className="absolute" style={{ left: e.x, top: e.y, width: e.w, height: e.h } as CSSProperties}>
              {draw(e)}
            </div>
          ),
        )}
      </div>
    </div>
  );
}
