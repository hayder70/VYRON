import { desktop } from '../utils/desktop';
import { WebPickBar } from './WebPickBar';
import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  ExternalLink,
  Globe,
  ImagePlus,
  Link2,
  Loader2,
  LogOut,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { hexToRgbString, type CustomWallpaper, type StudioLang } from '../types/vyron';
import { linkWallpaper, loadsAsPicture } from '../utils/linkWallpaper';

type HubTab = 'pinterest' | 'web' | 'upload' | 'library';

interface ExtractedImage {
  id: string;
  url: string;
  fallbackUrl?: string;
  title: string;
  sourceUrl?: string;
}

interface PinterestWallpaperHubProps {
  open: boolean;
  lang: StudioLang;
  accent: string;
  onAccent: string;
  activeWallpaperUrl?: string;
  customWallpapers: CustomWallpaper[];
  savedPinterestUser: string;
  onSavePinterestUser: (username: string) => void;
  onApplyWallpaper: (wp: CustomWallpaper) => void;
  onSaveWallpaper: (wp: CustomWallpaper) => void;
  onDeleteWallpaper: (id: string) => void;
  onToggleWallpaperTone: (id: string) => void;
  onClose: () => void;
}

function SmartWallpaperImg({
  url,
  fallbackUrl,
  alt,
  className,
}: {
  url: string;
  fallbackUrl?: string;
  alt: string;
  className?: string;
}) {
  const [stage, setStage] = useState(0);
  const sources = [
    url,
    ...(fallbackUrl && fallbackUrl !== url ? [fallbackUrl] : []),
    ...(url.startsWith('http')
      ? [`/api/image-proxy?url=${encodeURIComponent(url)}`]
      : []),
    ...(fallbackUrl && fallbackUrl !== url && fallbackUrl.startsWith('http')
      ? [`/api/image-proxy?url=${encodeURIComponent(fallbackUrl)}`]
      : []),
  ];

  useEffect(() => {
    setStage(0);
  }, [url, fallbackUrl]);

  const currentSrc = sources[stage];
  if (!currentSrc) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-900/80 text-[10px] text-slate-400">
        Image unavailable
      </div>
    );
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setStage((s) => s + 1)}
      className={className}
    />
  );
}

/**
 * 2050 Pinterest & Any-Website Wallpaper Hub:
 * 1) Pinterest: Sign in via public @username (+ optional board) immediately, OR connect via official OAuth 2.0 popup!
 * 2) Any Website: Paste any Pinterest pin URL, Unsplash/gallery page, or direct image URL to extract & apply wallpapers.
 * 3) Upload: Choose any local image from your device (auto-scaled cleanly for localStorage).
 * 4) Saved Library: Switch back to any saved Pinterest, web, or uploaded wallpaper anytime.
 */
