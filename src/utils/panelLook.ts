import { useSyncExternalStore, type CSSProperties } from 'react';

/** Colours and transparency of the windows that open from the icons. */
export interface PanelLook {
  /** Unset: the theme's own ground. */
  bg?: string;
  /** Unset: the theme's accent. */
  accent?: string;
  /** 30 to 100. Unset: follows the transparency slider in settings. */
  opacity?: number;
  /** Background blur in pixels, 0 to 40. Unset: the theme's own. */
  blur?: number;
}

const KEY = 'vyron.panelLook.v1';
/** A look of its own for one section; a section without one follows the shared look. */
const SECTIONS = 'vyron.panelLook.sections.v1';
const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

function clean(raw: Partial<PanelLook> | null): PanelLook {
  return {
    bg: isHex(raw?.bg) ? raw.bg : undefined,
    accent: isHex(raw?.accent) ? raw.accent : undefined,
    opacity: Number.isFinite(raw?.opacity) ? Math.max(30, Math.min(100, raw!.opacity!)) : undefined,
    blur: Number.isFinite(raw?.blur) ? Math.max(0, Math.min(40, raw!.blur!)) : undefined,
  };
}

function load(): PanelLook {
  try {
    return clean(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return {};
  }
}

function loadSections(): Record<string, PanelLook> {
  try {
    const raw = JSON.parse(localStorage.getItem(SECTIONS) ?? 'null');
    if (!raw || typeof raw !== 'object') return {};
    return Object.fromEntries(Object.entries(raw as Record<string, Partial<PanelLook>>).map(([id, look]) => [id, clean(look)]));
  } catch {
    return {};
  }
}

let current = load();
let sections = loadSections();
const listeners = new Set<() => void>();

/** With a section, only that section changes; an empty look gives it back to the shared one. */
export function setPanelLook(next: PanelLook, section?: string): void {
  const look = clean(next);
  if (section) {
    const rest = { ...sections };
    if (Object.values(look).some((v) => v !== undefined)) rest[section] = look;
    else delete rest[section];
    sections = rest;
  } else current = look;
  try {
    localStorage.setItem(section ? SECTIONS : KEY, JSON.stringify(section ? sections : current));
  } catch {
    // Kept for this visit only.
  }
  listeners.forEach((notify) => notify());
}

export function usePanelLook(section?: string): PanelLook {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => (section ? (sections[section] ?? current) : current),
  );
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** CSS variables for one panel. A light ground gets dark writing so it stays readable. */
export function panelStyle(look: PanelLook): CSSProperties {
  const style: Record<string, string> = {};
  if (look.bg) {
    const [r, g, b] = rgb(look.bg);
    style['--vyron-bg-rgb'] = `${r}, ${g}, ${b}`;
    const light = 0.299 * r + 0.587 * g + 0.114 * b > 150;
    const text = light ? '#111827' : '#f8fafc';
    style['--vyron-text'] = text;
    style['--vyron-muted'] = light ? '#374151' : '#cbd5e1';
    style['--vyron-subtle'] = light ? '#4b5563' : '#94a3b8';
    style['--vyron-elev-rgb'] = light ? '17, 24, 39' : '255, 255, 255';
    style.color = text;
  }
  if (look.opacity !== undefined) style['--vyron-solid'] = String(look.opacity / 100);
  if (look.blur !== undefined) style['--vyron-blur'] = `${look.blur}px`;
  return style as CSSProperties;
}
