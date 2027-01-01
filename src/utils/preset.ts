/**
 * One `.vyron` file holds the whole arrangement: sections, order, colours and looks.
 * It holds names, never files, paths, pictures of files or web addresses, and what
 * comes in from such a file is treated as a stranger's writing.
 */
const KEYS = {
  theme: 'vyron_2050_theme_v6',
  groups: 'vyron_2050_groups_v6',
  dock: 'vyron_2050_dock_v6',
  library: 'vyron.library.v1',
  scene: 'vyron.scene.v1',
  performance: 'vyron.performance.v1',
  look: 'vyron.panelLook.v1',
  sectionLooks: 'vyron.panelLook.sections.v1',
  modes: 'vyron.modes.v1',
  zone: 'vyron.zone.v1',
} as const;
type Part = keyof typeof KEYS;
/** Stored as a bare word, not as JSON. */
const PLAIN: Part[] = ['performance', 'zone'];

const BACKUP = 'vyron.preset.backup';
const PENDING = 'vyron.preset.pending';
const LIMIT = 2 * 1024 * 1024;

const OWN_PICTURE = /^app:\/\/vyron\/pictures\/[0-9a-f]{32}\.(?:jpg|png)$/;
const ITEM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** Words the person wrote. Everything else is a setting, and settings never need ( : or an address. */
const TEXT = new Set(['name', 'label', 'labelAr', 'title', 'titleAr', 'short', 'fileName', 'folder', 'desc', 'date', 'size']);
const COLOUR = /^(rgba?|hsla?)\([\d\s.,%]+\)$/;
const range = (key: string, n: number) => (key === 'w' || key === 'h' || key === 'width' ? Math.max(0, Math.min(4000, n)) : key === 'x' || key === 'y' ? Math.max(-4000, Math.min(8000, n)) : n);

function safeText(value: string, key: string): boolean {
  if (value.length > 500 || /\/\/|\\|(url|image|image-set|cross-fade)\(|^\s*(data|javascript|blob|file|https?):/i.test(value)) return false;
  return TEXT.has(key) || COLOUR.test(value) || !/[(:]/.test(value);
}

/** Drops whatever could reach outside: addresses, CSS url(), escapes, paths, embedded files. */
function scrub(value: unknown, key = '', depth = 0): Json | undefined {
  if (depth > 8) return undefined;
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? range(key, value) : undefined;
  if (typeof value === 'string') {
    if (key === 'target') return ITEM_ID.test(value) ? value : undefined;
    if (OWN_PICTURE.test(value)) return value;
    return safeText(value, key) ? value : undefined;
  }
  if (Array.isArray(value)) return value.slice(0, 2000).map((v) => scrub(v, key, depth + 1)).filter((v): v is Json => v !== undefined);
  if (typeof value !== 'object') return undefined;
  const out: { [key: string]: Json } = {};
  for (const [name, inner] of Object.entries(value as object)) {
    if (name === '__proto__' || name === 'constructor' || name === 'prototype' || name === 'image' || name === 'thumb' || name === 'seen') continue;
    const kept = scrub(inner, name, depth + 1);
    if (kept !== undefined) out[name] = kept;
  }
  return out;
}

const read = (part: Part): unknown => {
  const raw = localStorage.getItem(KEYS[part]);
  if (raw === null || PLAIN.includes(part)) return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export function exportPreset(): void {
  const data: Record<string, Json> = {};
  for (const part of Object.keys(KEYS) as Part[]) {
    let value = read(part);
    if (part === 'groups' && Array.isArray(value)) {
      // Things listed by themselves from the desktop stay private: their names are not written into the file.
      value = value
        .filter((g) => g?.id !== 'grp-web')
        .map((g) => Object.fromEntries(Object.entries(g ?? {}).map(([name, list]) => [name, Array.isArray(list) ? list.filter((i) => !i?.auto) : list])));
    }
    const kept = scrub(value);
    if (kept !== undefined && kept !== null) data[part] = kept;
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify({ format: 'vyron-preset', version: 1, data }, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'my-desktop.vyron';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown) => typeof v === 'string';
const KINDS = ['apps', 'files', 'folders', 'tools', 'companion'];

export function soundGroups(v: unknown): boolean {
  const lists: [string, string[]][] = [['apps', ['id', 'label', 'icon']], ['files', ['id', 'name']], ['folders', ['id', 'name']], ['tools', ['name', 'icon']]];
  return (
    Array.isArray(v) &&
    v.every(
      (g) =>
        isObject(g) && text(g.id) && text(g.title) && KINDS.includes(g.kind as string) && isObject(g.position) &&
        Number.isFinite(g.position.x) && Number.isFinite(g.position.y) &&
        lists.every(([name, fields]) => {
          const list = g[name];
          return list === undefined || (Array.isArray(list) && list.every((i) => isObject(i) && fields.every((f) => text(i[f])) && (name !== 'apps' || Array.isArray(i.zone))));
        }),
    )
  );
}

/** Only settings that exist here, and only with the same kind of value. */
function themeOver(current: Record<string, unknown>, incoming: Record<string, unknown>) {
  const next = { ...current };
  for (const [name, value] of Object.entries(incoming)) {
    if (name === 'customWallpaperUrl' ? text(value) && OWN_PICTURE.test(value as string) : Object.hasOwn(current, name) && typeof current[name] === typeof value) next[name] = value;
  }
  return next;
}

/** Writes a preset over the current arrangement. Returns '' or why it was refused. */
export function importPreset(source: string): string {
  if (source.length > LIMIT) return 'That file is too large to be a VYRON preset.';
  let file: unknown;
  try {
    file = JSON.parse(source);
  } catch {
    return 'That file is not a VYRON preset.';
  }
  if (!isObject(file) || file.format !== 'vyron-preset' || file.version !== 1 || !isObject(file.data)) return 'That file is not a VYRON preset.';
  const writes: [Part, string][] = [];
  for (const part of Object.keys(KEYS) as Part[]) {
    let value: unknown = scrub(file.data[part]);
    if (value === undefined) continue;
    if (part === 'groups' && !soundGroups(value)) return 'The sections in that file are damaged.';
    if (part === 'dock' && !(Array.isArray(value) && value.every((d) => isObject(d) && text(d.id) && text(d.label) && text(d.icon)))) return 'The dock in that file is damaged.';
    if (part === 'theme') {
      const current = read('theme');
      if (!isObject(value) || !isObject(current)) continue;
      value = themeOver(current, value);
    }
    writes.push([part, PLAIN.includes(part) ? String(value).slice(0, 20) : JSON.stringify(value)]);
  }
  if (!writes.length) return 'That preset is empty.';
  const full = 'There is not enough room to apply that preset.';
  // Nothing is changed until what is there now has been put aside.
  try {
    localStorage.setItem(BACKUP, JSON.stringify(Object.fromEntries((Object.keys(KEYS) as Part[]).map((p) => [p, localStorage.getItem(KEYS[p])]))));
  } catch {
    return full;
  }
  try {
    localStorage.setItem(PENDING, '1');
    for (const [part, value] of writes) localStorage.setItem(KEYS[part], value);
  } catch {
    restoreBackup();
    return full;
  }
  return '';
}

export const hasBackup = () => localStorage.getItem(BACKUP) !== null;
export const importPending = () => localStorage.getItem(PENDING) === '1';
export const importSettled = () => localStorage.removeItem(PENDING);

/** Puts back what was there before the last import. */
export function restoreBackup(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(BACKUP) ?? 'null');
    if (!isObject(saved)) return;
    for (const part of Object.keys(KEYS) as Part[]) {
      const value = saved[part];
      if (typeof value === 'string') localStorage.setItem(KEYS[part], value);
      else localStorage.removeItem(KEYS[part]);
    }
    localStorage.removeItem(BACKUP);
    localStorage.removeItem(PENDING);
  } catch {
    // nothing to put back
  }
}
