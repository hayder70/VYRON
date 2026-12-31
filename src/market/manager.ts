/**
 * What is installed from the Marketplace: versions, on or off, updates, going back, removal.
 * Each install keeps the package itself, so everything keeps working with no network.
 */
import { useSyncExternalStore } from 'react';
import { component, components, remove, roomFor, save, setEnabled } from '../studio/library';
import { read, pack, type Package, type Reading } from '../studio/packageFile';
import { forgetTheme, saveTheme, themeNamed } from '../studio/themeStore';
import { cleanWidgets } from '../widgets/store';
import { CATALOG } from './catalog';

export interface Installed {
  id: string;
  version: string;
  source: 'official' | 'file';
  signer?: string;
  enabled: boolean;
  installedAt: number;
  /** The package file, as installed. */
  file: string;
  /** Earlier versions, newest first, for going back. */
  previous: string[];
  /** Components and the theme this install brought, so removal takes only those. */
  brought: string[];
  theme?: string;
}

/** A private note on a package. It is not sent anywhere and is not a public rating. */
export interface Note {
  stars: number;
  text: string;
}

const KEY = 'vyron.market.v1';
const NOTES = 'vyron.market.notes.v1';
const KEEP = 2;

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const json = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};

function load(): Installed[] {
  const raw = json(KEY);
  if (!Array.isArray(raw)) return [];
  return raw.filter((r): r is Installed => object(r) && typeof r.id === 'string' && typeof r.version === 'string' && typeof r.file === 'string' && Array.isArray(r.previous) && Array.isArray(r.brought));
}

let current = load();
const listeners = new Set<() => void>();

function publish(next: Installed[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  current = next;
  listeners.forEach((notify) => notify());
  return true;
}

export const installed = () => current;
export const useInstalled = () =>
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => current,
  );

