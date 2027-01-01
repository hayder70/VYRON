/** System: experiences, backups, workspaces as files, the screen, updates, accessibility. */
import { useEscape } from '../utils/useEscape';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { VyronTheme } from '../types/vyron';
import { button, card, chip, heading, hint, input, type StudioProps } from '../studio/ui';
import { desktop, type UpdateAnswer } from '../utils/desktop';
import { loadWorkspaces } from '../utils/workspaces';
import { SCALES, setAccess, useAccess } from './access';
import { checkPack, languagePack, setLanguagePack } from './languagePack';
import { PHRASES } from './phrases';
import { EXPERIENCES, apply, hasCustom, hasUndo, saveCustom, undo } from './profiles';
import { askSafeMode } from './boot';
import { keepBackup, listBackups, loadBackup, makeBackup, readBackup, restore, type Listed } from './store';
import { importWorkspace, workspaceFile } from './workspaceFile';

const TABS = [['experience', 'Experiences', 'الأوضاع'], ['backup', 'Backup', 'النسخ الاحتياطي'], ['workspaces', 'Workspaces', 'مساحات العمل'], ['desktop', 'Screen', 'الشاشة'], ['updates', 'Updates', 'التحديثات'], ['access', 'Language & access', 'اللغة وسهولة الوصول']] as const;

type Props = StudioProps & { onClose: () => void; theme: VyronTheme; onUpdateTheme: (patch: Partial<VyronTheme>) => void; lang: 'en' | 'ar'; onLang: (lang: 'en' | 'ar') => void };

function save(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const File = ({ label, accept, onText }: { label: string; accept: string; onText: (text: string) => void }) => (
  <label className="flex flex-col gap-1 text-[11.5px]">{label}
    <input type="file" accept={accept} className="text-[11.5px]" onChange={async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file && file.size < 30_000_000) onText(await file.text());
    }} />
  </label>
);

