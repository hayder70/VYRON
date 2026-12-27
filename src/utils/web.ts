import type { DesktopGroup, ToolItem } from '../types/vyron';

/** A website kept in the Web section. It opens in the person's own browser. */
export const WEB = 'web:';

/** Only ordinary web addresses; "google.com" is taken to mean https. */
export function webAddress(text: string): string | null {
  const typed = text.trim();
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.') && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export const site = (name: string, url: string): ToolItem => ({ id: `web-${url}`, icon: 'code', name, desc: '', target: WEB + url });

export const webGroup = (): DesktopGroup => ({
  id: 'grp-web',
  title: 'Web',
  kind: 'tools',
  visible: true,
  position: { x: Math.round(window.innerWidth * 0.66), y: Math.round(window.innerHeight * 0.14) },
  width: 316,
  tools: [
    site('Google', 'https://www.google.com/'),
    site('Gmail', 'https://mail.google.com/'),
    site('YouTube', 'https://www.youtube.com/'),
    site('Google Drive', 'https://drive.google.com/'),
    site('Maps', 'https://maps.google.com/'),
    site('Translate', 'https://translate.google.com/'),
  ],
});
