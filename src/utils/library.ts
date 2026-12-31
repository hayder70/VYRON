import { APP_CATALOG, TOOL_CATALOG, type DesktopGroup, type DockAppItem } from '../types/vyron';
import type { AppIconId } from '../components/AppIcons';

/**
 * The section library: every program and file lives in exactly one section.
 * Only names and small thumbnails are stored; nothing on disk is moved or changed.
 */
export interface LibraryItem {
  id: string;
  name: string;
  section: string;
  origin: 'app' | 'tool' | 'file';
  thumb?: string;
  bytes?: number;
  /** Installed program only: what to open. */
  target?: string;
}

export interface LibrarySection {
  id: string;
  title: string;
  titleAr: string;
  icon: AppIconId;
}

export interface Library {
  dockMode: 'sections' | 'apps';
  items: LibraryItem[];
  custom: { id: string; title: string }[];
  /** Names already imported once, so removed entries do not come back. */
  seen: string[];
  /** Section ids in the order the user arranged them. */
  order: string[];
  /** Write each section's name under its dock circle. */
  showLabels: boolean;
  /** A colour of its own for a dock circle, by section or app id. */
  iconColors: Record<string, string>;
  /** The person's own pictures for dock circles. */
  iconImages?: Record<string, string>;
  /** How a section's items are shown; unset is the order they were added or dragged into. */
  sort?: Record<string, SortBy>;
}

export type SortBy = 'name' | 'type';

const collator = new Intl.Collator(['ar', 'en'], { numeric: true, sensitivity: 'base' });

/** The same list in, the same list out: ties are settled by name, then by id. */
export function sortItems(items: LibraryItem[], by: SortBy | undefined): LibraryItem[] {
  if (!by) return items;
  const name = (a: LibraryItem, b: LibraryItem) => collator.compare(a.name, b.name) || a.id.localeCompare(b.id);
  return [...items].sort(by === 'name' ? name : (a, b) => collator.compare(extensionOf(a.name), extensionOf(b.name)) || name(a, b));
}

const KEY = 'vyron.library.v1';
const MAX_ITEMS = 1000;

export const BUILTIN_SECTIONS: LibrarySection[] = [
  { id: 'images', title: 'Images', titleAr: 'الصور', icon: 'sec-images' },
  { id: 'audio', title: 'Audio', titleAr: 'النغمات', icon: 'sec-audio' },
  { id: 'videos', title: 'Videos', titleAr: 'الفيديوهات', icon: 'sec-videos' },
  { id: 'windows', title: 'Windows Apps', titleAr: 'برامج ويندوز', icon: 'sec-windows' },
  { id: 'ai', title: 'AI', titleAr: 'الذكاء الاصطناعي', icon: 'sec-ai' },
  { id: 'files', title: 'Files', titleAr: 'الملفات', icon: 'sec-files' },
];

export function allSections(lib: Library): LibrarySection[] {
  const all: LibrarySection[] = [
    ...BUILTIN_SECTIONS,
    ...lib.custom.map((c) => ({ id: c.id, title: c.title, titleAr: c.title, icon: 'sec-files' as const })),
  ];
  const rank = (id: string) => {
    const at = lib.order.indexOf(id);
    return at < 0 ? lib.order.length : at;
  };
  return all.sort((a, b) => rank(a.id) - rank(b.id));
}

/** Two entries trade places; every other one stays where it was. */
export function swap<T extends { id: string }>(list: T[], a: string, b: string): T[] {
  const i = list.findIndex((x) => x.id === a);
  const j = list.findIndex((x) => x.id === b);
  if (i < 0 || j < 0 || i === j) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

const EXTENSIONS: Record<string, string[]> = {
  images: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'ico', 'tif', 'tiff', 'heic', 'avif'],
  audio: ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac', 'wma', 'opus', 'mid', 'midi'],
  videos: ['mp4', 'mkv', 'mov', 'avi', 'webm', 'wmv', 'flv', 'm4v', 'mpg', 'mpeg', '3gp'],
  windows: ['exe', 'lnk', 'msi', 'appx', 'msix', 'bat', 'cmd', 'url'],
};

const AI_NAMES =
  /\b(ai|chatgpt|openai|claude|gemini|copilot|midjourney|perplexity|deepseek|ollama|grok|mistral|stable diffusion|comfyui|lm studio|whisper|cursor)\b/i;

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export function classify(name: string, origin: LibraryItem['origin']): string {
  if (origin === 'tool') return 'ai';
  const ext = extensionOf(name);
  const media = ['images', 'audio', 'videos'].find((s) => EXTENSIONS[s].includes(ext));
  if (media) return media;
  if (AI_NAMES.test(name)) return 'ai';
  if (origin === 'app' || EXTENSIONS.windows.includes(ext)) return 'windows';
  return 'files';
}

