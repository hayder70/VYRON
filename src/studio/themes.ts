/** A theme is the look of the desktop only: no sections, no files, no clock time or alarm. */
import { useSyncExternalStore } from 'react';
import { WALLPAPERS, type VyronTheme } from '../types/vyron';
import type { PanelLook } from '../utils/panelLook';
import { cleanStyle, type WidgetStyle } from '../widgets/store';

type Rule = 'hex' | 'bool' | readonly string[] | [number, number];

/** Every setting a theme may carry, and what it may hold. Anything else in a file is ignored. */
export const RULES = {
  accent: 'hex', violet: 'hex', bgColor: 'hex', bgColor2: 'hex', iconBgColor: 'hex', iconGlyphColor: 'hex',
  surface: ['eclipse', 'monolith', 'titanium', 'navy', 'pitch', 'frost'],
  wallpaperId: WALLPAPERS.map((w) => w.id),
  bgMode: ['wallpaper', 'solid', 'gradient'],
  showBackground: 'bool',
  appearance: ['dark', 'light'],
  uiFont: ['default', 'system', 'serif', 'mono'],
  iconStyle: ['mono', 'color'],
  iconShape: ['circle', 'square', 'triangle', 'hexagon', 'octagon'],
  iconSize: [20, 80],
  iconOpacity: [0, 100],
  opacity: [0, 100],
  blur: [0, 60],
  radius: [0, 48],
  borderAlpha: [0, 100],
  shadowAlpha: [0, 100],
  dockScale: [40, 200],
  dockGap: [-22, 44],
  dockCurve: [-180, 180],
  dockPosition: ['bottom', 'left', 'right', 'top', 'top-left', 'top-right', 'bottom-left', 'bottom-right'],
  dockArrangement: ['straight', 'smile', 'arch', 'crescent'],
  brandingMode: ['auto', 'full', 'emblem', 'hidden'],
} satisfies Partial<Record<keyof VyronTheme, Rule>>;

export type ThemeKey = keyof typeof RULES;
export type ThemeLook = Partial<Pick<VyronTheme, ThemeKey>>;

export interface ThemePack {
  name: string;
  theme: ThemeLook;
  panel: PanelLook;
  /** Given to every widget when the theme is applied, if asked. */
  widgets?: WidgetStyle;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const HEX = /^#[0-9a-f]{6}$/i;

function fits(value: unknown, rule: Rule): boolean {
  if (rule === 'hex') return typeof value === 'string' && HEX.test(value);
  if (rule === 'bool') return typeof value === 'boolean';
  if (typeof rule[0] === 'number') return typeof value === 'number' && value >= rule[0] && value <= (rule[1] as number);
  return typeof value === 'string' && (rule as readonly string[]).includes(value);
}

export function cleanLook(raw: unknown): ThemeLook {
  if (!isObject(raw)) return {};
  return Object.fromEntries(Object.entries(RULES).filter(([key, rule]) => Object.hasOwn(raw, key) && fits(raw[key], rule as Rule)).map(([key]) => [key, raw[key]])) as ThemeLook;
}

function cleanPanel(raw: unknown): PanelLook {
  const p = isObject(raw) ? raw : {};
  const out: PanelLook = {};
  if (typeof p.bg === 'string' && HEX.test(p.bg)) out.bg = p.bg;
  if (typeof p.accent === 'string' && HEX.test(p.accent)) out.accent = p.accent;
  if (typeof p.opacity === 'number' && Number.isFinite(p.opacity)) out.opacity = Math.max(30, Math.min(100, p.opacity));
  if (typeof p.blur === 'number' && Number.isFinite(p.blur)) out.blur = Math.max(0, Math.min(40, p.blur));
  return out;
}

export function cleanTheme(raw: unknown): ThemePack | null {
  if (!isObject(raw) || typeof raw.name !== 'string' || !raw.name.trim()) return null;
  return { name: raw.name.trim().slice(0, 40), theme: cleanLook(raw.theme), panel: cleanPanel(raw.panel), ...(isObject(raw.widgets) && { widgets: cleanStyle(raw.widgets) }) };
}

const KEY = 'vyron.themes.v1';
export const MAX_THEMES = 30;

function load(): ThemePack[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? raw.slice(0, MAX_THEMES).flatMap((t) => cleanTheme(t) ?? []) : [];
  } catch {
    return [];
  }
}

let current = load();
const listeners = new Set<() => void>();

function publish(next: ThemePack[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  current = next;
  listeners.forEach((notify) => notify());
  return true;
}

export const themes = () => current;
export const useThemes = () =>
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => current,
  );

export function saveTheme(pack: ThemePack): boolean {
  const clean = cleanTheme(pack);
  if (!clean) return false;
  const others = current.filter((t) => t.name !== clean.name);
  return others.length < MAX_THEMES && publish([...others, clean]);
}

export const themeNamed = (name: string) => current.find((t) => t.name === name);
export const forgetTheme = (name: string) => publish(current.filter((t) => t.name !== name));
