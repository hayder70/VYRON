/**
 * The VYRON widget format, version 1: a list of things to draw, and nothing to run.
 * Everything read from a file or typed in developer mode passes through `check`, which
 * builds a clean copy field by field and says what is wrong and where.
 */
import { MAX_EXPRESSION, NAMES, inBraces, namesIn, type Value } from './expr';

export const FORMAT = 'vyron.widget';
export const VERSION = 1;

export const ELEMENT_TYPES = ['text', 'image', 'icon', 'button', 'shape', 'graph', 'progress', 'clock', 'toggle', 'slider', 'use'] as const;
export type ElementType = (typeof ELEMENT_TYPES)[number];

export const PERMISSIONS: Record<string, [string, string]> = {
  'system.cpu': ['Read how busy the processor is', 'قراءة انشغال المعالج'],
  'system.ram': ['Read how much memory is in use', 'قراءة استخدام الذاكرة'],
  'system.gpu': ['Read how busy the graphics card is', 'قراءة انشغال كرت الشاشة'],
  'system.storage': ['Read how full the drive is', 'قراءة امتلاء القرص'],
  'system.net': ['Read network traffic totals', 'قراءة حجم حركة الشبكة'],
  'system.battery': ['Read the battery level', 'قراءة مستوى البطارية'],
  media: ['Press the play, next and previous keys', 'الضغط على أزرار التشغيل والتالي والسابق'],
};

export const ICONS = ['star', 'heart', 'sun', 'moon', 'cloud', 'bell', 'clock', 'calendar', 'check', 'plus', 'minus', 'play', 'pause', 'next', 'prev', 'cpu', 'memory', 'disk', 'wifi', 'battery', 'music', 'folder', 'home', 'zap', 'flag', 'coffee', 'book', 'leaf'] as const;
export type IconName = (typeof ICONS)[number];

export type Action =
  | { do: 'add'; var: string; by: number }
  | { do: 'set'; var: string; value: string }
  | { do: 'toggle'; var: string }
  | { do: 'media'; key: 'prev' | 'play' | 'next' };

export interface Element {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  w: number;
  h: number;
  /** An expression; the element is drawn only while it is true. */
  show?: string;
  color?: string;
  alpha?: number;
  radius?: number;
  text?: string;
  size?: number;
  align?: 'start' | 'center' | 'end';
  bold?: boolean;
  src?: string;
  icon?: IconName;
  action?: Action;
  shape?: 'rect' | 'circle' | 'line';
  value?: string;
  style?: 'bar' | 'ring';
  face?: 'digital' | 'analog';
  seconds?: boolean;
  hour24?: boolean;
  var?: string;
  min?: number;
  max?: number;
  component?: string;
}

export interface WidgetDef {
  format: typeof FORMAT;
  version: typeof VERSION;
  id: string;
  name: string;
  author: string;
  license: string;
  description: string;
  width: number;
  height: number;
  permissions: string[];
  vars: Record<string, Value>;
  elements: Element[];
}

export interface Problem {
  at: string;
  message: string;
}

/** `parts`: components inside one component. It keeps nesting from multiplying into thousands of elements. */
export const LIMIT = { elements: 80, vars: 20, image: 300_000, file: 2_000_000, depth: 3, parts: 6 };
export const ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
const NAME = /^[A-Za-z_]\w{0,23}$/;
const HEX = /^#[0-9a-f]{6}$/i;
/** Pictures travel inside the widget. SVG is left out: it can point elsewhere. */
export const PICTURE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const FIELDS: Record<ElementType, string[]> = {
  text: ['text', 'size', 'align', 'bold', 'color'],
  image: ['src', 'radius', 'alpha'],
  icon: ['icon', 'color', 'action'],
  button: ['text', 'size', 'color', 'radius', 'alpha', 'action'],
  shape: ['shape', 'color', 'radius', 'alpha'],
  graph: ['value', 'color', 'max'],
  progress: ['value', 'color', 'style', 'max'],
  clock: ['face', 'seconds', 'hour24', 'color', 'size'],
  toggle: ['var', 'text', 'color'],
  slider: ['var', 'min', 'max', 'color'],
  use: ['component'],
};