export function newId(): string {
  return `it-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Brings in programs and files already known to the desktop, each only once. */
export function importKnown(lib: Library, groups: DesktopGroup[], dockApps: DockAppItem[]): Library {
  const found: [string, LibraryItem['origin']][] = [
    ...APP_CATALOG.map((a) => [a.label, 'app'] as [string, 'app']),
    ...TOOL_CATALOG.map((t) => [t.name, 'tool'] as [string, 'tool']),
    ...dockApps.map((d) => [d.label, 'app'] as [string, 'app']),
    ...groups.flatMap((g) => [
      ...(g.apps ?? []).map((a) => [a.label, 'app'] as [string, 'app']),
      ...(g.tools ?? []).map((t) => [t.name, 'tool'] as [string, 'tool']),
      ...(g.files ?? []).map((f) => [f.name, 'file'] as [string, 'file']),
    ]),
  ];
  const seen = new Set(lib.seen);
  const added: LibraryItem[] = [];
  for (const [name, origin] of found) {
    if (seen.has(name)) continue;
    seen.add(name);
    added.push({ id: newId(), name, origin, section: classify(name, origin) });
  }
  if (added.length === 0) return lib;
  return { ...lib, items: [...lib.items, ...added].slice(0, MAX_ITEMS), seen: [...seen] };
}

export function loadLibrary(): Library {
  const empty: Library = { dockMode: 'sections', items: [], custom: [], seen: [], order: [], showLabels: false, iconColors: {} };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return empty;
    const custom = (Array.isArray(raw.custom) ? raw.custom : []).filter(
      (c: unknown): c is { id: string; title: string } =>
        !!c && typeof (c as { id?: unknown }).id === 'string' && typeof (c as { title?: unknown }).title === 'string',
    );
    const ids = new Set([...BUILTIN_SECTIONS.map((s) => s.id), ...custom.map((c: { id: string }) => c.id)]);
    const items = (Array.isArray(raw.items) ? raw.items : [])
      .filter(
        (i: Partial<LibraryItem> | null) => !!i && typeof i.id === 'string' && typeof i.name === 'string',
      )
      .map((i: LibraryItem) => ({
        ...i,
        section: ids.has(i.section) ? i.section : 'files',
        // Only our own small thumbnails and program icons are accepted back from storage.
        thumb: typeof i.thumb === 'string' && /^data:image\/(jpeg|png);base64,/.test(i.thumb) ? i.thumb : undefined,
        target: typeof i.target === 'string' ? i.target : undefined,
      }));
    return {
      dockMode: raw.dockMode === 'apps' ? 'apps' : 'sections',
      items,
      custom,
      order: (Array.isArray(raw.order) ? raw.order : []).filter((s: unknown) => typeof s === 'string'),
      showLabels: raw.showLabels === true,
      iconImages: Object.fromEntries(
        Object.entries((raw.iconImages ?? {}) as Record<string, unknown>).filter(
          (e): e is [string, string] => typeof e[1] === 'string' && e[1].length < 80_000 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(e[1]),
        ),
      ),
      sort: Object.fromEntries(Object.entries((raw.sort ?? {}) as Record<string, unknown>).filter((e): e is [string, SortBy] => e[1] === 'name' || e[1] === 'type')),
      iconColors: Object.fromEntries(
        Object.entries((raw.iconColors ?? {}) as Record<string, unknown>).filter(
          (e): e is [string, string] => typeof e[1] === 'string' && /^#[0-9a-f]{6}$/i.test(e[1]),
        ),
      ),
      seen: (Array.isArray(raw.seen) ? raw.seen : []).filter((s: unknown) => typeof s === 'string'),
    };
  } catch {
    return empty;
  }
}

export function saveLibrary(lib: Library): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(lib));
  } catch {
    // Storage full: keep the arrangement and drop the thumbnails.
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...lib, items: lib.items.map(({ thumb, ...i }) => i) }));
    } catch {
      // storage unavailable
    }
  }
}

export function makeThumbnail(url: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 96;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      if (!ctx || !side) return resolve(undefined);
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      resolve(canvas.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = () => resolve(undefined);
    img.src = url;
  });
}
