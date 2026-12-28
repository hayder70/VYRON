import { Globe } from 'lucide-react';
import { useState } from 'react';
import { desktop } from '../utils/desktop';

/** Installed program only: open a website, click a picture there, and it comes to the desktop. */
export function WebPickBar({ lang, accent }: { lang: 'en' | 'ar'; accent: string }) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  if (!desktop) return null;
  const ar = lang === 'ar';
  const go = async (where: string) => setProblem((await desktop!.browse(where, lang)) || '');
  return (
    <section
      aria-label={ar ? 'اختر من الويب' : 'Pick from the web'}
      dir={ar ? 'rtl' : 'ltr'}
      className="vyron-inner-surface vyron-text-primary flex flex-col gap-2 rounded-2xl p-3 text-[11.5px]"
    >
      <span className="flex items-center gap-2 text-[12.5px] font-semibold">
        <Globe className="h-4 w-4" style={{ color: accent }} />
        {ar ? 'اختر صورة من الويب' : 'Pick a picture from the web'}
      </span>
      <p className="vyron-text-muted text-[11px]">
        {ar ? 'تفتح نافذة ويب. انقر أي صورة، ثم «نعم». لا حاجة لنسخ الرابط.' : 'A web window opens. Click any picture, then Yes. No link to copy.'}
      </p>
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          void go(text);
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={ar ? 'موقع أو كلمة بحث' : 'A website, or words to search'}
          className="vyron-inner-surface vyron-text-primary h-8 min-w-0 flex-1 rounded-full px-3 outline-none"
        />
        <button type="submit" className="h-8 cursor-pointer rounded-full px-4 font-semibold" style={{ background: accent, color: '#050913' }}>
          {ar ? 'تصفّح' : 'Browse'}
        </button>
      </form>
      {problem && <p role="alert">{ar ? 'اختيار الصور من الويب يحتاج ويندوز 10 أو أحدث، أو لينكس.' : problem}</p>}
    </section>
  );
}
