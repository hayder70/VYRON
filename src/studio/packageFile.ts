/**
 * A `.vyronpkg` file: widgets, a theme or a desktop layout. It holds no code. Reading one only
 * describes it; nothing is kept until the person has seen what it asks for and says yes.
 * The SHA-256 inside catches a damaged or edited file. It does not say who made it.
 */
import { LIMITS, type Widget } from '../widgets/store';
import { PICTURE, check, type WidgetDef } from './format';
import { verify, type Signature } from '../market/sign';
import { allPermissions, component } from './library';
import { cleanTheme, type ThemePack } from './themeStore';

export const KINDS = ['widget', 'collection', 'theme', 'layout', 'desktop'] as const;
export type PackageKind = (typeof KINDS)[number];

export interface Package {
  format: 'vyron.package';
  version: 1;
  kind: PackageKind;
  name: string;
  author: string;
  license: string;
  components: WidgetDef[];
  theme?: ThemePack;
  layout?: Widget[];
  /** The rest is for the Marketplace; a plain Studio export leaves it out. */
  id?: string;
  version_name?: string;
  category?: string;
  description?: string;
  screenshots?: string[];
  requires?: { id: string; version: string }[];
}

export const PACKAGE_ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
export const RELEASE = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

export const MAX_PACKAGE = 4_000_000;
const MAX_INSIDE = 30;

export async function digest(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The components named, and every component they are built from. */
export function withParts(ids: string[]): WidgetDef[] {
  const out = new Map<string, WidgetDef>();
  const visit = (id: string) => {
    const def = component(id)?.def;
    if (!def || out.has(id)) return;
    out.set(id, def);
    def.elements.forEach((e) => e.component && visit(e.component));
  };
  ids.forEach(visit);
  return [...out.values()];
}

/** Where widgets sit and how they look. What was written in them stays on this computer. */
export const bareLayout = (widgets: Widget[]): Widget[] =>
  widgets.map((w) => {
    const { text, todos, days, vars, items, ...data } = w.data;
    return { ...w, data };
  });

export async function pack(body: Omit<Package, 'format' | 'version'>, sign?: (text: string) => Promise<Signature>): Promise<string> {
  const content: Package = { format: 'vyron.package', version: 1, ...body };
  const text = JSON.stringify(content);
  return JSON.stringify({ ...content, sha256: await digest(text), ...(sign && { signature: await sign(text) }) }, null, 2);
}

export function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '-').replace(/^-+|-+$/g, '') || 'vyron'}.vyronpkg`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export interface Reading {
  pkg?: Package;
  problem?: string;
  permissions: string[];
  sha256?: string;
  /** Fingerprint of the key that signed it, when it is signed. */
  signer?: string;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const words = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

export async function read(text: string, cleanWidgets: (raw: unknown[]) => Widget[]): Promise<Reading> {
  const no = (problem: string): Reading => ({ problem, permissions: [] });
  if (text.length > MAX_PACKAGE) return no('That file is too large to be a VYRON package.');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return no('That file is not a VYRON package.');
  }
  if (!isObject(raw) || raw.format !== 'vyron.package' || raw.version !== 1 || !KINDS.includes(raw.kind as PackageKind)) return no('That file is not a VYRON package.');
  const { sha256, signature, ...content } = raw;
  if (typeof sha256 !== 'string' || (await digest(JSON.stringify(content))) !== sha256) return no('The file is damaged or was changed after it was made.');
  let signer: string | undefined;
  if (signature !== undefined) {
    signer = (await verify(JSON.stringify(content), signature)) ?? undefined;
    if (!signer) return no('The signature does not match this file.');
  }

  const list = Array.isArray(raw.components) ? raw.components : [];
  if (list.length > MAX_INSIDE) return no('That package holds too many widgets.');
  const made: WidgetDef[] = [];
  for (const item of list) {
    const { def, errors } = check(item);
    if (!def) return no(`A widget inside is not valid: ${errors[0]?.at} ${errors[0]?.message}`);
    if (made.some((d) => d.id === def.id)) return no('Two widgets inside have the same id.');
    made.push(def);
  }
  const find = (id: string) => made.find((d) => d.id === id) ?? component(id)?.def;
  for (const def of made) for (const e of def.elements) if (e.component && !find(e.component)) return no(`It needs a component that is not included: ${e.component}`);

  const themed = raw.kind === 'theme' || raw.kind === 'desktop';
  const laid = raw.kind === 'layout' || raw.kind === 'desktop';
  const theme = themed ? cleanTheme(raw.theme) : null;
  if (themed && !theme) return no('The theme inside is not valid.');
  const layout = laid && Array.isArray(raw.layout) ? cleanWidgets(raw.layout.slice(0, LIMITS.count)) : undefined;
  if (laid && !layout) return no('The layout inside is not valid.');

  const requires = (Array.isArray(raw.requires) ? raw.requires.slice(0, 10) : []).flatMap((r) => (isObject(r) && typeof r.id === 'string' && PACKAGE_ID.test(r.id) && typeof r.version === 'string' && RELEASE.test(r.version) ? [{ id: r.id, version: r.version }] : []));
  const screenshots = (Array.isArray(raw.screenshots) ? raw.screenshots.slice(0, 2) : []).filter((s): s is string => typeof s === 'string' && s.length <= 300_000 && PICTURE.test(s));
  if ((raw.kind === 'widget' || raw.kind === 'collection') && !made.length) return no('That package is empty.');

  return {
    pkg: {
      format: 'vyron.package', version: 1, kind: raw.kind as PackageKind, name: words(raw.name, 40), author: words(raw.author, 40), license: words(raw.license, 40), components: made,
      ...(theme && { theme }), ...(layout && { layout: bareLayout(layout) }),
      ...(typeof raw.id === 'string' && PACKAGE_ID.test(raw.id) && { id: raw.id }),
      ...(typeof raw.version_name === 'string' && RELEASE.test(raw.version_name) && { version_name: raw.version_name }),
      ...(typeof raw.category === 'string' && { category: raw.category.slice(0, 20) }),
      ...(typeof raw.description === 'string' && { description: raw.description.slice(0, 600) }),
      ...(requires.length && { requires }),
      ...(screenshots.length && { screenshots }),
    },
    sha256,
    signer,
    permissions: [...new Set(made.flatMap((d) => allPermissions(d, find)))],
  };
}

