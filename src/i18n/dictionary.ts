/** Turning a file of "English<TAB>translation" lines into a lookup, including labels with {0} values in them. */
export interface Dictionary {
  words: Record<string, string>;
  patterns: [RegExp, string][];
}

export function compile(words: Record<string, string>): Dictionary {
  const patterns: [RegExp, string][] = Object.keys(words)
    // An imported file must not be able to make a pattern that takes for ever: few values, never side by side.
    .filter((key) => /\{\d\}/.test(key) && /\p{L}{2}/u.test(key.replace(/\{\d\}/g, '')) && (key.match(/\{\d\}/g) ?? []).length <= 2 && !/\}\{\d/.test(key))
    // The most telling first, so "Delete part {0}" is tried before "Delete {0}".
    .sort((a, b) => b.length - a.length)
    .map((key) => {
      const order = [...key.matchAll(/\{(\d)\}/g)].map((m) => m[1]);
      const source = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{\d\\\}/g, '(.+?)');
      let to = words[key];
      order.forEach((name, i) => (to = to.replaceAll(`{${name}}`, `\u0000${i + 1}\u0000`)));
      return [new RegExp(`^${source}$`), to];
    });
  return { words, patterns };
}

export function parse(lines: string): Record<string, string> {
  const words: Record<string, string> = {};
  for (const line of lines.split('\n')) {
    const at = line.indexOf('\t');
    if (at > 0) words[line.slice(0, at)] = line.slice(at + 1);
  }
  return words;
}

export function lookup(dictionary: Dictionary, core: string): string | undefined {
  if (Object.hasOwn(dictionary.words, core)) return dictionary.words[core];
  for (const [pattern, to] of dictionary.patterns) {
    const match = pattern.exec(core);
    if (match) return to.replace(/\u0000(\d)\u0000/g, (_, n) => (Object.hasOwn(dictionary.words, match[n]) ? dictionary.words[match[n]] : match[n]));
  }
  return undefined;
}