export interface Checked {
  /** Only when there is nothing wrong. */
  def: WidgetDef | null;
  /** What could be read, for carrying on with unfinished work in the builder. */
  partial?: WidgetDef;
  errors: Problem[];
  warnings: Problem[];
}

export function check(raw: unknown): Checked {
  const errors: Problem[] = [];
  const warnings: Problem[] = [];
  const bad = (at: string, message: string) => void errors.push({ at, message });
  if (!isObject(raw)) return { def: null, errors: [{ at: '', message: 'A widget is a JSON object.' }], warnings };
  if (raw.format !== FORMAT) bad('format', `"format" must be "${FORMAT}".`);
  if (raw.version !== VERSION) bad('version', `This VYRON reads version ${VERSION}.`);
  const known = ['format', 'version', 'id', 'name', 'author', 'license', 'description', 'width', 'height', 'permissions', 'vars', 'elements'];
  for (const key of Object.keys(raw)) if (!known.includes(key)) warnings.push({ at: key, message: 'This field is not part of the format and is dropped.' });

  const words = (key: string, max: number, required = false) => {
    const v = raw[key];
    if (v === undefined || v === '') {
      if (required) bad(key, 'This is needed.');
      return '';
    }
    if (typeof v !== 'string' || v.length > max) {
      bad(key, `Text of at most ${max} letters.`);
      return '';
    }
    return v;
  };
  const number = (v: unknown, at: string, min: number, max: number, fallback: number) => {
    if (v === undefined) return fallback;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
      bad(at, `A number from ${min} to ${max}.`);
      return fallback;
    }
    return Math.round(v * 100) / 100;
  };

  const id = words('id', 40, true);
  if (id && !ID.test(id)) bad('id', 'Small letters, numbers and dashes, 2 to 40.');

  const permissions: string[] = [];
  if (raw.permissions !== undefined && !Array.isArray(raw.permissions)) bad('permissions', 'A list.');
  for (const p of Array.isArray(raw.permissions) ? raw.permissions : []) {
    if (typeof p !== 'string' || !Object.hasOwn(PERMISSIONS, p)) bad('permissions', `Unknown permission "${String(p).slice(0, 30)}".`);
    else if (!permissions.includes(p)) permissions.push(p);
  }

  const vars: Record<string, Value> = {};
  if (raw.vars !== undefined && !isObject(raw.vars)) bad('vars', 'An object of names and starting values.');
  const entries = isObject(raw.vars) ? Object.entries(raw.vars) : [];
  if (entries.length > LIMIT.vars) bad('vars', `At most ${LIMIT.vars} values.`);
  for (const [name, v] of entries.slice(0, LIMIT.vars)) {
    if (!NAME.test(name) || name === '__proto__') bad(`vars.${name.slice(0, 24)}`, 'A name of letters, numbers and _.');
    else if (!(typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 200))) bad(`vars.${name}`, 'A number, true or false, or short text.');
    else vars[name] = v as Value;
  }

  const used = new Set<string>();
  const expression = (source: string, at: string) => {
    if (source.length > MAX_EXPRESSION) return bad(at, 'The expression is too long.');
    try {
      const found = namesIn(source);
      for (const n of found.names) {
        const needs = NAMES[n];
        if (needs) {
          used.add(needs);
          if (!permissions.includes(needs)) bad(at, `"${n}" needs the permission "${needs}".`);
        }
      }
      for (const v of found.vars) if (!Object.hasOwn(vars, v)) bad(at, `var.${v} is not listed in "vars".`);
    } catch (e) {
      bad(at, (e as Error).message);
    }
  };

  if (!Array.isArray(raw.elements)) bad('elements', 'A list of elements.');
  const list = Array.isArray(raw.elements) ? raw.elements : [];
  if (list.length > LIMIT.elements) bad('elements', `At most ${LIMIT.elements} elements.`);
  const ids = new Set<string>();
  const elements: Element[] = [];
  list.slice(0, LIMIT.elements).forEach((item, i) => {
    const at = `elements[${i}]`;
    if (!isObject(item)) return bad(at, 'An object.');
    const type = item.type as ElementType;
    if (!ELEMENT_TYPES.includes(type)) return bad(`${at}.type`, `Unknown element "${String(item.type).slice(0, 20)}".`);
    const eid = typeof item.id === 'string' && /^[\w-]{1,24}$/.test(item.id) && !ids.has(item.id) ? item.id : `e${i + 1}-${type}`;
    ids.add(eid);
    const out: Element = {
      id: eid,
      type,
      x: number(item.x, `${at}.x`, -720, 720, 0),
      y: number(item.y, `${at}.y`, -640, 640, 0),
      w: number(item.w, `${at}.w`, 1, 720, 80),
      h: number(item.h, `${at}.h`, 1, 640, 40),
    };
    const fields = FIELDS[type];
    for (const key of Object.keys(item)) if (!['id', 'type', 'x', 'y', 'w', 'h', 'show', ...fields].includes(key)) warnings.push({ at: `${at}.${key}`, message: `"${type}" has no such setting; it is dropped.` });
    if (item.show !== undefined && item.show !== '') {
      if (typeof item.show !== 'string') bad(`${at}.show`, 'An expression.');
      else {
        out.show = item.show;
        expression(item.show, `${at}.show`);
      }
    }
    const has = (key: string) => fields.includes(key) && item[key] !== undefined && item[key] !== '';
    if (has('color')) typeof item.color === 'string' && HEX.test(item.color) ? (out.color = item.color) : bad(`${at}.color`, 'A colour such as #ffc4d8.');
    if (has('alpha')) out.alpha = number(item.alpha, `${at}.alpha`, 0, 100, 100);
    if (has('radius')) out.radius = number(item.radius, `${at}.radius`, 0, 400, 0);
    if (has('size')) out.size = number(item.size, `${at}.size`, 6, 200, 14);
    if (has('min')) out.min = number(item.min, `${at}.min`, -1e12, 1e12, 0);
    if (has('max')) out.max = number(item.max, `${at}.max`, -1e12, 1e12, 100);
    for (const key of ['bold', 'seconds', 'hour24'] as const) if (has(key)) out[key] = item[key] === true;
    if (has('align')) out.align = item.align === 'center' || item.align === 'end' ? item.align : 'start';
    if (has('shape')) out.shape = item.shape === 'circle' || item.shape === 'line' ? item.shape : 'rect';
    if (has('style')) out.style = item.style === 'ring' ? 'ring' : 'bar';
    if (has('face')) out.face = item.face === 'analog' ? 'analog' : 'digital';
    if (has('icon')) ICONS.includes(item.icon as IconName) ? (out.icon = item.icon as IconName) : bad(`${at}.icon`, 'Not one of the built-in icons.');
    if (has('text')) {
      if (typeof item.text !== 'string' || item.text.length > 500) bad(`${at}.text`, 'Text of at most 500 letters.');
      else {
        out.text = item.text;
        for (const source of inBraces(item.text)) expression(source, `${at}.text`);
      }
    }
    if (has('src')) {
      if (typeof item.src !== 'string' || item.src.length > LIMIT.image || !PICTURE.test(item.src)) bad(`${at}.src`, 'A PNG, JPEG or WebP picture kept inside the widget, under 220 KB. Web addresses and file paths are not allowed.');
      else out.src = item.src;
    }
    if (fields.includes('value')) {
      if (typeof item.value !== 'string' || !item.value) bad(`${at}.value`, 'An expression, for example cpu.');
      else {
        out.value = item.value;
        expression(item.value, `${at}.value`);
      }
    }
    if (fields.includes('var')) {
      if (typeof item.var !== 'string' || !Object.hasOwn(vars, item.var)) bad(`${at}.var`, 'The name of one of the widget\u2019s "vars".');
      else out.var = item.var;
    }
    if (fields.includes('component')) {
      if (typeof item.component !== 'string' || !ID.test(item.component)) bad(`${at}.component`, 'The id of a component.');
      else if (item.component === id) bad(`${at}.component`, 'A component cannot contain itself.');
      else out.component = item.component;
    }
    if (fields.includes('action') && item.action !== undefined) {
      const a = item.action;
      const target = isObject(a) && typeof a.var === 'string' && Object.hasOwn(vars, a.var) ? a.var : '';
      if (!isObject(a)) bad(`${at}.action`, 'An object such as {"do":"add","var":"count","by":1}.');
      else if (a.do === 'media' && (a.key === 'prev' || a.key === 'play' || a.key === 'next')) {
        out.action = { do: 'media', key: a.key };
        used.add('media');
        if (!permissions.includes('media')) bad(`${at}.action`, 'Media keys need the permission "media".');
      } else if (a.do === 'add' && target) out.action = { do: 'add', var: target, by: number(a.by, `${at}.action.by`, -1e9, 1e9, 1) };
      else if (a.do === 'toggle' && target) out.action = { do: 'toggle', var: target };
      else if (a.do === 'set' && target && typeof a.value === 'string') {
        out.action = { do: 'set', var: target, value: a.value };
        expression(a.value, `${at}.action.value`);
      } else bad(`${at}.action`, '"do" is add, set, toggle or media, and "var" is one of the widget\u2019s "vars".');
    }
    elements.push(out);
  });

  for (const p of permissions) if (!used.has(p)) warnings.push({ at: 'permissions', message: `"${p}" is asked for but not used.` });

  if (elements.filter((e) => e.type === 'use').length > LIMIT.parts) bad('elements', `At most ${LIMIT.parts} components inside one widget.`);

  const def: WidgetDef = {
    format: FORMAT,
    version: VERSION,
    id,
    name: words('name', 40, true),
    author: words('author', 40),
    license: words('license', 40),
    description: words('description', 300),
    width: number(raw.width, 'width', 120, 720, 260),
    height: number(raw.height, 'height', 90, 640, 160),
    permissions,
    vars,
    elements,
  };
  // What cannot be drawn safely is not handed on, even as unfinished work.
  let inside = 0;
  const safe = { ...def, elements: def.elements.filter((e) => e.type !== 'use' || ++inside <= LIMIT.parts) };
  return { def: errors.length ? null : def, partial: safe, errors, warnings };
}

