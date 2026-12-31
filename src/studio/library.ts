/** The components made or installed here: saved, checked when read back, shared with the desktop. */
import { useSyncExternalStore } from 'react';
import { ID, LIMIT, check, type WidgetDef } from './format';

export interface Component {
  def: WidgetDef;
  enabled: boolean;
  updated: number;
}

const KEY = 'vyron.components.v1';
export const MAX_COMPONENTS = 60;

function load(): Component[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, MAX_COMPONENTS).flatMap((c) => {
      const def = check(c?.def).def;
      return def ? [{ def, enabled: c.enabled !== false, updated: Number(c.updated) || 0 }] : [];
    });
  } catch {
    return [];
  }
}

let current = load();
const listeners = new Set<() => void>();

/** False when there is no room; nothing changes then. */
function publish(next: Component[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  current = next;
  listeners.forEach((notify) => notify());
  return true;
}

export const components = () => current;
export const component = (id: string) => current.find((c) => c.def.id === id);
export const useComponents = () =>
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => current,
  );

export function save(def: WidgetDef): boolean {
  const checked = check(def).def;
  if (!checked) return false;
  const old = component(checked.id);
  if (!old && current.length >= MAX_COMPONENTS) return false;
  const next: Component = { def: checked, enabled: old?.enabled ?? true, updated: Date.now() };
  return publish(old ? current.map((c) => (c.def.id === checked.id ? next : c)) : [...current, next]);
}

/** True when all of these can be kept, so a package is never half installed. */
export const roomFor = (ids: string[]) => current.length + ids.filter((id) => !component(id)).length <= MAX_COMPONENTS;

export const setEnabled = (id: string, enabled: boolean) => publish(current.map((c) => (c.def.id === id ? { ...c, enabled } : c)));

/** A free id near the wanted one. */
export function freeId(wanted: string): string {
  const stem = wanted.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 34) || 'widget';
  const base = ID.test(stem) ? stem : `widget-${stem}`;
  let id = base;
  for (let n = 2; component(id); n++) id = `${base}-${n}`;
  return id;
}

export function duplicate(id: string): string | null {
  const from = component(id);
  if (!from) return null;
  const copy = freeId(id);
  return save({ ...from.def, id: copy, name: `${from.def.name} 2`.slice(0, 40) }) ? copy : null;
}

/** What a component is made of, and what is made of it. */
export function dependencies(id: string): { uses: string[]; usedBy: string[]; missing: string[] } {
  const uses = [...new Set((component(id)?.def.elements ?? []).flatMap((e) => (e.component ? [e.component] : [])))];
  return {
    uses,
    missing: uses.filter((u) => !component(u)),
    usedBy: current.filter((c) => c.def.elements.some((e) => e.component === id)).map((c) => c.def.id),
  };
}

/** The permissions of a component and of everything inside it. */
export function allPermissions(def: WidgetDef, find = (id: string) => component(id)?.def, depth = 0): string[] {
  const out = new Set(def.permissions);
  if (depth < LIMIT.depth)
    for (const e of def.elements) {
      const inner = e.component && find(e.component);
      if (inner) allPermissions(inner, find, depth + 1).forEach((p) => out.add(p));
    }
  return [...out];
}

/** Refused while another component is built from it. */
export function remove(id: string): boolean {
  if (dependencies(id).usedBy.length) return false;
  return publish(current.filter((c) => c.def.id !== id));
}
