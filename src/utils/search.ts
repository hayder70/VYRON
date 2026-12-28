/** Items matching what was typed, the best first: starts with, then a word starts with, then contains. */
export function rank<T>(items: T[], query: string, texts: (item: T) => string[]): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  const score = (item: T) => {
    let best = 4;
    texts(item).forEach((text, field) => {
      const t = text.toLowerCase();
      const s = t.startsWith(q) ? 0 : t.split(/[\s._\-()]+/).some((w) => w.startsWith(q)) ? 1 : t.includes(q) ? 2 : 4;
      // The name matters more than the kind of thing it is.
      if (s < 4) best = Math.min(best, field < texts(item).length / 2 ? s : 3);
    });
    return best;
  };
  return items
    .map((item, at) => ({ item, at, s: score(item) }))
    .filter((x) => x.s < 4)
    .sort((a, b) => a.s - b.s || a.at - b.at)
    .map((x) => x.item);
}
