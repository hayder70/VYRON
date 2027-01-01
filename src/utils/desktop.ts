import type { DesktopGroup } from '../types/vyron';

/** Something real on this computer, known to the page only by its id. */
export interface DesktopEntry {
  id: string;
  name: string;
  fileName: string;
  ext: string;
  folder: string;
  isFolder: boolean;
  bytes: number;
  image?: string;
}

export interface UpdateAnswer {
  ok?: boolean;
  problem?: string;
  current?: string;
  latest?: string | null;
  newer?: boolean;
  version?: string;
  back?: boolean;
  kept?: string[];
}

interface Bridge {
  pick: (kind: 'program' | 'file' | 'folder') => Promise<DesktopEntry[]>;
  add: (files: File[]) => Promise<DesktopEntry[]>;
  open: (id: string) => Promise<string>;
  scan: () => Promise<DesktopEntry[] | null>;
  installed?: () => Promise<{ programs: DesktopEntry[]; folders: DesktopEntry[] } | null>;
  hide: () => Promise<void>;
  quit: () => Promise<void>;
  close: () => Promise<void>;
  wake: () => Promise<void>;
  state: (next: { lang: 'en' | 'ar'; zone: string; accent: string; timeZone: string }) => Promise<{ paused: boolean }>;
  startup: (on?: boolean) => Promise<boolean>;
  resume: () => Promise<void>;
  onCommand: (use: (name: 'home' | 'widgets' | 'settings' | 'layout' | 'paused' | 'background', value?: unknown) => void) => () => void;
  openWeb: (url: string) => Promise<string>;
  browse: (text: string, lang: 'en' | 'ar') => Promise<string>;
  fromLink: (link: string) => Promise<string>;
  keep: (data: string) => Promise<string | null>;
  onPicture: (use: (data: string, source: string) => void) => () => void;
  use: (action: 'workspace' | 'wallpaper' | 'save' | 'undo', data?: string, style?: string | { w: number; h: number }, source?: string) => Promise<{ ok: boolean; windows?: boolean } | null>;
  reveal: (id: string) => Promise<void>;
  windows: boolean;
  desk: (action: 'new-folder' | 'open-desktop' | 'display' | 'personalize', lang: 'en' | 'ar') => Promise<boolean>;
  system: (wanted: string[]) => Promise<Record<string, unknown> | null>;
  media: (action: 'prev' | 'play' | 'next') => Promise<boolean>;
  cities: (name: string) => Promise<{ name: string; country: string; lat: number; lon: number }[] | null>;
  backupSave?: (text: string, kind: 'auto' | 'point' | 'manual') => Promise<string | null>;
  backupList?: () => Promise<{ name: string; kind: 'auto' | 'point' | 'manual'; at: number; bytes: number }[] | null>;
  backupRead?: (name: string) => Promise<string | null>;
  update?: (action: 'kept' | 'check' | 'download' | 'install', version?: string) => Promise<UpdateAnswer | null>;
  displays?: (choice?: number | null) => Promise<{ chosen: number | null; list: { id: number; width: number; height: number; scale: number; primary: boolean }[] } | null>;
  awareness?: (on?: boolean) => Promise<{ possible: boolean; on: boolean; full: boolean } | null>;
  zoom?: (factor: number) => void;
  sky: (lat: number, lon: number) => Promise<{ temp: number; code: number; wind: number; isDay: boolean } | null>;
}

/** Present only in the installed program; the web preview has no bridge. */
export const desktop: Bridge | undefined =
  typeof window !== 'undefined' ? (window as { vyronDesktop?: Bridge }).vyronDesktop : undefined;

export const isPicture = (image: unknown): image is string =>
  typeof image === 'string' && image.startsWith('data:image/png;base64,');

export const sizeText = (bytes: number) =>
  bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Opens a real item; reports why when it cannot. */
