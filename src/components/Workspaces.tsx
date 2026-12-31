import { useEffect, useState } from 'react';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import type { VyronTheme } from '../types/vyron';
import { MAX_WORKSPACES, addWorkspace, askSwitch, loadWorkspaces, removeWorkspace, renameWorkspace } from '../utils/workspaces';

const IDEAS = [['Work', 'العمل'], ['Gaming', 'الألعاب'], ['Study', 'الدراسة'], ['Personal', 'شخصي']];

/** Workspaces, and how panels open and look. */
export function Workspaces({ theme, lang, onUpdateTheme, onNotify, onClose }: {
  theme: VyronTheme;
  lang: 'en' | 'ar';
  onUpdateTheme: (patch: Partial<VyronTheme>) => void;
  onNotify: (message: string) => void;
  onClose: () => void;
}) {
  const t = (en: string, ar: string) => (lang === 'ar' ? ar : en);
  const [all, setAll] = useState(loadWorkspaces);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const done = (ok: boolean) => {
    if (!ok) onNotify(t('There is not enough room for that.', 'لا توجد مساحة كافية لذلك.'));
    setAll(loadWorkspaces());
  };
  const add = (wanted: string) => {
    done(addWorkspace(wanted));
    setName('');
  };
  const button = 'vyron-inner-surface vyron-inner-hover vyron-text-primary h-8 cursor-pointer rounded-full px-3 text-[11.5px] disabled:cursor-default disabled:opacity-40';
  const choice = (on: boolean) => `${button} ${on ? 'vyron-accent-soft vyron-accent-ring' : ''}`;
  const field = 'vyron-inner-surface vyron-text-primary h-8 min-w-0 flex-1 rounded-lg px-3 text-[12px] outline-none';
  const full = all.list.length >= MAX_WORKSPACES;

  return (
    <section
      role="dialog"
      aria-label={t('Workspaces', 'مساحات العمل')}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="vyron-glass fixed top-1/2 left-1/2 z-[60] flex max-h-[90vh] w-[min(400px,94vw)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto rounded-3xl p-4"
    >
      <header className="flex items-center justify-between">
        <h2 className="vyron-text-primary text-[14px] font-semibold">{t('Workspaces', 'مساحات العمل')}</h2>
        <button type="button" onClick={onClose} aria-label={t('Close', 'إغلاق')} className={`${button} grid w-8 place-items-center !px-0`}>
          <X className="h-3.5 w-3.5" />
        </button>
      </header>
      <p className="vyron-text-muted text-[11.5px]">{t('Each one keeps its own sections, dock and looks.', 'كل مساحة تحفظ أقسامها وشريطها وشكلها.')}</p>

      <ul className="flex flex-col gap-1.5">
        {all.list.map((w) => (
          <li key={w.id} className="flex items-center gap-1.5">
            {editing?.id === w.id ? (
              <form
                className="flex flex-1 gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  done(renameWorkspace(editing.id, editing.name));
                  setEditing(null);
                }}
              >
                <input autoFocus value={editing.name} maxLength={30} aria-label={t('Workspace name', 'اسم المساحة')} onChange={(e) => setEditing({ id: w.id, name: e.target.value })} className={field} />
                <button type="submit" aria-label={t('Save', 'حفظ')} className={button}><Check className="h-3.5 w-3.5" /></button>
              </form>
            ) : (
              <>
                <button type="button" disabled={w.id === all.active} onClick={() => askSwitch(w.id)} className={`${choice(w.id === all.active)} flex flex-1 items-center justify-between !opacity-100`}>
                  <bdi data-no-translate>{w.name}</bdi>
                  <span className="vyron-text-muted text-[10.5px]">{w.id === all.active ? t('In use', 'مستخدمة الآن') : t('Switch', 'انتقال')}</span>
                </button>
                <button type="button" onClick={() => setEditing({ id: w.id, name: w.name })} aria-label={`${t('Rename', 'تغيير اسم')} ${w.name}`} className={button}><Pencil className="h-3.5 w-3.5" /></button>
                {removing === w.id ? (
                  <button type="button" autoFocus onBlur={() => setRemoving(null)} onClick={() => done(removeWorkspace(w.id))} className={`${button} !text-rose-400`}>{t('Delete?', 'حذف؟')}</button>
                ) : (
                  <button type="button" disabled={w.id === all.active} onClick={() => setRemoving(w.id)} aria-label={`${t('Delete', 'حذف')} ${w.name}`} className={button}><Trash2 className="h-3.5 w-3.5" /></button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-1.5">
        {IDEAS.filter(([en, ar]) => !all.list.some((w) => w.name === en || w.name === ar)).map(([en, ar]) => (
          <button key={en} type="button" disabled={full} onClick={() => add(t(en, ar))} className={button}>+ {t(en, ar)}</button>
        ))}
      </div>
      <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); add(name); }}>
        <input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder={t('Another name', 'اسم آخر')} aria-label={t('New workspace name', 'اسم المساحة الجديدة')} className={field} />
        <button type="submit" disabled={full || !name.trim()} className={button}>{t('Add', 'إضافة')}</button>
      </form>

      <div className="vyron-hairline flex flex-col gap-2 border-t pt-3 text-[11.5px]">
        <Row label={t('Open a section by', 'فتح القسم بـ')}>
          <button type="button" aria-pressed={!theme.sectionHover} onClick={() => onUpdateTheme({ sectionHover: false })} className={choice(!theme.sectionHover)}>{t('Click', 'النقر')}</button>
          <button type="button" aria-pressed={!!theme.sectionHover} onClick={() => onUpdateTheme({ sectionHover: true })} className={choice(!!theme.sectionHover)}>{t('Resting the mouse', 'تمرير الماوس')}</button>
        </Row>
        <Row label={t('Panels', 'النوافذ')}>
          <button type="button" aria-pressed={theme.appearance !== 'light'} onClick={() => onUpdateTheme({ appearance: 'dark' })} className={choice(theme.appearance !== 'light')}>{t('Dark', 'داكنة')}</button>
          <button type="button" aria-pressed={theme.appearance === 'light'} onClick={() => onUpdateTheme({ appearance: 'light' })} className={choice(theme.appearance === 'light')}>{t('Light', 'فاتحة')}</button>
        </Row>
        <Row label={t('Letters', 'الخط')}>
          {([['default', 'Standard', 'العادي'], ['system', 'Windows', 'ويندوز'], ['serif', 'Serif', 'كلاسيكي'], ['mono', 'Mono', 'ثابت العرض']] as const).map(([id, en, ar]) => (
            <button key={id} type="button" aria-pressed={(theme.uiFont ?? 'default') === id} onClick={() => onUpdateTheme({ uiFont: id })} className={choice((theme.uiFont ?? 'default') === id)}>{t(en, ar)}</button>
          ))}
        </Row>
      </div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="vyron-text-primary me-auto">{label}</span>
      {children}
    </div>
  );
}
