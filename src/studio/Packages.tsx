/** Export and import. An imported package is described first and kept only on "Install". */
import { useState } from 'react';
import { change, cleanWidgets, useWidgets } from '../widgets/store';
import { PERMISSIONS } from './format';
import { component, roomFor, save, useComponents } from './library';
import { MAX_PACKAGE, bareLayout, download, pack, read, withParts, type Reading } from './packageFile';
import { saveTheme } from './themeStore';
import { button, card, chip, heading, hint, input, type StudioProps } from './ui';

export function Packages({ t, onNotify }: StudioProps) {
  const all = useComponents();
  const { widgets } = useWidgets();
  const [chosen, setChosen] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [author, setAuthor] = useState('');
  const [license, setLicense] = useState('');
  const [found, setFound] = useState<Reading | null>(null);
  const body = { author: author.trim(), license: license.trim() };
  const title = name.trim();

  const exportWidgets = async () => {
    const parts = withParts(chosen);
    const label = title || parts[0].name;
    download(label, await pack({ kind: chosen.length === 1 ? 'widget' : 'collection', name: label, ...body, components: parts }));
  };
  const exportLayout = async () => {
    const label = title || 'layout';
    const used = withParts(widgets.flatMap((w) => (w.data.def ? [w.data.def] : [])));
    download(label, await pack({ kind: 'layout', name: label, ...body, components: used, layout: bareLayout(widgets) }));
  };

  const install = () => {
    const pkg = found!.pkg!;
    if (!roomFor(pkg.components.map((d) => d.id)) || !pkg.components.every((def) => save(def))) return onNotify(t('There is not enough room for that.', 'لا توجد مساحة كافية لذلك.'));
    if (pkg.theme) saveTheme(pkg.theme);
    if (pkg.layout) change(() => pkg.layout!);

    setFound(null);
    onNotify(pkg.kind === 'layout' ? t('Layout placed. Undo is in Widgets.', 'وُضع التخطيط. التراجع من «الأدوات».') : pkg.kind === 'theme' || pkg.kind === 'desktop' ? t('Theme saved. Open Themes to apply it.', 'حُفظ الثيم. افتح «الثيمات» لتطبيقه.') : t('Installed', 'تم التثبيت'));
  };
  const replaced = found?.pkg?.components.filter((d) => component(d.id)) ?? [];

  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <div className={card}>
        <h3 className={heading}>{t('Export', 'تصدير')}</h3>
        <input className={input} dir="auto" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Package name', 'اسم الحزمة')} aria-label={t('Package name', 'اسم الحزمة')} />
        <div className="flex gap-1.5">
          <input className={input} dir="auto" maxLength={40} value={author} onChange={(e) => setAuthor(e.target.value)} placeholder={t('Author', 'المؤلف')} aria-label={t('Author', 'المؤلف')} />
          <input className={input} maxLength={40} value={license} onChange={(e) => setLicense(e.target.value)} placeholder={t('License', 'الرخصة')} aria-label={t('License', 'الرخصة')} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {all.map(({ def }) => <button key={def.id} type="button" aria-pressed={chosen.includes(def.id)} className={chip(chosen.includes(def.id))} data-no-translate onClick={() => setChosen(chosen.includes(def.id) ? chosen.filter((i) => i !== def.id) : [...chosen, def.id])}>{def.name}</button>)}
          {!all.length && <span className={hint}>{t('Save a widget first.', 'احفظ أداة أولاً.')}</span>}
        </div>
        <button type="button" className={button} disabled={!chosen.length} onClick={() => void exportWidgets()}>{t('Export chosen widgets', 'تصدير الأدوات المختارة')}</button>
        <button type="button" className={button} disabled={!widgets.length} onClick={() => void exportLayout()}>{t('Export this desktop layout', 'تصدير تخطيط سطح المكتب')}</button>
        <p className={hint}>{t('Parts a widget needs go with it. Notes, tasks and chosen files are never included. Themes are exported from the Themes tab.', 'الأجزاء التي تحتاجها الأداة تُرفق معها. الملاحظات والمهام والملفات المختارة لا تُرفق أبداً. الثيمات تُصدَّر من تبويب «الثيمات».')}</p>
      </div>
      <div className={card}>
        <h3 className={heading}>{t('Import', 'استيراد')}</h3>
        <input type="file" accept=".vyronpkg,application/json" aria-label={t('Choose a package', 'اختر حزمة')} className="text-[11.5px]" onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setFound(file.size > MAX_PACKAGE ? { problem: 'That file is too large to be a VYRON package.', permissions: [] } : await read(await file.text(), cleanWidgets));
        }} />
        {found?.problem && <p role="alert" className="text-[11.5px] text-rose-300">{found.problem}</p>}
        {found?.pkg && (
          <div className="flex flex-col gap-1.5 text-[11.5px]" data-found>
            <p className="font-semibold"><bdi data-no-translate>{found.pkg.name}</bdi> · {found.pkg.kind}</p>
            <p>{t('Author', 'المؤلف')}: <bdi data-no-translate>{found.pkg.author || '—'}</bdi> · {t('License', 'الرخصة')}: <bdi data-no-translate>{found.pkg.license || '—'}</bdi></p>
            <p className={hint}>{t('The author’s name is not verified.', 'اسم المؤلف غير موثَّق.')}</p>
            {found.pkg.components.length > 0 && <p>{t('Widgets', 'الأدوات')}: <bdi data-no-translate>{found.pkg.components.map((d) => d.name).join(', ')}</bdi></p>}
            <p className={heading}>{t('It asks to', 'تطلب')}</p>
            {found.permissions.length ? found.permissions.map((p) => <span key={p}>• {t(...PERMISSIONS[p])}</span>) : <span>{t('Nothing', 'لا شيء')}</span>}
            {replaced.length > 0 && <p role="alert" className="text-amber-300">{t('Replaces your own', 'تستبدل نسختك من')}: <bdi data-no-translate>{replaced.map((d) => d.name).join(', ')}</bdi></p>}
            {found.pkg.layout && <p role="alert" className="text-amber-300">{t('Replaces the widgets on this desktop (can be undone).', 'تستبدل أدوات سطح المكتب (يمكن التراجع).')}</p>}
            <div className="flex gap-1.5">
              <button type="button" className={`${button} vyron-accent-soft vyron-accent-ring`} onClick={install}>{t('Install', 'تثبيت')}</button>
              <button type="button" className={button} onClick={() => setFound(null)}>{t('Cancel', 'إلغاء')}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