export async function openTarget(target: string | undefined, name: string, notify: (message: string) => void) {
  if (target?.startsWith('web:')) {
    const url = target.slice(4);
    if (desktop) return notify((await desktop.openWeb(url)) || `Opened ${name}`);
    window.open(url, '_blank', 'noopener,noreferrer');
    return notify(`Opened ${name}`);
  }
  if (!desktop || !target) return notify(desktop ? `${name} is an example. Add your own with +` : `Opened ${name}`);
  const problem = await desktop.open(target);
  notify(problem || `Opened ${name}`);
}

/* The installed program starts empty: the sample programs and files of the web
 * preview cannot be opened, and the sample memory and CPU figures are not real. */
export const withoutSamples = (groups: DesktopGroup[]): DesktopGroup[] =>
  groups.map((g) => ({
    ...g,
    ...(g.apps && { apps: g.apps.filter((a) => a.target) }),
    ...(g.files && { files: g.files.filter((f) => f.target) }),
    ...(g.folders && { folders: g.folders.filter((f) => f.target) }),
    ...(g.tools && { tools: g.tools.filter((t) => t.target) }),
    ...(g.widgets && { widgets: { ...g.widgets, footprint: false } }),
  }));

const PICTURES = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'heic', 'tif', 'tiff'];
const PROGRAMS = ['exe', 'lnk', 'url', 'desktop', 'appimage'];
const AI = /chatgpt|claude|gemini|copilot|perplexity|midjourney|ollama|lm studio|deepseek/i;

const everything = (g: DesktopGroup) => [...(g.apps ?? []), ...(g.files ?? []), ...(g.folders ?? []), ...(g.tools ?? [])];

/** Where a thing from the desktop belongs: a section of its own kind. */
function sectionFor(e: DesktopEntry) {
  if (e.isFolder) return { id: 'grp-folders', kind: 'folders' as const, title: 'Folders' };
  if (PROGRAMS.includes(e.ext)) {
    return AI.test(e.name)
      ? { id: 'grp-tools', kind: 'tools' as const, title: 'AI Tools' }
      : { id: 'grp-apps', kind: 'apps' as const, title: 'Applications' };
  }
  if (PICTURES.includes(e.ext)) return { id: 'grp-images', kind: 'files' as const, title: 'Images' };
  return { id: 'grp-files', kind: 'files' as const, title: 'Files' };
}

function withEntry(g: DesktopGroup, e: DesktopEntry): DesktopGroup {
  const auto = true;
  const id = `auto-${e.id}`;
  const target = e.id;
  if (g.kind === 'folders') return { ...g, folders: [...(g.folders ?? []), { id, name: e.name, count: 0, tint: 'silver', target, image: e.image, auto }] };
  if (g.kind === 'files') return { ...g, files: [...(g.files ?? []), { id, name: e.fileName, folder: e.folder, ext: e.ext, date: '', size: sizeText(e.bytes), target, image: e.image, auto }] };
  if (g.kind === 'tools') return { ...g, tools: [...(g.tools ?? []), { id, icon: 'code', name: e.name, desc: '', target, image: e.image, auto }] };
  return { ...g, apps: [...(g.apps ?? []), { id, icon: 'files', label: e.name, zone: ['overview', 'creative', 'focus'], target, image: e.image, auto }] };
}

function without(groups: DesktopGroup[], drop: (item: { target?: string; auto?: boolean }) => boolean): DesktopGroup[] {
  if (!groups.some((g) => everything(g).some(drop))) return groups;
  const keep = <T extends { target?: string; auto?: boolean }>(list: T[]) => list.filter((i) => !drop(i));
  return groups.map((g) => ({
    ...g,
    ...(g.apps && { apps: keep(g.apps) }),
    ...(g.files && { files: keep(g.files) }),
    ...(g.folders && { folders: keep(g.folders) }),
    ...(g.tools && { tools: keep(g.tools) }),
  }));
}

