/** Choosing the language, and checking a translation when asked. */
import { useState } from 'react';
import { audit, type Audit } from './audit';
import catalog from './catalog.json';
import { available, describe, dictionaryOf, PACK } from './runtime';
import { checkPack, languagePack, setLanguagePack } from '../system/languagePack';

const LABELS = Object.keys(catalog);
const button = 'vyron-inner-surface cursor-pointer rounded px-2.5 py-1 text-[11.5px] hover:bg-white/10';

interface Props {
  language: string;
  onChange: (code: string) => void;
  t: (en: string, ar: string) => string;
  accent: string;
  onNotify: (message: string) => void;
}

function save(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function LanguageCenter({ language, onChange, t, accent, onNotify }: Props) {
  const [result, setResult] = useState<(Audit & { of: string }) | null>(null);
  const pack = languagePack();
  const choices = [...available(), ...(pack ? [describe(PACK)] : [])].map((l, i, all) => ({ ...l, id: pack && i === all.length - 1 ? PACK : l.code }));
  const words = () => dictionaryOf(language)?.words ?? {};
  const checkable = language !== 'en' && language !== 'ar';
  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label={t('Language', 'اللغة')} data-no-translate className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-1.5">
        {choices.map((l) => (
          <button key={l.id} type="button" role="radio" aria-checked={language === l.id} lang={l.code} dir={l.rtl ? 'rtl' : 'ltr'} className={button}
            style={language === l.id ? { outline: `1px solid ${accent}`, color: accent } : undefined}
            onClick={() => { setResult(null); onChange(l.id); }}>
            {l.native}
          </button>
        ))}
      </div>
      <p className="text-[10.5px] opacity-70">{t('A label without a translation is shown in English. The added languages have not been reviewed by native speakers.', 'النص الذي لا ترجمة له يظهر بالإنجليزية. اللغات المضافة لم يراجعها متحدثون أصليون.')}</p>
      {checkable && (
        <div className="flex flex-col gap-1">
          <button type="button" className={`${button} self-start`} onClick={() => setResult({ ...audit(LABELS, words()), of: language })}>{t('Check this translation', 'افحص هذه الترجمة')}</button>
          {result?.of === language && (
            <div role="status" className="flex flex-col gap-1 text-[11.5px]">
              <span>{t('Translated', 'المترجم')}: <bdi data-no-translate>{result.translated} / {result.total}</bdi></span>
              <span>{t('Missing', 'مفقود')}: <bdi data-no-translate>{result.missing.length}</bdi> · {t('Broken values', 'قيم تالفة')}: <bdi data-no-translate>{result.broken.length}</bdi> · {t('Very long', 'طويلة جداً')}: <bdi data-no-translate>{result.long.length}</bdi></span>
              {result.missing.length > 0 && <ul data-no-translate className="max-h-24 list-disc overflow-auto ps-4 opacity-70">{result.missing.slice(0, 40).map((m) => <li key={m}>{m}</li>)}</ul>}
            </div>
          )}
        </div>
      )}
      <details className="text-[11.5px]">
        <summary className="cursor-pointer">{t('Your own language file', 'ملف لغة من عندك')}</summary>
        <div className="flex flex-col items-start gap-1.5 pt-1.5">
          <button type="button" className={button} onClick={() => save('vyron-language.json', JSON.stringify({ format: 'vyron.language', version: 1, code: 'xx', name: '', rtl: false, strings: Object.fromEntries(LABELS.map((p) => [p, ''])) }, null, 2))}>{t('Export the list to translate', 'صدّر قائمة الترجمة')}</button>
          <label className="flex flex-col gap-1">{t('Import a language', 'استيراد لغة')}
            <input type="file" accept=".json" onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file || file.size > 600_000) return file && onNotify(t('That is not a language file.', 'هذا ليس ملف لغة.'));
              const next = checkPack(await file.text());
              if (!next || !setLanguagePack(next)) return onNotify(t('That is not a language file.', 'هذا ليس ملف لغة.'));
              onChange(PACK);
              location.reload();
            }} />
          </label>
          {pack && <button type="button" className={button} onClick={() => { setLanguagePack(null); onChange('en'); }}>{t('Remove the imported language', 'احذف اللغة المستوردة')}</button>}
        </div>
      </details>
    </div>
  );
}
