/** VYRON's own settings as a whole: what a backup holds, and how one is checked and put back. */
import { desktop } from '../utils/desktop';

/* Left out of every backup: the publisher's private key, sign-in tokens and passing states. */
const LEAVE = /^(vyron\.(publisher|boot|backups|damaged|preset|workspaces\.next)|vyron_pinterest_oauth)/;
export const isSetting = (key: string) => /^vyron[._]/.test(key) && !LEAVE.test(key);

export type Kind = 'auto' | 'point' | 'manual';

export interface Backup {
  format: 'vyron.backup';
  version: 1;
  made: string;
  kind: Kind;
  data: Record<string, string>;
  sha256: string;
}

export interface Listed {
  name: string;
  kind: Kind;
  at: number;
  bytes: number;
}

export async function sha256(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function settings(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of Object.keys(localStorage).sort()) if (isSetting(key)) out[key] = localStorage.getItem(key)!;
  return out;
}

export async function makeBackup(kind: Kind): Promise<string> {
  const body = { format: 'vyron.backup' as const, version: 1 as const, made: new Date().toISOString(), kind, data: settings() };
  return JSON.stringify({ ...body, sha256: await sha256(JSON.stringify(body)) });
}

/** Null when the text is not a whole, unchanged VYRON backup. */
export async function readBackup(text: string): Promise<Backup | null> {
  if (text.length > 30_000_000) return null;
  try {
    const raw = JSON.parse(text);
    const { sha256: hash, ...body } = raw;
    if (body.format !== 'vyron.backup' || body.version !== 1 || typeof body.data !== 'object' || !body.data) return null;
    if ((await sha256(JSON.stringify(body))) !== hash) return null;
    if (!Object.entries(body.data).every(([k, v]) => isSetting(k) && typeof v === 'string')) return null;
    return raw as Backup;
  } catch {
    return null;
  }
}

/* The installed program keeps backups as files; the web preview keeps a few in the browser. */
const LOCAL = 'vyron.backups.v1';
const local = (): { name: string; text: string; kind: Kind; at: number }[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
};

export async function keepBackup(kind: Kind): Promise<boolean> {
  try {
    const text = await makeBackup(kind);
    if (desktop?.backupSave) return !!(await desktop.backupSave(text, kind));
    const at = Date.now();
    // The newest three; the older ones go only once the new one is safely written.
    localStorage.setItem(LOCAL, JSON.stringify([{ name: `${kind}-${at}`, text, kind, at }, ...local()].slice(0, 3)));
    return true;
  } catch {
    return false;
  }
}

export async function listBackups(): Promise<Listed[]> {
  if (desktop?.backupList) return (await desktop.backupList()) ?? [];
  return local().map((b) => ({ name: b.name, kind: b.kind, at: b.at, bytes: b.text.length }));
}

export async function loadBackup(name: string): Promise<string | null> {
  if (desktop?.backupRead) return desktop.backupRead(name);
  return local().find((b) => b.name === name)?.text ?? null;
}

/**
 * Puts a checked backup back. The present state is kept as a restore point first; if writing
 * fails half way, what was there is written again. The caller reloads the page afterwards.
 */
export async function restore(text: string): Promise<boolean> {
  const backup = await readBackup(text);
  if (!backup) return false;
  await keepBackup('point');
  const before = settings();
  const write = (data: Record<string, string>) => {
    Object.keys(settings()).forEach((key) => localStorage.removeItem(key));
    Object.entries(data).forEach(([key, value]) => localStorage.setItem(key, value));
  };
  try {
    write(backup.data);
    return true;
  } catch {
    write(before);
    return false;
  }
}

/** Once a day, after the program has been running well for a while. */
export async function dailyBackup(): Promise<void> {
  const newest = (await listBackups()).filter((b) => b.kind === 'auto').reduce((a, b) => Math.max(a, b.at), 0);
  if (Date.now() - newest > 24 * 3600 * 1000) await keepBackup('auto');
}
