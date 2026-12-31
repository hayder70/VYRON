/** One timer for every monitoring widget. It asks only for what is on screen, and stops when nothing is. */
import { useEffect, useState } from 'react';
import { desktop } from '../utils/desktop';

export type Metric = 'cpu' | 'gpu' | 'ram' | 'storage' | 'net' | 'info';

export interface Figures {
  cpu?: { percent: number } | null;
  gpu?: { percent?: number; waiting?: boolean } | null;
  ram?: { total: number; used: number } | null;
  storage?: { name: string; total: number; used: number }[] | null;
  net?: { down: number; up: number; totalDown: number; totalUp: number } | null;
  info?: { system: string; processor: string; cores: number; memory: number; uptime: number; ownMemory: number; ownCpu: number } | null;
}

/** Seconds between readings. Disks change slowly. */
const EVERY: Record<Metric, number> = { cpu: 2, gpu: 3, ram: 3, storage: 60, net: 2, info: 5 };
const wanted = new Map<Metric, number>();
const askedAt = new Map<Metric, number>();
const listeners = new Set<() => void>();
let figures: Figures = {};
let timer: number | undefined;
let busy = false;

async function tick() {
  if (busy || document.hidden || !desktop?.system) return;
  const now = Date.now();
  const due = [...wanted.keys()].filter((m) => now - (askedAt.get(m) ?? 0) >= EVERY[m] * 1000 - 200);
  if (!due.length) return;
  busy = true;
  due.forEach((m) => askedAt.set(m, now));
  try {
    const got = await desktop.system(due);
    if (got) {
      figures = { ...figures, ...(got as Figures) };
      listeners.forEach((notify) => notify());
    }
  } finally {
    busy = false;
  }
}

function run() {
  if (wanted.size && timer === undefined) {
    timer = window.setInterval(() => void tick(), 1000);
    void tick();
  } else if (!wanted.size && timer !== undefined) {
    window.clearInterval(timer);
    timer = undefined;
  }
}

export function useFigures(metrics: Metric[], active: boolean): Figures {
  const [, redraw] = useState(0);
  const names = metrics.join();
  useEffect(() => {
    if (!active) return;
    const list = names.split(',') as Metric[];
    const notify = () => redraw((n) => n + 1);
    listeners.add(notify);
    for (const m of list) {
      wanted.set(m, (wanted.get(m) ?? 0) + 1);
      askedAt.delete(m);
    }
    run();
    return () => {
      listeners.delete(notify);
      for (const m of list) {
        const left = (wanted.get(m) ?? 1) - 1;
        if (left > 0) wanted.set(m, left);
        else wanted.delete(m);
      }
      run();
    };
  }, [names, active]);
  return figures;
}

/** The time, redrawn on each whole second or minute, and not while nothing can be seen. */
export function useNow(step: 'second' | 'minute', active: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    const every = step === 'second' ? 1000 : 60_000;
    let timeout: number;
    const tick = () => {
      setNow(new Date());
      timeout = window.setTimeout(tick, every - (Date.now() % every) + 15);
    };
    tick();
    return () => window.clearTimeout(timeout);
  }, [step, active]);
  return now;
}

export interface Power {
  level: number;
  charging: boolean;
}

/** The battery tells us when it changes: nothing is polled. */
export function useBattery(active: boolean): Power | null | undefined {
  const [power, setPower] = useState<Power | null>();
  useEffect(() => {
    if (!active) return;
    type Battery = EventTarget & Power;
    const ask = (navigator as { getBattery?: () => Promise<Battery> }).getBattery;
    if (!ask) return setPower(null);
    let battery: Battery | undefined;
    let gone = false;
    const read = () => battery && setPower({ level: battery.level, charging: battery.charging });
    void ask.call(navigator).then((b) => {
      if (gone) return;
      battery = b;
      b.addEventListener('levelchange', read);
      b.addEventListener('chargingchange', read);
      read();
    }, () => setPower(null));
    return () => {
      gone = true;
      battery?.removeEventListener('levelchange', read);
      battery?.removeEventListener('chargingchange', read);
    };
  }, [active]);
  return power;
}
