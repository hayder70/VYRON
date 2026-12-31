/** Developer mode: the same widget as text, checked as you type. */
import { useEffect, useState } from 'react';
import { PERMISSIONS, checkText, type WidgetDef } from './format';
import { save } from './library';
import { REFERENCE } from './docs';
import { TEMPLATES } from './templates';
import { Preview } from './Preview';
import { download, pack, withParts } from './packageFile';
import { button, card, heading, hint, type StudioProps } from './ui';

export function Code({ draft, onDraft, ...props }: StudioProps & { draft: WidgetDef; onDraft: (next: WidgetDef, step?: string) => void }) {
  const { t, onNotify } = props;
  const [source, setSource] = useState(() => JSON.stringify(draft, null, 2));
  const [docs, setDocs] = useState(false);
  const result = checkText(source);
  const [good, setGood] = useState(draft);
  useEffect(() => {
    if (!result.def) return;
    setGood(result.def);
    if (JSON.stringify(result.def) !== JSON.stringify(draft)) onDraft(result.def, 'code');
  }, [source]);

  const build = async () => {
    if (!result.def) return;
    if (!save(result.def)) return onNotify(t('There is not enough room for that.', 'لا توجد مساحة كافية لذلك.'));
    const parts = withParts([result.def.id]);
    download(result.def.name, await pack({ kind: 'widget', name: result.def.name, author: result.def.author, license: result.def.license, components: parts }));
    onNotify(t('Package built', 'تم بناء الحزمة'));
  };

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[1fr_minmax(300px,420px)]">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {TEMPLATES.map((d) => <button key={d.id} type="button" className={button} data-no-translate onClick={() => setSource(JSON.stringify(d, null, 2))}>{d.name}</button>)}
          <button type="button" aria-pressed={docs} className={`${button} ms-auto`} onClick={() => setDocs(!docs)}>{t('API reference', 'مرجع الواجهة البرمجية')}</button>
        </div>
        {docs ? (
          <pre dir="ltr" data-no-translate className={`${card} h-[52vh] overflow-auto font-mono text-[11px] leading-relaxed whitespace-pre-wrap`}>{REFERENCE}</pre>
        ) : (
          <textarea dir="ltr" spellCheck={false} aria-label={t('Widget code', 'كود الأداة')} value={source} onChange={(e) => setSource(e.target.value)} className="vyron-inner-surface vyron-text-primary h-[52vh] w-full resize-y rounded-2xl p-3 font-mono text-[11.5px] leading-relaxed outline-none" />
        )}
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={button} disabled={!result.def} onClick={() => onNotify(save(result.def!) ? t('Saved. Add it from Widgets.', 'تم الحفظ. أضفها من «الأدوات».') : t('There is not enough room for that.', 'لا توجد مساحة كافية لذلك.'))}>{t('Save widget', 'حفظ الأداة')}</button>
          <button type="button" className={button} disabled={!result.def} onClick={() => void build()}>{t('Build package', 'بناء حزمة')}</button>
        </div>
        <div className={card} role="status">
          <h3 className={heading}>{result.errors.length ? `${t('Errors', 'أخطاء')}: ${result.errors.length}` : t('No errors', 'لا أخطاء')}</h3>
          <ul dir="ltr" data-no-translate className="max-h-40 overflow-auto font-mono text-[11px]">
            {result.errors.map((p, i) => <li key={i} className="text-rose-300">{p.at}: {p.message}</li>)}
            {result.warnings.map((p, i) => <li key={`w${i}`} className="text-amber-300">{p.at}: {p.message}</li>)}
          </ul>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        {!result.def && <p className={hint}>{t('Showing the last version without errors.', 'تُعرض آخر نسخة بلا أخطاء.')}</p>}
        <Preview def={good} debug {...props} />
        {good.permissions.length > 0 && (
          <div className={card}>{good.permissions.map((p) => <span key={p} className="text-[11.5px]">• {t(...PERMISSIONS[p])}</span>)}</div>
        )}
      </div>
    </div>
  );
}
