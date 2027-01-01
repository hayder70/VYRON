/** One workspace as a file: to keep, or to move to another computer. Importing only ever adds. */
import { soundGroups } from '../utils/preset';
import { MAX_WORKSPACES, PARTS, addImported, exportData, loadWorkspaces } from '../utils/workspaces';
import { cleanWidgets } from '../widgets/store';
import { sha256 } from './store';

export async function workspaceFile(id: string): Promise<string | null> {
  const found = exportData(id);
  if (!found) return null;
  const body = { format: 'vyron.workspace', version: 1, name: found.name, data: found.data, thumbs: found.thumbs };
  return JSON.stringify({ ...body, sha256: await sha256(JSON.stringify(body)) });
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const PICTURE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const PLAIN = ['vyron.zone.v1'];

/* Nothing that could fetch from the web or run: no addresses as pictures, no CSS url(), no scripts. */
function safe(value: unknown, key = '', depth = 0): unknown {
  if (depth > 12) return undefined;
  if (typeof value === 'string') {
    if (/url\(|^\s*(javascript|vbscript|file):/i.test(value)) return undefined;
    if (/image|thumb|wallpaperurl|^src$/i.test(key) && !PICTURE.test(value) && !value.startsWith('app://vyron/pictures/')) return undefined;
    return value;
  }
  if (Array.isArray(value)) return value.slice(0, 3000).map((v) => safe(v, key, depth + 1)).filter((v) => v !== undefined);
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).filter(([k]) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype').map(([k, v]) => [k, safe(v, k, depth + 1)]).filter(([, v]) => v !== undefined),
  );
}

/** Returns '' when the workspace was added, otherwise why not. */
export async function importWorkspace(source: string): Promise<string> {
  if (source.length > 4_000_000) return 'That file is too large.';
  let raw: unknown;
  try {
    raw = JSON.parse(source);
  } catch {
    return 'That file is not a VYRON workspace.';
  }
  if (!isObject(raw) || raw.format !== 'vyron.workspace' || raw.version !== 1 || !isObject(raw.data)) return 'That file is not a VYRON workspace.';
  const { sha256: hash, ...body } = raw;
  if ((await sha256(JSON.stringify(body))) !== hash) return 'The file is damaged or was changed after it was made.';
  if (loadWorkspaces().list.length >= MAX_WORKSPACES) return 'There is no room for another workspace.';

  const data: Record<string, string | null> = {};
  for (const key of PARTS) {
    const value = (raw.data as Record<string, unknown>)[key];
    data[key] = null;
    if (typeof value !== 'string') continue;
    if (PLAIN.includes(key)) {
      if (/^[a-z]{1,20}$/.test(value)) data[key] = value;
      continue;
    }
    try {
      let parsed = safe(JSON.parse(value));
      if (key === 'vyron_2050_groups_v6' && !soundGroups(parsed)) return 'The sections in that file are damaged.';
      if (key === 'vyron.widgets.v1') parsed = cleanWidgets(Array.isArray(parsed) ? parsed.slice(0, 40) : []);
      data[key] = JSON.stringify(parsed);
    } catch {
      return 'That file is damaged.';
    }
  }
  const thumbs = Object.fromEntries(Object.entries(isObject(raw.thumbs) ? raw.thumbs : {}).filter((e): e is [string, string] => /^[\w-]{1,60}$/.test(e[0]) && typeof e[1] === 'string' && PICTURE.test(e[1])));
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 30) : 'Imported';
  return addImported(name, data, thumbs) ? '' : 'There is not enough room for that.';
}
