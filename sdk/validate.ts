/** Checks a widget file or a package with the same rules the program uses. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { check } from '../src/studio/format';

let failed = false;
const say = (line: string) => process.stdout.write(line + '\n');

for (const file of process.argv.slice(2)) {
  let raw: any;
  try {
    const text = readFileSync(file, 'utf8');
    if (text.length > 4_000_000) throw new Error('larger than 4 MB');
    raw = JSON.parse(text);
  } catch (error) {
    say(`${file}: ${(error as Error).message}`);
    failed = true;
    continue;
  }
  const widgets = raw?.format === 'vyron.package' ? (Array.isArray(raw.components) ? raw.components : []) : [raw];
  const problems: string[] = [];
  if (raw?.format === 'vyron.package') {
    const { sha256, signature, ...content } = raw;
    if (createHash('sha256').update(JSON.stringify(content)).digest('hex') !== sha256) problems.push('sha256: does not match the content');
  }
  for (const widget of widgets) {
    const result = check(widget);
    problems.push(...result.errors.map((p) => `${widget?.id ?? '?'} ${p.at}: ${p.message}`));
    result.warnings.forEach((p) => say(`${file}: warning: ${p.at}: ${p.message}`));
  }
  problems.forEach((p) => say(`${file}: ${p}`));
  if (!problems.length) say(`${file}: OK`);
  failed ||= problems.length > 0;
}
if (process.argv.length < 3) {
  say('Use: node sdk/vyron-validate.mjs widget.json package.vyronpkg');
  failed = true;
}
process.exit(failed ? 1 : 0);
