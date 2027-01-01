/**
 * The chosen language: which it is, its words and its way of writing dates. The words of a language are
 * read only when it is chosen. A label with no translation stays in English.
 */
import { LANGUAGES, type Language } from './languages';
import { compile, lookup, parse, type Dictionary } from './dictionary';
import { languagePack } from '../system/languagePack';

const KEY = 'vyron.lang';
const FILES = import.meta.glob('./locales/*.tsv', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const fileOf = (code: string) => FILES[`./locales/${code}.tsv`];

/** An imported language file is listed under this code. */
export const PACK = 'pack';

export const available = (): Language[] => LANGUAGES.filter((l) => l.code === 'en' || l.code === 'ar' || fileOf(l.code));

export function loadLanguage(): string {
  try {
    const saved = localStorage.getItem(KEY) ?? 'en';
    if (saved === PACK || saved === 'en') return saved === PACK && !languagePack() ? 'en' : saved;
    return available().some((l) => l.code === saved) ? saved : 'en';
  } catch {
    return 'en';
  }
}

const ready = new Map<string, Dictionary>();

export function dictionaryOf(code: string): Dictionary | null {
  if (code === PACK) {
    const pack = languagePack();
    return pack && compile(pack.strings);
  }
  const file = fileOf(code);
  if (!file) return null;
  let made = ready.get(code);
  if (!made) ready.set(code, (made = compile(parse(file))));
  return made;
}

export function translateTo(code: string, english: string): string {
  const dictionary = dictionaryOf(code);
  return (dictionary && lookup(dictionary, english)) ?? english;
}

export function describe(code: string): Language {
  if (code === PACK) {
    const pack = languagePack();
    if (pack) return { code: pack.code, native: pack.name, rtl: pack.rtl, locale: pack.code };
  }
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}

let chosen = loadLanguage();
export const currentLanguage = () => chosen;
export function rememberLanguage(code: string): void {
  chosen = code;
  try {
    localStorage.setItem(KEY, code);
  } catch {
    // Kept for this visit only.
  }
}

/** For Intl and toLocale…: dates and numbers as the chosen language writes them. */
export const uiLocale = () => describe(chosen).locale;