/** Takes what came from the desktop out of VYRON again. The desktop itself was never touched. */
export const removeAuto = (groups: DesktopGroup[]) => without(groups, (i) => !!i.auto);

/* Puts installed programs and the person's folders into sections that have nothing yet, and hides a section
 * that still has nothing. The items are ordinary ones: they can be removed, and removed ones stay removed. */
export function fillEmpty(groups: DesktopGroup[], programs: DesktopEntry[], folders: DesktopEntry[], place: (n: number) => { x: number; y: number }): DesktopGroup[] {
  const empty = new Set(groups.filter((g) => !everything(g).length).map((g) => g.id));
  const has = new Set(groups.flatMap(everything).map((i) => i.target));
  let next = groups;
  for (const e of [...programs, ...folders]) {
    if (has.has(e.id)) continue;
    const section = sectionFor(e.isFolder ? e : { ...e, ext: 'lnk' });
    let group = next.find((g) => g.id === section.id) ?? next.find((g) => g.kind === section.kind && g.id !== 'grp-web');
    if (!group) {
      group = { ...section, visible: true, position: place(next.length), width: 316 };
      next = [...next, group];
      empty.add(group.id);
    }
    if (!empty.has(group.id)) continue; // what the person already arranged is left as it is
    const id = group.id;
    next = next.map((g) => {
      if (g.id !== id) return g;
      const filled = withEntry(g, e);
      const plain = <T extends { auto?: boolean }>(list?: T[]) => list?.map(({ auto: _auto, ...item }) => item as T);
      return { ...filled, visible: true, ...(filled.apps && { apps: plain(filled.apps) }), ...(filled.folders && { folders: plain(filled.folders) }), ...(filled.tools && { tools: plain(filled.tools) }) };
    });
    has.add(e.id);
  }
  return next.map((g) => (g.kind !== 'companion' && g.id !== 'grp-web' && empty.has(g.id) && !everything(g).length ? { ...g, visible: false } : g));
}

/* Brings the sections up to date with the desktop. `seen` remembers what was already
 * listed, so something the person removed from a section does not come back. */
export function syncDesktop(groups: DesktopGroup[], entries: DesktopEntry[], seen: string[], place: (n: number) => { x: number; y: number }) {
  const present = new Set(entries.map((e) => e.id));
  let next = without(groups, (i) => !!i.auto && !present.has(i.target ?? ''));
  const listed = new Set(next.flatMap(everything).map((i) => i.target));
  const known = new Set(seen.filter((id) => present.has(id)));
  for (const e of entries) {
    if (listed.has(e.id) || known.has(e.id)) continue;
    const section = sectionFor(e);
    let group = next.find((g) => g.id === section.id) ?? next.find((g) => g.kind === section.kind && section.id !== 'grp-images' && g.id !== 'grp-web');
    if (!group) {
      group = { ...section, visible: true, position: place(next.length), width: 316 };
      next = [...next, group];
    }
    const id = group.id;
    next = next.map((g) => (g.id === id ? withEntry(g, e) : g));
    listed.add(e.id);
    known.add(e.id);
  }
  // Things listed before get the file's real picture or icon too.
  const pictures = new Map(entries.filter((e) => e.image).map((e) => [e.id, e.image]));
  const stale = (i: { target?: string; image?: string }) => pictures.has(i.target ?? '') && pictures.get(i.target ?? '') !== i.image;
  if (next.some((g) => [...(g.files ?? []), ...(g.folders ?? [])].some(stale))) {
    const fresh = <T extends { target?: string; image?: string }>(list: T[]) => list.map((i) => (stale(i) ? { ...i, image: pictures.get(i.target ?? '') } : i));
    next = next.map((g) => ({ ...g, ...(g.files && { files: fresh(g.files) }), ...(g.folders && { folders: fresh(g.folders) }) }));
  }

  return { groups: next, seen: [...known] };
}
