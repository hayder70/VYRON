import { useEffect } from 'react';
import type { StudioLang } from '../types/vyron';
import { ARABIC, PATTERNS } from './arabic';
import { languagePack } from '../system/languagePack';

/**
 * One language at a time. English is what the program is written in; choosing
 * Arabic rewrites every label on screen from one dictionary, and choosing
 * English puts the originals back. Names the user typed are never in the
 * dictionary, and anything marked data-no-translate is left alone.
 */
const KEY = 'vyron.lang';
const ATTRIBUTES = ['title', 'aria-label', 'placeholder'];

export function loadLang(): StudioLang {
  try {
    return localStorage.getItem(KEY) === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

export function toArabic(text: string): string {
  return translate(text, true);
}

/** Arabic from the built-in dictionary, or whatever language pack is in use. */
function translate(text: string, arabic: boolean): string {
  const core = text.trim();
  if (!core) return text;
  const words = arabic ? ARABIC : (languagePack()?.strings ?? {});
  let out = Object.hasOwn(words, core) ? words[core] : undefined;
  if (out === undefined && arabic) {
    for (const [pattern, make] of PATTERNS) {
      const match = pattern.exec(core);
      if (match) {
        out = make(match);
        break;
      }
    }
  }
  return out === undefined ? text : text.replace(core, out);
}

/** What was there before, and what was written over it. */
const originals = new WeakMap<Node, Map<string, { from: string; to: string }>>();

function swap(node: Node, key: string, value: string | null, write: (v: string) => void, translating: boolean, arabic: boolean) {
  if (value === null) return;
  let kept = originals.get(node);
  const entry = kept?.get(key);
  if (!translating) {
    if (entry && value === entry.to) write(entry.from);
    kept?.delete(key);
    return;
  }
  if (entry && value === entry.to) return;
  const to = translate(value, arabic);
  if (to === value) return;
  if (!kept) originals.set(node, (kept = new Map()));
  kept.set(key, { from: value, to });
  write(to);
}

function visit(root: Node, translating: boolean, arabic: boolean) {
  const element = root instanceof Element ? root : root.parentElement;
  if (!element || element.closest('script, style, [data-no-translate]')) return;
  // What is typed into a text box is the user's; only its hints are labels.
  if (root.nodeType === Node.TEXT_NODE && element.closest('textarea')) return;
  if (root.nodeType === Node.TEXT_NODE) {
    swap(root, 'text', root.nodeValue, (v) => (root.nodeValue = v), translating, arabic);
    return;
  }
  for (const name of ATTRIBUTES) {
    swap(element, name, element.getAttribute(name), (v) => element.setAttribute(name, v), translating, arabic);
  }
  element.childNodes.forEach((child) => visit(child, translating, arabic));
}

export function useLanguage(lang: StudioLang): void {
  useEffect(() => {
    try {
      localStorage.setItem(KEY, lang);
    } catch {
      // Kept for this visit only.
    }
    const arabic = lang === 'ar';
    const pack = arabic ? null : languagePack();
    document.documentElement.lang = pack?.code ?? lang;
    document.documentElement.dir = pack?.rtl ? 'rtl' : '';
    const translating = arabic || !!pack;
    visit(document.body, translating, arabic);
    if (!translating) return;
    const observer = new MutationObserver((changes) => {
      for (const change of changes) {
        if (change.type === 'childList') change.addedNodes.forEach((n) => visit(n, true, arabic));
        else visit(change.target, true, arabic);
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
    return () => observer.disconnect();
  }, [lang]);
}
