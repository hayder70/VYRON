/** The widgets on the desktop: what is saved, checked when read back, with undo and redo. */
import { useSyncExternalStore } from 'react';

export const TYPES = ['clock', 'calendar', 'weather', 'notes', 'todo', 'cpu', 'gpu', 'ram', 'storage', 'network', 'speed', 'battery', 'music', 'info', 'shortcuts', 'custom'] as const;
export type WidgetType = (typeof TYPES)[number];

export interface WidgetStyle {
  bg: string;
  alpha: number;
  color: string;
  /** Empty: the theme's accent. */
  accent: string;
  radius: number;
  border: number;
  borderColor: string;
  pad: number;
  font: 'default' | 'serif' | 'mono';
}

export interface Todo {
  id: string;
  text: string;
  done: boolean;
}

export interface WidgetData {
  face?: 'digital' | 'analog';
  hour24?: boolean;
  seconds?: boolean;
  text?: string;
  todos?: Todo[];
  /** Notes written on calendar days, by ISO date. */
  days?: Record<string, string>;
  /** Library item ids shown by the shortcuts widget. */
  items?: string[];
  /** The component a custom widget draws, and the values it keeps. */
  def?: string;
  vars?: Record<string, number | string | boolean>;
}

export interface Widget {
  id: string;
  type: WidgetType;
  x: number;
  y: number;
  w: number;
  h: number;
  hidden: boolean;
  enabled: boolean;
  style: WidgetStyle;
  data: WidgetData;
}

export interface SavedWidget {
  name: string;
  type: WidgetType;
  w: number;
  h: number;
  style: WidgetStyle;
  data: WidgetData;
}

export const DEFAULT_STYLE: WidgetStyle = { bg: '#10121c', alpha: 60, color: '#ffffff', accent: '', radius: 22, border: 1, borderColor: '#ffffff', pad: 14, font: 'default' };
export const LIMITS = { w: [120, 720], h: [90, 640], count: 40 } as const;

const KEY = 'vyron.widgets.v1';
const SAVED = 'vyron.widgetStyles.v1';

const clamp = (v: unknown, min: number, max: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);
const hex = (v: unknown, fallback: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback);
const words = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const object = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function cleanStyle(raw: unknown): WidgetStyle {
  const s = object(raw);
  const d = DEFAULT_STYLE;
  return {
    bg: hex(s.bg, d.bg),
    alpha: clamp(s.alpha, 0, 100, d.alpha),
    color: hex(s.color, d.color),
    accent: hex(s.accent, ''),
    radius: clamp(s.radius, 0, 40, d.radius),
    border: clamp(s.border, 0, 4, d.border),
    borderColor: hex(s.borderColor, d.borderColor),
    pad: clamp(s.pad, 4, 32, d.pad),
    font: s.font === 'serif' || s.font === 'mono' ? s.font : 'default',
  };
}

function cleanData(raw: unknown): WidgetData {
  const d = object(raw);
  const out: WidgetData = {};
  if (d.face === 'analog' || d.face === 'digital') out.face = d.face;
  if (typeof d.hour24 === 'boolean') out.hour24 = d.hour24;
  if (typeof d.seconds === 'boolean') out.seconds = d.seconds;
  if (typeof d.text === 'string') out.text = words(d.text, 4000);
  if (Array.isArray(d.todos))
    out.todos = d.todos.slice(0, 100).map(object).filter((t) => typeof t.id === 'string' && typeof t.text === 'string').map((t) => ({ id: String(t.id), text: words(t.text, 200), done: t.done === true }));
  if (d.days) out.days = Object.fromEntries(Object.entries(object(d.days)).filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'string').slice(0, 1000).map(([k, v]) => [k, words(v, 500)]));
  if (typeof d.def === 'string' && /^[a-z0-9][a-z0-9-]{1,39}$/.test(d.def)) out.def = d.def;
  if (d.vars)
    out.vars = Object.fromEntries(Object.entries(object(d.vars)).filter(([k, v]) => /^[\w/-]{1,80}$/.test(k) && k !== '__proto__' && (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 200))).slice(0, 100)) as WidgetData['vars'];
  if (Array.isArray(d.items)) out.items = d.items.filter((i): i is string => typeof i === 'string').slice(0, 24);
  return out;
}

