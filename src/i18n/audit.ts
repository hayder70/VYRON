/**
 * The translation audit. A plain function with no timers, listeners or stored state: it runs only when
 * someone asks (Language Center, or `npm run audit:i18n` before a release) and can be replaced on its own.
 */
export interface Audit {
  total: number;
  translated: number;
  missing: string[];
  /** Lines for labels the program no longer has. */
  stale: string[];
  /** A {0} in the English is absent or added in the translation. */
  broken: string[];
  /** Much longer than the English: worth looking at on screen. */
  long: string[];
}

/** Names, keys and readings that are the same in every language. */
export const KEEP = /^(VYRON|URUK Arc-7|by URUK ARC-7|Ctrl\+[A-Z]|Alt \+ Space|[\d.]+ ?(% )?(CPU|GPU|MB)|google\.com|https:\/\/.*|Ps|ENG|km\/h · Open-Meteo|VYRON-project.*)$/;

const marks = (s: string) => (s.match(/\{[a-z0-9]+\}/g) ?? []).sort().join();

export function audit(labels: string[], words: Record<string, string>): Audit {
  const wanted = labels.filter((k) => !KEEP.test(k));
  const known = new Set(labels);
  const missing = wanted.filter((k) => !words[k]?.trim());
  const have = wanted.filter((k) => words[k]?.trim());
  return {
    total: wanted.length,
    translated: have.length,
    missing,
    stale: Object.keys(words).filter((k) => !known.has(k)),
    broken: have.filter((k) => marks(k) !== marks(words[k])),
    long: have.filter((k) => words[k].length > Math.max(24, k.length * 2)),
  };
}
