/** Every component in one list: edit, copy, test, turn off, see what it depends on, remove. */
import { useState } from 'react';
import { Copy, FlaskConical, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { useWidgets, add } from '../widgets/store';
import { freeSpot } from '../widgets/WidgetLayer';
import { PERMISSIONS, type WidgetDef } from './format';
import { allPermissions, dependencies, duplicate, remove, setEnabled, useComponents } from './library';
import { Preview } from './Preview';
import { button, card, chip, hint, type StudioProps } from './ui';

export function Components({ onEdit, ...props }: StudioProps & { onEdit: (def: WidgetDef) => void }) {
  const { t, onNotify } = props;
  const all = useComponents();
  const { widgets } = useWidgets();
  const [testing, setTesting] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const tested = all.find((c) => c.def.id === testing);
  if (!all.length) return <p className={`${card} ${hint}`}>{t('Nothing here yet. Make a widget in Build and save it.', 'لا شيء بعد. اصنع أداة في «البناء» واحفظها.')}</p>;
  return (
    <div className="grid items-start gap-3 lg:grid-cols-[1fr_minmax(300px,420px)]">
      <ul className="flex flex-col gap-2">
        {all.map(({ def, enabled }) => {
          const dep = dependencies(def.id);
          const onDesktop = widgets.filter((w) => w.data.def === def.id).length;
          const needs = allPermissions(def);
          return (
            <li key={def.id} data-component={def.id} className={card}>
              <div className="flex flex-wrap items-center gap-1.5">
                <bdi className={`me-auto text-[12.5px] font-semibold ${enabled ? '' : 'opacity-50'}`} data-no-translate>{def.name}</bdi>
                <button type="button" className={button} onClick={() => onEdit(def)} aria-label={`${t('Edit', 'تعديل')} ${def.name}`}><Pencil className="h-3.5 w-3.5" /></button>
                <button type="button" className={button} onClick={() => duplicate(def.id)} aria-label={`${t('Duplicate', 'تكرار')} ${def.name}`}><Copy className="h-3.5 w-3.5" /></button>
                <button type="button" className={chip(testing === def.id)} onClick={() => setTesting(testing === def.id ? null : def.id)} aria-label={`${t('Test', 'اختبار')} ${def.name}`}><FlaskConical className="h-3.5 w-3.5" /></button>
                <button type="button" aria-pressed={enabled} className={`${button} ${enabled ? '' : 'opacity-40'}`} onClick={() => setEnabled(def.id, !enabled)} aria-label={`${enabled ? t('Turn off', 'إيقاف') : t('Turn on', 'تشغيل')} ${def.name}`}><Power className="h-3.5 w-3.5" /></button>
                <button type="button" className={button} disabled={!enabled} aria-label={`${t('Put on desktop', 'ضعها على سطح المكتب')} ${def.name}`} onClick={() => {
                  const made = add('custom', { w: def.width, h: def.height }, freeSpot(widgets, def.width, def.height), { data: { def: def.id } });
                  onNotify(made ? t('Added to the desktop', 'أُضيفت إلى سطح المكتب') : t('That is as many widgets as fit.', 'وصلت إلى الحد الأقصى من الأدوات.'));
                }}><Plus className="h-3.5 w-3.5" /></button>
                <button type="button" className={button} onClick={() => setAsking(def.id)} aria-label={`${t('Remove', 'إزالة')} ${def.name}`}><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
              <p className={hint}>
                <bdi data-no-translate>{def.id}</bdi> · {t('On this desktop', 'على سطح المكتب')}: {onDesktop}
                {dep.uses.length > 0 && <> · {t('Uses', 'يستخدم')}: <bdi data-no-translate>{dep.uses.join(', ')}</bdi></>}
                {dep.usedBy.length > 0 && <> · {t('Used by', 'يستخدمه')}: <bdi data-no-translate>{dep.usedBy.join(', ')}</bdi></>}
                {dep.missing.length > 0 && <span className="text-amber-300"> · {t('Missing', 'مفقود')}: {dep.missing.join(', ')}</span>}
              </p>
              {needs.length > 0 && <p className={hint}>{needs.map((p) => t(...PERMISSIONS[p])).join(' · ')}</p>}
              {asking === def.id && (
                dep.usedBy.length ? (
                  <p role="alert" className="text-[11.5px] text-amber-300">{t('Other components are built from it, so it stays.', 'مكوّنات أخرى مبنية عليه، لذلك يبقى.')} <button type="button" className={button} onClick={() => setAsking(null)}>{t('OK', 'حسناً')}</button></p>
                ) : (
                  <p role="alert" className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                    {onDesktop ? t('It is on your desktop; those will say it was removed.', 'هي على سطح مكتبك، وستظهر هناك كأداة مُزالة.') : t('Remove it from your components?', 'إزالته من مكوّناتك؟')}
                    <button type="button" className={button} onClick={() => { remove(def.id); setAsking(null); }}>{t('Remove', 'إزالة')}</button>
                    <button type="button" className={button} onClick={() => setAsking(null)}>{t('Cancel', 'إلغاء')}</button>
                  </p>
                )
              )}
            </li>
          );
        })}
      </ul>
      {tested && <Preview key={tested.def.id} def={tested.def} debug {...props} />}
    </div>
  );
}
