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

interface Bridge {
  pick: (kind: 'program' | 'file' | 'folder') => Promise<DesktopEntry[]>;
  add: (files: File[]) => Promise<DesktopEntry[]>;
  open: (id: string) => Promise<string>;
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
