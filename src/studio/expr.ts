/**
 * The only "code" a VYRON widget can hold: small expressions such as `{cpu}%` or `var.count + 1`.
 * They are parsed here and worked out here; nothing is ever handed to JavaScript to run.
 * A name is either on the list below or one of the widget's own `var.` values.
 */
export type Value = number | string | boolean | null;

/** Each name, and the permission a widget needs to read it. */
export const NAMES: Record<string, string> = {
  time: '', hour: '', minute: '', second: '', day: '', month: '', year: '', weekday: '', date: '',
  cpu: 'system.cpu', ram: 'system.ram', gpu: 'system.gpu', disk: 'system.storage',
  down: 'system.net', up: 'system.net', battery: 'system.battery', charging: 'system.battery',
};

const num = (v: Value) => (typeof v === 'number' ? v : typeof v === 'boolean' ? Number(v) : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const say = (v: Value) => (v === null ? '—' : String(v));
const math = (fn: (...n: number[]) => number) => (args: Value[]): Value => {
  const n = args.map(num);
  if (!n.length || n.some((x) => x === null)) return null;
  const out = fn(...(n as number[]));
  return Number.isFinite(out) ? out : null;
};

const FUNCTIONS: Record<string, (args: Value[]) => Value> = {
  min: math(Math.min),
  max: math(Math.max),
  round: math((v, places = 0) => Math.round(v * 10 ** places) / 10 ** places),
  floor: math(Math.floor),
  ceil: math(Math.ceil),
  abs: math(Math.abs),
  pad: ([v = null, width = 2]) => say(v).padStart(Math.min(12, Math.max(0, num(width) ?? 2)), '0'),
  upper: ([v = null]) => say(v).toUpperCase(),
  lower: ([v = null]) => say(v).toLowerCase(),
  size: ([v = null]) => {
    const n = num(v);
    if (n === null) return null;
    return n >= 2 ** 30 ? `${(n / 2 ** 30).toFixed(1)} GB` : n >= 2 ** 20 ? `${(n / 2 ** 20).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;
  },
};

type Node =
  | { k: 'value'; v: Value }
  | { k: 'name'; n: string }
  | { k: 'var'; n: string }
  | { k: 'call'; f: string; a: Node[] }
  | { k: 'not' | 'neg'; a: Node }
  | { k: 'op'; o: string; a: Node; b: Node }
  | { k: 'if'; c: Node; a: Node; b: Node };

const LEVELS = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']];
const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|'([^']*)'|"([^"]*)"|(var\.[A-Za-z_]\w{0,23}|[A-Za-z_]\w{0,23})|(\|\||&&|==|!=|<=|>=|[-+*/%<>!?:(),]))/y;

export const MAX_EXPRESSION = 200;

export function parse(source: string): Node {
  if (source.length > MAX_EXPRESSION) throw new Error('The expression is too long.');
  const tokens: [string, string][] = [];
  TOKEN.lastIndex = 0;
  const text = source.trimEnd();
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const m = TOKEN.exec(text);
    if (!m) throw new Error(`Cannot read "${text.slice(at).trim().slice(0, 12)}".`);
    if (m[1] !== undefined) tokens.push(['number', m[1]]);
    else if (m[2] !== undefined) tokens.push(['text', m[2]]);
    else if (m[3] !== undefined) tokens.push(['text', m[3]]);
    else if (m[4] !== undefined) tokens.push(['word', m[4]]);
    else tokens.push(['sign', m[5]]);
  }
  let i = 0;
  let depth = 0;
  const sign = (s: string) => tokens[i]?.[0] === 'sign' && tokens[i][1] === s;
  const need = (s: string) => {
    if (!sign(s)) throw new Error(`"${s}" is missing.`);
    i++;
  };
  const whole = (): Node => {
    if (++depth > 24) throw new Error('The expression is nested too deeply.');
    let node = level(0);
    if (sign('?')) {
      i++;
      const a = whole();
      need(':');
      node = { k: 'if', c: node, a, b: whole() };
    }
    depth--;
    return node;
  };
  const level = (n: number): Node => {
    if (n === LEVELS.length) return single();
    let node = level(n + 1);
    while (tokens[i]?.[0] === 'sign' && LEVELS[n].includes(tokens[i][1])) {
      const o = tokens[i++][1];
      node = { k: 'op', o, a: node, b: level(n + 1) };
    }
    return node;
  };
  const single = (): Node => {
    const t = tokens[i++];
    if (!t) throw new Error('The expression stops too early.');
    const [kind, word] = t;
    if (kind === 'number') return { k: 'value', v: Number(word) };
    if (kind === 'text') return { k: 'value', v: word };
    if (kind === 'sign') {
      if (word === '!' || word === '-') {
        if (++depth > 24) throw new Error('The expression is nested too deeply.');
        const a = single();
        depth--;
        return { k: word === '!' ? 'not' : 'neg', a };
      }
      if (word === '(') {
        const node = whole();
        need(')');
        return node;
      }
      throw new Error(`"${word}" is not expected here.`);
    }
    if (word === 'true' || word === 'false') return { k: 'value', v: word === 'true' };
    if (word.startsWith('var.')) return { k: 'var', n: word.slice(4) };
    if (sign('(')) {
      if (!Object.hasOwn(FUNCTIONS, word)) throw new Error(`There is no function "${word}".`);
      i++;
      const a: Node[] = [];
      if (!sign(')')) {
        do a.push(whole());
        while (sign(',') && ++i);
      }
      need(')');
      return { k: 'call', f: word, a };
    }
    if (!Object.hasOwn(NAMES, word)) throw new Error(`There is no value "${word}". Your own values are written var.${word}.`);
    return { k: 'name', n: word };
  };
  const node = whole();
  if (i < tokens.length) throw new Error(`"${tokens[i][1]}" is not expected here.`);
  return node;
}

export interface Scope {
  values: Record<string, Value>;
  vars: Record<string, Value>;
}

function run(node: Node, scope: Scope): Value {
  switch (node.k) {
    case 'value':
      return node.v;
    case 'name':
      return Object.hasOwn(scope.values, node.n) ? scope.values[node.n] : null;
    case 'var':
      return Object.hasOwn(scope.vars, node.n) ? scope.vars[node.n] : null;
    case 'call':
      return FUNCTIONS[node.f](node.a.map((a) => run(a, scope)));
    case 'not':
      return !run(node.a, scope);
    case 'neg': {
      const v = num(run(node.a, scope));
      return v === null ? null : -v;
    }
    case 'if':
      return run(run(node.c, scope) ? node.a : node.b, scope);
    case 'op': {
      const a = run(node.a, scope);
      if (node.o === '&&') return !!a && !!run(node.b, scope);
      if (node.o === '||') return !!a || !!run(node.b, scope);
      const b = run(node.b, scope);
      if (node.o === '==') return a === b;
      if (node.o === '!=') return a !== b;
      if (node.o === '+' && (typeof a === 'string' || typeof b === 'string')) return (say(a) + say(b)).slice(0, 500);
      const x = num(a);
      const y = num(b);
      if (x === null || y === null) return null;
      const out = { '+': x + y, '-': x - y, '*': x * y, '/': x / y, '%': x % y, '<': x < y, '>': x > y, '<=': x <= y, '>=': x >= y }[node.o]!;
      return typeof out === 'number' && !Number.isFinite(out) ? null : out;
    }
  }
}

const cache = new Map<string, Node | Error>();
function parsed(source: string): Node | Error {
  let made = cache.get(source);
  if (!made) {
    try {
      made = parse(source);
    } catch (e) {
      made = e as Error;
    }
    if (cache.size > 500) cache.clear();
    cache.set(source, made);
  }
  return made;
}

/** The value of one expression; null when it cannot be worked out. */
export function evaluate(source: string, scope: Scope): Value {
  const node = parsed(source);
  return node instanceof Error ? null : run(node, scope);
}

/** The expressions written between braces in a piece of text. */
export const inBraces = (text: string) => [...text.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]);
export const template = (text: string, scope: Scope) => text.replace(/\{([^{}]*)\}/g, (_, source: string) => say(evaluate(source, scope)));

/** Every name an expression reads: built-in values, and the widget's own. */
export function namesIn(source: string): { names: string[]; vars: string[] } {
  const names: string[] = [];
  const vars: string[] = [];
  const walk = (n: Node) => {
    if (n.k === 'name') names.push(n.n);
    else if (n.k === 'var') vars.push(n.n);
    else if (n.k === 'call') n.a.forEach(walk);
    else if (n.k === 'not' || n.k === 'neg') walk(n.a);
    else if (n.k === 'op') [n.a, n.b].forEach(walk);
    else if (n.k === 'if') [n.c, n.a, n.b].forEach(walk);
  };
  walk(parse(source));
  return { names, vars };
}
