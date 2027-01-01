import { useSyncExternalStore } from 'react';

/** The mood of the sky behind the desktop. Only the picture on screen changes, never the file. */
export interface Scene {
  mood: MoodId;
  brightness: number;
  saturation: number;
  blur: number;
  vignette: number;
  effect: Effect;
}
export type Effect = 'none' | 'stars' | 'snow' | 'rain' | 'fireflies';
export type MoodId = 'original' | 'cinema' | 'dusk' | 'moonlight' | 'noir' | 'aurora' | 'neon' | 'dream';

export const EFFECTS: Effect[] = ['none', 'stars', 'snow', 'rain', 'fireflies'];

interface Mood {
  en: string;
  values: Omit<Scene, 'mood'>;
  /** Extra filter the sliders do not cover. */
  filter: string;
  /** A wash of colour over the picture. */
  tint: string;
}

export const MOODS: Record<MoodId, Mood> = {
  original: { en: 'Original', filter: '', tint: 'transparent', values: { brightness: 100, saturation: 100, blur: 0, vignette: 0, effect: 'none' } },
  cinema: { en: 'Cinema', filter: 'contrast(1.18)', tint: 'linear-gradient(180deg, rgba(0,32,48,0.28), transparent 45%, rgba(64,28,0,0.3))', values: { brightness: 90, saturation: 110, blur: 0, vignette: 65, effect: 'none' } },
  dusk: { en: 'Golden dusk', filter: 'sepia(0.45)', tint: 'linear-gradient(180deg, rgba(120,40,90,0.3), rgba(255,140,40,0.26))', values: { brightness: 105, saturation: 140, blur: 0, vignette: 35, effect: 'fireflies' } },
  moonlight: { en: 'Moonlight', filter: 'contrast(1.05)', tint: 'linear-gradient(180deg, rgba(20,50,140,0.42), rgba(10,20,60,0.3))', values: { brightness: 85, saturation: 75, blur: 0, vignette: 45, effect: 'stars' } },
  noir: { en: 'Noir', filter: 'contrast(1.25)', tint: 'transparent', values: { brightness: 95, saturation: 0, blur: 0, vignette: 60, effect: 'rain' } },
  aurora: { en: 'Aurora', filter: '', tint: 'linear-gradient(160deg, rgba(0,220,160,0.3), transparent 45%, rgba(130,70,255,0.34))', values: { brightness: 92, saturation: 125, blur: 0, vignette: 30, effect: 'stars' } },
  neon: { en: 'Neon night', filter: 'hue-rotate(-12deg) contrast(1.12)', tint: 'linear-gradient(135deg, rgba(255,0,140,0.28), rgba(0,190,255,0.28))', values: { brightness: 90, saturation: 170, blur: 0, vignette: 40, effect: 'rain' } },
  dream: { en: 'Dream', filter: '', tint: 'rgba(255, 220, 240, 0.14)', values: { brightness: 112, saturation: 115, blur: 6, vignette: 15, effect: 'snow' } },
};

const KEY = 'vyron.scene.v1';
const clamp = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;

export function moodScene(mood: MoodId): Scene {
  return { mood, ...MOODS[mood].values };
}

export function loadScene(): Scene {
  const base = moodScene('original');
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!raw) return base;
    return {
      mood: Object.hasOwn(MOODS, raw.mood) ? raw.mood : 'original',
      brightness: clamp(raw.brightness, 40, 140, 100),
      saturation: clamp(raw.saturation, 0, 200, 100),
      blur: clamp(raw.blur, 0, 20, 0),
      vignette: clamp(raw.vignette, 0, 90, 0),
      effect: EFFECTS.includes(raw.effect) ? raw.effect : 'none',
    };
  } catch {
    return base;
  }
}

let current = loadScene();
const listeners = new Set<() => void>();

export function setScene(next: Scene): void {
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Kept for this visit only.
  }
  listeners.forEach((notify) => notify());
}

export function useScene(): Scene {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => current,
  );
}

export function sceneFilter(s: Scene): string {
  const parts = [
    s.brightness !== 100 ? `brightness(${s.brightness / 100})` : '',
    s.saturation !== 100 ? `saturate(${s.saturation / 100})` : '',
    s.blur ? `blur(${s.blur}px)` : '',
    MOODS[s.mood].filter,
  ];
  return parts.filter(Boolean).join(' ') || 'none';
}
