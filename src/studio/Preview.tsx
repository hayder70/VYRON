/** A widget on a test bench: its own values, optional made-up readings, nothing on the desktop changes. */
import { useEffect, useRef, useState } from 'react';
import { DefView } from './DefView';
import type { Scope, Value } from './expr';
import type { WidgetDef } from './format';
import { button, chip, hint, type StudioProps } from './ui';

const START: Record<string, number> = { cpu: 35, ram: 60, gpu: 20, disk: 70, down: 2_500_000, up: 300_000, battery: 80 };

/** `simulate`: for packages not installed yet, which never see the computer's own readings. */
export function Preview({ def, t, locale, accent, onNotify, debug, simulate }: StudioProps & { def: WidgetDef; debug?: boolean; simulate?: boolean }) {
  const [vars, setVars] = useState<Record<string, Value>>({});
  const [test, setTest] = useState<Record<string, number> | null>(simulate ? START : null);
  const [zoom, setZoom] = useState(1);
  const scope = useRef<Scope>({ values: {}, vars: {} });
  const [shown, setShown] = useState<Scope>(scope.current);
  useEffect(() => setVars({}), [def.id]);
  useEffect(() => {
    if (!debug) return;
    const id = window.setInterval(() => setShown(scope.current), 1000);
    return () => window.clearInterval(id);
  }, [debug]);
  const names = Object.keys(START).filter((n) => def.permissions.some((p) => p === (n === 'down' || n === 'up' ? 'system.net' : n === 'disk' ? 'system.storage' : `system.${n}`)));
  return (
    <div className="flex min-w-0 flex-col gap-2" data-preview>
      <div className="flex flex-wrap items-center gap-1.5">
        {[1, 1.5, 2].map((z) => <button key={z} type="button" className={chip(zoom === z)} onClick={() => setZoom(z)}>{z * 100}%</button>)}
        {names.length > 0 && <button type="button" aria-pressed={!!test} className={chip(!!test)} onClick={() => setTest(test && !simulate ? null : START)}>{t('Test values', 'قيم تجريبية')}</button>}
        <button type="button" className={button} onClick={() => setVars({})}>{t('Restart', 'من البداية')}</button>
      </div>
      <div className="max-h-[52vh] overflow-auto rounded-2xl p-4" style={{ background: 'repeating-conic-gradient(#2a2d3a 0 25%, #232633 0 50%) 0 0 / 22px 22px' }}>
        <div className="rounded-[22px] border border-white/15 text-white" style={{ width: def.width * zoom, height: def.height * zoom, background: 'rgba(16,18,28,0.6)' }}>
          <DefView def={def} vars={vars} onVars={setVars} active locale={locale} accent={accent} test={test ?? undefined} onScope={(s) => (scope.current = s)} onMedia={(key) => onNotify(`${t('Preview: media key', 'معاينة: زر وسائط')} ${key}`)} />
        </div>
      </div>
      {test && names.map((n) => (
        <label key={n} className="flex items-center gap-2 text-[11.5px]">
          <span className="w-16">{n}</span>
          <input type="range" min={0} max={n === 'down' || n === 'up' ? 10_000_000 : 100} value={test[n]} onChange={(e) => setTest({ ...test, [n]: Number(e.target.value) })} className="min-w-0 flex-1" />
          <span className="w-16 text-end tabular-nums">{test[n]}</span>
        </label>
      ))}
      {test && <p className={hint}>{t('Made-up numbers for testing only.', 'أرقام مصطنعة للاختبار فقط.')}</p>}
      {debug && (
        <dl data-debug className="vyron-inner-surface grid max-h-40 grid-cols-[auto_1fr] gap-x-3 overflow-auto rounded-xl p-2 font-mono text-[11px]" dir="ltr">
          {[...Object.entries(shown.values), ...Object.entries(shown.vars).map(([k, v]) => [`var.${k}`, v] as const)].map(([k, v]) => (
            <div key={k} className="contents"><dt className="opacity-70">{k}</dt><dd data-no-translate>{v === null ? t('not available', 'غير متاح') : String(v)}</dd></div>
          ))}
        </dl>
      )}
    </div>
  );
}
