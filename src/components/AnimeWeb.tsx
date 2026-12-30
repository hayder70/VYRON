import { ExternalLink } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { desktop } from '../utils/desktop';

/* Sites with anime pictures. Only ordinary picture sites; Wallhaven is asked for its safe list only. */
const SITES: [string, string][] = [
  ['Pinterest', 'https://www.pinterest.com/search/pins/?q=anime%20wallpaper'],
  ['Wallhaven', 'https://wallhaven.cc/search?categories=010&purity=100&sorting=favorites'],
  ['Alpha Coders', 'https://wall.alphacoders.com/search.php?search=anime'],
  ['Pixabay', 'https://pixabay.com/images/search/anime/'],
  ['Pexels', 'https://www.pexels.com/search/anime/'],
  ['Wallpapers.com', 'https://wallpapers.com/anime'],
  ['WallpaperAccess', 'https://wallpaperaccess.com/anime'],
  ['HDQwalls', 'https://hdqwalls.com/category/anime-wallpapers'],
  ['Unsplash', 'https://unsplash.com/s/photos/anime'],
];

/** The picture sites, opened from the globe among the bottom icons. Nothing is contacted until one is chosen. */
export function AnimeWeb({ lang, onNote, onClose }: { lang: 'en' | 'ar'; onNote: (message: string) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const say = (en: string, ar: string) => (lang === 'ar' ? ar : en);

  useEffect(() => {
    // A press on the globe is left to the globe, which closes the list itself.
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && !(e.target as Element).closest?.('[data-vyron-web]') && onClose();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', key);
    };
  }, [onClose]);

  const visit = (url: string) => {
    onClose();
    if (desktop) return void desktop.browse(url, lang).then((problem) => problem && onNote(problem));
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div ref={box} data-no-translate dir={lang === 'ar' ? 'rtl' : 'ltr'} role="menu" aria-label={say('Anime picture sites', 'مواقع صور الأنمي')} className="vyron-glass vyron-context vyron-text-primary fixed bottom-32 left-1/2 z-[70] flex max-h-[60vh] w-72 -translate-x-1/2 flex-col gap-1 overflow-y-auto rounded-2xl p-2 text-[12px]">
      <span className="vyron-text-muted px-2 pt-1">{say('Anime picture sites', 'مواقع صور الأنمي')}</span>
      {SITES.map(([name, url]) => (
        <button key={name} type="button" role="menuitem" onClick={() => visit(url)} className="vyron-inner-surface vyron-inner-hover flex h-9 shrink-0 cursor-pointer items-center justify-between rounded-xl px-3">
          <bdi>{name}</bdi>
          <ExternalLink className="h-3.5 w-3.5 opacity-60" />
        </button>
      ))}
      <span className="vyron-text-muted px-2 pb-1 text-[10.5px]">{say('Pictures belong to their owners.', 'الصور ملك أصحابها.')}</span>
    </div>
  );
}
