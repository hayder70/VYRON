import type { DesktopGroup, WorkspaceZone } from '../types/vyron';

/**
 * Space, Studio and Focus each remember which sections are kept open and which are
 * hidden. Leaving a mode writes its arrangement down; coming back puts it up again.
 */
export interface Arrangement {
  open: string[];
  hidden: string[];
}

export const MODES_KEY = 'vyron.modes.v1';
export const ZONE_KEY = 'vyron.zone.v1';

const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 200) : []);

function readAll(): Partial<Record<WorkspaceZone, Arrangement>> {
  try {
    const raw = JSON.parse(localStorage.getItem(MODES_KEY) ?? 'null');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

export function loadZone(): WorkspaceZone {
  try {
    const raw = localStorage.getItem(ZONE_KEY);
    return raw === 'creative' || raw === 'focus' ? raw : 'overview';
  } catch {
    return 'overview';
  }
}

/** Keeps the arrangement of the mode being left, and returns the groups as the next mode had them. */
export function switchMode(from: WorkspaceZone, to: WorkspaceZone, groups: DesktopGroup[]): DesktopGroup[] {
  const all = readAll();
  all[from] = { open: groups.filter((g) => g.open).map((g) => g.id), hidden: groups.filter((g) => !g.visible).map((g) => g.id) };
  try {
    localStorage.setItem(MODES_KEY, JSON.stringify(all));
    localStorage.setItem(ZONE_KEY, to);
  } catch {
    // Kept for this visit only.
  }
  const next = all[to];
  return groups.map((g) => {
    if (g.kind === 'companion') return g;
    // A first visit to Focus starts quiet; a first visit elsewhere changes nothing.
    if (!next) return to === 'focus' ? { ...g, open: false } : g;
    return { ...g, open: ids(next.open).includes(g.id), visible: !ids(next.hidden).includes(g.id) };
  });
}