export function SystemPanel({ onClose, theme, onUpdateTheme, lang, onLang, t, onNotify }: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('experience');
  const [backups, setBackups] = useState<Listed[]>([]);
  const [asking, setAsking] = useState('');
  const [undoable, setUndoable] = useState(hasUndo);
  const [custom, setCustom] = useState(hasCustom);
  const [screens, setScreens] = useState<Awaited<ReturnType<NonNullable<NonNullable<typeof desktop>['displays']>>>>(null);
  const [aware, setAware] = useState<{ possible: boolean; on: boolean; full: boolean } | null>(null);
  const [update, setUpdate] = useState<UpdateAnswer>({});
  const [kept, setKept] = useState<UpdateAnswer>({});
  const [busy, setBusy] = useState(false);
  const access = useAccess();
  const all = loadWorkspaces();
  const full = () => t('There is not enough room for that.', 'لا توجد مساحة كافية لذلك.');

  useEscape(onClose);
  useEffect(() => {
    if (tab === 'backup') void listBackups().then(setBackups);
    if (tab === 'desktop') {
      void desktop?.displays?.().then(setScreens);
      void desktop?.awareness?.().then(setAware);
    }
    if (tab === 'updates') void desktop?.update?.('kept').then((k) => setKept(k ?? {}));
  }, [tab]);

  const group = (title: string, children: ReactNode) => <div className={card}><h3 className={heading}>{title}</h3>{children}</div>;
  const toggle = (on: boolean, label: string, use: () => void) => <button type="button" aria-pressed={on} className={chip(on)} onClick={use}>{label}</button>;
  const installedOnly = <p className={hint}>{t('Available in the installed program.', 'متاح في البرنامج المثبّت.')}</p>;
  const restoreText = async (text: string) => {
    if (await restore(text)) location.reload();
    else onNotify(t('That backup is damaged or does not fit.', 'النسخة تالفة أو لا تتسع.'));
  };
  const run = async (action: 'check' | 'download') => {
    setBusy(true);
    const answer = (await desktop?.update?.(action)) ?? {};
    setBusy(false);
    setUpdate((u) => ({ ...u, ...answer, problem: answer.ok ? '' : answer.problem }));
    void desktop?.update?.('kept').then((k) => setKept(k ?? {}));
  };

  return (
    <section role="dialog" aria-label="VYRON System" dir={lang === 'ar' ? 'rtl' : 'ltr'} className="vyron-glass vyron-text-primary fixed inset-2 z-[60] flex flex-col gap-3 rounded-3xl p-4" style={{ '--vyron-solid': '0.97' } as CSSProperties}>
      <header className="flex flex-wrap items-center gap-1.5">
        <h2 className="me-3 text-[15px] font-semibold">{t('System', 'النظام')}</h2>
        <div role="tablist" className="flex flex-wrap gap-1.5">
          {TABS.map(([id, en, ar]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={chip(tab === id)} onClick={() => setTab(id)}>{t(en, ar)}</button>)}
        </div>
        <button type="button" onClick={onClose} aria-label={t('Close System', 'إغلاق النظام')} className={`${button} ms-auto grid w-8 place-items-center !px-0`}><X className="h-3.5 w-3.5" /></button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
          {tab === 'experience' && (
            <>
              <p className={hint}>{t('One press changes colours, movement and widgets. Sections and files are not touched, and nothing with writing in it is deleted.', 'ضغطة واحدة تغيّر الألوان والحركة والأدوات. الأقسام والملفات لا تُمس، ولا يُحذف شيء كتبت فيه.')}</p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {[...EXPERIENCES, { id: 'custom', en: 'Custom', ar: 'خاص بي', about: ['Your own, saved from this desktop.', 'وضعك الخاص المحفوظ من سطح مكتبك.'] as [string, string] }].map((e) => (
                  <div key={e.id} className={card}>
                    <h3 className={heading}>{t(e.en, e.ar)}</h3>
                    <p className={hint}>{t(...e.about)}</p>
                    <div className="flex gap-1.5">
                      <button type="button" data-experience={e.id} className={button} disabled={e.id === 'custom' && !custom} onClick={() => {
                        void keepBackup('point');
                        if (apply(e.id, theme, onUpdateTheme)) { setUndoable(true); onNotify(t('Applied', 'تم التطبيق')); }
                      }}>{t('Use', 'استخدم')}</button>
                      {e.id === 'custom' && <button type="button" className={button} onClick={() => { saveCustom(theme); setCustom(true); onNotify(t('Saved', 'تم الحفظ')); }}>{t('Save this desktop', 'احفظ سطح المكتب هذا')}</button>}
                    </div>
                  </div>
                ))}
              </div>
              <button type="button" className={`${button} self-start`} disabled={!undoable} onClick={() => { if (undo(onUpdateTheme)) { setUndoable(false); onNotify(t('Put back', 'أُعيد كما كان')); } }}>{t('Undo', 'تراجع')}</button>
            </>
          )}

          {tab === 'backup' && (
            <>
              {group(t('Backups', 'النسخ'), (
                <>
                  <p className={hint}>{t('One is made each day and before big changes. It holds VYRON’s settings, including your notes. Your files are not in it.', 'تُصنع نسخة كل يوم وقبل التغييرات الكبيرة. تحوي إعدادات VYRON وملاحظاتك، ولا تحوي ملفاتك.')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" className={button} onClick={async () => { onNotify((await keepBackup('manual')) ? t('Backup made', 'تمت النسخة') : full()); setBackups(await listBackups()); }}>{t('Back up now', 'انسخ الآن')}</button>
                    <button type="button" className={button} onClick={async () => save('vyron.vyron-backup', await makeBackup('manual'))}>{t('Save a copy to a file', 'احفظ نسخة في ملف')}</button>
                    <button type="button" className={button} onClick={askSafeMode}>{t('Open Safe Mode', 'افتح الوضع الآمن')}</button>
                  </div>
                  <File label={t('Restore from a file', 'استعادة من ملف')} accept=".vyron-backup" onText={async (text) => {
                    if (await readBackup(text)) setAsking(text);
                    else onNotify(t('That backup is damaged or does not fit.', 'النسخة تالفة أو لا تتسع.'));
                  }} />
                  {asking && (
                    <p role="alert" className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                      {t('Replace the present settings with this backup?', 'استبدال الإعدادات الحالية بهذه النسخة؟')}
                      <button type="button" className={button} onClick={() => void restoreText(asking)}>{t('Restore', 'استعادة')}</button>
                      <button type="button" className={button} onClick={() => setAsking('')}>{t('Cancel', 'إلغاء')}</button>
                    </p>
                  )}
                </>
              ))}
              {group(t('Restore points', 'نقاط الاستعادة'), (
                backups.length ? backups.map((b) => (
                  <div key={b.name} data-backup={b.kind} className="flex items-center gap-2 text-[11.5px]">
                    <span className="me-auto">{new Date(b.at).toLocaleString(lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB')} · {b.kind === 'auto' ? t('Daily', 'يومية') : b.kind === 'point' ? t('Before a change', 'قبل تغيير') : t('Yours', 'يدوية')}</span>
                    <button type="button" className={button} onClick={async () => { const text = await loadBackup(b.name); if (text) setAsking(text); }}>{t('Restore', 'استعادة')}</button>
                  </div>
                )) : <span className={hint}>{t('None yet', 'لا توجد بعد')}</span>
              ))}
            </>
          )}

          {tab === 'workspaces' && group(t('Workspaces as files', 'مساحات العمل كملفات'), (
            <>
              <p className={hint}>{t('A workspace file holds that desktop, with its notes and the names of its items. The files themselves are not inside.', 'ملف المساحة يحوي سطح المكتب وملاحظاته وأسماء عناصره. الملفات نفسها ليست بداخله.')}</p>
              {all.list.map((w) => (
                <div key={w.id} className="flex items-center gap-2 text-[12px]">
                  <bdi className="me-auto" data-no-translate>{w.name}</bdi>
                  <button type="button" className={button} onClick={async () => { const text = await workspaceFile(w.id); if (text) save(`${w.name.replace(/[^\w\u0600-\u06ff-]+/g, '-')}.vyron-workspace`, text); }}>{t('Export', 'تصدير')}</button>
                </div>
              ))}
              <File label={t('Import a workspace', 'استيراد مساحة عمل')} accept=".vyron-workspace" onText={async (text) => {
                const problem = await importWorkspace(text);
                onNotify(problem || t('Added. Switch to it from Workspaces.', 'أُضيفت. انتقل إليها من «مساحات العمل».'));
                setAsking('');
              }} />
            </>
          ))}

          {tab === 'desktop' && (
            <>
              {group(t('Which screen', 'أي شاشة'), screens ? (
                <div className="flex flex-wrap gap-1.5">
                  {toggle(screens.chosen === null, t('Main screen', 'الشاشة الرئيسية'), () => void desktop!.displays!(null).then(setScreens))}
                  {screens.list.map((d, i) => <span key={d.id}>{toggle(screens.chosen === d.id, `${i + 1}: ${d.width}×${d.height} · ${Math.round(d.scale * 100)}%`, () => void desktop!.displays!(d.id).then(setScreens))}</span>)}
                </div>
              ) : installedOnly)}
              {group(t('Games and full screen', 'الألعاب وملء الشاشة'), aware?.possible ? (
                <>
                  {toggle(aware.on, t('Rest while a game, film or presentation fills the screen', 'استرح عند امتلاء الشاشة بلعبة أو فيلم أو عرض'), () => void desktop!.awareness!(!aware.on).then(setAware))}
                  <p className={hint}>{t('When on, a small Windows helper asks every few seconds. It uses some memory, so it is off unless you want it.', 'عند تفعيله يسأل مساعد ويندوز صغير كل بضع ثوانٍ. يستهلك بعض الذاكرة، لذا هو متوقف ما لم تفعّله.')}</p>
                </>
              ) : <p className={hint}>{t('Available in the installed program on Windows.', 'متاح في البرنامج المثبّت على ويندوز.')}</p>)}
            </>
          )}

          {tab === 'updates' && group(t('Updates', 'التحديثات'), desktop?.update ? (
            <>
              <p className={hint}>{t('VYRON looks only when you press a button. It then contacts GitHub, which sees your internet address, and nothing about you or your settings is sent.', 'لا يبحث VYRON إلا عند ضغطك. عندها يتصل بـ GitHub الذي يرى عنوانك على الإنترنت، ولا يُرسل شيء عنك أو عن إعداداتك.')}</p>
              <p className="text-[12px]">{t('Installed', 'المثبّت')}: <bdi>{kept.current}</bdi>{update.latest && <> · {t('Newest', 'الأحدث')}: <bdi>{update.latest}</bdi></>}</p>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" className={button} disabled={busy} onClick={() => void run('check')}>{t('Check for updates', 'ابحث عن تحديث')}</button>
                {update.newer && <button type="button" className={button} disabled={busy} onClick={() => void run('download')}>{t('Download and verify', 'نزّل وتحقّق')}</button>}
                {(kept.kept ?? []).filter((v) => v !== kept.current).map((v) => (
                  <button key={v} type="button" className={button} onClick={async () => { await keepBackup('point'); const a = await desktop!.update!('install', v); if (a?.problem) onNotify(a.problem); }}>{t('Install', 'ثبّت')} {v}</button>
                ))}
                {(kept.kept ?? []).includes(kept.current ?? '') && <button type="button" className={button} onClick={() => void desktop!.update!('install', kept.current)}>{t('Reinstall (way back)', 'أعد التثبيت (للرجوع)')} {kept.current}</button>}
              </div>
              {busy && <p role="status" className={hint}>{t('Working…', 'جارٍ العمل…')}</p>}
              {update.latest && !update.newer && !update.problem && <p role="status" className={hint}>{t('This is the newest version.', 'هذه أحدث نسخة.')}</p>}
              {update.problem && <p role="alert" className="text-[11.5px] text-rose-300" dir="auto">{update.problem}</p>}
              {update.version && <p role="status" className={hint}>{update.back ? t('Downloaded and verified. The present version’s installer is kept as the way back.', 'نُزّل وتُحقق منه، وحُفظ مثبّت النسخة الحالية للرجوع.') : t('Downloaded and verified. The present version’s installer could not be fetched.', 'نُزّل وتُحقق منه، وتعذّر جلب مثبّت النسخة الحالية.')}</p>}
            </>
          ) : installedOnly)}

          {tab === 'access' && (
            <>
              {group(t('Language', 'اللغة'), (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {toggle(lang === 'en' && !languagePack(), 'English', () => { setLanguagePack(null); onLang('en'); if (languagePack() === null) location.reload(); })}
                    {toggle(lang === 'ar', 'العربية', () => onLang('ar'))}
                    {languagePack() && <span data-no-translate>{toggle(lang === 'en', languagePack()!.name, () => onLang('en'))}</span>}
                  </div>
                  <p className={hint}>{t('Another language is a file of translations. Export the list, fill it in, and import it. Some messages may stay in English.', 'اللغة الإضافية ملف ترجمات. صدّر القائمة واملأها ثم استوردها. قد تبقى بعض الرسائل بالإنجليزية.')}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button type="button" className={button} onClick={() => save('vyron-language.json', JSON.stringify({ format: 'vyron.language', version: 1, code: 'fr', name: 'Français', rtl: false, strings: Object.fromEntries(PHRASES.map((p) => [p, ''])) }, null, 2))}>{t('Export the list to translate', 'صدّر قائمة الترجمة')}</button>
                  </div>
                  <File label={t('Import a language', 'استيراد لغة')} accept=".json" onText={(text) => {
                    const pack = checkPack(text);
                    if (!pack || !setLanguagePack(pack)) return onNotify(t('That is not a language file.', 'هذا ليس ملف لغة.'));
                    onLang('en');
                    location.reload();
                  }} />
                </>
              ))}
              {group(t('Seeing and moving', 'الرؤية والحركة'), (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11.5px]">{t('Size of everything', 'حجم كل شيء')}</span>
                    {SCALES.map((s) => <button key={s} type="button" aria-pressed={access.scale === s} disabled={!desktop?.zoom} className={chip(access.scale === s)} onClick={() => setAccess({ scale: s })}>{Math.round(s * 100)}%</button>)}
                  </div>
                  {!desktop?.zoom && installedOnly}
                  <div className="flex flex-wrap gap-1.5">
                    {toggle(access.contrast, t('High contrast', 'تباين عالٍ'), () => setAccess({ contrast: !access.contrast }))}
                    {toggle(access.motion, t('Less movement', 'حركة أقل'), () => setAccess({ motion: !access.motion }))}
                  </div>
                </>
              ))}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
