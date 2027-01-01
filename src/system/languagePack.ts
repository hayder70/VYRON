/** A further language is a file of translations. It holds words only and is checked on the way in. */
export interface LanguagePack {
  format: 'vyron.language';
  version: 1;
  code: string;
  name: string;
  rtl: boolean;
  strings: Record<string, string>;
}

const KEY = 'vyron.languagepack.v1';

export function checkPack(source: string): LanguagePack | null {
  if (source.length > 600_000) return null;
  try {
    const raw = JSON.parse(source);
    if (raw?.format !== 'vyron.language' || raw.version !== 1 || typeof raw.code !== 'string' || !/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(raw.code)) return null;
    if (typeof raw.name !== 'string' || !raw.name.trim() || typeof raw.strings !== 'object' || !raw.strings || Array.isArray(raw.strings)) return null;
    const strings = Object.fromEntries(
      Object.entries(raw.strings).filter(([k, v]) => k !== '__proto__' && k.length <= 300 && typeof v === 'string' && v.trim() && v.length <= 400).slice(0, 5000),
    ) as Record<string, string>;
    if (!Object.keys(strings).length) return null;
    return { format: 'vyron.language', version: 1, code: raw.code, name: raw.name.trim().slice(0, 30), rtl: raw.rtl === true, strings };
  } catch {
    return null;
  }
}

function load(): LanguagePack | null {
  try {
    return checkPack(localStorage.getItem(KEY) ?? '');
  } catch {
    return null;
  }
}

let current = load();
export const languagePack = () => current;

/** The page is reloaded afterwards, so every label is drawn afresh. */
export function setLanguagePack(pack: LanguagePack | null): boolean {
  try {
    if (pack) localStorage.setItem(KEY, JSON.stringify(pack));
    else localStorage.removeItem(KEY);
    current = pack;
    return true;
  } catch {
    return false;
  }
}