export function compare(a: string, b: string): number {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

export const officialFile = (id: string) => pack(officialPackage(id));
function officialPackage(id: string): Omit<Package, 'format' | 'version'> {
  const { format, version, ...body } = CATALOG.find((l) => l.pkg.id === id)!.pkg;
  return body;
}

export const openPackage = (file: string): Promise<Reading> => read(file, cleanWidgets);

export interface Result {
  ok: boolean;
  problem?: string;
}
const fail = (problem: string): Result => ({ ok: false, problem });

/** Installs or updates one checked package. Nothing changes unless all of it can be done. */
export async function install(file: string, source: Installed['source'], chain: string[] = [], goingBack = false): Promise<Result> {
  const reading = await openPackage(file);
  const pkg = reading.pkg;
  if (!pkg) return fail(reading.problem!);
  if (!pkg.id || !pkg.version_name) return fail('This package has no id and version. Import it from the Studio instead.');
  if (source === 'file' && CATALOG.some((l) => l.pkg.id === pkg.id)) return fail('That id belongs to an official package.');
  if (source === 'file' && pkg.id.startsWith('vy-')) return fail('Ids beginning with vy- are kept for official packages.');
  const old = current.find((r) => r.id === pkg.id);
  // Going back is to a file that was already accepted here.
  if (!goingBack && old?.signer && old.signer !== reading.signer) return fail('This update is not signed by the same publisher as the installed one.');

  for (const need of pkg.requires ?? []) {
    const have = current.find((r) => r.id === need.id);
    if (have && compare(have.version, need.version) >= 0) continue;
    const official = CATALOG.find((l) => l.pkg.id === need.id);
    if (!official || compare(official.pkg.version_name, need.version) < 0 || chain.includes(need.id)) return fail(`It needs another package first: ${need.id} ${need.version}`);
    const done = await install(await officialFile(need.id), 'official', [...chain, pkg.id]);
    if (!done.ok) return done;
  }

  const mine = old?.brought ?? [];
  const clash = pkg.components.find((d) => component(d.id) && !mine.includes(d.id));
  if (clash) return fail(`You already have a component with the id “${clash.id}”. Remove or rename it first.`);
  if (!roomFor(pkg.components.map((d) => d.id))) return fail('There is not enough room for that.');
  if (pkg.theme && themeNamed(pkg.theme.name) && old?.theme !== pkg.theme.name) return fail(`You already have a theme named “${pkg.theme.name}”. Rename or remove it first.`);

  const record: Installed = {
    id: pkg.id,
    version: pkg.version_name,
    source,
    signer: reading.signer,
    enabled: old?.enabled ?? true,
    installedAt: Date.now(),
    file,
    previous: old && old.file !== file ? [old.file, ...old.previous].slice(0, KEEP) : (old?.previous ?? []),
    brought: pkg.components.map((d) => d.id),
    theme: pkg.theme?.name,
  };
  // The record goes in first: if there is no room, nothing else has been touched.
  if (!publish([...current.filter((r) => r.id !== pkg.id), record])) return fail('There is not enough room for that.');
  pkg.components.forEach((d) => save(d));
  mine.filter((id) => !record.brought.includes(id)).forEach((id) => remove(id));
  if (old?.theme && old.theme !== record.theme) forgetTheme(old.theme);
  if (pkg.theme) saveTheme(pkg.theme);
  record.brought.forEach((id) => setEnabled(id, record.enabled));
  return { ok: true };
}

/** Goes back to the version before this one. */
export async function restore(id: string): Promise<Result> {
  const now = current.find((r) => r.id === id);
  if (!now?.previous.length) return fail('There is no earlier version.');
  const [file, ...older] = now.previous;
  const reading = await openPackage(file);
  if (!reading.pkg) return fail(reading.problem!);
  const done = await install(file, now.source, [], true);
  if (done.ok) publish(current.map((r) => (r.id === id ? { ...r, previous: older } : r)));
  return done;
}

export function setActive(id: string, enabled: boolean): boolean {
  const record = current.find((r) => r.id === id);
  if (!record) return false;
  record.brought.forEach((c) => setEnabled(c, enabled));
  return publish(current.map((r) => (r.id === id ? { ...r, enabled } : r)));
}

export const dependents = (id: string) => current.filter((r) => r.id !== id && requirements(r).some((n) => n.id === id)).map((r) => r.id);
export function requirements(record: Installed): { id: string; version: string }[] {
  try {
    const raw = JSON.parse(record.file) as Package;
    return Array.isArray(raw.requires) ? raw.requires.filter((r) => typeof r?.id === 'string') : [];
  } catch {
    return [];
  }
}

/** Takes away what the install brought. Widgets already on the desktop stay and say what happened. */
export function uninstall(id: string): Result {
  const record = current.find((r) => r.id === id);
  if (!record) return { ok: true };
  const needing = dependents(id);
  if (needing.length) return fail(`Still needed by: ${needing.join(', ')}`);
  const used = components().filter((c) => !record.brought.includes(c.def.id) && c.def.elements.some((e) => e.component && record.brought.includes(e.component)));
  if (used.length) return fail(`Your components are built from it: ${used.map((c) => c.def.name).join(', ')}`);
  // Inner parts may refuse until what uses them is gone.
  for (let pass = 0; pass < record.brought.length; pass++) record.brought.forEach((c) => remove(c));
  if (record.theme) forgetTheme(record.theme);
  return publish(current.filter((r) => r.id !== id)) ? { ok: true } : fail('There is not enough room for that.');
}

export function notes(): Record<string, Note> {
  const raw = json(NOTES);
  if (!object(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter((e): e is [string, Note] => object(e[1]) && typeof e[1].stars === 'number' && typeof e[1].text === 'string'));
}

export function setNote(id: string, note: Note): void {
  const all = notes();
  if (!note.stars && !note.text) delete all[id];
  else all[id] = { stars: Math.max(0, Math.min(5, Math.round(note.stars))), text: note.text.slice(0, 1000) };
  try {
    localStorage.setItem(NOTES, JSON.stringify(all));
  } catch {
    // Kept while the window is open.
  }
}
