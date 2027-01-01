/**
 * Several desktops in one: each workspace keeps its own sections, dock, library and looks.
 * The one in use lives in the ordinary storage keys; the others are put aside here.
 * A switch is carried out at the next start of the page, before anything reads those keys,
 * so nothing that is still running can write the old desktop over the new one.
 */
const STORE = 'vyron.workspaces.v1';
const NEXT = 'vyron.workspaces.next';
const LIBRARY = 'vyron.library.v1';
export const PARTS = [
  'vyron_2050_theme_v6', 'vyron_2050_groups_v6', 'vyron_2050_dock_v6', LIBRARY, 'vyron.scene.v1',
  'vyron.widgets.v1', 'vyron.panelLook.v1', 'vyron.panelLook.sections.v1', 'vyron.modes.v1', 'vyron.zone.v1',
];
export const MAX_WORKSPACES = 8;

export interface Workspace {
  id: string;
  name: string;
  /** Null for the one in use: its settings are the live ones. */
  data: Record<string, string | null> | null;
}

export interface Workspaces {
  active: string;
  list: Workspace[];
  /** Small pictures of library items, kept once for all workspaces. */
  thumbs: Record<string, string>;
}

const fresh = (): Workspaces => ({ active: 'main', list: [{ id: 'main', name: 'Main', data: null }], thumbs: {} });

export function loadWorkspaces(): Workspaces {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Workspaces | null;
    if (!raw || !Array.isArray(raw.list)) return fresh();
    const list = raw.list.filter((w) => w && typeof w.id === 'string' && typeof w.name === 'string');
    if (!list.some((w) => w.id === raw.active)) return fresh();
    return { active: raw.active, list, thumbs: raw.thumbs && typeof raw.thumbs === 'object' ? raw.thumbs : {} };
  } catch {
    return fresh();
  }
}

/** False when storage is full or off; then nothing has changed. */
function save(all: Workspaces): boolean {
  try {
    localStorage.setItem(STORE, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

function snapshot(thumbs: Record<string, string>): Record<string, string | null> {
  const data = Object.fromEntries(PARTS.map((key) => [key, localStorage.getItem(key)]));
  try {
    const library = JSON.parse(data[LIBRARY] ?? 'null');
    if (Array.isArray(library?.items)) {
      for (const item of library.items) {
        if (item?.thumb) thumbs[item.id] = item.thumb;
        delete item?.thumb;
      }
      data[LIBRARY] = JSON.stringify(library);
    }
  } catch {
    // Unreadable: kept exactly as it is.
  }
  return data;
}

function put(data: Record<string, string | null>, thumbs: Record<string, string>): void {
  for (const key of PARTS) {
    let value = data[key] ?? null;
    if (key === LIBRARY && value !== null) {
      try {
        const library = JSON.parse(value);
        for (const item of library.items ?? []) if (thumbs[item.id]) item.thumb = thumbs[item.id];
        value = JSON.stringify(library);
      } catch {
        // as it is
      }
    }
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  }
}

/** A new workspace starts as a copy of the desktop as it is now. */
export function addWorkspace(name: string): boolean {
  const all = loadWorkspaces();
  const clean = name.trim().slice(0, 30);
  if (!clean || all.list.length >= MAX_WORKSPACES) return false;
  const data = snapshot(all.thumbs);
  all.list.push({ id: `w${Date.now().toString(36)}`, name: clean, data });
  return save(all);
}

export function renameWorkspace(id: string, name: string): boolean {
  const all = loadWorkspaces();
  const clean = name.trim().slice(0, 30);
  if (!clean) return false;
  all.list = all.list.map((w) => (w.id === id ? { ...w, name: clean } : w));
  return save(all);
}

/** Removes the arrangement only. No file or program is touched, and the one in use stays. */
export function removeWorkspace(id: string): boolean {
  const all = loadWorkspaces();
  if (id === all.active) return false;
  all.list = all.list.filter((w) => w.id !== id);
  return save(all);
}

export function askSwitch(id: string): void {
  localStorage.setItem(NEXT, id);
  location.reload();
}

/** Run once, before the program reads its settings. */
export function applyPendingSwitch(): void {
  try {
    const wanted = localStorage.getItem(NEXT);
    if (!wanted) return;
    localStorage.removeItem(NEXT);
    const all = loadWorkspaces();
    const target = all.list.find((w) => w.id === wanted);
    if (!target?.data || wanted === all.active) return;
    const before = localStorage.getItem(STORE);
    const leaving = snapshot(all.thumbs);
    const data = target.data;
    all.list = all.list.map((w) => (w.id === all.active ? { ...w, data: leaving } : w.id === wanted ? { ...w, data: null } : w));
    all.active = wanted;
    if (!save(all)) return;
    try {
      put(data, all.thumbs);
    } catch {
      put(leaving, all.thumbs);
      if (before === null) localStorage.removeItem(STORE);
      else localStorage.setItem(STORE, before);
    }
  } catch {
    // Storage is off: the desktop stays as it is.
  }
}

/** The settings of one workspace, the one in use read from where it lives now. */
export function exportData(id: string): { name: string; data: Record<string, string | null>; thumbs: Record<string, string> } | null {
  const all = loadWorkspaces();
  const found = all.list.find((w) => w.id === id);
  if (!found) return null;
  const data = id === all.active ? snapshot(all.thumbs) : found.data;
  return data ? { name: found.name, data, thumbs: all.thumbs } : null;
}

/** Adds a workspace read from a file beside the others. */
export function addImported(name: string, data: Record<string, string | null>, thumbs: Record<string, string>): boolean {
  const all = loadWorkspaces();
  if (all.list.length >= MAX_WORKSPACES) return false;
  all.thumbs = { ...thumbs, ...all.thumbs };
  all.list.push({ id: `w${Date.now().toString(36)}`, name, data });
  return save(all);
}
