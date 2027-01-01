/** Release check of every language file: npm run audit:i18n. Writes docs/I18N-COVERAGE.md; fails on broken values. */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { audit } from '../src/i18n/audit';
import { parse } from '../src/i18n/dictionary';
import { LANGUAGES } from '../src/i18n/languages';
import { ARABIC } from '../src/utils/arabic';

const catalog = JSON.parse(readFileSync('src/i18n/catalog.json', 'utf8')) as Record<string, { ar: string }>;
const labels = Object.keys(catalog);
const files = readdirSync('src/i18n/locales');
let broken = 0;
const rows: string[] = [];
const notes: string[] = [];
for (const { code, native } of LANGUAGES) {
  if (code === 'en') continue;
  const words =
    code === 'ar'
      ? { ...Object.fromEntries(labels.map((k) => [k, catalog[k].ar])), ...ARABIC }
      : files.includes(`${code}.tsv`)
        ? parse(readFileSync(`src/i18n/locales/${code}.tsv`, 'utf8'))
        : null;
  if (!words) {
    rows.push(`| ${native} (${code}) | not translated | | |`);
    continue;
  }
  const r = audit(labels, words);
  broken += r.broken.length;
  rows.push(`| ${native} (${code}) | ${r.translated}/${r.total} (${((r.translated / r.total) * 100).toFixed(1)}%) | ${r.missing.length} | ${r.long.length} |`);
  if (r.missing.length) notes.push(`\n## Missing in ${code}\n\n${r.missing.map((m) => `- ${m}`).join('\n')}`);
  if (r.broken.length) notes.push(`\n## Broken values in ${code}\n\n${r.broken.map((m) => `- ${m}`).join('\n')}`);
}
writeFileSync(
  'docs/I18N-COVERAGE.md',
  `# Translation coverage\n\nWritten by \`npm run audit:i18n\`. English is the source language. A missing label is shown in English.\n**The translations were written by an AI and have not been reviewed by native speakers.**\n\n| Language | Translated | Missing | Much longer than English |\n|---|---|---|---|\n${rows.join('\n')}\n${notes.join('\n')}\n`,
);
console.log(rows.join('\n'));
if (broken) {
  console.error(`${broken} broken values`);
  process.exit(1);
}
