/** Every language VYRON knows by name. One is offered only when its file is in locales/ (English and Arabic are built in). */
export interface Language {
  code: string;
  /** The name in the language itself. */
  native: string;
  rtl?: boolean;
  /** For dates and numbers. Digits stay Latin where the interface mixes them with English names. */
  locale: string;
}

export const LANGUAGES: Language[] = [
  { code: 'en', native: 'English', locale: 'en-GB' },
  { code: 'ar', native: 'العربية', rtl: true, locale: 'ar-u-nu-latn' },
  { code: 'es', native: 'Español', locale: 'es-ES' },
  { code: 'fr', native: 'Français', locale: 'fr-FR' },
  { code: 'de', native: 'Deutsch', locale: 'de-DE' },
  { code: 'zh-CN', native: '简体中文', locale: 'zh-CN' },
  { code: 'ja', native: '日本語', locale: 'ja-JP' },
  { code: 'ko', native: '한국어', locale: 'ko-KR' },
  { code: 'pt-BR', native: 'Português (Brasil)', locale: 'pt-BR' },
  { code: 'ru', native: 'Русский', locale: 'ru-RU' },
  { code: 'hi', native: 'हिन्दी', locale: 'hi-IN' },
  { code: 'it', native: 'Italiano', locale: 'it-IT' },
  { code: 'tr', native: 'Türkçe', locale: 'tr-TR' },
  { code: 'nl', native: 'Nederlands', locale: 'nl-NL' },
  { code: 'pl', native: 'Polski', locale: 'pl-PL' },
  { code: 'id', native: 'Bahasa Indonesia', locale: 'id-ID' },
  // Gregorian years, as Windows itself shows them beside an English interface.
  { code: 'th', native: 'ไทย', locale: 'th-TH-u-ca-gregory' },
  { code: 'vi', native: 'Tiếng Việt', locale: 'vi-VN' },
];
