/** VYRON Studio: one window over the desktop for making widgets and themes. */
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { VyronTheme } from '../types/vyron';
import { Builder } from './Builder';
import { Code } from './Code';
import { Components } from './Components';
import { ID, blank, check, type WidgetDef } from './format';
import { freeId } from './library';
import { Packages } from './Packages';
import { Themes } from './Themes';
import { chip, button, type StudioProps } from './ui';

const DRAFT = 'vyron.studio.draft';
const TABS = [['build', 'Build', 'البناء'], ['code', 'Code', 'الكود'], ['components', 'Components', 'المكوّنات'], ['themes', 'Themes', 'الثيمات'], ['packages', 'Packages', 'الحزم']] as const;
type Tab = (typeof TABS)[number][0];

/** What was being worked on survives closing the window. */
function loadDraft(): WidgetDef {
  try {
    const read = check(JSON.parse(localStorage.getItem(DRAFT) ?? 'null')).partial;
    if (read && ID.test(read.id)) return read;
  } catch {
    // start fresh
  }
  return blank(freeId('widget'), 'My widget');
}

export function Studio({ onClose, theme, onUpdateTheme, lang, ...props }: Omit<StudioProps, 't' | 'locale'> & {
  onClose: () => void;
  theme: VyronTheme;
  onUpdateTheme: (patch: Partial<VyronTheme>) => void;
  lang: 'en' | 'ar';
}) {
  const [tab, setTab] = useState<Tab>('build');
  const [history, setHistory] = useState(() => ({ past: [] as WidgetDef[], now: loadDraft(), future: [] as WidgetDef[], step: '', at: 0 }));
  const draft = history.now;
  const shared: StudioProps = { ...props, t: (en, ar) => (lang === 'ar' ? ar : en), locale: lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB' };
  const t = shared.t;

  /** Changes under one step name in quick succession undo together. */
  const onDraft = (next: WidgetDef, step = '') =>
    setHistory((h) => {
      const same = step !== '' && step === h.step && Date.now() - h.at < 1200;
      return { past: same ? h.past : [...h.past.slice(-59), h.now], now: next, future: [], step, at: Date.now() };
    });
  const undo = () => setHistory((h) => (h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1)!, future: [h.now, ...h.future], step: '', at: 0 } : h));
  const redo = () => setHistory((h) => (h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1), step: '', at: 0 } : h));

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT, JSON.stringify(draft));
    } catch {
      // Kept while the window is open.
    }
  }, [draft]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target as HTMLElement).closest('input, textarea, select')) onClose();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [onClose]);

  return (
    <section role="dialog" aria-label="VYRON Studio" dir={lang === 'ar' ? 'rtl' : 'ltr'} className="vyron-glass vyron-text-primary fixed inset-2 z-[60] flex flex-col gap-3 rounded-3xl p-4" style={{ '--vyron-solid': '0.97' } as React.CSSProperties}>
      <header className="flex flex-wrap items-center gap-1.5">
        <h2 className="me-3 text-[15px] font-semibold" data-no-translate>VYRON Studio</h2>
        <div role="tablist" className="flex flex-wrap gap-1.5">
          {TABS.map(([id, en, ar]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={chip(tab === id)} onClick={() => setTab(id)}>{t(en, ar)}</button>)}
        </div>
        <button type="button" onClick={onClose} aria-label={t('Close Studio', 'إغلاق الاستوديو')} className={`${button} ms-auto grid w-8 place-items-center !px-0`}><X className="h-3.5 w-3.5" /></button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'build' && <Builder {...shared} draft={draft} onDraft={onDraft} past={history.past.length > 0} future={history.future.length > 0} onUndo={undo} onRedo={redo} />}
        {tab === 'code' && <Code {...shared} draft={draft} onDraft={onDraft} />}
        {tab === 'components' && <Components {...shared} onEdit={(def) => { onDraft(def); setTab('build'); }} />}
        {tab === 'themes' && <Themes {...shared} theme={theme} onUpdateTheme={onUpdateTheme} />}
        {tab === 'packages' && <Packages {...shared} />}
      </div>
    </section>
  );
}
