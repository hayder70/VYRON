import { useSyncExternalStore } from 'react';
import { desktop } from './desktop';

/* The sky around the clock. Picked by hand (no internet), or "live" for a chosen city,
 * which is the only time VYRON contacts anything: Open-Meteo, with that city's position. */
export type Sky = 'sun' | 'moon' | 'cloud' | 'rain' | 'storm' | 'snow' | 'wind' | 'hurricane';
export type WeatherMode = 'off' | 'live' | Sky;

export interface City {
  name: string;
  country: string;
  lat: number;
  lon: number;
}

export interface Reading {
  temp: number;
  code: number;
  wind: number;
  isDay: boolean;
}

export interface Weather {
  mode: WeatherMode;
  city?: City;
  reading?: Reading & { at: number };
  /** 1 (light) to 100 (heavy), for rain and snow. */
  strength: number;
  lightning: boolean;
}

export const SKIES: Sky[] = ['sun', 'moon', 'cloud', 'rain', 'storm', 'snow', 'wind', 'hurricane'];

/** WMO weather codes and wind speed (km/h) to what is drawn. */
export function skyFor(r: Reading): Sky {
  if (r.wind >= 118) return 'hurricane';
  if (r.code >= 95) return 'storm';
  if ((r.code >= 71 && r.code <= 77) || r.code === 85 || r.code === 86) return 'snow';
  if ((r.code >= 51 && r.code <= 67) || (r.code >= 80 && r.code <= 82)) return 'rain';
  if (r.wind >= 40) return 'wind';
  if (r.code >= 2) return 'cloud';
  return r.isDay ? 'sun' : 'moon';
}

/** How heavy the reported rain or snow is, as a share of the person's own setting. */
const weight = (code: number) => ([51, 56, 61, 66, 71, 77, 80, 85].includes(code) ? 0.6 : [55, 65, 67, 75, 82, 86, 99].includes(code) ? 1.5 : 1);

export function skyNow(w: Weather): { sky: Sky; strength: number } | null {
  if (w.mode === 'off') return null;
  if (w.mode !== 'live') return { sky: w.mode, strength: w.strength };
  if (!w.reading) return null;
  return { sky: skyFor(w.reading), strength: Math.min(100, Math.round(w.strength * weight(w.reading.code))) };
}

const KEY = 'vyron.weather.v1';
const number = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && v >= min && v <= max;

function load(): Weather {
  const base: Weather = { mode: 'off', strength: 50, lightning: false };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!raw) return base;
    const c = raw.city;
    return {
      mode: raw.mode === 'live' || SKIES.includes(raw.mode) ? raw.mode : 'off',
      strength: number(raw.strength, 1, 100) ? raw.strength : 50,
      lightning: raw.lightning === true,
      city: c && typeof c.name === 'string' && number(c.lat, -90, 90) && number(c.lon, -180, 180) ? { name: c.name, country: String(c.country ?? ''), lat: c.lat, lon: c.lon } : undefined,
    };
  } catch {
    return base;
  }
}

let current = load();
const listeners = new Set<() => void>();

export function setWeather(patch: Partial<Weather>): void {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Kept for this visit only.
  }
  listeners.forEach((notify) => notify());
}

export function useWeather(): Weather {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => current,
  );
}

const json = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
};

export async function findCities(name: string): Promise<City[]> {
  if (desktop) return (await desktop.cities(name)) ?? [];
  const data = await json(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=${encodeURIComponent(name)}`);
  return (data.results ?? []).map((r: Record<string, unknown>) => ({ name: String(r.name), country: String(r.country ?? ''), lat: Number(r.latitude), lon: Number(r.longitude) }));
}

/** Reads the sky over the chosen city, only while "live" is on. */
export async function refreshWeather(force = false): Promise<void> {
  const { mode, city, reading } = current;
  if (mode !== 'live' || !city) return;
  if (!force && reading && Date.now() - reading.at < 15 * 60_000) return;
  let next: Reading | null = null;
  if (desktop) {
    next = await desktop.sky(city.lat, city.lon);
  } else {
    const c = (await json(`https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,weather_code,wind_speed_10m,is_day`)).current;
    next = { temp: c.temperature_2m, code: c.weather_code, wind: c.wind_speed_10m, isDay: c.is_day === 1 };
  }
  // The city or the mode may have changed while waiting.
  if (next && current.city === city && current.mode === 'live') setWeather({ reading: { ...next, at: Date.now() } });
}