/** JSON text to a checked widget, with the line of a typing mistake. */
export function checkText(source: string): Checked {
  if (source.length > LIMIT.file) return { def: null, errors: [{ at: '', message: 'That is too large to be a widget.' }], warnings: [] };
  let raw: unknown;
  try {
    raw = JSON.parse(source);
  } catch (e) {
    const message = (e as Error).message;
    const position = /position (\d+)/.exec(message);
    const line = position ? source.slice(0, Number(position[1])).split('\n').length : 0;
    return { def: null, errors: [{ at: line ? `line ${line}` : 'JSON', message }], warnings: [] };
  }
  return check(raw);
}

export const blank = (id: string, name: string): WidgetDef => ({ format: FORMAT, version: VERSION, id, name, author: '', license: '', description: '', width: 260, height: 160, permissions: [], vars: {}, elements: [] });

/** The permissions a definition really needs, so the visual builder can ask for exactly those. */
export function neededPermissions(def: WidgetDef): string[] {
  const out = new Set<string>();
  const read = (source: string) => {
    try {
      for (const n of namesIn(source).names) if (NAMES[n]) out.add(NAMES[n]);
    } catch {
      // Reported by check.
    }
  };
  for (const e of def.elements) {
    if (e.show) read(e.show);
    if (e.value) read(e.value);
    if (e.text) inBraces(e.text).forEach(read);
    if (e.action?.do === 'set') read(e.action.value);
    if (e.action?.do === 'media') out.add('media');
  }
  return [...out];
}