export function PinterestWallpaperHub({
  open,
  lang,
  accent,
  onAccent,
  activeWallpaperUrl,
  customWallpapers,
  savedPinterestUser,
  onSavePinterestUser,
  onApplyWallpaper,
  onSaveWallpaper,
  onDeleteWallpaper,
  onToggleWallpaperTone,
  onClose,
}: PinterestWallpaperHubProps) {
  const isAr = lang === 'ar';
  const accentRgb = hexToRgbString(accent);

  const [tab, setTab] = useState<HubTab>('pinterest');
  const [usernameInput, setUsernameInput] = useState(savedPinterestUser);
  const [boardInput, setBoardInput] = useState('');
  const [pinResults, setPinResults] = useState<ExtractedImage[]>([]);
  const [pinLoading, setPinLoading] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const [oauthConnected, setOauthConnected] = useState(false);
  const [oauthConfigured, setOauthConfigured] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);

  const [webUrl, setWebUrl] = useState('');
  const [webResults, setWebResults] = useState<ExtractedImage[]>([]);
  const [webLoading, setWebLoading] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);

  useEffect(() => {
    setUsernameInput(savedPinterestUser);
  }, [savedPinterestUser]);

  const checkOAuthStatus = async () => {
    try {
      const r = await fetch('/api/auth/status', { credentials: 'include' });
      if (!r.ok) return;
      const data = (await r.json()) as { connected?: boolean; configured?: boolean };
      setOauthConnected(Boolean(data.connected));
      setOauthConfigured(Boolean(data.configured));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!open) return;
    checkOAuthStatus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source && event.source !== popupRef.current) return;
      const data = event.data as { type?: string; error?: string } | null;
      if (!data?.type) return;
      if (data.type === 'OAUTH_AUTH_SUCCESS') {
        if (pollRef.current) window.clearInterval(pollRef.current);
        setOauthBusy(false);
        setOauthConnected(true);
        setPinError(null);
        loadMyOAuthPins();
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        if (pollRef.current) window.clearInterval(pollRef.current);
        setOauthBusy(false);
        setPinError(data.error || (isAr ? 'تعذر ربط حساب بنترست' : 'Pinterest connection failed'));
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [isAr]);

  const loadMyOAuthPins = async () => {
    setPinLoading(true);
    setPinError(null);
    try {
      const resp = await fetch('/api/pinterest/me/pins', { credentials: 'include' });
      const data = (await resp.json()) as { username?: string; pins?: ExtractedImage[]; error?: string };
      if (!resp.ok) {
        setPinError(data.error || (isAr ? 'تعذر جلب الصور من الحساب' : 'Could not fetch account pins'));
        return;
      }
      if (data.username) {
        setUsernameInput(data.username);
        onSavePinterestUser(data.username);
      }
      setPinResults(data.pins || []);
    } catch {
      setPinError(isAr ? 'حدث خطأ أثناء الاتصال ببنترست' : 'Network error loading pins');
    } finally {
      setPinLoading(false);
    }
  };

  const handleConnectOAuth = async () => {
    setOauthBusy(true);
    setPinError(null);
    try {
      const resp = await fetch('/api/auth/url', { credentials: 'include' });
      const data = (await resp.json()) as { url?: string; error?: string; needsConfig?: boolean };
      if (!resp.ok || !data.url) {
        setOauthBusy(false);
        setPinError(
          isAr
            ? 'تسجيل الدخول الرسمي بـ Pinterest يحتاج إعداد مفاتيح المطور في Settings > Secrets. يمكنك الآن استخدام اسم المستخدم (@username) مباشرة بالأعلى أو لصق أي رابط!'
            : data.error || 'OAuth credentials not configured yet. Use your public @username below!',
        );
        return;
      }
      const popup = window.open(data.url, 'vyron_pinterest_oauth', 'width=600,height=720');
      if (!popup) {
        setOauthBusy(false);
        setPinError(
          isAr
            ? 'المتصفح منع النافذة المنبثقة. الرجاء السماح بالنوافذ المنبثقة ثم إعادة المحاولة.'
            : 'Popup was blocked. Please allow popups and try again.',
        );
        return;
      }
      popupRef.current = popup;
      if (pollRef.current) window.clearInterval(pollRef.current);
      pollRef.current = window.setInterval(() => {
        if (popup.closed) {
          if (pollRef.current) window.clearInterval(pollRef.current);
          setOauthBusy(false);
          checkOAuthStatus();
        }
      }, 600);
    } catch {
      setOauthBusy(false);
      setPinError(isAr ? 'تعذر بدء ربط Pinterest' : 'Could not initiate Pinterest login');
    }
  };

  const handleLogoutOAuth = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      setOauthConnected(false);
      setPinResults([]);
    } catch {
      // ignore
    }
  };

  const handleFetchPublicPinterest = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = usernameInput.trim();
    if (!cleaned) {
      setPinError(
        isAr
          ? 'اكتب اسم المستخدم في بنترست مثل @username أو رابط الحساب'
          : 'Enter your Pinterest username (e.g. @username)',
      );
      return;
    }
    setPinLoading(true);
    setPinError(null);
    try {
      const params = new URLSearchParams({ username: cleaned });
      if (boardInput.trim()) params.set('board', boardInput.trim());
      const resp = await fetch(`/api/pinterest/feed?${params.toString()}`);
      const data = (await resp.json()) as {
        username?: string;
        pins?: ExtractedImage[];
        error?: string;
      };
      if (!resp.ok || !data.pins?.length) {
        setPinError(
          data.error ||
            (isAr
              ? 'لم يتم العثور على صور عامة لهذا الحساب. تأكد أن الحساب أو اللوحة عامة (Public) أو الصق رابط الصورة مباشرة في تبويب «أي موقع».'
              : 'No public pins found for that account.'),
        );
        return;
      }
      if (data.username) onSavePinterestUser(data.username);
      setPinResults(data.pins);
    } catch {
      setPinError(
        isAr
          ? 'تعذر الاتصال ببنترست حالياً. جرب لصق رابط الصورة في تبويب «أي موقع».'
          : 'Unable to fetch Pinterest right now.',
      );
    } finally {
      setPinLoading(false);
    }
  };

  const handleExtractFromWeb = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = webUrl.trim();
    if (!trimmed) return;
    setWebLoading(true);
    setWebError(null);
    // A link to the picture itself is used at once, with or without the server.
    if (desktop) {
      const problem = await desktop.fromLink(trimmed);
      if (!problem) return;
    } else if (await loadsAsPicture(trimmed)) {
      const wp = linkWallpaper(trimmed);
      onSaveWallpaper(wp);
      onApplyWallpaper(wp);
      setWebUrl('');
      setWebLoading(false);
      onClose(); // show the new background straight away
      return;
    }
    try {
      const resp = await fetch(`/api/wallpaper/extract?url=${encodeURIComponent(trimmed)}`);
      const data = (await resp.json()) as { images?: ExtractedImage[]; error?: string };
      if (!resp.ok || !data.images?.length) {
        setWebError(
          data.error ||
            (isAr
              ? 'لم يتم العثور على صور مناسبة في هذا الرابط. جرب رابط الصورة المباشر.'
              : 'No images found at that URL.'),
        );
        return;
      }
      setWebResults(data.images);
    } catch {
      setWebError(
        isAr
          ? 'هذا رابط صفحة وليس صورة. في الموقع: انقر على الصورة بالزر الأيمن ثم «نسخ عنوان الصورة» والصقه هنا.'
          : 'This is a page, not a picture. On the site, right-click the picture, choose "Copy image address" and paste it here.',
      );
    } finally {
      setWebLoading(false);
    }
  };

  const handleLocalFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError(isAr ? 'الرجاء اختيار ملف صورة صالح' : 'Please choose a valid image file');
      return;
    }
    setUploadError(null);
    setUploadBusy(true);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxW = 1600;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas unavailable');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);

          // Sample average brightness for automatic light/dark UI contrast
          const sampleCanvas = document.createElement('canvas');
          sampleCanvas.width = 16;
          sampleCanvas.height = 16;
          const sctx = sampleCanvas.getContext('2d');
          let isLight = false;
          if (sctx) {
            sctx.drawImage(img, 0, 0, 16, 16);
            const pixels = sctx.getImageData(0, 0, 16, 16).data;
            let lumSum = 0;
            for (let i = 0; i < pixels.length; i += 4) {
              lumSum += 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
            }
            isLight = lumSum / (256 * 255) > 0.62;
          }

          const wp: CustomWallpaper = {
            id: `up-${Date.now()}`,
            url: dataUrl,
            title: file.name.replace(/\.[^.]+$/, '').slice(0, 42) || 'Uploaded Wallpaper',
            source: 'upload',
            isLight,
            createdAt: Date.now(),
          };
          onSaveWallpaper(wp);
          onApplyWallpaper(wp);
          setTab('library');
        } catch {
          setUploadError(isAr ? 'تعذر معالجة الصورة' : 'Could not process image');
        } finally {
          setUploadBusy(false);
        }
      };
      img.onerror = () => {
        setUploadBusy(false);
        setUploadError(isAr ? 'تعذر قراءة ملف الصورة' : 'Failed to load image');
      };
      img.src = String(reader.result);
    };
    reader.onerror = () => {
      setUploadBusy(false);
      setUploadError(isAr ? 'تعذر قراءة الملف' : 'Failed to read file');
    };
    reader.readAsDataURL(file);
  };

  if (!open) return null;

  const isSaved = (url: string) => customWallpapers.some((w) => w.url === url);

  const toCustomWallpaper = (
    item: ExtractedImage,
    source: 'pinterest' | 'web',
  ): CustomWallpaper => ({
    id: `cw-${item.id}`,
    url: item.url,
    fallbackUrl: item.fallbackUrl,
    title: item.title,
    source,
    sourceUrl: item.sourceUrl,
    isLight: false,
    createdAt: Date.now(),
  });

  const renderGalleryGrid = (
    items: ExtractedImage[],
    source: 'pinterest' | 'web',
  ) => (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
      {items.map((item) => {
        const active = activeWallpaperUrl === item.url;
        const saved = isSaved(item.url);
        return (
          <div
            key={item.id}
            className="group relative overflow-hidden rounded-2xl border transition-all"
            style={{
              borderColor: active
                ? accent
                : 'rgba(var(--vyron-border-rgb), 0.16)',
              boxShadow: active ? `0 0 22px -6px ${accent}` : undefined,
            }}
          >
            <div className="aspect-[16/10] w-full bg-slate-950/60">
              <SmartWallpaperImg
                url={item.url}
                fallbackUrl={item.fallbackUrl}
                alt={item.title}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            </div>

            <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1.5 bg-gradient-to-t from-black/92 via-black/60 to-transparent p-2 pt-6">
              <span className="truncate text-[10px] font-medium text-white">
                {item.title}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const wp = toCustomWallpaper(item, source);
                    onSaveWallpaper(wp);
                    onApplyWallpaper(wp);
                  }}
                  className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg py-1 text-[10px] font-semibold transition-transform active:scale-95"
                  style={{ backgroundColor: accent, color: onAccent }}
                >
                  <Check className="h-3 w-3" />
                  <span>{active ? (isAr ? 'مفعّلة' : 'Active') : isAr ? 'تعيين خلفية' : 'Set BG'}</span>
                </button>
                <button
                  type="button"
                  title={saved ? (isAr ? 'محفوظة' : 'Saved') : isAr ? 'حفظ في المكتبة' : 'Save'}
                  onClick={() => onSaveWallpaper(toCustomWallpaper(item, source))}
                  className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-lg bg-white/15 text-white backdrop-blur-md hover:bg-white/25"
                >
                  {saved ? (
                    <BookmarkCheck className="h-3 w-3" style={{ color: accent }} />
                  ) : (
                    <Bookmark className="h-3 w-3" />
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-75 flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="vyron-glass flex max-h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl shadow-2xl"
        style={{
          boxShadow: `0 0 0 1px rgba(${accentRgb}, 0.28), 0 32px 90px -20px rgba(0,0,0,0.8)`,
        }}
      >
        {/* Header */}
        <div className="vyron-hairline flex items-center justify-between border-b px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div
              className="grid h-8 w-8 place-items-center rounded-xl"
              style={{
                background: `rgba(${accentRgb}, 0.18)`,
                color: accent,
              }}
            >
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="flex flex-col leading-tight">
              <h2 className="vyron-text-primary text-[13.5px] font-semibold">
                {isAr ? 'استوديو الخلفيات — بنترست وأي موقع' : 'Images & Web'}
              </h2>
              <span className="vyron-text-muted text-[10.5px]">
                {isAr
                  ? 'ادخل باسم حسابك في بنترست أو الصق رابط أي صورة/موقع لتعيينها خلفية فوراً'
                  : 'Connect Pinterest, extract images from any site, or upload your own wallpaper'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="vyron-fluid-node vyron-text-muted hover:vyron-text-primary grid h-8 w-8 cursor-pointer place-items-center rounded-full"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 4 Tabs */}
        <div className="vyron-hairline grid grid-cols-4 gap-1.5 border-b px-5 py-2.5">
          {(
            [
              { id: 'pinterest' as HubTab, label: isAr ? 'بنترست' : 'Pinterest', Icon: UserCheck },
              { id: 'web' as HubTab, label: isAr ? 'أي موقع / رابط' : 'Any Website', Icon: Globe },
              { id: 'upload' as HubTab, label: isAr ? 'رفع من الجهاز' : 'Upload', Icon: ImagePlus },
              {
                id: 'library' as HubTab,
                label: `${isAr ? 'المحفوظة' : 'Saved'} (${customWallpapers.length})`,
                Icon: Bookmark,
              },
            ]
          ).map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-semibold transition-all"
                style={{
                  background: active
                    ? `rgba(${accentRgb}, 0.18)`
                    : 'rgba(var(--vyron-elev-rgb), 0.05)',
                  color: active ? accent : 'var(--vyron-muted)',
                  boxShadow: active
                    ? `inset 0 0 0 1px rgba(${accentRgb}, 0.45)`
                    : undefined,
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="vyron-scroll flex-1 overflow-y-auto p-5">
          {desktop && (
            <div className="mb-4">
              <WebPickBar lang={lang} accent={accent} />
            </div>
          )}
          {/* ====== TAB 1: PINTEREST ====== */}
          {tab === 'pinterest' && (
            <div className="flex flex-col gap-4">
              {/* Public Username Sign-in (Works Immediately!) */}
              <form
                onSubmit={handleFetchPublicPinterest}
                className="vyron-inner-surface flex flex-col gap-2.5 rounded-2xl p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="vyron-text-primary text-[12px] font-semibold">
                      {isAr ? 'الدخول باسم حسابك في بنترست' : 'Sign in with Pinterest Username'}
                    </span>
                    {savedPinterestUser && (
                      <span
                        className="rounded-full px-2 py-0.5 font-mono text-[10px]"
                        style={{
                          background: `rgba(${accentRgb}, 0.16)`,
                          color: accent,
                        }}
                      >
                        @{savedPinterestUser}
                      </span>
                    )}
                  </div>

                  {oauthConnected ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={loadMyOAuthPins}
                        className="cursor-pointer rounded-full px-2.5 py-1 text-[10px] font-semibold"
                        style={{ backgroundColor: accent, color: onAccent }}
                      >
                        {isAr ? 'جلب صوري الخاصة' : 'My Account Pins'}
                      </button>
                      <button
                        type="button"
                        onClick={handleLogoutOAuth}
                        className="vyron-inner-surface vyron-text-muted hover:vyron-text-primary flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-[10px]"
                      >
                        <LogOut className="h-3 w-3" />
                        <span>{isAr ? 'خروج' : 'Disconnect'}</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={oauthBusy}
                      onClick={handleConnectOAuth}
                      className="vyron-inner-surface vyron-text-primary flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-medium hover:bg-white/10 disabled:opacity-50"
                      title={
                        oauthConfigured
                          ? 'Connect your Pinterest account via OAuth'
                          : 'Configure PINTEREST_CLIENT_ID in Settings > Secrets for private account login'
                      }
                    >
                      {oauthBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <ExternalLink className="h-3 w-3" style={{ color: accent }} />
                      )}
                      <span>
                        {isAr ? 'ربط حساب Pinterest رسمي' : 'Connect Pinterest OAuth'}
                      </span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_180px_auto]">
                  <input
                    type="text"
                    dir="ltr"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder={isAr ? '@username أو رابط حسابك' : '@username or profile URL'}
                    className="vyron-text-primary rounded-xl border border-white/10 bg-black/25 px-3 py-2 font-mono text-[12px] outline-none focus:border-white/30"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={boardInput}
                    onChange={(e) => setBoardInput(e.target.value)}
                    placeholder={isAr ? 'اسم اللوحة (اختياري)' : 'Board name (optional)'}
                    className="vyron-text-primary rounded-xl border border-white/10 bg-black/25 px-3 py-2 font-mono text-[12px] outline-none focus:border-white/30"
                  />
                  <button
                    type="submit"
                    disabled={pinLoading}
                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-[11.5px] font-semibold transition-transform active:scale-95 disabled:opacity-50"
                    style={{ backgroundColor: accent, color: onAccent }}
                  >
                    {pinLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                    <span>{isAr ? 'جلب الصور' : 'Load Pins'}</span>
                  </button>
                </div>

                <p className="vyron-text-muted text-[10.5px]">
                  {isAr
                    ? 'اكتب اسم مستخدم بنترست العام لعرض صوره مباشرة وتعيين أي صورة كخلفية بضغطة واحدة، أو الصق رابط أي Pin في تبويب «أي موقع».'
                    : 'Enter any public Pinterest username (and optional board) to browse pins instantly, or paste any Pin link inside "Any Website".'}
                </p>
              </form>

              {pinError && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-[11.5px] text-rose-200">
                  {pinError}
                </div>
              )}

              {pinResults.length > 0 ? (
                renderGalleryGrid(pinResults, 'pinterest')
              ) : (
                !pinLoading && (
                  <div className="vyron-inner-surface vyron-text-muted flex flex-col items-center gap-2 rounded-2xl py-10 text-center text-[11.5px]">
                    <UserCheck className="h-7 w-7 opacity-40" />
                    <span>
                      {isAr
                        ? 'اكتب اسمك في بنترست أعلاه واضغط «جلب الصور» لتظهر لوحاتك وصورك هنا فوراً'
                        : 'Enter a Pinterest username above to browse your pins here'}
                    </span>
                  </div>
                )
              )}
            </div>
          )}

          {/* ====== TAB 2: ANY WEBSITE / DIRECT IMAGE URL ====== */}
          {tab === 'web' && (
            <div className="flex flex-col gap-4">
              <form
                onSubmit={handleExtractFromWeb}
                className="vyron-inner-surface flex flex-col gap-2.5 rounded-2xl p-3.5"
              >
                <span className="vyron-text-primary text-[12px] font-semibold">
                  {isAr
                    ? 'اجلب أي صورة من بنترست أو أي موقع آخر'
                    : 'Grab an Image from Pinterest or Any Website'}
                </span>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <Link2 className="vyron-text-muted pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2" />
                    <input
                      type="text"
                      dir="ltr"
                      value={webUrl}
                      onChange={(e) => setWebUrl(e.target.value)}
                      placeholder="https://www.pinterest.com/pin/...  or  https://..."
                      className="vyron-text-primary w-full rounded-xl border border-white/10 bg-black/25 py-2 pr-3 pl-9 font-mono text-[12px] outline-none focus:border-white/30"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={webLoading}
                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-[11.5px] font-semibold transition-transform active:scale-95 disabled:opacity-50"
                    style={{ backgroundColor: accent, color: onAccent }}
                  >
                    {webLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Globe className="h-3.5 w-3.5" />
                    )}
                    <span>{isAr ? 'استخراج الصور' : 'Extract Images'}</span>
                  </button>
                </div>
                <p className="vyron-text-muted text-[10.5px]">
                  {isAr
                    ? 'يدعم روابط صور مباشرة (.jpg / .png / .webp)، أو رابط منشور بنترست (pin.it / pinterest.com/pin)، أو أي صفحة ويب.'
                    : 'Works with direct image links, Pinterest Pin URLs (pin.it / pinterest.com/pin), or any public webpage.'}
                </p>

                {/* Quick Sites Directory (Pinterest + Popular Wallpaper Sites) */}
                <div className="flex flex-col gap-1.5 pt-1">
                  <span className="vyron-text-muted text-[10px] font-medium">
                    {isAr ? 'مواقع جاهزة للخلفيات (اضغط لجلب الصور أو الفتح):' : 'Popular Wallpaper Sites:'}
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {[
                      { name: 'Pinterest', url: 'https://www.pinterest.com/ideas/desktop-wallpaper/940663689/', browseUrl: 'https://www.pinterest.com/', color: '#E60023' },
                      { name: 'Unsplash', url: 'https://unsplash.com/t/wallpapers', browseUrl: 'https://unsplash.com/t/wallpapers', color: '#f8fafc' },
                      { name: 'Wallhaven', url: 'https://wallhaven.cc/toplist', browseUrl: 'https://wallhaven.cc/toplist', color: '#00bcd4' },
                      { name: 'Pexels', url: 'https://www.pexels.com/search/desktop%20wallpaper/', browseUrl: 'https://www.pexels.com/search/desktop%20wallpaper/', color: '#05a081' },
                      { name: 'Pixabay', url: 'https://pixabay.com/images/search/wallpaper/', browseUrl: 'https://pixabay.com/images/search/wallpaper/', color: '#2ec66d' },
                      { name: 'WallpapersCraft', url: 'https://wallpaperscraft.com/', browseUrl: 'https://wallpaperscraft.com/', color: '#a78bfa' },
                    ].map((site) => (
                      <div
                        key={site.name}
                        className="flex items-center justify-between gap-1 rounded-xl border border-white/10 bg-black/25 px-2.5 py-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setWebUrl(site.url);
                            setWebLoading(true);
                            setWebError(null);
                            fetch(`/api/wallpaper/extract?url=${encodeURIComponent(site.url)}`)
                              .then(async (r) => {
                                const d = (await r.json()) as { images?: ExtractedImage[]; error?: string };
                                if (!r.ok || !d.images?.length) {
                                  setWebError(
                                    d.error ||
                                      (isAr
                                        ? `تعذر سحب الصور تلقائياً من ${site.name} — افتح الموقع وانسخ رابط أي صورة ثم الصقه هنا!`
                                        : `Could not auto-extract from ${site.name} — open it, copy any image link, and paste it above.`),
                                  );
                                  return;
                                }
                                setWebResults(d.images);
                              })
                              .catch(() => {
                                setWebError(isAr ? 'تعذر الاتصال بالموقع' : 'Failed to reach site');
                              })
                              .finally(() => setWebLoading(false));
                          }}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left text-[10.5px] font-semibold text-white hover:opacity-80"
                        >
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: site.color }}
                          />
                          <span className="truncate">{site.name}</span>
                        </button>
                        <a
                          href={site.browseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={isAr ? `فتح ${site.name}` : `Open ${site.name}`}
                          className="vyron-text-muted hover:vyron-text-primary shrink-0 rounded p-0.5 hover:bg-white/10"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              </form>

              {webError && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-[11.5px] text-rose-200">
                  {webError}
                </div>
              )}

              {webResults.length > 0 ? (
                renderGalleryGrid(webResults, 'web')
              ) : (
                !webLoading && (
                  <div className="vyron-inner-surface vyron-text-muted flex flex-col items-center gap-2 rounded-2xl py-10 text-center text-[11.5px]">
                    <Globe className="h-7 w-7 opacity-40" />
                    <span>
                      {isAr
                        ? 'الصق رابط أي موقع أو صورة أعلاه لاستعراض الصور وتعيينها خلفية لسطح المكتب'
                        : 'Paste any webpage or image URL above to preview and apply it as your wallpaper'}
                    </span>
                  </div>
                )
              )}
            </div>
          )}

          {/* ====== TAB 3: UPLOAD FROM DEVICE ====== */}
          {tab === 'upload' && (
            <div className="flex flex-col gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleLocalFile(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={uploadBusy}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleLocalFile(e.dataTransfer.files?.[0]);
                }}
                className="vyron-inner-surface flex cursor-pointer flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed py-14 transition-all hover:bg-white/8"
                style={{ borderColor: `rgba(${accentRgb}, 0.38)` }}
              >
                {uploadBusy ? (
                  <Loader2 className="h-8 w-8 animate-spin" style={{ color: accent }} />
                ) : (
                  <Upload className="h-8 w-8" style={{ color: accent }} />
                )}
                <span className="vyron-text-primary text-[13px] font-semibold">
                  {isAr ? 'اضغط هنا أو اسحب أي صورة من جهازك' : 'Click or drop any image from your device'}
                </span>
                <span className="vyron-text-muted text-[11px]">
                  {isAr
                    ? 'يتم حفظها تلقائياً في مكتبة الخلفيات لتعود إليها في أي وقت'
                    : 'Automatically saved to your wallpaper library for anytime switching'}
                </span>
              </button>
              {uploadError && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-[11.5px] text-rose-200">
                  {uploadError}
                </div>
              )}
            </div>
          )}

          {/* ====== TAB 4: SAVED WALLPAPERS LIBRARY ====== */}
          {tab === 'library' && (
            <div className="flex flex-col gap-3">
              {customWallpapers.length === 0 ? (
                <div className="vyron-inner-surface vyron-text-muted flex flex-col items-center gap-2 rounded-2xl py-12 text-center text-[11.5px]">
                  <Bookmark className="h-7 w-7 opacity-40" />
                  <span>
                    {isAr
                      ? 'لا توجد خلفيات محفوظة بعد — أضف صوراً من بنترست أو أي موقع أو من جهازك'
                      : 'No saved wallpapers yet — add images from Pinterest, any website, or your device'}
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {customWallpapers.map((wp) => {
                    const active = activeWallpaperUrl === wp.url;
                    return (
                      <div
                        key={wp.id}
                        className="group relative overflow-hidden rounded-2xl border transition-all"
                        style={{
                          borderColor: active
                            ? accent
                            : 'rgba(var(--vyron-border-rgb), 0.16)',
                          boxShadow: active ? `0 0 22px -6px ${accent}` : undefined,
                        }}
                      >
                        <div className="aspect-[16/10] w-full bg-slate-950/60">
                          <SmartWallpaperImg
                            url={wp.url}
                            fallbackUrl={wp.fallbackUrl}
                            alt={wp.title}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onToggleWallpaperTone(wp.id)}
                            title={isAr ? 'تبديل تباين الواجهة (داكن/فاتح)' : 'Toggle dark/light UI contrast'}
                            className="rounded-md bg-black/65 px-1.5 py-0.5 text-[9px] font-medium text-white backdrop-blur-md hover:bg-black/85"
                          >
                            {wp.isLight ? (isAr ? 'فاتحة' : 'Light') : isAr ? 'داكنة' : 'Dark'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteWallpaper(wp.id)}
                            aria-label="Delete"
                            className="grid h-5 w-5 cursor-pointer place-items-center rounded-md bg-black/65 text-slate-200 hover:bg-rose-600 hover:text-white"
                          >
                            <Trash2 className="h-2.5 w-2.5" />
                          </button>
                        </div>
                        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/92 via-black/55 to-transparent p-2 pt-5">
                          <span className="truncate text-[10px] font-medium text-white">
                            {wp.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => onApplyWallpaper(wp)}
                            className="shrink-0 cursor-pointer rounded-lg px-2.5 py-1 text-[10px] font-semibold"
                            style={{ backgroundColor: accent, color: onAccent }}
                          >
                            {active ? (isAr ? 'مفعّلة' : 'Active') : isAr ? 'تطبيق' : 'Apply'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
