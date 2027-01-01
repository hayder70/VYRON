import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, Home } from 'lucide-react';
import { AppLauncher } from './components/AppLauncher';
import type { AiToolId, AppIconId } from './components/AppIcons';
import { CustomDock } from './components/CustomDock';
import { DesktopContainers } from './components/DesktopContainers';
import { SceneLayer } from './components/SceneLayer';
import { sceneFilter, useScene } from './utils/scene';
import { useLanguage } from './utils/i18n';
import { loadLanguage, rememberLanguage, uiLocale } from './i18n/runtime';
import { FloatingTopBar } from './components/FloatingTopBar';
import { OpenSections } from './components/OpenSections';
import { AddSite } from './components/AddSite';
import { PictureEditor } from './components/PictureEditor';
import { DesktopMenu } from './components/DesktopMenu';
import { HelpDrawer, HelpTip } from './components/Help';
import { LooksGallery } from './components/LooksGallery';
import { loadZone, switchMode } from './utils/modes';
import { Workspaces } from './components/Workspaces';
import { WidgetLayer } from './widgets/WidgetLayer';
import { WidgetEditor } from './widgets/WidgetEditor';
import { Studio } from './studio/Studio';
import { Market } from './market/Market';
import { SystemPanel } from './system/SystemPanel';
import { useAccess } from './system/access';
import { damaged } from './system/boot';
import { exportPreset, hasBackup, importPreset, importSettled, restoreBackup } from './utils/preset';
import { WeatherLayer } from './components/WeatherLayer';
import { WeatherPanel } from './components/WeatherPanel';
import { refreshWeather, skyNow, useWeather } from './utils/weather';
import { site, webGroup } from './utils/web';
import {
  ItemPickerModal,
  type PickerModalState,
} from './components/ItemPickerModal';
import { OrbitalCore } from './components/OrbitalCore';
import { HomeDashboard } from './components/HomeDashboard';
import { AnimeWeb } from './components/AnimeWeb';
import { HOME_KEY, loadHome, saveHome } from './utils/home';
import { PinterestWallpaperHub } from './components/PinterestWallpaperHub';
import { formatAlarmDisplay12, parseAlarmTime } from './components/TimePicker2050';
import { VisualStudio } from './components/VisualStudio';
import { WindowsTaskbar } from './components/WindowsTaskbar';
import { startAlarmLoop, stopAlarmLoop } from './utils/alarmSound';
import {
  COMMON_TIMEZONES,
  detectCountryTimeZone,
  formatShortCity,
  getClockPartsInTimeZone,
  getInitialDetectedTimezone,
  type DetectedTimezoneInfo,
} from './utils/timezone';
import {
  APP_CATALOG,
  DEFAULT_CHROME,
  DEFAULT_DOCK_APPS,
  DEFAULT_PRESET_ID,
  DEFAULT_THEME,
  PRESETS,
  SURFACES,
  TOOL_CATALOG,
  WALLPAPERS,
  createDefaultGroups,
  hexToRgbString,
  type CustomWallpaper,
  type DesktopGroup,
  type DockAppItem,
  type GroupKind,
  type StudioLang,
  type VyronChromeVisibility,
  type VyronTheme,
  type WorkspaceZone,
} from './types/vyron';
import { desktop, removeAuto, sizeText, fillEmpty, syncDesktop, withoutSamples, openTarget } from './utils/desktop';
import { linkWallpaper, loadsAsPicture } from './utils/linkWallpaper';
import { colorsFor, hexColors, sampleImage } from './utils/autoColors';
import { DeskWidgets, WIDGET_KINDS, defaultWidgets, loadClockBox, loadWidgets, saveClockBox, saveWidgets, type ClockBoxState, type WidgetKind, type Widgets } from './components/DeskWidgets';
import { ICON_COLORS, IconColorPicker } from './components/IconColorPicker';
import { SectionLibrary } from './components/SectionLibrary';
import { allSections, importKnown, loadLibrary, saveLibrary, swap, type Library } from './utils/library';

/** The Windows 7/8 build runs an older engine without color-mix(). */
const fade = (color: string, percent: number) =>
  typeof CSS !== 'undefined' && CSS.supports('color', 'color-mix(in srgb, red 50%, transparent)')
    ? `color-mix(in srgb, ${color} ${percent}%, transparent)`
    : color;

/* A damaged entry in saved data must not blank the whole window: keep the good ones,
 * and keep a copy of the original text when something has to be left out. */
const isObject = (v: any) => typeof v === 'object' && v !== null && !Array.isArray(v);
const soundGroup = (g: any) =>
  isObject(g) && typeof g.id === 'string' && typeof g.title === 'string' && isObject(g.position) &&
  ['apps', 'files', 'folders', 'tools'].every((k) => g[k] === undefined || (Array.isArray(g[k]) && g[k].every(isObject)));
const soundDockItem = (d: any) => isObject(d) && typeof d.id === 'string' && typeof d.label === 'string';
function keepSound<T>(key: string, raw: string, list: unknown[], sound: (v: any) => boolean): T[] {
  const kept = list.filter(sound) as T[];
  if (kept.length !== list.length) localStorage.setItem(`${key}_backup`, raw);
  return kept;
}

const STORAGE_REAL_KEY = 'vyron.desktop.real';
/** First run of the installed program with real items: drop the samples once, keeping a copy. */
const DROP_SAMPLES = (() => {
  if (!desktop) return false;
  try {
    return localStorage.getItem(STORAGE_REAL_KEY) !== '1';
  } catch {
    return false;
  }
})();

const STORAGE_THEME_KEY = 'vyron_2050_theme_v6';
const STORAGE_GROUPS_KEY = 'vyron_2050_groups_v6';
const STORAGE_DOCK_KEY = 'vyron_2050_dock_v6';
const STORAGE_NOTE_KEY = 'vyron_2050_note_v6';
const SAKURA_KEY = 'vyron.sakuraDefault.v1';

interface ToastState {
  message: string;
  onUndo?: () => void;
}

