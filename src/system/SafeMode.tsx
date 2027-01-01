/** A plain screen that loads none of the desktop, for getting back to a working one. */
import { uiLocale } from '../i18n/runtime';
import { useEffect, useState } from 'react';
import { loadLanguage, translateTo } from '../i18n/runtime';
import { isSetting, keepBackup, listBackups, loadBackup, restore, type Listed } from './store';

export function SafeMode() {
  // English and Arabic are shown together; another chosen language is shown by itself.
  const language = loadLanguage();
  const say = (en: string, ar: string) => (language === 'en' || language === 'ar' ? `${en} / ${ar}` : translateTo(language, en));
  const [list, setList] = useState<Listed[]>([]);
  const [said, setSaid] = useState('');
  useEffect(() => void listBackups().then(setList), []);
  const button = 'cursor-pointer rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-slate-900';
  const go = () => {
    localStorage.setItem('vyron.boot', '0');
    history.replaceState(null, '', location.pathname);
    location.reload();
  };
  const remove = async (keys: RegExp) => {
    await keepBackup('point');
    Object.keys(localStorage).filter((k) => isSetting(k) && keys.test(k)).forEach((k) => localStorage.removeItem(k));
    setSaid(say('Done. A restore point was kept.', 'تم، وحُفظت نقطة استعادة.'));
    setList(await listBackups());
  };
  return (
    <main className="fixed inset-0 flex flex-col items-center gap-3 overflow-y-auto bg-[#07080b] p-6 text-white">
      <h1 className="text-[18px] font-semibold">{say('VYRON Safe Mode', 'الوضع الآمن')}</h1>
      <p className="max-w-md text-center text-[13px] opacity-80">{say('The desktop is not loaded. Nothing has been deleted.', 'سطح المكتب غير محمّل، ولم يُحذف شيء.')}</p>
      <button type="button" className={button} onClick={go}>{say('Start normally', 'تشغيل عادي')}</button>
      <button type="button" className={button} onClick={() => void remove(/theme|scene|panelLook|dock|performance/)}>{say('Reset looks only', 'إعادة الشكل الأصلي')}</button>
      <button type="button" className={button} onClick={() => void remove(/widgets|components|market|studio/)}>{say('Set widgets and add-ons aside', 'إبعاد الأدوات والإضافات')}</button>
      <p role="status" className="text-[13px]">{said}</p>
      <h2 className="text-[14px] font-semibold">{say('Restore a backup', 'استعادة نسخة')}</h2>
      {!list.length && <p className="text-[13px] opacity-70">{say('No backups yet.', 'لا توجد نسخ بعد.')}</p>}
      {list.map((b) => (
        <button key={b.name} type="button" className={button} onClick={async () => {
          const text = await loadBackup(b.name);
          if (text && (await restore(text))) go();
          else setSaid(say('That backup is damaged.', 'هذه النسخة تالفة.'));
        }}>
          {new Date(b.at).toLocaleString(uiLocale())} · {b.kind}
        </button>
      ))}
    </main>
  );
}
