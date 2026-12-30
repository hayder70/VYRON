import { ExternalLink, Globe } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { desktop } from '../utils/desktop';

/* Sites with anime pictures. Only ordinary picture sites; Wallhaven is asked for its safe list only. */
const SITES: [string, string][] = [
  ['Pinterest', 'https://www.pinterest.com/search/pins/?q=anime%20wallpaper'],
  ['Wallhaven', 'https://wallhaven.cc/search?categories=010&purity=100&sorting=favorites'],
  ['Alpha Coders', 'https://wall.alphacoders.com/search.php?search=anime'],
  ['Pixabay', 'https://pixabay.com/images/search/anime/'],
  ['Pexels', 'https://www.pexels.com/search/anime/'],
];

/** The "Web" button at the top of the screen. Nothing is contacted until a site is chosen. */
export function AnimeWeb({ lang, onNote }: { lang: 'en' | 'ar'; onNote: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const say = (en: string, ar: string) => (lang === 'ar' ? ar : en);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', key);
    };
  }, [open]);

  const visit = (url: string) => {
    setOpen(false);
    if (desktop) return void desktop.browse(url, lang).then((problem) => problem && onNote(problem));
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div ref={box} data-vyron-web data-no-translate dir={lang === 'ar' ? 'rtl' : 'ltr'} className="fixed top-3 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="vyron-glass vyron-text-primary flex h-9 cursor-pointer items-center gap-2 rounded-full px-4 text-[12px] font-semibold opacity-80 hover:opacity-100">
        <Globe className="h-4 w-4" />
        {say('Web', 'ويب')}
      </button>
      {open && (
        <div role="menu" aria-label={say('Anime picture sites', 'مواقع صور الأنمي')} className="vyron-glass vyron-context vyron-text-primary flex w-64 flex-col gap-1 rounded-2xl p-2 text-[12px]">
          <span className="vyron-text-muted px-2 pt-1">{say('Anime picture sites', 'مواقع صور الأنمي')}</span>
          {SITES.map(([name, url]) => (
            <button key={name} type="button" role="menuitem" onClick={() => visit(url)} className="vyron-inner-surface vyron-inner-hover flex h-9 cursor-pointer items-center justify-between rounded-xl px-3">
              <bdi>{name}</bdi>
              <ExternalLink className="h-3.5 w-3.5 opacity-60" />
            </button>
          ))}
          <span className="vyron-text-muted px-2 pb-1 text-[10.5px]">{say('Pictures belong to their owners.', 'الصور ملك أصحابها.')}</span>
        </div>
      )}
    </div>
  );
}
