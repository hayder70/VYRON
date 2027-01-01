/**
 * Reads the sources and lists every English label the interface can show, with the Arabic written
 * beside it where there is one. Run: node scripts/extract.mjs  (writes src/i18n/catalog.json)
 */
import { parse } from '@babel/parser';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const AR = /[\u0600-\u06FF]/;
const LATIN = /[A-Za-z]{2}/;

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      walk(path);
    } else if (/\.tsx?$/.test(name) && name !== 'languages.ts') files.push(path);
  }
})(join(root, 'src'));
for (const name of readdirSync(join(root, 'desktop'))) if (name.endsWith('.cjs') && !name.startsWith('smoke')) files.push(join(root, 'desktop', name));

/** A literal or template as one line, with {0}, {1} where values go. */
function textOf(node) {
  if (!node) return null;
  if (node.type === 'StringLiteral') return node.value;
  if (node.type === 'TemplateLiteral') return node.quasis.map((q, i) => (i ? `{${i - 1}}` : '') + q.value.cooked).join('');
  return null;
}

const catalog = new Map(); // English -> { ar, at }
const lonely = [];
function add(english, arabic, at) {
  const key = english?.replace(/\s+/g, ' ').trim();
  if (!key || !LATIN.test(key.replace(/\{\d\}/g, '')) || AR.test(key)) return;
  const known = catalog.get(key);
  if (!known) catalog.set(key, { ar: arabic?.trim() ?? '', at });
  else if (!known.ar && arabic) known.ar = arabic.trim();
}

for (const file of files) {
  const at = relative(root, file);
  const ast = parse(readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['typescript', 'jsx'] });
  const paired = new Set();
  const keyOf = (p) => p.key?.name ?? p.key?.value;
  const pair = (a, b) => {
    if (a?.type === 'TSAsExpression') a = a.expression;
    if (b?.type === 'TSAsExpression') b = b.expression;
    if (a?.type === 'ArrayExpression' && b?.type === 'ArrayExpression') return a.elements.forEach((item, i) => pair(item, b.elements[i]));
    if (a?.type === 'ObjectExpression' && b?.type === 'ObjectExpression') {
      const other = new Map(b.properties.map((p) => [keyOf(p), p.value]));
      return a.properties.forEach((p) => pair(p.value, other.get(keyOf(p))));
    }
    if (a?.type === 'ConditionalExpression' && b?.type === 'ConditionalExpression') return [pair(a.consequent, b.consequent), pair(a.alternate, b.alternate)];
    const x = textOf(a);
    const y = textOf(b);
    if (x === null || y === null) return;
    if (AR.test(x) === AR.test(y)) return;
    const [english, arabic, node] = AR.test(x) ? [y, x, a] : [x, y, b];
    paired.add(node);
    add(english, arabic, at);
  };
  const all = [];
  (function visit(node) {
    if (!node || typeof node.type !== 'string') return;
    all.push(node);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === 'object') visit(value);
    }
  })(ast.program);

  for (const node of all) {
    if (node.type === 'CallExpression' || node.type === 'NewExpression' || node.type === 'ArrayExpression') {
      const list = node.arguments ?? node.elements;
      for (let i = 0; i + 1 < list.length; i++) pair(list[i], list[i + 1]);
    } else if (node.type === 'ConditionalExpression') pair(node.consequent, node.alternate);
    else if (node.type === 'ObjectExpression') {
      const props = new Map(node.properties.filter((p) => p.key).map((p) => [p.key.name ?? p.key.value, p.value]));
      for (const [name, value] of props) {
        if (typeof name !== 'string') continue;
        if (props.has(`${name}Ar`)) pair(value, props.get(`${name}Ar`));
        if (name.endsWith('En') && props.has(`${name.slice(0, -2)}Ar`)) pair(value, props.get(`${name.slice(0, -2)}Ar`));
        if (name === 'en') {
          if (props.has('ar')) pair(value, props.get('ar'));
          add(textOf(value), undefined, at);
        }
      }
    } else if (node.type === 'JSXOpeningElement') {
      const props = new Map(node.attributes.filter((a) => a.type === 'JSXAttribute').map((a) => [a.name.name, a.value?.expression ?? a.value]));
      for (const name of ['title', 'aria-label', 'placeholder', 'label', 'alt']) add(textOf(props.get(name)), undefined, at);
      for (const [name, value] of props) if (typeof name === 'string' && props.has(`${name}Ar`)) pair(value, props.get(`${name}Ar`));
    } else if (node.type === 'JSXText') add(node.value, undefined, at);
    // Sentences handed back as a problem to show.
    const said = node.type === 'ReturnStatement' ? node.argument : node.type === 'ObjectProperty' && node.key.name === 'problem' ? node.value : null;
    if (said && /^[A-Z].* .*[.?!]$/.test(textOf(said) ?? '')) add(textOf(said), undefined, at);
    // Plain English handed to t(), a notice or a returned problem.
    if (node.type === 'CallExpression' && /^(t|say|tr|onNotify|showToast|onNote)$/.test(node.callee.name ?? '') && node.arguments.length) add(textOf(node.arguments[0]), textOf(node.arguments[1]) ?? undefined, at);
  }
  if (at.endsWith('arabic.ts')) {
    for (const node of all) {
      if (node.type === 'VariableDeclarator' && node.id.name === 'ARABIC') for (const p of node.init.properties) add(p.key.value ?? p.key.name, p.value.value, at);
    }
    continue;
  }
  for (const node of all) {
    const text = textOf(node);
    if (text && AR.test(text) && !paired.has(node)) lonely.push(`${at}:${node.loc.start.line} ${text.slice(0, 60)}`);
  }
}

// Said in one place only, where the shape of the code hides it from the rules above.
add('Official Pinterest sign-in needs developer keys. You can use your public @username below for now.', 'تسجيل الدخول الرسمي بـ Pinterest يحتاج إعداد مفاتيح المطور في Settings > Secrets. يمكنك الآن استخدام اسم المستخدم أدناه.', 'src/components/PinterestWallpaperHub.tsx');
add('Picking pictures from the web needs Windows 10 or newer, or Linux.', 'اختيار الصور من الويب يحتاج ويندوز 10 أو أحدث، أو لينكس.', 'src/components/WebPickBar.tsx');

const out = Object.fromEntries([...catalog].sort(([a], [b]) => a.localeCompare(b, 'en')));
writeFileSync(join(root, 'src/i18n/catalog.json'), JSON.stringify(out, null, 1) + '\n');
console.log(catalog.size, 'strings;', [...catalog.values()].filter((v) => !v.ar).length, 'without Arabic beside them;', lonely.length, 'Arabic literals not paired');
if (process.argv.includes('--lonely')) console.log(lonely.join('\n'));