export default function App() {
  const [theme, setTheme] = useState<VyronTheme>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<VyronTheme>;
        // The new starting background reaches an existing installation once. Their own picture or a colour background stays.
        if (localStorage.getItem(SAKURA_KEY) === null && !parsed.customWallpaperUrl && (parsed.bgMode ?? 'wallpaper') === 'wallpaper') {
          const { wallpaperId, accent, violet, bgColor, bgColor2, iconBgColor, iconGlyphColor, clockColor, clockBgColor } = DEFAULT_THEME;
          Object.assign(parsed, { wallpaperId, accent, violet, bgColor, bgColor2, iconBgColor, iconGlyphColor, clockColor, clockBgColor, clockBgOpacity: 0 });
        }
        return {
          ...DEFAULT_THEME,
          ...parsed,
          bgMode: parsed.bgMode ?? DEFAULT_THEME.bgMode,
          bgColor: parsed.bgColor ?? DEFAULT_THEME.bgColor,
          bgColor2: parsed.bgColor2 ?? DEFAULT_THEME.bgColor2,
          iconStyle: parsed.iconStyle ?? DEFAULT_THEME.iconStyle,
          iconShape: parsed.iconShape ?? DEFAULT_THEME.iconShape,
          iconSize: parsed.iconSize ?? DEFAULT_THEME.iconSize,
          iconBgColor: parsed.iconBgColor ?? DEFAULT_THEME.iconBgColor,
          iconGlyphColor: parsed.iconGlyphColor ?? DEFAULT_THEME.iconGlyphColor,
          iconOpacity: parsed.iconOpacity ?? DEFAULT_THEME.iconOpacity,
          clockThemeId: parsed.clockThemeId ?? DEFAULT_THEME.clockThemeId,
          clockMode: parsed.clockMode ?? DEFAULT_THEME.clockMode,
          // The first start with the home page also puts VYRON's own clock on the desktop, once.
          clockShape: localStorage.getItem(HOME_KEY) === null ? 'signature' : (parsed.clockShape ?? DEFAULT_THEME.clockShape),
          clockHour24: parsed.clockHour24 ?? DEFAULT_THEME.clockHour24,
          clockDateStyle: parsed.clockDateStyle ?? DEFAULT_THEME.clockDateStyle,
          clockFont: parsed.clockFont ?? DEFAULT_THEME.clockFont,
          clockWeight: parsed.clockWeight ?? DEFAULT_THEME.clockWeight,
          clockHidden: parsed.clockHidden ?? DEFAULT_THEME.clockHidden,
          clockColor: parsed.clockColor ?? DEFAULT_THEME.clockColor,
          clockBgColor: parsed.clockBgColor ?? DEFAULT_THEME.clockBgColor,
          clockBgOpacity: parsed.clockBgOpacity ?? DEFAULT_THEME.clockBgOpacity,
          clockScale: parsed.clockScale ?? DEFAULT_THEME.clockScale,
          clockPosition: parsed.clockPosition ?? DEFAULT_THEME.clockPosition,
          clockTimezone: parsed.clockTimezone ?? DEFAULT_THEME.clockTimezone,
          alarmEnabled: parsed.alarmEnabled ?? DEFAULT_THEME.alarmEnabled,
          alarmTime: parsed.alarmTime ?? DEFAULT_THEME.alarmTime,
          alarmTone: parsed.alarmTone ?? DEFAULT_THEME.alarmTone,
          showClockButton: parsed.showClockButton !== false,
          clockAutoColors: parsed.clockAutoColors ?? DEFAULT_THEME.clockAutoColors,
          clockClarity: Number.isFinite(parsed.clockClarity) ? Math.max(0, Math.min(100, parsed.clockClarity!)) : DEFAULT_THEME.clockClarity,
          clockSeconds: parsed.clockSeconds ?? DEFAULT_THEME.clockSeconds,
          timerDurationSec: parsed.timerDurationSec ?? DEFAULT_THEME.timerDurationSec,
          timerTone: parsed.timerTone ?? DEFAULT_THEME.timerTone,
          // A saved choice is kept; only someone who never had one gets the automatic logo.
          brandingMode: (['full', 'emblem', 'hidden'] as const).find((m) => m === parsed.brandingMode) ?? 'auto',
          layoutLocked: parsed.layoutLocked ?? DEFAULT_THEME.layoutLocked,
          dockArrangement: parsed.dockArrangement ?? DEFAULT_THEME.dockArrangement,
          showBackground: parsed.showBackground ?? DEFAULT_THEME.showBackground,
          dockRotation: parsed.dockRotation ?? DEFAULT_THEME.dockRotation,
          dockCurve: parsed.dockCurve ?? DEFAULT_THEME.dockCurve,
        };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_THEME;
  });

  const [groups, setGroups] = useState<DesktopGroup[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_GROUPS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const sound = keepSound<DesktopGroup>(STORAGE_GROUPS_KEY, saved, parsed, soundGroup);
          if (!DROP_SAMPLES) return sound;
          localStorage.setItem(`${STORAGE_GROUPS_KEY}_samples`, saved);
          return withoutSamples(sound);
        }
      }
    } catch {
      // ignore storage errors
    }
    return desktop ? withoutSamples(createDefaultGroups(false)) : createDefaultGroups(false);
  });

  const [dockApps, setDockApps] = useState<DockAppItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_DOCK_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return keepSound<DockAppItem>(STORAGE_DOCK_KEY, saved, parsed, soundDockItem);
      }
    } catch {
      // ignore storage errors
    }
    return desktop ? [] : DEFAULT_DOCK_APPS;
  });

  const [library, setLibrary] = useState<Library>(() => {
    const saved = loadLibrary();
    if (!DROP_SAMPLES) return saved;
    // Sample programs go; files the person added stay.
    return { ...saved, items: saved.items.filter((i) => i.target || i.origin === 'file') };
  });
  useEffect(() => {
    if (desktop) localStorage.setItem(STORAGE_REAL_KEY, '1');
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(SAKURA_KEY, '1');
    } catch {
      /* storage is off: nothing to remember */
    }
  }, []);

  const [openSection, setOpenSection] = useState<string | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(DEFAULT_PRESET_ID);
  const [chrome, setChrome] = useState<VyronChromeVisibility>(DEFAULT_CHROME);
  const [studioOpen, setStudioOpen] = useState(false);
  const [widgets, setWidgets] = useState<Widgets>(loadWidgets);
  // The clocks start closed every time; the top-bar button opens them.
  const [clocksOpen, setClocksOpen] = useState(false);
  const [clockBox, setClockBox] = useState<ClockBoxState>(loadClockBox);
  const [clockSettingsOpen, setClockSettingsOpen] = useState(false);
  const [sampled, setSampled] = useState<[number, number, number] | null>(null);
  // Any language may be chosen; the screens are written in English or Arabic and the rest is laid over the English.
  const [language, setLanguageState] = useState(loadLanguage);
  const studioLang: StudioLang = language === 'ar' ? 'ar' : 'en';
  const setLanguage = useCallback((code: string) => {
    rememberLanguage(code); // before the redraw, so dates are already written the new way
    setLanguageState(code);
  }, []);
  useLanguage(language);
  const [systemTab, setSystemTab] = useState<'access'>();
  const scene = useScene();
  const [editMode, setEditMode] = useState(false);
  const [zone, setZone] = useState<WorkspaceZone>(loadZone);
  const [workspacesOpen, setWorkspacesOpen] = useState(false);
  const [widgetsEditing, setWidgetsEditing] = useState(false);
  const [widgetPicked, setWidgetPicked] = useState<string | null>(null);
  const [makerOpen, setMakerOpen] = useState(false);
  const [marketOpen, setMarketOpen] = useState(false);
  const [systemOpen, setSystemOpen] = useState(false);
  const { motion: lessMotion } = useAccess();
  useEffect(() => {
    if (damaged.length) showToast('Some settings were damaged and set aside. Restore a backup from System.');
  }, []);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [modal, setModal] = useState<PickerModalState>({ type: 'closed' });
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [alarmRinging, setAlarmRinging] = useState(false);
  const [timerSecondsLeft, setTimerSecondsLeft] = useState<number>(
    () => theme.timerDurationSec ?? 5 * 60,
  );
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerRinging, setTimerRinging] = useState(false);
  const [stopwatchMs, setStopwatchMs] = useState(0);
  const [stopwatchRunning, setStopwatchRunning] = useState(false);
  const [stopwatchLaps, setStopwatchLaps] = useState<number[]>([]);
  const swStartRef = useRef<number>(0);
  const lastAlarmKeyRef = useRef<string>('');
  const [noteText, setNoteText] = useState<string>(() => {
    try {
      return (
        localStorage.getItem(STORAGE_NOTE_KEY) ??
        'Click any orbital node to bloom its contents.\nDrag any orb freely to reshape your space.'
      );
    } catch {
      return 'Build your orbital space freely.';
    }
  });

  const [wallpaperFailed, setWallpaperFailed] = useState<Record<string, boolean>>({});
  const [customWallProxyStage, setCustomWallProxyStage] = useState(0);
  const [wallpaperHubOpen, setWallpaperHubOpen] = useState(false);
  const [customWallpapers, setCustomWallpapers] = useState<CustomWallpaper[]>(() => {
    try {
      const raw = localStorage.getItem('vyron.customWallpapers.v1');
      if (raw) {
        const parsed = JSON.parse(raw) as CustomWallpaper[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [pinterestUser, setPinterestUser] = useState<string>(() => {
    try {
      return localStorage.getItem('vyron.pinterestUser.v1') || '';
    } catch {
      return '';
    }
  });
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [detectedTz, setDetectedTz] = useState<DetectedTimezoneInfo>(() =>
    getInitialDetectedTimezone(),
  );

  useEffect(() => {
    let cancelled = false;
    detectCountryTimeZone().then((info) => {
      if (!cancelled) setDetectedTz(info);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const effectiveTimeZone =
    theme.clockTimezone && theme.clockTimezone !== 'auto'
      ? theme.clockTimezone
      : detectedTz.timeZone;

  const locationLabel = useMemo(() => {
    const manual = theme.clockTimezone && theme.clockTimezone !== 'auto';
    if (manual) {
      const opt = COMMON_TIMEZONES.find((t) => t.value === theme.clockTimezone);
      if (opt) return studioLang === 'ar' ? opt.labelAr : opt.labelEn;
      return formatShortCity(theme.clockTimezone!);
    }
    if (detectedTz.country && detectedTz.city) {
      return `${detectedTz.city}, ${detectedTz.country}`;
    }
    if (detectedTz.country) return detectedTz.country;
    return formatShortCity(detectedTz.timeZone);
  }, [detectedTz, studioLang, theme.clockTimezone]);

  const [zOrderMap, setZOrderMap] = useState<Record<string, number>>({});
  const topZRef = useRef(25);

  const bringToFront = useCallback((groupId: string) => {
    topZRef.current += 1;
    const nextZ = topZRef.current;
    setZOrderMap((prev) => ({ ...prev, [groupId]: nextZ }));
  }, []);

  const showToast = useCallback((message: string, onUndo?: () => void) => {
    setToast({ message, onUndo });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(
      () => setToast(null),
      onUndo ? 4800 : 2200,
    );
  }, []);

  const [previewPatch, setPreviewPatch] = useState<Partial<VyronTheme> | null>(null);
  const activeTheme = useMemo<VyronTheme>(
    () => (previewPatch ? { ...theme, ...previewPatch } : theme),
    [previewPatch, theme],
  );

  // Live visual theme CSS variables (reacts instantly to hover previews!)
  useEffect(() => {
    const root = document.documentElement;
    const surface = SURFACES[activeTheme.surface];
    root.style.setProperty('--vyron-accent', activeTheme.accent);
    root.style.setProperty('--vyron-accent-rgb', hexToRgbString(activeTheme.accent));
    root.style.setProperty('--vyron-violet', activeTheme.violet);
    root.style.setProperty('--vyron-violet-rgb', hexToRgbString(activeTheme.violet));
    root.style.setProperty('--vyron-bg-rgb', surface.bgRgb);
    root.style.setProperty('--vyron-elev-rgb', surface.elevRgb);
    root.style.setProperty('--vyron-elev-alpha', String(surface.elevAlpha));
    root.style.setProperty('--vyron-text', surface.text);
    root.style.setProperty('--vyron-muted', fade(surface.text, 94));
    root.style.setProperty('--vyron-subtle', fade(surface.text, 84));
    root.style.setProperty('--vyron-border-rgb', surface.borderRgb);
    root.style.setProperty('--vyron-opacity', String(activeTheme.opacity / 100));
    root.style.setProperty('--vyron-blur', `${activeTheme.blur}px`);
    root.style.setProperty('--vyron-border-alpha', String(activeTheme.borderAlpha / 100));
    root.style.setProperty('--vyron-shadow-alpha', String(activeTheme.shadowAlpha / 100));
    root.style.setProperty('--vyron-radius', `${activeTheme.radius}px`);
    root.style.setProperty('--vyron-dock-scale', String(activeTheme.dockScale / 100));
    root.style.setProperty('--vyron-dock-gap', `${activeTheme.dockGap}px`);

    // Light panels: the same glass with a pale ground and dark words. The wallpaper is not touched.
    if (activeTheme.appearance === 'light') {
      const ink = '#1b1d26';
      for (const [name, value] of Object.entries({
        '--vyron-bg-rgb': '244, 243, 240', '--vyron-elev-rgb': '20, 24, 40', '--vyron-elev-alpha': '0.06', '--vyron-border-rgb': '40, 44, 64',
        '--vyron-text': ink, '--vyron-muted': fade(ink, 94), '--vyron-subtle': fade(ink, 84),
        '--vyron-opacity': String(Math.max(0.82, activeTheme.opacity / 100)), '--vyron-shadow-alpha': '0.3',
      }))
        root.style.setProperty(name, value);
    }
    const letters = { system: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif', serif: 'Georgia, "Times New Roman", serif', mono: 'Consolas, "Cascadia Mono", "DejaVu Sans Mono", monospace' }[activeTheme.uiFont as 'system' | 'serif' | 'mono'];
    if (letters) root.style.setProperty('--font-sans', letters);
    else root.style.removeProperty('--font-sans');

    if (activeTheme.showBackground) {
      root.style.backgroundColor = '#050608';
      document.body.style.backgroundColor = '#050608';
    } else {
      // A web page cannot show the real desktop; a plain dark surface stands in for it.
      // A native shell with a transparent window would leave this transparent.
      root.style.backgroundColor = '#101216';
      document.body.style.backgroundColor = '#101216';
    }
  }, [activeTheme]);

  // Persist committed theme ONLY (hover previews never touch localStorage)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_THEME_KEY, JSON.stringify(theme));
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_GROUPS_KEY, JSON.stringify(groups));
    } catch {
      // ignore
    }
  }, [groups]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DOCK_KEY, JSON.stringify(dockApps));
    } catch {
      // ignore
    }
  }, [dockApps]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_NOTE_KEY, noteText);
    } catch {
      // ignore
    }
  }, [noteText]);

  // Synchronized global focus timer driving the central Horizon Ring
  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning]);

  // Alarm watcher — rings melodic Web Audio chime when local country clock hits exact HH:MM:SS
  useEffect(() => {
    if (!theme.alarmEnabled || !theme.alarmTime) return;
    const target = parseAlarmTime(theme.alarmTime);
    const id = window.setInterval(() => {
      const parts = getClockPartsInTimeZone(new Date(), effectiveTimeZone);
      const dayKey = `${parts.dateKey}-${target.hour24}:${target.minute}:${target.second}`;
      if (
        parts.hour24 === target.hour24 &&
        parts.minute === target.minute &&
        parts.second === target.second &&
        lastAlarmKeyRef.current !== dayKey
      ) {
        lastAlarmKeyRef.current = dayKey;
        setAlarmRinging(true);
        startAlarmLoop(theme.alarmTone);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [effectiveTimeZone, theme.alarmEnabled, theme.alarmTime, theme.alarmTone]);

  // Dedicated Countdown Timer ticker (rings custom timerTone when finished!)
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setTimerRinging(true);
          startAlarmLoop(theme.timerTone);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, theme.timerTone]);

  // Precision Stopwatch ticker (seconds + centiseconds)
  useEffect(() => {
    if (!stopwatchRunning) return;
    swStartRef.current = performance.now() - stopwatchMs;
    const id = window.setInterval(() => {
      setStopwatchMs(Math.max(0, performance.now() - swStartRef.current));
    }, 40);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopwatchRunning]);

  useEffect(() => {
    return () => stopAlarmLoop();
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.altKey && e.code === 'Space') || (e.ctrlKey && e.code === 'KeyK')) {
        e.preventDefault();
        setChrome((prev) => ({ ...prev, launcher: !prev.launcher }));
      } else if (e.key === 'Escape') {
        setWallpaperHubOpen(false);
        setClockSettingsOpen(false);
        setModal({ type: 'closed' });
        setActiveGroupId(null);
        setChrome((prev) =>
          prev.launcher ? { ...prev, launcher: false } : prev,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const currentWallpaper = useMemo(
    () => WALLPAPERS.find((w) => w.id === activeTheme.wallpaperId) ?? WALLPAPERS[0],
    [activeTheme.wallpaperId],
  );

  useEffect(() => {
    try {
      localStorage.setItem('vyron.customWallpapers.v1', JSON.stringify(customWallpapers));
    } catch {
      // ignore quota errors
    }
  }, [customWallpapers]);

  useEffect(() => {
    try {
      localStorage.setItem('vyron.pinterestUser.v1', pinterestUser);
    } catch {
      // ignore
    }
  }, [pinterestUser]);

  useEffect(() => {
    setCustomWallProxyStage(0);
  }, [activeTheme.customWallpaperUrl]);

  const isLightBackdrop = useMemo(() => {
    if (!activeTheme.showBackground) return false;
    if (activeTheme.bgMode === 'wallpaper') {
      if (activeTheme.customWallpaperUrl) {
        return Boolean(activeTheme.customWallpaperIsLight);
      }
      return currentWallpaper.isLight;
    }
    const clean = activeTheme.bgColor.replace('#', '');
    const num = parseInt(clean, 16);
    if (Number.isNaN(num)) return false;
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
  }, [
    activeTheme.bgColor,
    activeTheme.bgMode,
    activeTheme.customWallpaperIsLight,
    activeTheme.customWallpaperUrl,
    activeTheme.showBackground,
    currentWallpaper.isLight,
  ]);

  const backdropStyle = useMemo<React.CSSProperties>(() => {
    if (activeTheme.bgMode === 'solid') {
      return { background: activeTheme.bgColor };
    }
    if (activeTheme.bgMode === 'gradient') {
      return {
        background: `radial-gradient(ellipse at 50% 24%, ${activeTheme.bgColor2} 0%, ${activeTheme.bgColor} 72%)`,
      };
    }
    return { background: currentWallpaper.fallbackGradient };
  }, [
    activeTheme.bgColor,
    activeTheme.bgColor2,
    activeTheme.bgMode,
    currentWallpaper.fallbackGradient,
  ]);

  // ===== GROUP CRUD =====
  const handleCreateGroup = useCallback(
    (kind: GroupKind, title: string, includeDefaults: boolean) => {
      const id = `grp-${Date.now()}`;
      const offset = (groups.length % 6) * 28;
      const newGroup: DesktopGroup = {
        id,
        kind,
        title,
        visible: true,
        position: { x: 140 + offset, y: 112 + offset },
        width: kind === 'companion' ? 280 : kind === 'files' || kind === 'tools' ? 392 : 356,
        apps:
          kind === 'apps'
            ? includeDefaults
              ? APP_CATALOG.slice(0, 4).map((a, idx) => ({
                  id: `app-${Date.now()}-${idx}`,
                  icon: a.icon,
                  label: a.label,
                  zone: a.zone,
                }))
              : []
            : undefined,
        files:
          kind === 'files'
            ? includeDefaults
              ? [
                  {
                    id: `f-${Date.now()}`,
                    name: 'New_Project_Notes.md',
                    folder: 'Documents',
                    ext: 'md',
                    date: 'Just now',
                    size: '24 KB',
                  },
                ]
              : []
            : undefined,
        folders:
          kind === 'folders'
            ? includeDefaults
              ? [
                  {
                    id: `fld-${Date.now()}-1`,
                    name: 'Personal',
                    count: 12,
                    tint: 'accent',
                  },
                  {
                    id: `fld-${Date.now()}-2`,
                    name: 'Archive',
                    count: 8,
                    tint: 'violet',
                  },
                ]
              : []
            : undefined,
        tools:
          kind === 'tools'
            ? includeDefaults
              ? TOOL_CATALOG.slice(0, 2).map((t, idx) => ({
                  id: `tool-${Date.now()}-${idx}`,
                  icon: t.icon,
                  name: t.name,
                  desc: t.desc,
                }))
              : []
            : undefined,
        widgets:
          kind === 'companion'
            ? { timer: true, footprint: true, notes: includeDefaults }
            : undefined,
      };
      setGroups((prev) => [...prev, newGroup]);
      bringToFront(id);
      showToast(`Created group: ${title}`);
    },
    [bringToFront, groups.length, showToast],
  );

  const handleMoveGroup = useCallback(
    (groupId: string, pos: { x: number; y: number }) => {
      setGroups((prev) =>
        prev.map((g) => (g.id === groupId ? { ...g, position: pos } : g)),
      );
    },
    [],
  );

  const handleRenameGroup = useCallback((groupId: string, newTitle: string) => {
    setGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, title: newTitle } : g)),
    );
  }, []);

  const handleToggleGroupVisible = useCallback((groupId: string) => {
    setGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, visible: !g.visible } : g)),
    );
  }, []);

  const handleDeleteGroup = useCallback(
    (groupId: string) => {
      const target = groups.find((g) => g.id === groupId);
      if (!target) return;
      const previous = groups;
      setGroups((prev) => prev.filter((g) => g.id !== groupId));
      showToast(`Deleted "${target.title}"`, () => setGroups(previous));
    },
    [groups, showToast],
  );

  // ===== THE PERSON'S OWN DESKTOP, SORTED INTO SECTIONS (installed program only) =====
  const [desktopFiles, setDesktopFiles] = useState(() => {
    try {
      return localStorage.getItem('vyron.desktop.show') !== '0';
    } catch {
      return true;
    }
  });
  const desktopFilesOn = useRef(desktopFiles);
  desktopFilesOn.current = desktopFiles;
  const latestGroups = useRef(groups);
  latestGroups.current = groups;

  const refreshDesktop = useCallback(async () => {
    if (!desktop || !desktopFilesOn.current) return;
    const entries = await desktop.scan();
    // Switched off while reading: leave the sections alone.
    if (!entries || !desktopFilesOn.current) return;
    let seen: string[] = [];
    try {
      const saved = JSON.parse(localStorage.getItem('vyron.desktop.seen') ?? '[]');
      if (Array.isArray(saved)) seen = saved;
    } catch {
      // start again
    }
    const result = syncDesktop(latestGroups.current, entries, seen, (n) => ({
      x: Math.round(window.innerWidth * (0.12 + 0.16 * (n % 5))),
      y: Math.round(window.innerHeight * 0.68),
    }));
    latestGroups.current = result.groups;
    setGroups(result.groups);
    localStorage.setItem('vyron.desktop.seen', JSON.stringify(result.seen));
  }, []);

  // Once: sections with nothing in them get the programs installed on this computer and the person's folders.
  const fillSections = useCallback(async () => {
    if (!desktop?.installed || localStorage.getItem('vyron.programs.filled') === '1') return;
    const found = await desktop.installed();
    if (!found) return;
    setGroups((now) => fillEmpty(now, found.programs, found.folders, (n) => ({ x: Math.round(window.innerWidth * (0.12 + 0.16 * (n % 5))), y: Math.round(window.innerHeight * 0.68) })));
    localStorage.setItem('vyron.programs.filled', '1');
  }, []);

  useEffect(() => {
    void refreshDesktop().then(fillSections);
    const onFocus = () => void refreshDesktop();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshDesktop, fillSections]);

  const toggleDesktopFiles = () => {
    const next = !desktopFiles;
    setDesktopFiles(next);
    desktopFilesOn.current = next;
    localStorage.setItem('vyron.desktop.show', next ? '1' : '0');
    if (next) {
      void refreshDesktop();
    } else {
      localStorage.removeItem('vyron.desktop.seen');
      setGroups(removeAuto);
    }
    showToast(next ? 'Your desktop is now sorted into sections' : 'Desktop files hidden from VYRON. They stay where they are.');
  };

  // ===== THE WEB SECTION, added once; the person may delete it and it stays deleted =====
  useEffect(() => {
    if (localStorage.getItem('vyron.web.added') === '1') return;
    localStorage.setItem('vyron.web.added', '1');
    setGroups((prev) => (prev.some((g) => g.id === 'grp-web') ? prev : [...prev, webGroup()]));
  }, []);
  const [addingSite, setAddingSite] = useState(false);

  // ===== WEATHER =====
  const weather = useWeather();
  const [weatherOpen, setWeatherOpen] = useState(false);
  useEffect(() => {
    const read = () => void refreshWeather().catch(() => undefined);
    read();
    const timer = window.setInterval(read, 5 * 60_000);
    window.addEventListener('focus', read);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', read);
    };
  }, []);
  const skyShown = skyNow(weather);
  // Real weather wins; otherwise the rain or snow of the chosen mood.
  const falling = zone === 'focus' ? null : skyShown && skyShown.sky !== 'sun' && skyShown.sky !== 'moon' && skyShown.sky !== 'cloud' ? skyShown : activeTheme.showBackground && (scene.effect === 'rain' || scene.effect === 'snow') ? { sky: scene.effect, strength: weather.strength } : null;

  // Each section is a circle, or kept open with its items in view.
  const openable = groups.filter((g) => g.visible && g.kind !== 'companion');
  const openAll = openable.length > 0 && openable.every((g) => g.open);
  const setSectionOpen = (groupId: string | null, open: boolean) => {
    setActiveGroupId(null);
    setGroups((prev) => prev.map((g) => (g.kind !== 'companion' && (!groupId || g.id === groupId) ? { ...g, open } : g)));
  };

  /** Each mode puts its own sections up. Focus also clears the screen and readies the timer. */
  const changeZone = (z: WorkspaceZone) => {
    if (z === zone) return;
    setActiveGroupId(null);
    setGroups((prev) => switchMode(zone, z, prev));
    setZone(z);
    if (z === 'focus') {
      setWeatherOpen(false);
      setOpenSection(null);
      setClocksOpen(false);
      if (!isRunning && secondsLeft === 0) setSecondsLeft(25 * 60);
    }
    showToast(`Mode: ${z === 'overview' ? 'Space' : z === 'creative' ? 'Studio' : 'Focus'}`);
  };

  // ===== LOOKS =====
  const [looksOpen, setLooksOpen] = useState(false);
  // Read before the effect below writes the choice down.
  const [firstClean] = useState(() => localStorage.getItem('vyron.clean.v1') === null);
  // Clean screen (the default): only the clock and the bottom icons. Everything else is in the right-click menu.
  const [clean, setClean] = useState(() => localStorage.getItem('vyron.clean.v1') !== '0');
  useEffect(() => {
    document.documentElement.toggleAttribute('data-clean', clean);
    try {
      localStorage.setItem('vyron.clean.v1', clean ? '1' : '0');
    } catch {
      // Kept for this visit only.
    }
  }, [clean]);
  // The first time, sections left open are closed (nothing is removed) and the menu is pointed out.
  useEffect(() => {
    if (!firstClean) return;
    setSectionOpen(null, false);
    showToast(studioLang === 'ar' ? 'انقر بالزر الأيمن على الشاشة لكل الخيارات' : 'Right-click the screen for everything else');
  }, []);

  // ===== PRESETS AND HELP =====
  const [helpOpen, setHelpOpen] = useState(false);
  const presetInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Still drawing a few seconds after an import: the preset is sound.
    const timer = window.setTimeout(importSettled, 5000);
    const f1 = (e: KeyboardEvent) => {
      if (e.key !== 'F1') return;
      e.preventDefault();
      setHelpOpen((open) => !open);
    };
    window.addEventListener('keydown', f1);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', f1);
    };
  }, []);
  const applyPresetFile = async (file: File) => {
    const problem = importPreset(file.size > 2 * 1024 * 1024 ? ' '.repeat(2 * 1024 * 1024 + 1) : await file.text());
    if (problem) showToast(problem);
    else location.reload();
  };

  // ===== ITEM CRUD INSIDE GROUPS =====
  /** Installed program: the + of a group opens the system's own file dialog. */
  const addRealToGroup = useCallback(
    async (groupId: string) => {
      if (groupId === 'grp-web') return setAddingSite(true);
      const kind = groups.find((g) => g.id === groupId)?.kind;
      if (!desktop || !kind || kind === 'companion') return setModal({ type: 'add-item', groupId });
      const picked = await desktop.pick(kind === 'folders' ? 'folder' : kind === 'files' ? 'file' : 'program');
      if (!picked.length) return;
      const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      setGroups((prev) =>
        prev.map((g) => {
          if (g.id !== groupId) return g;
          const fresh = picked.filter(
            (p) => ![...(g.apps ?? []), ...(g.files ?? []), ...(g.folders ?? []), ...(g.tools ?? [])].some((i) => i.target === p.id),
          );
          if (g.kind === 'folders') {
            return { ...g, folders: [...(g.folders ?? []), ...fresh.map((p) => ({ id: `d-${p.id}`, name: p.name, count: 0, tint: 'silver' as const, target: p.id, image: p.image }))] };
          }
          if (g.kind === 'files') {
            return { ...g, files: [...(g.files ?? []), ...fresh.map((p) => ({ id: `f-${p.id}`, name: p.fileName, folder: p.folder, ext: p.ext, date: today, size: sizeText(p.bytes), target: p.id, image: p.image }))] };
          }
          if (g.kind === 'tools') {
            return { ...g, tools: [...(g.tools ?? []), ...fresh.map((p) => ({ id: `t-${p.id}`, icon: 'code' as const, name: p.name, desc: '', target: p.id, image: p.image }))] };
          }
          return { ...g, apps: [...(g.apps ?? []), ...fresh.map((p) => ({ id: `a-${p.id}`, icon: 'files' as const, label: p.name, zone: ['overview' as const, 'creative' as const, 'focus' as const], target: p.id, image: p.image }))] };
        }),
      );
    },
    [groups],
  );

  const handleToggleGroupApp = useCallback(
    (groupId: string, icon: AppIconId, label: string) => {
      setGroups((prev) =>
        prev.map((g) => {
          if (g.id !== groupId) return g;
          const apps = g.apps ?? [];
          const existing = apps.find(
            (a) => a.label.toLowerCase() === label.toLowerCase(),
          );
          if (existing) {
            return { ...g, apps: apps.filter((a) => a.id !== existing.id) };
          }
          const catalogItem = APP_CATALOG.find((c) => c.icon === icon);
          return {
            ...g,
            apps: [
              ...apps,
              {
                id: `app-${Date.now()}`,
                icon,
                label,
                zone: catalogItem?.zone ?? ['overview', 'creative', 'focus'],
              },
            ],
          };
        }),
      );
    },
    [],
  );

  const handleAddCustomApp = useCallback(
    (groupId: string, icon: AppIconId, label: string) => {
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? {
                ...g,
                apps: [
                  ...(g.apps ?? []),
                  {
                    id: `app-${Date.now()}`,
                    icon,
                    label,
                    zone: ['overview', 'creative', 'focus'],
                  },
                ],
              }
            : g,
        ),
      );
      showToast(`Added ${label}`);
    },
    [showToast],
  );

  const handleDeleteApp = useCallback(
    (groupId: string, appId: string) => {
      const previous = groups;
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? { ...g, apps: (g.apps ?? []).filter((a) => a.id !== appId) }
            : g,
        ),
      );
      showToast('App removed', () => setGroups(previous));
    },
    [groups, showToast],
  );

  const handleAddFile = useCallback(
    (groupId: string, name: string, folder: string, ext: string, size: string) => {
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? {
                ...g,
                files: [
                  {
                    id: `f-${Date.now()}`,
                    name,
                    folder,
                    ext,
                    date: 'Just now',
                    size,
                  },
                  ...(g.files ?? []),
                ],
              }
            : g,
        ),
      );
      showToast(`Added ${name}`);
    },
    [showToast],
  );

  const handleDeleteFile = useCallback(
    (groupId: string, fileId: string) => {
      const previous = groups;
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? { ...g, files: (g.files ?? []).filter((f) => f.id !== fileId) }
            : g,
        ),
      );
      showToast('File removed', () => setGroups(previous));
    },
    [groups, showToast],
  );

  const handleAddFolder = useCallback(
    (
      groupId: string,
      name: string,
      count: number,
      tint: 'accent' | 'violet' | 'silver',
    ) => {
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? {
                ...g,
                folders: [
                  ...(g.folders ?? []),
                  { id: `fld-${Date.now()}`, name, count, tint },
                ],
              }
            : g,
        ),
      );
      showToast(`Created folder: ${name}`);
    },
    [showToast],
  );

  const handleDeleteFolder = useCallback(
    (groupId: string, folderId: string) => {
      const previous = groups;
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? { ...g, folders: (g.folders ?? []).filter((f) => f.id !== folderId) }
            : g,
        ),
      );
      showToast('Folder removed', () => setGroups(previous));
    },
    [groups, showToast],
  );

  const handleToggleGroupTool = useCallback(
    (groupId: string, icon: AiToolId, name: string, desc: string) => {
      setGroups((prev) =>
        prev.map((g) => {
          if (g.id !== groupId) return g;
          const tools = g.tools ?? [];
          const existing = tools.find(
            (t) => t.name.toLowerCase() === name.toLowerCase(),
          );
          if (existing) {
            return { ...g, tools: tools.filter((t) => t.id !== existing.id) };
          }
          return {
            ...g,
            tools: [...tools, { id: `tool-${Date.now()}`, icon, name, desc }],
          };
        }),
      );
    },
    [],
  );

  const handleAddCustomTool = useCallback(
    (groupId: string, icon: AiToolId, name: string, desc: string) => {
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? {
                ...g,
                tools: [
                  ...(g.tools ?? []),
                  { id: `tool-${Date.now()}`, icon, name, desc },
                ],
              }
            : g,
        ),
      );
      showToast(`Added tool: ${name}`);
    },
    [showToast],
  );

  const handleDeleteTool = useCallback(
    (groupId: string, toolId: string) => {
      const previous = groups;
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? { ...g, tools: (g.tools ?? []).filter((t) => t.id !== toolId) }
            : g,
        ),
      );
      showToast('Tool removed', () => setGroups(previous));
    },
    [groups, showToast],
  );

  const handleToggleCompanionWidget = useCallback(
    (groupId: string, widget: 'timer' | 'footprint' | 'notes') => {
      setGroups((prev) =>
        prev.map((g) => {
          if (g.id !== groupId) return g;
          const current = g.widgets ?? { timer: true, footprint: true, notes: true };
          return { ...g, widgets: { ...current, [widget]: !current[widget] } };
        }),
      );
    },
    [],
  );

  // ===== COLOURS TAKEN FROM THE DESKTOP =====
  const pictureUrl =
    activeTheme.showBackground && activeTheme.bgMode === 'wallpaper'
      ? activeTheme.customWallpaperUrl || currentWallpaper.url
      : '';
  useEffect(() => {
    let live = true;
    setSampled(null);
    if (pictureUrl) void sampleImage(pictureUrl).then((rgb) => live && setSampled(rgb));
    return () => {
      live = false;
    };
  }, [pictureUrl]);
  const autoColors = useMemo(() => {
    if (sampled) return colorsFor(...sampled, isLightBackdrop);
    const plain = activeTheme.showBackground && activeTheme.bgMode !== 'wallpaper';
    return hexColors(plain ? activeTheme.bgColor : activeTheme.accent, isLightBackdrop);
  }, [sampled, isLightBackdrop, activeTheme.showBackground, activeTheme.bgMode, activeTheme.bgColor, activeTheme.accent]);

  // The bottom icons take their colours from the background, until the person picks colours of their own.
  const [iconAuto, setIconAuto] = useState(() => localStorage.getItem('vyron.iconAuto.v1') !== '0');
  useEffect(() => {
    try {
      localStorage.setItem('vyron.iconAuto.v1', iconAuto ? '1' : '0');
    } catch {
      // Kept for this visit only.
    }
  }, [iconAuto]);
  const followIcons = iconAuto && !!sampled;

  const [webOpen, setWebOpen] = useState(false);

  // ===== ALARM / TIMER / STOPWATCH CARDS =====
  useEffect(() => saveWidgets(widgets), [widgets]);
  useEffect(() => saveClockBox(clockBox), [clockBox]);
  const updateClockBox = useCallback((patch: Partial<ClockBoxState>) => setClockBox((prev) => ({ ...prev, ...patch })), []);
  const showClock = useCallback((kind: WidgetKind) => {
    setClockBox((prev) => ({ ...prev, view: 'one', current: kind }));
    setClocksOpen(true);
  }, []);
  const shownClocks: WidgetKind[] = clocksOpen ? (clockBox.view === 'all' ? WIDGET_KINDS : [clockBox.current]) : [];
  const updateWidget = useCallback((kind: WidgetKind, patch: Partial<Widgets[WidgetKind]>) => {
    setWidgets((prev) => ({ ...prev, [kind]: { ...prev[kind], ...patch } }));
  }, []);

  // ===== SECTION LIBRARY =====
  useEffect(() => {
    if (!desktop) setLibrary((prev) => importKnown(prev, groups, dockApps));
  }, [groups, dockApps]);

  useEffect(() => {
    saveLibrary(library);
  }, [library]);

  const sectionMode = library.dockMode === 'sections';
  const sectionDockApps = useMemo<DockAppItem[]>(
    () =>
      // Empty sections stay in the library but take no circle here, so the row is only as long as needed.
      (() => {
        const all = allSections(library);
        const used = all.filter((s) => s.id === openSection || library.items.some((i) => i.section === s.id));
        return used.length ? used : all.filter((s) => s.id === 'windows' || s.id === 'files');
      })().map((s) => ({
        id: s.id,
        icon: s.icon,
        short: studioLang === 'ar' ? s.titleAr : s.title,
        label: `${studioLang === 'ar' ? s.titleAr : s.title} · ${library.items.filter((i) => i.section === s.id).length}`,
        active: s.id === openSection,
        color: library.iconColors[s.id],
        image: library.iconImages?.[s.id],
      })),
    [library, openSection, studioLang],
  );

  const handleSwapSections = useCallback(
    (a: string, b: string) => {
      if (a === b) return;
      const before = library;
      const sections = allSections(library);
      if (!sections.some((s) => s.id === a) || !sections.some((s) => s.id === b)) return;
      setLibrary({ ...library, order: swap(sections, a, b).map((s) => s.id) });
      showToast(studioLang === 'ar' ? 'تم تبديل المكانين' : 'Places swapped', () => setLibrary(before));
    },
    [library, showToast, studioLang],
  );

  const handleReorderDock = useCallback(
    (a: string, b: string) => {
      if (library.dockMode === 'sections') return handleSwapSections(a, b);
      if (a === b) return;
      const before = dockApps;
      setDockApps(swap(dockApps, a, b));
      showToast(studioLang === 'ar' ? 'تم تبديل المكانين' : 'Places swapped', () => setDockApps(before));
    },
    [library.dockMode, handleSwapSections, dockApps, showToast, studioLang],
  );

  const [colorTarget, setColorTarget] = useState<string | null>(null);
  const closeColorPicker = useCallback(() => setColorTarget(null), []);
  const dockItems = sectionMode
    ? sectionDockApps
    : dockApps.map((a) => ({ ...a, color: library.iconColors[a.id], image: library.iconImages?.[a.id] }));
  const setIconColors = (next: Record<string, string>) => setLibrary((prev) => ({ ...prev, iconColors: next }));
  const colorItem = dockItems.find((a) => a.id === colorTarget);

  const closeLibrary = useCallback(() => setOpenSection(null), []);

  const handleMoveItems = useCallback(
    (ids: string[], section: string) => {
      const before = library;
      setLibrary({
        ...library,
        items: library.items.map((i) => (ids.includes(i.id) ? { ...i, section } : i)),
      });
      const target = allSections(library).find((s) => s.id === section);
      showToast(
        studioLang === 'ar' ? `تم النقل إلى ${target?.titleAr}` : `Moved to ${target?.title}`,
        () => setLibrary(before),
      );
    },
    [library, showToast, studioLang],
  );

  // ===== DOCK CRUD =====
  const handleToggleDockApp = useCallback((icon: AppIconId, label: string) => {
    setDockApps((prev) => {
      const exists = prev.find((d) => d.icon === icon);
      if (exists) return prev.filter((d) => d.id !== exists.id);
      return [...prev, { id: `d-${Date.now()}`, icon, label }];
    });
  }, []);

  const handleRemoveDockApp = useCallback(
    (id: string) => {
      const previous = dockApps;
      setDockApps((prev) => prev.filter((d) => d.id !== id));
      showToast('Unpinned from dock', () => setDockApps(previous));
    },
    [dockApps, showToast],
  );

  // ===== LAYOUT & THEME =====
  const handleArrangeGrid = useCallback(
    (nextStudioOpen = studioOpen) => {
      const defaults = createDefaultGroups(nextStudioOpen);
      const defaultPos = new Map(defaults.map((d) => [d.id, d.position]));
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 820;
      const cx = vw / 2;
      const cy = Math.max(255, vh * 0.44);
      const rx = Math.min(410, Math.max(230, vw * 0.285));
      const ry = Math.min(185, Math.max(125, vh * 0.23));
      setGroups((prev) => {
        let extraIdx = 0;
        return prev.map((g) => {
          const preset = defaultPos.get(g.id);
          if (preset) return { ...g, position: preset };
          const rad = (((extraIdx * 55 + 65) % 360) * Math.PI) / 180;
          extraIdx += 1;
          return {
            ...g,
            position: {
              x: Math.round(cx + rx * Math.cos(rad) - 72),
              y: Math.round(cy + ry * Math.sin(rad) - 24),
            },
          };
        });
      });
      setActiveGroupId(null);
      showToast('Orbital constellation aligned');
    },
    [showToast, studioOpen],
  );

  const handleResetDefaults = useCallback(() => {
    setGroups([...(desktop ? withoutSamples(createDefaultGroups(studioOpen)) : createDefaultGroups(studioOpen)), webGroup()]);
    setDockApps(desktop ? [] : DEFAULT_DOCK_APPS);
    setWidgets(defaultWidgets());
    setClockBox({ view: 'one', current: 'alarm' });
    setClocksOpen(false);
    setLibrary((prev) => ({ ...prev, dockMode: 'sections', order: [], showLabels: false }));
    setOpenSection(null);
    setTheme(DEFAULT_THEME);
    setActivePresetId('eclipse');
    setChrome(DEFAULT_CHROME);
    if (desktop) {
      localStorage.removeItem('vyron.desktop.seen');
      setTimeout(() => window.dispatchEvent(new Event('focus')), 0);
    }
    setActiveGroupId(null);
    setSecondsLeft(25 * 60);
    setIsRunning(false);
    showToast('Default 2050 orbital space restored');
  }, [showToast, studioOpen]);

  const handleUpdateTheme = useCallback((patch: Partial<VyronTheme>) => {
      if (patch.iconBgColor || patch.iconGlyphColor) setIconAuto(false);
    setPreviewPatch(null);
    setActivePresetId(null);
    setTheme((prev) => ({ ...prev, ...patch }));
  }, []);

  const handlePreviewTheme = useCallback((patch: Partial<VyronTheme>) => {
    setPreviewPatch(patch);
  }, []);

  const handleClearPreview = useCallback(() => {
    setPreviewPatch(null);
  }, []);

  const handleApplyPreset = useCallback(
    (presetId: string) => {
      const preset = PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      setPreviewPatch(null);
      setTheme((prev) => ({
        ...prev,
        ...preset.theme,
        clockMode: prev.clockMode,
        alarmEnabled: prev.alarmEnabled,
        alarmTime: prev.alarmTime,
        alarmTone: prev.alarmTone,
        showClockButton: prev.showClockButton,
        clockAutoColors: prev.clockAutoColors,
        clockClarity: prev.clockClarity,
        clockSeconds: prev.clockSeconds,
        timerDurationSec: prev.timerDurationSec,
        timerTone: prev.timerTone,
        layoutLocked: prev.layoutLocked,
        dockArrangement: prev.dockArrangement,
        showBackground: prev.showBackground,
        dockRotation: prev.dockRotation,
        dockCurve: prev.dockCurve,
        customWallpaperUrl: undefined,
        customWallpaperIsLight: undefined,
      }));
      setActivePresetId(preset.id);
      showToast(`Theme applied: ${preset.label}`);
    },
    [showToast],
  );

  const handleStopAlarm = useCallback(() => {
    stopAlarmLoop();
    setAlarmRinging(false);
    showToast(studioLang === 'ar' ? 'تم إيقاف المنبّه' : 'Alarm stopped');
  }, [showToast, studioLang]);

  const handleSnoozeAlarm = useCallback(() => {
    stopAlarmLoop();
    setAlarmRinging(false);
    const next = new Date(Date.now() + 5 * 60 * 1000);
    const tp = getClockPartsInTimeZone(next, effectiveTimeZone);
    const snoozeTime = `${String(tp.hour24).padStart(2, '0')}:${String(tp.minute).padStart(2, '0')}:${String(tp.second).padStart(2, '0')}`;
    const display12 = formatAlarmDisplay12(snoozeTime, studioLang);
    setTheme((prev) => ({ ...prev, alarmTime: snoozeTime, alarmEnabled: true }));
    showToast(studioLang === 'ar' ? `غفوة حتى ${display12}` : `Snoozed until ${display12}`);
  }, [effectiveTimeZone, showToast, studioLang]);

  const handleSetTimerDuration = useCallback((sec: number) => {
    const safe = Math.max(0, Math.min(24 * 3600 - 1, Math.round(sec)));
    setTimerRunning(false);
    setTimerRinging(false);
    stopAlarmLoop();
    setTheme((prev) => ({ ...prev, timerDurationSec: safe }));
    setTimerSecondsLeft(safe);
  }, []);

  const handleToggleCountdownTimer = useCallback(() => {
    setTimerRinging(false);
    stopAlarmLoop();
    setTimerSecondsLeft((prev) => {
      if (prev <= 0) return theme.timerDurationSec || 60;
      return prev;
    });
    setTimerRunning((r) => !r);
  }, [theme.timerDurationSec]);

  const handleResetCountdownTimer = useCallback(() => {
    setTimerRunning(false);
    setTimerRinging(false);
    stopAlarmLoop();
    setTimerSecondsLeft(theme.timerDurationSec);
  }, [theme.timerDurationSec]);

  const handleStopTimerRing = useCallback(() => {
    stopAlarmLoop();
    setTimerRinging(false);
    setTimerSecondsLeft(theme.timerDurationSec);
    showToast(studioLang === 'ar' ? 'تم إيقاف المؤقت' : 'Timer stopped');
  }, [showToast, studioLang, theme.timerDurationSec]);

  const handleRestartTimer = useCallback(() => {
    stopAlarmLoop();
    setTimerRinging(false);
    setTimerSecondsLeft(theme.timerDurationSec);
    setTimerRunning(true);
  }, [theme.timerDurationSec]);

  const handleToggleStopwatch = useCallback(() => {
    setStopwatchRunning((r) => !r);
  }, []);

  const handleResetStopwatch = useCallback(() => {
    setStopwatchRunning(false);
    setStopwatchMs(0);
    setStopwatchLaps([]);
  }, []);

  const handleLapStopwatch = useCallback(() => {
    setStopwatchLaps((prev) => (stopwatchMs > 0 ? [...prev, stopwatchMs] : prev));
  }, [stopwatchMs]);

  const handleSaveCustomWallpaper = useCallback(
    (wp: CustomWallpaper) => {
      setCustomWallpapers((prev) => {
        if (prev.some((w) => w.url === wp.url)) return prev;
        return [wp, ...prev].slice(0, 24);
      });
      showToast(studioLang === 'ar' ? 'تم حفظ الخلفية في مكتبتك' : 'Saved to your wallpaper library');
    },
    [showToast, studioLang],
  );

  const handleApplyCustomWallpaper = useCallback(
    (wp: CustomWallpaper) => {
      setTheme((prev) => ({
        ...prev,
        showBackground: true,
        bgMode: 'wallpaper',
        customWallpaperUrl: wp.url,
        customWallpaperIsLight: Boolean(wp.isLight),
      }));
      showToast(studioLang === 'ar' ? `تم تعيين الخلفية: ${wp.title}` : `Wallpaper set: ${wp.title}`);
    },
    [showToast, studioLang],
  );

  const handleDeleteCustomWallpaper = useCallback(
    (id: string) => {
      setCustomWallpapers((prev) => {
        const target = prev.find((w) => w.id === id);
        if (target && theme.customWallpaperUrl === target.url) {
          setTheme((t) => ({
            ...t,
            customWallpaperUrl: undefined,
            customWallpaperIsLight: undefined,
          }));
        }
        return prev.filter((w) => w.id !== id);
      });
    },
    [theme.customWallpaperUrl],
  );

  // ===== A PICTURE CLICKED IN THE WEB WINDOW: shown for turning, then kept and used =====
  const [picked, setPicked] = useState<{ data: string; source: string } | null>(null);
  useEffect(() => desktop?.onPicture((data, source) => {
    setWallpaperHubOpen(false);
    setPicked({ data, source });
  }), []);
  // A picture kept by the program (app://vyron/pictures/...) becomes VYRON's own background too.
  const showAsBackground = useCallback(
    (url: string) => {
      const wallpaper = { ...linkWallpaper(url), title: 'Web picture' };
      setCustomWallpapers((prev) => [wallpaper, ...prev.filter((w) => w.url !== url)].slice(0, 24));
      handleApplyCustomWallpaper(wallpaper);
    },
    [handleApplyCustomWallpaper],
  );
  const background = useRef(showAsBackground);
  background.current = showAsBackground;
  const handleUsePicture = useCallback(
    async (action: 'workspace' | 'wallpaper' | 'save', data: string, style: string, size: { w: number; h: number }) => {
      const ar = studioLang === 'ar';
      const done = await desktop?.use(action, data, action === 'workspace' ? size : style, picked?.source);
      if (!done?.ok) return void (action !== 'save' && showToast(ar ? 'تعذّر ذلك' : 'That could not be done'));
      setPicked(null);
      if (action === 'save') showToast(ar ? 'تم حفظ الصورة' : 'Picture saved');
      else if (action === 'wallpaper')
        showToast(ar ? 'تم تعيين الخلفية' : 'Wallpaper set', done.windows ? () => void desktop?.use('undo') : undefined);
    },
    [picked, showToast, studioLang],
  );
  const handleCancelPicture = useCallback(() => setPicked(null), []);

  // ===== HOME DASHBOARD =====
  // Opens by itself the very first time only; afterwards the corner button or the tray brings it up.
  const [homeOpen, setHomeOpen] = useState(() => localStorage.getItem(HOME_KEY) === null);
  const [homePrefs, setHomePrefs] = useState(loadHome);
  useEffect(() => saveHome(homePrefs), [homePrefs]);
  const closeHome = useCallback(() => setHomeOpen(false), []);
  /** Leaves the home page for something on the desktop. */
  const leaveHome = (then: () => void) => () => {
    setHomeOpen(false);
    then();
  };

  // ===== TRAY =====
  // Widgets paused from the tray: no desktop clock and no weather effects.
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    void desktop?.state({ lang: studioLang, zone, accent: theme.accent, timeZone: effectiveTimeZone }).then((now) => setPaused(now.paused));
  }, [studioLang, zone, theme.accent, effectiveTimeZone]);
  const fromTray = useRef(changeZone);
  fromTray.current = changeZone;
  useEffect(
    () =>
      desktop?.onCommand((name, value) => {
        if (name !== 'paused' && name !== 'background') setHomeOpen(name === 'home');
        if (name === 'home') return;
        if (name === 'widgets') setClocksOpen(true);
        else if (name === 'settings') setStudioOpen(true);
        else if (name === 'paused') setPaused(value === true);
        else if (name === 'background') background.current(String(value));
        else fromTray.current(value as WorkspaceZone);
      }),
    [],
  );
  // A ringing alarm or timer opens the screen, so it is never missed while VYRON is in the tray.
  useEffect(() => {
    if (alarmRinging || timerRinging) void desktop?.wake();
  }, [alarmRinging, timerRinging]);

  // ===== A PICTURE DRAGGED IN FROM A WEB PAGE =====
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('text/uri-list')) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      const link = e.dataTransfer?.getData('text/uri-list').split('\n')[0]?.trim() ?? '';
      if (!/^https?:\/\//i.test(link) || e.dataTransfer?.files.length) return;
      e.preventDefault();
      // Installed program: the shell fetches it once and shows it for turning first.
      if (desktop) return void desktop.fromLink(link).then((problem) => problem && showToast(problem));
      void loadsAsPicture(link).then((ok) => {
        if (ok) handleApplyCustomWallpaper(linkWallpaper(link));
        else showToast(studioLang === 'ar' ? 'هذا الرابط ليس صورة' : 'That link is not a picture');
      });
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [handleApplyCustomWallpaper, showToast, studioLang]);

  const handleToggleCustomWallpaperTone = useCallback((id: string) => {
    setCustomWallpapers((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        const nextLight = !w.isLight;
        if (theme.customWallpaperUrl === w.url) {
          setTheme((t) => ({ ...t, customWallpaperIsLight: nextLight }));
        }
        return { ...w, isLight: nextLight };
      }),
    );
  }, [theme.customWallpaperUrl]);

  const handleToggleChrome = useCallback((key: keyof VyronChromeVisibility) => {
    setChrome((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleExportTheme = useCallback(async () => {
    const payload = JSON.stringify(
      {
        product: 'VYRON',
        preset: activePresetId ?? 'custom',
        wallpaper: currentWallpaper.label,
        theme,
        groupCount: groups.length,
        dockCount: dockApps.length,
      },
      null,
      2,
    );
    try {
      await navigator.clipboard.writeText(payload);
      showToast('Configuration copied');
    } catch {
      showToast('Clipboard unavailable');
    }
  }, [activePresetId, currentWallpaper.label, dockApps.length, groups.length, showToast, theme]);

  const handleDownloadProject = useCallback(async () => {
    // The installed program has no server to build a ZIP: open the download page in the browser.
    if (desktop) {
      showToast((await desktop.openWeb('https://github.com/hayder70/VYRON/releases')) || 'Opened the VYRON download page');
      return;
    }
    showToast('Preparing VYRON-project.zip...');
    try {
      const res = await fetch('/api/download-project');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'VYRON-project.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast('VYRON-project.zip downloaded (3.2 MB)');
    } catch {
      showToast('Download failed — try opening the dev URL in a new tab');
    }
  }, [showToast]);

  return (
    <main className="relative h-screen w-screen overflow-hidden select-none">
      {/* Desktop Wallpaper / Custom Color Canvas (Hidden completely when Tools-Only mode is active) */}
      <div
        onClick={() => {
          if (activeGroupId) setActiveGroupId(null);
        }}
        className="fixed inset-0 z-0 transition-all duration-300"
        style={activeTheme.showBackground ? backdropStyle : { background: 'transparent' }}
      >
        <div className="absolute inset-0 overflow-hidden transition-[filter] duration-500" style={{ filter: sceneFilter(scene) }}>
        {activeTheme.showBackground && activeTheme.bgMode === 'wallpaper' && activeTheme.customWallpaperUrl && (() => {
          const rawUrl = activeTheme.customWallpaperUrl;
          const imgSrc =
            customWallProxyStage === 0
              ? rawUrl
              : customWallProxyStage === 1 && rawUrl.startsWith('http')
                ? `/api/image-proxy?url=${encodeURIComponent(rawUrl)}`
                : null;
          if (!imgSrc) return null;
          return (
            <img
              src={imgSrc}
              alt="Custom wallpaper"
              referrerPolicy="no-referrer"
              onError={() => setCustomWallProxyStage((s) => s + 1)}
              className="h-full w-full object-cover transition-opacity duration-500"
            />
          );
        })()}
        {activeTheme.showBackground && activeTheme.bgMode === 'wallpaper' && !activeTheme.customWallpaperUrl && !wallpaperFailed[currentWallpaper.id] && (
          <img
            src={currentWallpaper.url}
            alt={currentWallpaper.label}
            referrerPolicy="no-referrer"
            onError={() =>
              setWallpaperFailed((prev) => ({
                ...prev,
                [currentWallpaper.id]: true,
              }))
            }
            className="h-full w-full object-cover transition-opacity duration-500"
          />
        )}
        </div>
        {activeTheme.showBackground && <SceneLayer scene={zone === 'focus' || paused || lessMotion ? { ...scene, effect: 'none' } : scene} />}
        {/* A chosen picture and VYRON's own paintings are shown as they are, with no shade over them. */}
        {activeTheme.showBackground && !(activeTheme.bgMode === 'wallpaper' && (activeTheme.customWallpaperUrl || /^(calm|anime)-/.test(activeTheme.wallpaperId))) && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: isLightBackdrop
                ? 'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.08), rgba(15,23,42,0.06))'
                : 'radial-gradient(ellipse at 50% 48%, rgba(8,10,14,0.04) 0%, rgba(4,5,7,0.44) 100%)',
            }}
          />
        )}
        {activeTheme.showBackground && !isLightBackdrop && !(activeTheme.bgMode === 'wallpaper' && (activeTheme.customWallpaperUrl || /^(calm|anime)-/.test(activeTheme.wallpaperId))) && (
          <div
            aria-hidden="true"
            className="vyron-ambient-beam pointer-events-none absolute top-0 left-1/2 h-[220px] w-[min(920px,70vw)]"
            style={{
              background: `radial-gradient(ellipse at 50% 0%, rgba(${hexToRgbString(activeTheme.accent)}, 0.16), transparent 68%)`,
            }}
          />
        )}
      </div>

      {/* 1. Central Living Orbital Horizon Core (The 2050 Singular Focal Anchor) */}
      {!activeTheme.clockHidden && !homeOpen && <OrbitalCore
        signature={{ hour24: activeTheme.clockHour24, dateStyle: activeTheme.clockDateStyle, font: activeTheme.clockFont, weight: activeTheme.clockWeight }}
        accent={activeTheme.accent}
        isLight={isLightBackdrop}
        zone={zone}
        secondsLeft={secondsLeft}
        isRunning={isRunning}
        hasActivePanel={activeGroupId !== null}
        clockMode={
          (WIDGET_KINDS as string[]).includes(activeTheme.clockMode) ? 'standard' : activeTheme.clockMode
        }
        clockShape={activeTheme.clockShape}
        clockColor={activeTheme.clockAutoColors ? autoColors.digits : activeTheme.clockColor}
        clockBgColor={activeTheme.clockAutoColors ? autoColors.bg : activeTheme.clockBgColor}
        clockBgOpacity={activeTheme.clockAutoColors ? 28 : activeTheme.clockBgOpacity}
        onOpenSettings={() => {
          setStudioOpen(false);
          setClockSettingsOpen(true);
        }}
        clockScale={activeTheme.clockScale}
        clockPosition={activeTheme.clockPosition}
        clockClarity={activeTheme.clockClarity}
        clockSeconds={activeTheme.clockSeconds}
        clockCustomPos={activeTheme.clockCustomPos}
        alarmEnabled={activeTheme.alarmEnabled}
        alarmTime={activeTheme.alarmTime}
        alarmRinging={false}
        showClockButton={false}
        timerDurationSec={activeTheme.timerDurationSec}
        timerSecondsLeft={timerSecondsLeft}
        timerRunning={timerRunning}
        timerRinging={false}
        stopwatchMs={stopwatchMs}
        stopwatchRunning={stopwatchRunning}
        stopwatchLaps={stopwatchLaps}
        lang={studioLang}
        timeZone={effectiveTimeZone}
        locationLabel={locationLabel}
        layoutLocked={activeTheme.layoutLocked}
        onToggleAlarm={() => {
          if (alarmRinging) {
            handleStopAlarm();
          } else {
            handleUpdateTheme({ alarmEnabled: !theme.alarmEnabled });
          }
        }}
        onToggleCountdownTimer={handleToggleCountdownTimer}
        onResetCountdownTimer={handleResetCountdownTimer}
        onSetTimerPreset={handleSetTimerDuration}
        onStopTimerRing={handleStopTimerRing}
        onToggleStopwatch={handleToggleStopwatch}
        onResetStopwatch={handleResetStopwatch}
        onLapStopwatch={handleLapStopwatch}
        onMoveClockCustom={(pos) =>
          handleUpdateTheme({ clockPosition: 'custom', clockCustomPos: pos })
        }
        onZoneChange={changeZone}
        onOpenLauncher={() => handleToggleChrome('launcher')}
      />}

      {clocksOpen && <DeskWidgets
        box={clockBox}
        onBoxChange={updateClockBox}
        onClose={() => setClocksOpen(false)}
        widgets={widgets}
        onChange={updateWidget}
        locked={activeTheme.layoutLocked}
        lang={studioLang}
        alarmTime={activeTheme.alarmTime}
        alarmEnabled={activeTheme.alarmEnabled}
        timeZone={effectiveTimeZone}
        onSetAlarm={(alarmTime, alarmEnabled) => handleUpdateTheme({ alarmTime, alarmEnabled })}
        timerDurationSec={activeTheme.timerDurationSec}
        timerSecondsLeft={timerSecondsLeft}
        timerRunning={timerRunning}
        onSetTimer={handleSetTimerDuration}
        onToggleTimer={handleToggleCountdownTimer}
        stopwatchMs={stopwatchMs}
        stopwatchRunning={stopwatchRunning}
        onToggleStopwatch={handleToggleStopwatch}
        onResetStopwatch={handleResetStopwatch}
        stopwatchLaps={stopwatchLaps}
        onLap={handleLapStopwatch}
        autoColors={autoColors}
        alarmTone={activeTheme.alarmTone}
        timerTone={activeTheme.timerTone}
        onSetTone={(kind, tone) => handleUpdateTheme(kind === 'alarm' ? { alarmTone: tone } : { timerTone: tone })}
      />}

      {/* 2. Whisper Corner Chrome (Draggable Logo + Quick Lock/Pin Button) */}
      <FloatingTopBar
        visible={chrome.topBar && !clean}
        zone={zone}
        accent={activeTheme.accent}
        violet={activeTheme.violet}
        isLight={isLightBackdrop}
        studioOpen={studioOpen}
        editMode={editMode}
        layoutLocked={activeTheme.layoutLocked}
        lang={studioLang}
        wallpaperHubOpen={wallpaperHubOpen}
        logoCustomPos={activeTheme.logoCustomPos}
        brandingMode={activeTheme.brandingMode ?? 'auto'}
        onMoveLogoCustom={(pos) => handleUpdateTheme({ logoCustomPos: pos })}
        onToggleLock={() => {
          const next = !theme.layoutLocked;
          handleUpdateTheme({ layoutLocked: next });
          showToast(
            next
              ? studioLang === 'ar'
                ? 'تم تثبيت جميع العناصر'
                : 'All positions pinned'
              : studioLang === 'ar'
                ? 'يمكنك الآن تحريك كل شيء بالماوس'
                : 'Unlocked — drag anything freely',
          );
        }}
        onZoneChange={changeZone}
        onOpenLauncher={() => handleToggleChrome('launcher')}
        onOpenWallpaperHub={() => setWallpaperHubOpen(true)}
        onAddGroup={() => setModal({ type: 'new-group' })}
        onToggleEditMode={() => setEditMode((e) => !e)}
        onToggleStudio={() => setStudioOpen((o) => !o)}
        onDownloadProject={handleDownloadProject}
        desktopView={!activeTheme.showBackground}
        onToggleDesktopView={() => handleUpdateTheme({ showBackground: !theme.showBackground })}
        clocksOpen={clocksOpen}
        clocksBusy={timerRunning || stopwatchRunning || activeTheme.alarmEnabled}
        onToggleClocks={() => setClocksOpen((o) => !o)}
        onOpenLibrary={() => setOpenSection((s) => (s ? null : 'windows'))}
        openAll={openAll}
        onToggleOpenAll={() => setSectionOpen(null, !openAll)}
        onToggleWeather={() => setWeatherOpen((open) => !open)}
        onHelp={() => setHelpOpen(true)}
        onLooks={() => setLooksOpen(true)}
        onExportPreset={() => {
          exportPreset();
          showToast(studioLang === 'ar' ? 'الملف يحتوي أسماء ما ثبّته، لا الملفات نفسها' : 'The file holds the names of what you pinned, not the files');
        }}
        onImportPreset={() => presetInput.current?.click()}
        onUndoImport={hasBackup() ? () => { restoreBackup(); location.reload(); } : undefined}
        onArrange={() => {
          handleArrangeGrid();
          setGroups((prev) => prev.map((g) => ({ ...g, openAt: undefined, openSize: undefined })));
        }}
        desktopFiles={desktop ? desktopFiles : undefined}
        onToggleDesktopFiles={toggleDesktopFiles}
        onHide={desktop ? () => void desktop?.hide() : undefined}
      />

      {falling && !paused && !lessMotion && <WeatherLayer sky={falling.sky} strength={falling.strength} lightning={weather.lightning} />}
      {weatherOpen && <WeatherPanel lang={studioLang} accent={activeTheme.accent} onClose={() => setWeatherOpen(false)} />}
      {addingSite && (
        <AddSite
          accent={activeTheme.accent}
          onClose={() => setAddingSite(false)}
          onAdd={(name, url) => {
            setGroups((prev) => prev.map((g) => (g.id === 'grp-web' ? { ...g, tools: [...(g.tools ?? []).filter((t) => t.id !== site(name, url).id), site(name, url)] } : g)));
            setAddingSite(false);
          }}
        />
      )}
      <OpenSections
        groups={groups}
        accent={activeTheme.accent}
        locked={activeTheme.layoutLocked}
        onMove={(id, openAt) => setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, openAt } : g)))}
        onClose={(id) => setSectionOpen(id, false)}
        onResize={(id, openSize) => setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, openSize } : g)))}
        onAdd={(id) => void addRealToGroup(id)}
        onNotify={showToast}
      />

      {/* 3. Orbital Spatial Nodes & On-Demand Bloom Panels */}
      <DesktopContainers
        clockSide={activeTheme.clockPosition}
        clockScale={activeTheme.clockScale}
        groups={clean && !activeGroupId ? [] : groups.filter((g) => !g.open)}
        onKeepOpen={(id) => setSectionOpen(id, true)}
        activeGroupId={activeGroupId}
        zone={zone}
        accent={activeTheme.accent}
        violet={activeTheme.violet}
        iconStyle={activeTheme.iconStyle}
        iconShape={activeTheme.iconShape}
        iconBgColor={followIcons ? autoColors.bg : activeTheme.iconBgColor}
        iconGlyphColor={followIcons ? autoColors.digits : activeTheme.iconGlyphColor}
        iconOpacity={followIcons ? Math.max(78, activeTheme.iconOpacity) : activeTheme.iconOpacity}
        isLight={isLightBackdrop}
        editMode={editMode}
        layoutLocked={activeTheme.layoutLocked}
        zOrderMap={zOrderMap}
        secondsLeft={secondsLeft}
        isRunning={isRunning}
        noteText={noteText}
        onSetActiveGroup={setActiveGroupId}
        onNoteChange={setNoteText}
        onToggleTimer={() => setIsRunning((r) => !r)}
        onResetTimer={() => {
          setIsRunning(false);
          setSecondsLeft(25 * 60);
        }}
        onFocusGroup={bringToFront}
        onMoveGroup={handleMoveGroup}
        onRenameGroup={handleRenameGroup}
        onDeleteGroup={handleDeleteGroup}
        onOpenAddItem={(groupId) => void addRealToGroup(groupId)}
        onDeleteApp={handleDeleteApp}
        onDeleteFile={handleDeleteFile}
        onDeleteFolder={handleDeleteFolder}
        onDeleteTool={handleDeleteTool}
        onToggleCompanionWidget={handleToggleCompanionWidget}
        onNotify={(msg) => showToast(msg)}
      />

      {/* 3. Centered Command Launcher */}
      <AppLauncher
        visible={chrome.launcher}
        lang={studioLang}
        commands={[
          { id: 'cmd-looks', label: 'Looks', run: () => setLooksOpen(true) },
          { id: 'cmd-library', label: 'Library', run: () => setOpenSection('windows') },
          { id: 'cmd-clocks', label: 'Clocks', run: () => setClocksOpen(true) },
          { id: 'cmd-weather', label: 'Weather', run: () => setWeatherOpen(true) },
          { id: 'cmd-web', label: 'Images & Web', run: () => setWallpaperHubOpen(true) },
          { id: 'cmd-settings', label: 'Settings', run: () => setStudioOpen(true) },
        ]}
        accent={activeTheme.accent}
        groups={groups}
        onClose={() => setChrome((prev) => ({ ...prev, launcher: false }))}
        onAddGroup={() => setModal({ type: 'new-group' })}
        onToggleGroupVisible={handleToggleGroupVisible}
        onApplyPreset={handleApplyPreset}
        onArrangeGrid={() => handleArrangeGrid()}
        onNotify={(msg) => showToast(msg)}
        programs={
          desktop
            ? [
                ...groups.flatMap((g) => [
                  ...(g.apps ?? []).map((a) => ({ name: a.label, target: a.target, category: 'Applications' })),
                  ...(g.tools ?? []).map((t) => ({ name: t.name, target: t.target, category: 'AI Tools' })),
                  ...(g.files ?? []).map((f) => ({ name: f.name, target: f.target, category: 'Files' })),
                  ...(g.folders ?? []).map((f) => ({ name: f.name, target: f.target, category: 'Folders' })),
                ]),
                ...library.items.map((i) => ({ name: i.name, target: i.target, category: 'Library' })),
              ].filter((p, i, all): p is { name: string; target: string; category: string } => !!p.target && all.findIndex((q) => q.target === p.target) === i)
            : undefined
        }
      />

      {/* 4. Dynamic Orbital Dock (All 8 Anchors + Symmetrical Corner Triangles + Continuous Wall Climb) */}
      <CustomDock
        visible={chrome.dock}
        dockApps={dockItems}
        onPickColor={(app) => setColorTarget(app.id)}
        sectionMode={sectionMode}
        onHoverOpen={sectionMode && activeTheme.sectionHover ? (app) => setOpenSection(app.id) : undefined}
        onReorder={handleReorderDock}
        showNames={library.showLabels}
        onActivate={(app) => {
          if (sectionMode) setOpenSection((s) => (s === app.id ? null : app.id));
          else showToast(`Launched: ${app.label}`);
        }}
        onDropItems={(app, ids) => handleMoveItems(ids, app.id)}
        position={activeTheme.dockPosition}
        arrangement={activeTheme.dockArrangement}
        dockRotation={activeTheme.dockRotation}
        dockCurve={activeTheme.dockCurve}
        dockCustomPos={activeTheme.dockCustomPos}
        dockRailPos={activeTheme.dockRailPos}
        layoutLocked={activeTheme.layoutLocked}
        scale={activeTheme.dockScale}
        gap={activeTheme.dockGap}
        accent={activeTheme.accent}
        iconStyle={activeTheme.iconStyle}
        iconShape={activeTheme.iconShape}
        iconSize={activeTheme.iconSize}
        iconBgColor={activeTheme.iconBgColor}
        iconGlyphColor={activeTheme.iconGlyphColor}
        iconOpacity={activeTheme.iconOpacity}
        isLight={isLightBackdrop}
        editMode={editMode}
        launcherOpen={chrome.launcher}
        hasTaskbar={chrome.taskbar}
        onMoveDockCustom={(pos) => handleUpdateTheme({ dockCustomPos: pos })}
        onMoveDockRail={(railRatio) =>
          handleUpdateTheme({ dockRailPos: railRatio, dockCustomPos: undefined })
        }
        onToggleLauncher={() => handleToggleChrome('launcher')}
        onToggleStudio={() => setStudioOpen((o) => !o)}
        onEditDockApps={() => {
          if (sectionMode) setOpenSection((s) => (s ? null : 'windows'));
          else setModal({ type: 'edit-dock' });
        }}
        onRemoveDockApp={handleRemoveDockApp}
        onWeb={() => setWebOpen((open) => !open)}
        onNotify={(msg) => showToast(msg)}
      />

      {openSection && (
        <SectionLibrary
          library={library}
          sectionId={openSection}
          lang={studioLang}
          accent={activeTheme.accent}
          onOpenSection={setOpenSection}
          onChange={setLibrary}
          onMove={handleMoveItems}
          onClose={closeLibrary}
          onSwapSections={handleSwapSections}
          onPickColor={setColorTarget}
          onToast={showToast}
        />
      )}

      {colorItem && (
        <IconColorPicker
          name={colorItem.short ?? colorItem.label}
          value={colorItem.color}
          image={colorItem.image}
          onImage={(image) => {
            const next = { ...library.iconImages };
            if (image) next[colorItem.id] = image;
            else delete next[colorItem.id];
            setLibrary((prev) => ({ ...prev, iconImages: next }));
          }}
          lang={studioLang}
          onPick={(color) => {
            const next = { ...library.iconColors };
            if (color) next[colorItem.id] = color;
            else delete next[colorItem.id];
            setIconColors(next);
          }}
          onEachDifferent={() =>
            setIconColors({
              ...library.iconColors,
              ...Object.fromEntries(dockItems.map((a, i) => [a.id, ICON_COLORS[(i * 5) % ICON_COLORS.length]])),
            })
          }
          onResetAll={() => setIconColors({})}
          onClose={closeColorPicker}
        />
      )}

      {/* 5. Customization Studio */}
      <VisualStudio
        language={language}
        onLanguages={() => { setStudioOpen(false); setClockSettingsOpen(false); setSystemTab('access'); setSystemOpen(true); }}
        open={studioOpen}
        lang={studioLang}
        theme={theme}
        activePresetId={activePresetId}
        groups={groups}
        chrome={chrome}
        shownClocks={shownClocks}
        onToggleWidget={showClock}
        timerSecondsLeft={timerSecondsLeft}
        timerRunning={timerRunning}
        stopwatchMs={stopwatchMs}
        stopwatchRunning={stopwatchRunning}
        stopwatchLaps={stopwatchLaps}
        customWallpapers={customWallpapers}
        timeZone={effectiveTimeZone}
        locationLabel={locationLabel}
        onOpenWallpaperHub={() => setWallpaperHubOpen(true)}
        onApplyCustomWallpaper={handleApplyCustomWallpaper}
        onSetTimerDuration={handleSetTimerDuration}
        onToggleCountdownTimer={handleToggleCountdownTimer}
        onResetCountdownTimer={handleResetCountdownTimer}
        onToggleStopwatch={handleToggleStopwatch}
        onResetStopwatch={handleResetStopwatch}
        onLapStopwatch={handleLapStopwatch}
        onToggleOpen={() => setStudioOpen((o) => !o)}
        onToggleLang={() => setLanguage(language === 'en' ? 'ar' : 'en')}
        onUpdateTheme={handleUpdateTheme}
        onPreviewTheme={handlePreviewTheme}
        onClearPreview={handleClearPreview}
        onApplyPreset={handleApplyPreset}
        onToggleGroupVisible={handleToggleGroupVisible}
        onDeleteGroup={handleDeleteGroup}
        onAddGroup={() => setModal({ type: 'new-group' })}
        onToggleChrome={handleToggleChrome}
        onArrangeGrid={() => handleArrangeGrid()}
        onResetDefaults={handleResetDefaults}
        onExportTheme={handleExportTheme}
        onDownloadProject={handleDownloadProject}
      />

      {/* The main clock's own settings, opened by double-clicking it */}
      <VisualStudio
        language={language}
        onLanguages={() => { setStudioOpen(false); setClockSettingsOpen(false); setSystemTab('access'); setSystemOpen(true); }}
        clockOnly
        open={clockSettingsOpen && !studioOpen}
        lang={studioLang}
        theme={theme}
        activePresetId={activePresetId}
        groups={groups}
        chrome={chrome}
        shownClocks={shownClocks}
        onToggleWidget={showClock}
        timerSecondsLeft={timerSecondsLeft}
        timerRunning={timerRunning}
        stopwatchMs={stopwatchMs}
        stopwatchRunning={stopwatchRunning}
        stopwatchLaps={stopwatchLaps}
        customWallpapers={customWallpapers}
        timeZone={effectiveTimeZone}
        locationLabel={locationLabel}
        onOpenWallpaperHub={() => setWallpaperHubOpen(true)}
        onApplyCustomWallpaper={handleApplyCustomWallpaper}
        onSetTimerDuration={handleSetTimerDuration}
        onToggleCountdownTimer={handleToggleCountdownTimer}
        onResetCountdownTimer={handleResetCountdownTimer}
        onToggleStopwatch={handleToggleStopwatch}
        onResetStopwatch={handleResetStopwatch}
        onLapStopwatch={handleLapStopwatch}
        onToggleOpen={() => setClockSettingsOpen(false)}
        onToggleLang={() => setLanguage(language === 'en' ? 'ar' : 'en')}
        onUpdateTheme={handleUpdateTheme}
        onPreviewTheme={handlePreviewTheme}
        onClearPreview={handleClearPreview}
        onApplyPreset={handleApplyPreset}
        onToggleGroupVisible={handleToggleGroupVisible}
        onDeleteGroup={handleDeleteGroup}
        onAddGroup={() => setModal({ type: 'new-group' })}
        onToggleChrome={handleToggleChrome}
        onArrangeGrid={() => handleArrangeGrid()}
        onResetDefaults={handleResetDefaults}
        onExportTheme={handleExportTheme}
        onDownloadProject={handleDownloadProject}
      />

      {/* 6. Native Windows 11 Taskbar */}
      <WindowsTaskbar
        visible={chrome.taskbar}
        isLightWallpaper={isLightBackdrop}
        accent={theme.accent}
        violet={theme.violet}
        timeZone={effectiveTimeZone}
        onNotify={(msg) => showToast(msg)}
        onToggleWorkspace={() =>
          setGroups((prev) => prev.map((g) => ({ ...g, visible: true })))
        }
      />

      {/* 7. Add / Choose Items & Groups Modal */}
      <ItemPickerModal
        modal={modal}
        lang={studioLang}
        accent={theme.accent}
        violet={theme.violet}
        iconStyle={theme.iconStyle}
        iconShape={theme.iconShape}
        iconBgColor={theme.iconBgColor}
        iconGlyphColor={theme.iconGlyphColor}
        iconOpacity={theme.iconOpacity}
        isLight={isLightBackdrop}
        groups={groups}
        dockApps={dockApps}
        onClose={() => setModal({ type: 'closed' })}
        onCreateGroup={handleCreateGroup}
        onToggleGroupApp={handleToggleGroupApp}
        onAddCustomApp={handleAddCustomApp}
        onAddFile={handleAddFile}
        onAddFolder={handleAddFolder}
        onToggleGroupTool={handleToggleGroupTool}
        onAddCustomTool={handleAddCustomTool}
        onToggleCompanionWidget={handleToggleCompanionWidget}
        onToggleDockApp={handleToggleDockApp}
      />

      {/* Melodic Alarm Ringing Banner */}
      {alarmRinging && (
        <div
          dir={studioLang === 'ar' ? 'rtl' : 'ltr'}
          className="vyron-glass fixed top-[82px] left-1/2 z-70 flex -translate-x-1/2 items-center gap-4 rounded-2xl px-5 py-3.5 shadow-2xl"
          style={{
            borderColor: theme.accent,
            boxShadow: `0 0 42px -6px ${theme.accent}, 0 20px 50px rgba(0,0,0,0.6)`,
          }}
        >
          <BellRing className="h-5 w-5 animate-bounce" style={{ color: theme.accent }} />
          <div className="flex flex-col leading-tight">
            <span className="vyron-text-primary text-[13px] font-semibold">
              {studioLang === 'ar'
                ? `منبّه VYRON — ${formatAlarmDisplay12(theme.alarmTime, 'ar')}`
                : `VYRON Alarm — ${formatAlarmDisplay12(theme.alarmTime, 'en')}`}
            </span>
            <span className="vyron-text-muted text-[11px]">
              {studioLang === 'ar' ? 'حان الوقت الآن' : 'Time is up'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleSnoozeAlarm}
              className="vyron-inner-surface vyron-text-primary cursor-pointer rounded-full px-3 py-1.5 text-[11px] font-medium hover:bg-white/15"
            >
              {studioLang === 'ar' ? 'غفوة 5 د' : 'Snooze 5m'}
            </button>
            <button
              type="button"
              onClick={handleStopAlarm}
              className="cursor-pointer rounded-full px-3.5 py-1.5 text-[11px] font-semibold"
              style={{ backgroundColor: theme.accent, color: '#050913' }}
            >
              {studioLang === 'ar' ? 'إيقاف' : 'Stop'}
            </button>
          </div>
        </div>
      )}

      {/* Melodic Timer Finished Banner */}
      {timerRinging && (
        <div
          dir={studioLang === 'ar' ? 'rtl' : 'ltr'}
          className="vyron-glass fixed top-[82px] left-1/2 z-70 flex -translate-x-1/2 items-center gap-4 rounded-2xl px-5 py-3.5 shadow-2xl"
          style={{
            borderColor: theme.accent,
            boxShadow: `0 0 42px -6px ${theme.accent}, 0 20px 50px rgba(0,0,0,0.6)`,
          }}
        >
          <BellRing className="h-5 w-5 animate-bounce" style={{ color: theme.accent }} />
          <div className="flex flex-col leading-tight">
            <span className="vyron-text-primary text-[13px] font-semibold">
              {studioLang === 'ar' ? 'انتهى المؤقت!' : 'Timer Finished!'}
            </span>
            <span className="vyron-text-muted text-[11px]">
              {studioLang === 'ar' ? 'حان الوقت الآن' : 'Time is up'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleRestartTimer}
              className="vyron-inner-surface vyron-text-primary cursor-pointer rounded-full px-3 py-1.5 text-[11px] font-medium hover:bg-white/15"
            >
              {studioLang === 'ar' ? 'إعادة تشغيل' : 'Restart'}
            </button>
            <button
              type="button"
              onClick={handleStopTimerRing}
              className="cursor-pointer rounded-full px-3.5 py-1.5 text-[11px] font-semibold"
              style={{ backgroundColor: theme.accent, color: '#050913' }}
            >
              {studioLang === 'ar' ? 'إيقاف' : 'Stop'}
            </button>
          </div>
        </div>
      )}

      {/* Pinterest & Any-Website Wallpaper Hub */}
      {!homeOpen && <WidgetLayer
        editing={widgetsEditing}
        locked={activeTheme.layoutLocked && !widgetsEditing}
        paused={paused}
        selected={widgetPicked}
        onSelect={setWidgetPicked}
        themeAccent={activeTheme.accent}
        t={(en, ar) => (studioLang === 'ar' ? ar : en)}
        locale={uiLocale()}
        apps={library.items.filter((i) => i.target || !desktop).map((i) => ({ id: i.id, name: i.name, thumb: i.thumb }))}
        onOpenApp={(id) => {
          const item = library.items.find((i) => i.id === id);
          if (item) void openTarget(item.target, item.name, showToast);
        }}
        onWeather={() => setWeatherOpen(true)}
        onNotify={showToast}
      />}
      {widgetsEditing && !homeOpen && <WidgetEditor
        selected={widgetPicked}
        onSelect={setWidgetPicked}
        onClose={() => setWidgetsEditing(false)}
        onNotify={showToast}
        t={(en, ar) => (studioLang === 'ar' ? ar : en)}
        lang={studioLang === 'ar' ? 'ar' : 'en'}
      />}
      {makerOpen && !homeOpen && <Studio theme={activeTheme} lang={studioLang === 'ar' ? 'ar' : 'en'} accent={activeTheme.accent} onUpdateTheme={handleUpdateTheme} onNotify={showToast} onClose={() => setMakerOpen(false)} />}
      {marketOpen && !homeOpen && <Market theme={activeTheme} lang={studioLang === 'ar' ? 'ar' : 'en'} accent={activeTheme.accent} t={(en, ar) => (studioLang === 'ar' ? ar : en)} locale={uiLocale()} onUpdateTheme={handleUpdateTheme} onNotify={showToast} onClose={() => setMarketOpen(false)} />}
      {systemOpen && !homeOpen && <SystemPanel theme={activeTheme} lang={studioLang === 'ar' ? 'ar' : 'en'} onLang={setLanguage} language={language} start={systemTab} accent={activeTheme.accent} t={(en, ar) => (studioLang === 'ar' ? ar : en)} locale={uiLocale()} onUpdateTheme={handleUpdateTheme} onNotify={showToast} onClose={() => { setSystemOpen(false); setSystemTab(undefined); }} />}
      {workspacesOpen && <Workspaces theme={theme} lang={studioLang === 'ar' ? 'ar' : 'en'} onUpdateTheme={handleUpdateTheme} onNotify={showToast} onClose={() => setWorkspacesOpen(false)} />}
      <DesktopMenu
        lang={studioLang}
        accent={activeTheme.accent}
        entries={[
          ...(desktop ? [{ label: 'Refresh', labelAr: 'تحديث', run: () => void refreshDesktop() }] : []),
          ...(desktop
            ? [
                { label: 'New folder', labelAr: 'مجلد جديد', run: () => void desktop!.desk('new-folder', studioLang).then((made) => (made ? refreshDesktop() : showToast('The folder could not be created'))) },
                { label: 'Open desktop folder', labelAr: 'فتح مجلد سطح المكتب', run: () => void desktop!.desk('open-desktop', studioLang) },
              ]
            : []),
          { label: 'Arrange', labelAr: 'ترتيب', run: () => handleArrangeGrid() },
          { label: openAll ? 'Close all sections' : 'Show all sections', labelAr: openAll ? 'إغلاق كل الأقسام' : 'إظهار كل الأقسام', run: () => setSectionOpen(null, !openAll) },
          { label: 'New section', labelAr: 'قسم جديد', run: () => setModal({ type: 'new-group' }) },
          { label: 'Home dashboard', labelAr: 'الواجهة الرئيسية', run: () => setHomeOpen(true) },
          { label: 'Library', labelAr: 'المكتبة', run: () => setOpenSection('windows') },
          { label: 'Looks', labelAr: 'المظاهر', run: () => setLooksOpen(true) },
          { label: 'Clocks', labelAr: 'الساعات', run: () => setClocksOpen(true) },
          { label: 'Weather', labelAr: 'الطقس', run: () => setWeatherOpen(true) },
          { label: activeTheme.layoutLocked ? 'Unlock positions' : 'Lock positions', labelAr: activeTheme.layoutLocked ? 'فك تثبيت الأماكن' : 'تثبيت الأماكن', run: () => handleUpdateTheme({ layoutLocked: !theme.layoutLocked }) },
          { label: clean ? 'Show all buttons' : 'Clean screen', labelAr: clean ? 'إظهار كل الأزرار' : 'شاشة نظيفة', run: () => setClean(!clean) },
          { label: 'Change wallpaper', labelAr: 'تغيير الخلفية', run: () => setWallpaperHubOpen(true) },
          ...(desktop?.windows
            ? [
                { label: 'Display settings', labelAr: 'إعدادات الشاشة', run: () => void desktop!.desk('display', studioLang) },
                { label: 'Personalize', labelAr: 'تخصيص', run: () => void desktop!.desk('personalize', studioLang) },
              ]
            : []),
          { label: 'Widgets', labelAr: 'الأدوات', run: () => setWidgetsEditing(true) },
          { label: 'VYRON Studio', labelAr: 'استوديو VYRON', run: () => setMakerOpen(true) },
          { label: 'Marketplace', labelAr: 'المتجر', run: () => setMarketOpen(true) },
          { label: 'Workspaces', labelAr: 'مساحات العمل', run: () => setWorkspacesOpen(true) },
          { label: 'System & Backup', labelAr: 'النظام والنسخ', run: () => setSystemOpen(true) },
          { label: 'Settings', labelAr: 'الإعدادات', run: () => setStudioOpen(true) },
          ...(desktop ? [{ label: 'Show Windows desktop', labelAr: 'إظهار سطح مكتب ويندوز', run: () => void desktop!.hide() }, { label: 'Close (keep in tray)', labelAr: 'إغلاق (يبقى بجانب الساعة)', run: () => void desktop!.close() }] : []),
        ]}
      />

      {!homeOpen && webOpen && <AnimeWeb lang={studioLang === 'ar' ? 'ar' : 'en'} onNote={showToast} onClose={() => setWebOpen(false)} />}
      {!homeOpen && (
        <button
          type="button"
          data-help="home"
          onClick={() => setHomeOpen(true)}
          title={studioLang === 'ar' ? 'الواجهة الرئيسية' : 'Home dashboard'}
          aria-label={studioLang === 'ar' ? 'الواجهة الرئيسية' : 'Home dashboard'}
          className="vyron-glass vyron-text-primary fixed bottom-4 left-4 z-30 grid h-10 w-10 cursor-pointer place-items-center rounded-full opacity-60 transition-opacity hover:opacity-100 focus-visible:opacity-100"
        >
          <Home className="h-4 w-4" />
        </button>
      )}
      {homeOpen && (
        <HomeDashboard
          clock={{
            color: isLightBackdrop ? '#14161c' : '#f7f4ee',
            accent: activeTheme.accent,
            font: activeTheme.clockFont,
            weight: activeTheme.clockWeight,
            hour24: activeTheme.clockHour24,
            seconds: activeTheme.clockSeconds,
            dateStyle: activeTheme.clockDateStyle,
            timeZone: effectiveTimeZone,
            lang: studioLang === 'ar' ? 'ar' : 'en',
          }}
          prefs={homePrefs}
          onPrefs={setHomePrefs}
          isLight={isLightBackdrop}
          zone={zone}
          paused={paused}
          shown={shownClocks}
          recent={clockBox.current}
          alarm={activeTheme.alarmEnabled ? activeTheme.alarmTime.slice(0, 5) : ''}
          timerLeft={timerRunning ? `${Math.floor(timerSecondsLeft / 60)}:${String(timerSecondsLeft % 60).padStart(2, '0')}` : ''}
          weather={weather.mode === 'live' && weather.reading ? `${Math.round(weather.reading.temp)}°` : ''}
          openSections={openable.filter((g) => g.open).length}
          places={{
            clock: activeTheme.clockPosition === 'custom' && activeTheme.clockCustomPos
              ? { x: activeTheme.clockCustomPos.x / window.innerWidth, y: activeTheme.clockCustomPos.y / window.innerHeight }
              : { x: activeTheme.clockPosition === 'left' ? 0.21 : activeTheme.clockPosition === 'right' ? 0.79 : 0.5, y: 0.44 },
            widgets: shownClocks.length ? { x: 0.82, y: 0.7 } : undefined,
          }}
          onClose={closeHome}
          onZone={changeZone}
          onShowWidget={(kind) => leaveHome(() => showClock(kind))()}
          onHideWidgets={() => setClocksOpen(false)}
          onClockSettings={leaveHome(() => setClockSettingsOpen(true))}
          onLibrary={leaveHome(() => setOpenSection('windows'))}
          onThemes={leaveHome(() => setLooksOpen(true))}
          onSettings={leaveHome(() => setStudioOpen(true))}
          onCustomize={leaveHome(() => setClean(false))}
          onResume={desktop ? () => void desktop?.resume() : undefined}
        />
      )}

      <HelpTip lang={studioLang} />
      {looksOpen && (
        <LooksGallery
          lang={studioLang}
          activeId={activePresetId}
          clean={clean}
          onClean={setClean}
          iconAuto={iconAuto}
          onIconAuto={setIconAuto}
          onPick={(id) => {
            const before = theme;
            handleApplyPreset(id);
            showToast(studioLang === 'ar' ? 'تم تطبيق المظهر' : 'Look applied', () => setTheme(before));
          }}
          onClose={() => setLooksOpen(false)}
        />
      )}
      {helpOpen && <HelpDrawer lang={studioLang} onClose={() => setHelpOpen(false)} />}
      <input
        ref={presetInput}
        type="file"
        accept=".vyron"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void applyPresetFile(file);
        }}
      />

      {picked && <PictureEditor data={picked.data} windows={!!desktop?.windows} lang={studioLang} accent={activeTheme.accent} onUse={handleUsePicture} onClose={handleCancelPicture} />}

      <PinterestWallpaperHub
        open={wallpaperHubOpen}
        lang={studioLang}
        accent={activeTheme.accent}
        onAccent="#050913"
        activeWallpaperUrl={activeTheme.customWallpaperUrl}
        customWallpapers={customWallpapers}
        savedPinterestUser={pinterestUser}
        onSavePinterestUser={setPinterestUser}
        onApplyWallpaper={handleApplyCustomWallpaper}
        onSaveWallpaper={handleSaveCustomWallpaper}
        onDeleteWallpaper={handleDeleteCustomWallpaper}
        onToggleWallpaperTone={handleToggleCustomWallpaperTone}
        onClose={() => setWallpaperHubOpen(false)}
      />

      {/* Feedback & Undo Toast */}
      {toast && (
        <div
          className="vyron-mist-rail fixed top-[64px] left-1/2 z-65 flex -translate-x-1/2 items-center gap-3 rounded-full px-4 py-1.5 text-[11.5px] font-medium whitespace-nowrap"
        >
          <span>{toast.message}</span>
          {toast.onUndo && (
            <button
              type="button"
              onClick={() => {
                toast.onUndo?.();
                setToast(null);
              }}
              className="cursor-pointer font-semibold underline-offset-2 hover:underline"
              style={{ color: theme.accent }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </main>
  );
}
