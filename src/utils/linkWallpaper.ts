import type { CustomWallpaper } from '../types/vyron';

/** True when the address itself is a picture the browser can show. Needs no server of ours. */
export function loadsAsPicture(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!/^https?:\/\//i.test(url)) return resolve(false);
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img.naturalWidth > 1);
    img.onerror = () => resolve(false);
    img.src = url;
  });
}

export function linkWallpaper(url: string): CustomWallpaper {
  const name = (url.split(/[?#]/)[0].split('/').pop() || '').replace(/\.[^.]+$/, '');
  return { id: `web-${Date.now()}`, url, title: name.slice(0, 42) || 'Web picture', source: 'web', isLight: false, createdAt: Date.now() };
}