function cleanOne(raw: unknown): Widget | null {
  const w = object(raw);
  if (typeof w.id !== 'string' || !TYPES.includes(w.type as WidgetType)) return null;
  return {
    id: w.id,
    type: w.type as WidgetType,
    x: clamp(w.x, 0, 8000, 40),
    y: clamp(w.y, 0, 8000, 40),
    w: clamp(w.w, LIMITS.w[0], LIMITS.w[1], 240),
    h: clamp(w.h, LIMITS.h[0], LIMITS.h[1], 180),
    hidden: w.hidden === true,
    enabled: w.enabled !== false,
    style: cleanStyle(w.style),
    data: cleanData(w.data),
  };
}

/** Widgets from a file, held to the same rules as the saved ones. */
export const cleanWidgets = (raw: unknown[]): Widget[] =>
  raw.map(cleanOne).filter((w): w is Widget => !!w).filter((w, i, all) => all.findIndex((o) => o.id === w.id) === i);

function read(key: string): unknown[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

let current: Widget[] = read(KEY).slice(0, LIMITS.count).map(cleanOne).filter((w): w is Widget => !!w);
let past: Widget[][] = [];
let future: Widget[][] = [];
let lastStep = { key: '', at: 0 };
let snapshot = { widgets: current, canUndo: false, canRedo: false };
const listeners = new Set<() => void>();

function publish(next: Widget[]) {
  current = next;
  snapshot = { widgets: current, canUndo: past.length > 0, canRedo: future.length > 0 };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Kept for this visit only.
  }
  listeners.forEach((notify) => notify());
}

/** Changes made one after another under the same step name (a slider, typing) undo together. */
export const loadWidgets = () => current;

export function change(make: (list: Widget[]) => Widget[], step = ''): void {
  const now = Date.now();
  const same = step !== '' && step === lastStep.key && now - lastStep.at < 1200;
  if (!same) past = [...past.slice(-49), current];
  lastStep = { key: step, at: now };
  future = [];
  publish(make(current));
}

export function edit(id: string, patch: Partial<Widget>, step?: string): void {
  change((list) => list.map((w) => (w.id === id ? cleanOne({ ...w, ...patch }) ?? w : w)), step);
}

export function undo(): void {
  const back = past.pop();
  if (!back) return;
  future = [...future, current];
  lastStep = { key: '', at: 0 };
  publish(back);
}

export function redo(): void {
  const forward = future.pop();
  if (!forward) return;
  past = [...past, current];
  publish(forward);
}

export function add(type: WidgetType, size: { w: number; h: number }, at: { x: number; y: number }, from?: { style?: WidgetStyle; data?: WidgetData }): string | null {
  if (current.length >= LIMITS.count) return null;
  const made = cleanOne({ id: `wg-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, type, ...size, ...at, style: from?.style, data: from?.data })!;
  change((list) => [...list, made]);
  return made.id;
}

export const useWidgets = () =>
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => snapshot,
  );

export function savedWidgets(): SavedWidget[] {
  return read(SAVED).map(object).filter((s) => TYPES.includes(s.type as WidgetType) && typeof s.name === 'string').slice(0, 20)
    .map((s) => ({ name: words(s.name, 30), type: s.type as WidgetType, w: clamp(s.w, LIMITS.w[0], LIMITS.w[1], 240), h: clamp(s.h, LIMITS.h[0], LIMITS.h[1], 180), style: cleanStyle(s.style), data: cleanData(s.data) }));
}

/** Keeps the look, size and settings of a widget; what was written in it is not copied. */
export function keepWidget(name: string, w: Widget): boolean {
  const { text, todos, days, vars, ...settings } = w.data;
  const list = [...savedWidgets().filter((s) => s.name !== name), { name: name.slice(0, 30), type: w.type, w: w.w, h: w.h, style: w.style, data: settings }];
  try {
    localStorage.setItem(SAVED, JSON.stringify(list.slice(-20)));
    return true;
  } catch {
    return false;
  }
}

export function forgetWidget(name: string): void {
  try {
    localStorage.setItem(SAVED, JSON.stringify(savedWidgets().filter((s) => s.name !== name)));
  } catch {
    // nothing to do
  }
}
