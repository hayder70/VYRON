import { useLayoutEffect } from 'react';
import { ARABIC, PATTERNS } from './arabic';
import { describe, dictionaryOf, PACK, rememberLanguage } from '../i18n/runtime';
import { lookup } from '../i18n/dictionary';

/**
 * One language at a time. English is what the program is written in; choosing
 * Arabic rewrites every label on screen from one dictionary, and choosing
 * English puts the originals back. Names the user typed are never in the
 * dictionary, and anything marked data-no-translate is left alone.
 */
const ATTRIBUTES = ['title', 'aria-label', 'placeholder'];

export function toArabic(text: string): string {
  return translate(text, 'ar');
}

/** Arabic from its built-in dictionary, any other language from its file; no translation leaves the English. */
function translate(text: string, language: string): string {
  const core = text.trim();
  if (!core) return text;
  let out: string | undefined;
  if (language === 'ar') {
    out = Object.hasOwn(ARABIC, core) ? ARABIC[core] : undefined;
    if (out === undefined) {
      for (const [pattern, make] of PATTERNS) {
        const match = pattern.exec(core);
        if (match) {
          out = make(match);
          break;
        }
      }
    }
  } else {
    const dictionary = dictionaryOf(language);
    out = dictionary ? lookup(dictionary, core) : undefined;
  }
  return out === undefined ? text : text.replace(core, out);
}

/** What was there before, and what was written over it. */
const originals = new WeakMap<Node, Map<string, { from: string; to: string }>>();

/** Writes the chosen language over the English, or puts the English back. Switching works from the English each time. */
function swap(node: Node, key: string, value: string | null, write: (v: string) => void, language: string) {
  if (value === null) return;
  let kept = originals.get(node);
  const entry = kept?.get(key);
  const english = entry && value === entry.to ? entry.from : value;
  const to = language === 'en' ? english : translate(english, language);
  if (to === english) kept?.delete(key);
  else {
    if (!kept) originals.set(node, (kept = new Map()));
    kept.set(key, { from: english, to });
  }
  if (to !== value) write(to);
}

function visit(root: Node, language: string) {
  const element = root instanceof Element ? root : root.parentElement;
  if (!element || element.closest('script, style, [data-no-translate]')) return;
  // What is typed into a text box is the user's; only its hints are labels.
  if (root.nodeType === Node.TEXT_NODE && element.closest('textarea')) return;
  if (root.nodeType === Node.TEXT_NODE) {
    swap(root, 'text', root.nodeValue, (v) => (root.nodeValue = v), language);
    return;
  }
  for (const name of ATTRIBUTES) {
    swap(element, name, element.getAttribute(name), (v) => element.setAttribute(name, v), language);
  }
  element.childNodes.forEach((child) => visit(child, language));
}

export function useLanguage(language: string): void {
  useLayoutEffect(() => {
    rememberLanguage(language);
    const { code, rtl } = describe(language);
    document.documentElement.lang = code;
    // Arabic lays itself out window by window, as before; only an imported right-to-left file turns the whole page.
    document.documentElement.dir = language === PACK && rtl ? 'rtl' : '';
    visit(document.body, language);
    if (language === 'en') return;
    const observer = new MutationObserver((changes) => {
      for (const change of changes) {
        if (change.type === 'childList') change.addedNodes.forEach((n) => visit(n, language));
        else visit(change.target, language);
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
    return () => observer.disconnect();
  }, [language]);
}
