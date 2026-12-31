import type { ClockDateStyle, ClockFont } from '../utils/clockFace';
import type { AiToolId, AppIconId } from '../components/AppIcons';

export type SurfaceMode = 'eclipse' | 'monolith' | 'titanium' | 'navy' | 'pitch' | 'frost';
export type DockPosition =
  | 'bottom'
  | 'left'
  | 'right'
  | 'top'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right';
export type WorkspaceZone = 'overview' | 'creative' | 'focus';
export type StudioLang = 'en' | 'ar';
export type GroupKind = 'apps' | 'files' | 'folders' | 'tools' | 'companion';
export type IconStyle = 'mono' | 'color';
export type IconShape = 'circle' | 'square' | 'triangle' | 'hexagon' | 'octagon';
export type ClockShape = 'signature' | 'circle' | 'square' | 'frameless';
export type ClockPosition = 'left' | 'center' | 'right' | 'custom';
export type BackgroundMode = 'wallpaper' | 'solid' | 'gradient';
export type DockArrangement = 'straight' | 'smile' | 'arch' | 'crescent';
export type ClockDisplayMode =
  | 'standard'
  | 'seconds'
  | 'analog'
  | 'alarm'
  | 'timer'
  | 'stopwatch';
export type AlarmToneType =
  | 'crystal'
  | 'horizon'
  | 'celestial'
  | 'pulse'
  | 'marimba'
  | 'zen';

export interface WindowPosition {
  x: number;
  y: number;
}

export interface AppItem {
  id: string;
  icon: AppIconId;
  label: string;
  zone: WorkspaceZone[];
  /** Installed program only: what to open, and its own icon. */
  target?: string;
  auto?: boolean;
  image?: string;
}

export interface FileItem {
  id: string;
  name: string;
  folder: string;
  ext: string;
  date: string;
  size: string;
  target?: string;
  /** The file's own picture or icon, in the installed program. */
  image?: string;
  auto?: boolean;
}

export interface FolderItem {
  id: string;
  name: string;
  count: number;
  tint: 'accent' | 'violet' | 'silver';
  target?: string;
  /** The file's own picture or icon, in the installed program. */
  image?: string;
  auto?: boolean;
}

export interface ToolItem {
  id: string;
  icon: AiToolId;
  name: string;
  desc: string;
  target?: string;
  auto?: boolean;
  image?: string;
}

export interface CompanionWidgets {
  timer: boolean;
  footprint: boolean;
  notes: boolean;
}

export interface DesktopGroup {
  id: string;
  kind: GroupKind;
  title: string;
  visible: boolean;
  position: WindowPosition;
  /** Kept open on the desktop with its items in view, and where. */
  open?: boolean;
  openAt?: WindowPosition;
  openSize?: { w: number; h: number };
  width: number;
  apps?: AppItem[];
  files?: FileItem[];
  folders?: FolderItem[];
  tools?: ToolItem[];
  widgets?: CompanionWidgets;
}

export interface DockAppItem {
  id: string;
  icon: AppIconId;
  label: string;
  /** This circle's own colour. */
  color?: string;
  /** The person's own small picture for this circle. */
  image?: string;
  /** Name written under the circle when names are shown. */
  short?: string;
  active?: boolean;
}

export interface VyronWallpaper {
  id: string;
  label: string;
  labelAr: string;
  url: string;
  isLight: boolean;
  fallbackGradient: string;
}

export interface VyronSurfaceTokens {
  id: SurfaceMode;
  label: string;
  labelAr: string;
  bgRgb: string;
  elevRgb: string;
  elevAlpha: number;
  text: string;
  muted: string;
  subtle: string;
  borderRgb: string;
  isLight: boolean;
}

export interface CustomWallpaper {
  id: string;
  url: string;
  fallbackUrl?: string;
  title: string;
  source: 'pinterest' | 'web' | 'upload';
  sourceUrl?: string;
  isLight?: boolean;
  createdAt: number;
}

export interface VyronTheme {
  accent: string;
  violet: string;
  surface: SurfaceMode;
  wallpaperId: string;
  customWallpaperUrl?: string;
  customWallpaperIsLight?: boolean;
  bgMode: BackgroundMode;
  bgColor: string;
  bgColor2: string;
  showBackground: boolean;
  iconStyle: IconStyle;
  iconShape: IconShape;
  iconSize: number;
  iconBgColor: string;
  iconGlyphColor: string;
  iconOpacity: number;
  clockThemeId?: string;
  clockMode: ClockDisplayMode;
  clockShape: ClockShape;
  clockColor: string;
  clockBgColor: string;
  clockBgOpacity: number;
  clockScale: number;
  clockPosition: ClockPosition;
  clockCustomPos?: WindowPosition;
  clockTimezone?: string;
  /** Open a section by resting the mouse on its circle, not only by clicking. */
  sectionHover?: boolean;
  appearance?: 'dark' | 'light';
  uiFont?: 'default' | 'system' | 'serif' | 'mono';
  alarmEnabled: boolean;
  alarmTime: string;
  alarmTone: AlarmToneType;
  showClockButton: boolean;
  /** The main clock takes its colours from the desktop. */
  clockAutoColors: boolean;
  /** 0 keeps the clock as light as the wallpaper allows; 100 makes it stand out most. */
  clockClarity: number;
  clockSeconds: boolean;
  /** The signature clock's own settings. */
  clockHour24: boolean;
  clockDateStyle: ClockDateStyle;
  clockFont: ClockFont;
  clockWeight: number;
  clockHidden: boolean;
  timerDurationSec: number;
  timerTone: AlarmToneType;
  layoutLocked: boolean;
  dockCustomPos?: WindowPosition;
  dockRailPos?: number;
  logoCustomPos?: WindowPosition;
  /** Top-left brand: everything, the emblem alone, or nothing. Unset means everything. */
  brandingMode?: 'auto' | 'full' | 'emblem' | 'hidden';
  dockArrangement: DockArrangement;
  opacity: number;
  blur: number;
  borderAlpha: number;
  shadowAlpha: number;
  radius: number;
  dockScale: number;
  dockGap: number;
  dockPosition: DockPosition;
  dockRotation: number;
  dockCurve: number;
}

export interface ClockThemePreset {
  id: string;
  label: string;
  labelAr: string;
  clockShape: ClockShape;
  clockColor: string;
  clockBgColor: string;
  clockBgOpacity: number;
  accentHint: string;
  previewBg: string;
}

export interface VyronChromeVisibility {
  topBar: boolean;
  dock: boolean;
  taskbar: boolean;
  launcher: boolean;
}

export interface VyronPreset {
  id: string;
  label: string;
  labelAr: string;
  swatch: string;
  secondary: string;
  theme: Omit<
    VyronTheme,
    | 'clockMode'
    | 'alarmEnabled'
    | 'alarmTime'
    | 'alarmTone'
    | 'showClockButton'
    | 'clockAutoColors'
    | 'clockClarity'
    | 'clockSeconds'
    | 'clockHour24'
    | 'clockDateStyle'
    | 'clockFont'
    | 'clockWeight'
    | 'clockHidden'
    | 'timerDurationSec'
    | 'timerTone'
    | 'layoutLocked'
    | 'dockArrangement'
    | 'showBackground'
    | 'dockRotation'
    | 'dockCurve'
  > &
    Partial<
      Pick<
        VyronTheme,
        | 'clockMode'
        | 'alarmEnabled'
        | 'alarmTime'
        | 'alarmTone'
        | 'showClockButton'
        | 'clockAutoColors'
    | 'clockClarity'
    | 'clockSeconds'
    | 'clockHour24'
    | 'clockDateStyle'
    | 'clockFont'
    | 'clockWeight'
    | 'clockHidden'
        | 'timerDurationSec'
        | 'timerTone'
        | 'layoutLocked'
        | 'dockArrangement'
        | 'showBackground'
        | 'dockRotation'
        | 'dockCurve'
      >
    >;
}

export const APP_CATALOG: { icon: AppIconId; label: string; zone: WorkspaceZone[] }[] = [
  { icon: 'vscode', label: 'Studio Code', zone: ['overview', 'creative', 'focus'] },
  { icon: 'figma', label: 'Figma', zone: ['overview', 'creative'] },
  { icon: 'photoshop', label: 'Photoshop', zone: ['overview', 'creative'] },
  { icon: 'notion', label: 'Notion', zone: ['overview', 'focus'] },
  { icon: 'browser', label: 'Arc Browser', zone: ['overview', 'focus'] },
  { icon: 'terminal', label: 'Terminal', zone: ['overview', 'creative'] },
  { icon: 'obsidian', label: 'Obsidian', zone: ['overview', 'focus'] },
  { icon: 'blender', label: 'Blender', zone: ['overview', 'creative'] },
  { icon: 'mail', label: 'Mail', zone: ['overview', 'focus'] },
  { icon: 'music', label: 'Music', zone: ['overview', 'focus'] },
  { icon: 'video', label: 'Video Studio', zone: ['overview', 'creative'] },
  { icon: 'files', label: 'File Explorer', zone: ['overview', 'focus', 'creative'] },
  { icon: 'security', label: 'Security Vault', zone: ['overview', 'focus'] },
];

export const TOOL_CATALOG: { icon: AiToolId; name: string; desc: string }[] = [
  { icon: 'summarize', name: 'Summarize', desc: 'Digest PDFs & notes' },
  { icon: 'enhance', name: 'Image Enhance', desc: 'Clean & upscale art' },
  { icon: 'code', name: 'Code Assist', desc: 'Refactor & review' },
  { icon: 'voice', name: 'Voice Notes', desc: 'Transcribe ideas' },
  { icon: 'search', name: 'Smart Find', desc: 'Locate any file' },
  { icon: 'draft', name: 'Quick Draft', desc: 'Polish emails & docs' },
];

export const DEFAULT_DOCK_APPS: DockAppItem[] = [
  { id: 'd-files', icon: 'files', label: 'File Explorer', active: true },
  { id: 'd-browser', icon: 'browser', label: 'Arc Browser', active: true },
  { id: 'd-vscode', icon: 'vscode', label: 'Studio Code', active: true },
  { id: 'd-figma', icon: 'figma', label: 'Figma' },
  { id: 'd-mail', icon: 'mail', label: 'Mail' },
  { id: 'd-music', icon: 'music', label: 'Music' },
  { id: 'd-terminal', icon: 'terminal', label: 'Terminal' },
];

/**
 * 2050 Orbital Horizon Constellation:
 * Places each desktop group as a calm floating orbital node along a wide
 * ellipse around the central Horizon Core clock & eclipse sculpture.
 */
export function createDefaultGroups(_studioOpen = false): DesktopGroup[] {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 820;
  const cx = vw / 2;
  const cy = Math.max(255, vh * 0.44);
  const rx = Math.min(410, Math.max(230, vw * 0.285));
  const ry = Math.min(185, Math.max(125, vh * 0.23));

  const atAngle = (deg: number, offsetX = 0, offsetY = 0) => {
    const rad = (deg * Math.PI) / 180;
    return {
      x: Math.round(cx + rx * Math.cos(rad) - 72 + offsetX),
      y: Math.round(cy + ry * Math.sin(rad) - 24 + offsetY),
    };
  };

  return [
    {
      id: 'grp-apps',
      kind: 'apps',
      title: 'Applications',
      visible: true,
      position: atAngle(-155),
      width: 316,
      apps: APP_CATALOG.slice(0, 8).map((a, i) => ({
        id: `app-${i}`,
        icon: a.icon,
        label: a.label,
        zone: a.zone,
      })),
    },
    {
      id: 'grp-folders',
      kind: 'folders',
      title: 'Folders',
      visible: true,
      position: atAngle(152),
      width: 312,
      folders: [
        { id: 'fld-1', name: 'Active Projects', count: 14, tint: 'silver' },
        { id: 'fld-2', name: 'Design Assets', count: 86, tint: 'accent' },
        { id: 'fld-3', name: 'Deliverables', count: 23, tint: 'silver' },
        { id: 'fld-4', name: 'Documents', count: 41, tint: 'silver' },
      ],
    },
    {
      id: 'grp-tools',
      kind: 'tools',
      title: 'AI Tools',
      visible: true,
      position: atAngle(28),
      width: 300,
      tools: TOOL_CATALOG.slice(0, 4).map((t, i) => ({
        id: `tool-${i}`,
        icon: t.icon,
        name: t.name,
        desc: t.desc,
      })),
    },
    {
      id: 'grp-files',
      kind: 'files',
      title: 'Files',
      visible: true,
      position: atAngle(-25),
      width: 326,
      files: [
        {
          id: 'f-1',
          name: 'VYRON_Eclipse_Spec.fig',
          folder: 'Design Assets',
          ext: 'fig',
          date: '09:42',
          size: '14.8 MB',
        },
        {
          id: 'f-2',
          name: 'Desktop_Architecture.pdf',
          folder: 'Active Projects',
          ext: 'pdf',
          date: '08:15',
          size: '3.2 MB',
        },
        {
          id: 'f-3',
          name: 'OpticalGlassSystem.tsx',
          folder: 'Source',
          ext: 'tsx',
          date: 'Yesterday',
          size: '28 KB',
        },
        {
          id: 'f-4',
          name: 'Release_Roadmap_Q1.xlsx',
          folder: 'Deliverables',
          ext: 'xlsx',
          date: 'Dec 21',
          size: '1.4 MB',
        },
      ],
    },
    {
      id: 'grp-companion',
      kind: 'companion',
      title: 'Focus',
      visible: true,
      position: atAngle(-90, 0, -48),
      width: 286,
      widgets: {
        timer: true,
        footprint: true,
        notes: true,
      },
    },
  ];
}

export const WALLPAPERS: VyronWallpaper[] = [
  {
    id: 'eclipse',
    label: 'Eclipse 2050',
    labelAr: 'كسوف 2050',
    url: '/src/assets/images/vyron_wall_eclipse_2050_1798168042582.jpg',
    isLight: false,
    fallbackGradient:
      'radial-gradient(circle at 50% 62%, rgba(232,216,190,0.22), transparent 46%), linear-gradient(180deg, #0b0d11 0%, #050608 100%)',
  },
  {
    id: 'apex',
    label: 'Apex Ring',
    labelAr: 'حلقة البلاتين',
    url: '/src/assets/images/vyron_wall_apex_2050_1798168041053.jpg',
    isLight: false,
    fallbackGradient:
      'radial-gradient(circle at 66% 24%, rgba(220,232,255,0.18), transparent 44%), linear-gradient(180deg, #0a0c10 0%, #040507 100%)',
  },
  {
    id: 'monolith',
    label: 'Monolith Chamber',
    labelAr: 'مونوليث',
    url: '/src/assets/images/vyron_wall_monolith_2050_1798167697628.jpg',
    isLight: false,
    fallbackGradient:
      'radial-gradient(circle at 68% 12%, rgba(219,232,255,0.16), transparent 45%), linear-gradient(180deg, #0b0d12 0%, #050608 100%)',
  },
  {
    id: 'titanium',
    label: 'Champagne Blades',
    labelAr: 'تيتانيوم شامبانيا',
    url: '/src/assets/images/vyron_wall_titanium_2050_1798167699031.jpg',
    isLight: false,
    fallbackGradient:
      'radial-gradient(circle at 50% 45%, rgba(216,195,165,0.16), transparent 55%), linear-gradient(135deg, #12100e 0%, #080706 100%)',
  },
  {
    id: 'navy2050',
    label: 'Horizon Navy',
    labelAr: 'أفق كحلي',
    url: '/src/assets/images/vyron_wall_navy_2050_1798104386706.jpg',
    isLight: false,
    fallbackGradient:
      'linear-gradient(135deg, #060c18 0%, #0d1629 52%, #070b14 100%)',
  },
  {
    id: 'daylight',
    label: 'Porcelain Mist',
    labelAr: 'ضباب البورسلان',
    url: '/src/assets/images/vyron_wall_daylight_1798101363178.jpg',
    isLight: true,
    fallbackGradient:
      'linear-gradient(135deg, #edf2f7 0%, #dbe7f2 55%, #f4f6f9 100%)',
  },
  {
    id: 'anime-sakura',
    label: 'Anime · Sakura Night',
    labelAr: 'أنمي · ليلة الساكورا',
    url: '/src/assets/images/vyron_anime_sakura.jpg',
    isLight: false,
    fallbackGradient: 'linear-gradient(180deg, #0d0b24 0%, #33205a 100%)',
  },
  {
    id: 'anime-neon',
    label: 'Anime · Neon Rain',
    labelAr: 'أنمي · مطر النيون',
    url: '/src/assets/images/vyron_anime_neon.jpg',
    isLight: false,
    fallbackGradient: 'linear-gradient(180deg, #070a24 0%, #2b1a5e 100%)',
  },
  {
    id: 'anime-summer',
    label: 'Anime · Summer Sky',
    labelAr: 'أنمي · سماء الصيف',
    url: '/src/assets/images/vyron_anime_summer.jpg',
    isLight: false,
    fallbackGradient: 'linear-gradient(180deg, #1d5fbf 0%, #57a8ee 100%)',
  },
  {
    id: 'anime-torii',
    label: 'Anime · Torii Sunset',
    labelAr: 'أنمي · غروب التوري',
    url: '/src/assets/images/vyron_anime_torii.jpg',
    isLight: false,
    fallbackGradient: 'linear-gradient(180deg, #2b1c55 0%, #a8467a 100%)',
  },
  {
    id: 'calm-moonlake',
    label: 'Calm · Moon Lake',
    labelAr: 'هادئ · بحيرة القمر',
    url: '/src/assets/images/vyron_calm_moonlake.jpg',
    isLight: false,
    fallbackGradient: 'linear-gradient(180deg, #070b1f 0%, #3d5c94 100%)',
  },
  {
    id: 'calm-sakurapond',
    label: 'Calm · Sakura Dusk',
    labelAr: 'هادئ · غروب الساكورا',
    url: '/src/assets/images/vyron_calm_sakurapond.jpg',
    isLight: false,
    fallbackGradient: 'linear-gradient(180deg, #1a1438 0%, #b0628c 100%)',
  },
  {
    id: 'calm-aurora',
    label: 'Calm · Aurora Forest',
    labelAr: 'هادئ · غابة الشفق',
    url: '/src/assets/images/vyron_calm_aurora.jpg',
    isLight: false,
    fallbackGradient: 'linear-gradient(180deg, #030817 0%, #16475a 100%)',
  },
  {
    id: 'calm-cloudsea',
    label: 'Calm · Sea of Clouds',
    labelAr: 'هادئ · بحر الغيوم',
    url: '/src/assets/images/vyron_calm_cloudsea.jpg',
    isLight: false,
    fallbackGradient: 'linear-gradient(180deg, #2c3f78 0%, #e6a6a4 100%)',
  },
  {
    id: 'calm-starhill',
    label: 'Calm · Starry Hill',
    labelAr: 'هادئ · تل النجوم',
    url: '/src/assets/images/vyron_calm_starhill.jpg',
    isLight: false,
    fallbackGradient: 'linear-gradient(180deg, #05061a 0%, #3d3570 100%)',
  },
];

export const ALBUM_ART_URL = '/src/assets/images/vyron_album_horizon_1798101363840.jpg';

export const SURFACES: Record<SurfaceMode, VyronSurfaceTokens> = {
  eclipse: {
    id: 'eclipse',
    label: 'Obsidian',
    labelAr: 'أوبسيديان',
    bgRgb: '9, 10, 13',
    elevRgb: '245, 240, 232',
    elevAlpha: 0.042,
    text: '#f5f3ef',
    muted: '#a6a4a0',
    subtle: '#706d68',
    borderRgb: '255, 248, 236',
    isLight: false,
  },
  monolith: {
    id: 'monolith',
    label: 'Platinum',
    labelAr: 'بلاتينيوم',
    bgRgb: '10, 12, 16',
    elevRgb: '235, 241, 250',
    elevAlpha: 0.048,
    text: '#f3f6fa',
    muted: '#9ca7b8',
    subtle: '#687385',
    borderRgb: '255, 255, 255',
    isLight: false,
  },
  titanium: {
    id: 'titanium',
    label: 'Titanium',
    labelAr: 'تيتانيوم',
    bgRgb: '18, 16, 14',
    elevRgb: '245, 232, 214',
    elevAlpha: 0.05,
    text: '#f6f2ec',
    muted: '#b2a899',
    subtle: '#7d7466',
    borderRgb: '245, 228, 204',
    isLight: false,
  },
  navy: {
    id: 'navy',
    label: 'Navy Glass',
    labelAr: 'كحلي زجاجي',
    bgRgb: '10, 17, 30',
    elevRgb: '215, 228, 250',
    elevAlpha: 0.052,
    text: '#eef3fb',
    muted: '#a1b0c9',
    subtle: '#6e809e',
    borderRgb: '210, 225, 255',
    isLight: false,
  },
  pitch: {
    id: 'pitch',
    label: 'Carbon',
    labelAr: 'كاربون',
    bgRgb: '6, 6, 8',
    elevRgb: '255, 255, 255',
    elevAlpha: 0.04,
    text: '#fafafa',
    muted: '#a1a1aa',
    subtle: '#71717a',
    borderRgb: '255, 255, 255',
    isLight: false,
  },
  frost: {
    id: 'frost',
    label: 'Porcelain',
    labelAr: 'فاتح مصنفر',
    bgRgb: '246, 248, 251',
    elevRgb: '15, 23, 42',
    elevAlpha: 0.042,
    text: '#0f172a',
    muted: '#475569',
    subtle: '#64748b',
    borderRgb: '15, 23, 42',
    isLight: true,
  },
};

export const ACCENT_SWATCHES = [
  { hex: '#e8d8be', name: 'Eclipse Champagne' },
  { hex: '#dce8ff', name: 'Liquid Platinum' },
  { hex: '#e2e8f0', name: 'Glacier Silver' },
  { hex: '#d8c3a5', name: 'Brushed Bronze' },
  { hex: '#38bdf8', name: 'Optical Cyan' },
  { hex: '#0f172a', name: 'Deep Ink' },
];

export const VIOLET_SWATCHES = [
  { hex: '#9ba3af', name: 'Raw Titanium' },
  { hex: '#a89274', name: 'Warm Bronze' },
  { hex: '#64748b', name: 'Slate Alloy' },
  { hex: '#8b5cf6', name: 'Subtle Violet' },
];

export const FREE_COLOR_SWATCHES = [
  { hex: '#090a0d', name: 'Obsidian Black' },
  { hex: '#1e293b', name: 'Deep Slate' },
  { hex: '#efe2cc', name: 'Champagne' },
  { hex: '#dce8ff', name: 'Ice Platinum' },
  { hex: '#f7f4ee', name: 'Pure Ivory' },
  { hex: '#38bdf8', name: 'Optical Cyan' },
  { hex: '#a78bfa', name: 'Soft Violet' },
  { hex: '#e11d48', name: 'Crimson' },
];

export const BG_COLOR_SWATCHES = [
  { hex: '#050913', name: 'Void Navy' },
  { hex: '#0b1b33', name: 'URUK Blue' },
  { hex: '#07080a', name: 'Pure Obsidian' },
  { hex: '#071a16', name: 'Deep Emerald' },
  { hex: '#160d1c', name: 'Royal Plum' },
  { hex: '#1b1113', name: 'Rose Graphite' },
  { hex: '#1c150c', name: 'Smoked Amber' },
  { hex: '#eef3f8', name: 'Porcelain Mist' },
];

export const CLOCK_THEMES: ClockThemePreset[] = [
  {
    id: 'eclipse-ring',
    label: 'Eclipse Halo',
    labelAr: 'هالة الكسوف',
    clockShape: 'circle',
    clockColor: '#f7f4ee',
    clockBgColor: '#090a0d',
    clockBgOpacity: 0,
    accentHint: '#efe2cc',
    previewBg: 'radial-gradient(circle at 50% 40%, #26221c, #090a0d)',
  },
  {
    id: 'uruk-blue',
    label: 'URUK Arc-7',
    labelAr: 'أوروك أزرق',
    clockShape: 'circle',
    clockColor: '#f5f7fa',
    clockBgColor: '#0b1b33',
    clockBgOpacity: 48,
    accentHint: '#2f8cff',
    previewBg: 'radial-gradient(circle at 50% 25%, #1d4ed8 0%, #0b1b33 55%, #050913 100%)',
  },
  {
    id: 'obsidian-card',
    label: 'Obsidian Cube',
    labelAr: 'مربع أوبسيديان',
    clockShape: 'square',
    clockColor: '#f8fafc',
    clockBgColor: '#090a0e',
    clockBgOpacity: 62,
    accentHint: '#cbd5e1',
    previewBg: 'linear-gradient(145deg, #17191f 0%, #07080b 100%)',
  },
  {
    id: 'chronograph',
    label: 'Titanium Chrono',
    labelAr: 'تيتانيوم كرونو',
    clockShape: 'circle',
    clockColor: '#dce8ff',
    clockBgColor: '#111622',
    clockBgOpacity: 36,
    accentHint: '#93c5fd',
    previewBg: 'radial-gradient(circle at 35% 30%, #334155, #0f172a)',
  },
  {
    id: 'royal-gold',
    label: 'Sovereign Gold',
    labelAr: 'ذهبي ملكي',
    clockShape: 'circle',
    clockColor: '#f3e5c3',
    clockBgColor: '#141009',
    clockBgOpacity: 44,
    accentHint: '#e5c16c',
    previewBg: 'radial-gradient(circle at 50% 30%, #3b2d14, #0d0a05)',
  },
  {
    id: 'neon-pulse',
    label: 'Optical Cyan',
    labelAr: 'سيان ضوئي',
    clockShape: 'frameless',
    clockColor: '#7dd3fc',
    clockBgColor: '#051524',
    clockBgOpacity: 0,
    accentHint: '#38bdf8',
    previewBg: 'radial-gradient(circle at 50% 50%, #0c4a6e, #040b14)',
  },
  {
    id: 'minimal-air',
    label: 'Pure Air',
    labelAr: 'شفافة نقية',
    clockShape: 'frameless',
    clockColor: '#ffffff',
    clockBgColor: '#000000',
    clockBgOpacity: 0,
    accentHint: '#e2e8f0',
    previewBg: 'linear-gradient(135deg, #27272a, #09090b)',
  },
  {
    id: 'porcelain-day',
    label: 'Porcelain Card',
    labelAr: 'بورسلان فاتح',
    clockShape: 'square',
    clockColor: '#0f172a',
    clockBgColor: '#f5f7fa',
    clockBgOpacity: 74,
    accentHint: '#0284c7',
    previewBg: 'linear-gradient(145deg, #ffffff 0%, #dbe7f4 100%)',
  },
];

export const PRESETS: VyronPreset[] = [
  {
    id: 'eclipse',
    label: 'Eclipse 2050',
    labelAr: 'كسوف 2050',
    swatch: '#efe2cc',
    secondary: '#9ea6b3',
    theme: {
      accent: '#efe2cc',
      violet: '#9ea6b3',
      surface: 'eclipse',
      wallpaperId: 'eclipse',
      bgMode: 'wallpaper',
      bgColor: '#090a0d',
      bgColor2: '#1a1815',
      iconStyle: 'mono',
      iconShape: 'circle',
      iconSize: 46,
      iconBgColor: '#1a1815',
      iconGlyphColor: '#f8f4ed',
      iconOpacity: 72,
      clockThemeId: 'eclipse-ring',
      clockShape: 'circle',
      clockColor: '#f7f4ee',
      clockBgColor: '#090a0d',
      clockBgOpacity: 0,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 42,
      blur: 40,
      borderAlpha: 14,
      shadowAlpha: 58,
      radius: 26,
      dockScale: 100,
      dockGap: 10,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'uruk-arc',
    label: 'URUK Arc-7',
    labelAr: 'أوروك أرك-7',
    swatch: '#2f8cff',
    secondary: '#c8d0dc',
    theme: {
      accent: '#2f8cff',
      violet: '#c8d0dc',
      surface: 'navy',
      wallpaperId: 'navy2050',
      bgMode: 'gradient',
      bgColor: '#050913',
      bgColor2: '#0b254a',
      iconStyle: 'mono',
      iconShape: 'octagon',
      iconSize: 46,
      iconBgColor: '#091426',
      iconGlyphColor: '#f5f7fa',
      iconOpacity: 82,
      clockThemeId: 'uruk-blue',
      clockShape: 'circle',
      clockColor: '#f5f7fa',
      clockBgColor: '#0b1b33',
      clockBgOpacity: 44,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 52,
      blur: 36,
      borderAlpha: 18,
      shadowAlpha: 62,
      radius: 22,
      dockScale: 100,
      dockGap: 10,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'apex',
    label: 'Apex Platinum',
    labelAr: 'أبيكس بلاتين',
    swatch: '#dce8ff',
    secondary: '#64748b',
    theme: {
      accent: '#dce8ff',
      violet: '#8b95a7',
      surface: 'monolith',
      wallpaperId: 'apex',
      bgMode: 'wallpaper',
      bgColor: '#0a0c10',
      bgColor2: '#1c2432',
      iconStyle: 'mono',
      iconShape: 'circle',
      iconSize: 46,
      iconBgColor: '#131720',
      iconGlyphColor: '#f1f5f9',
      iconOpacity: 72,
      clockThemeId: 'chronograph',
      clockShape: 'circle',
      clockColor: '#f3f6fa',
      clockBgColor: '#0a0c10',
      clockBgOpacity: 0,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 46,
      blur: 34,
      borderAlpha: 14,
      shadowAlpha: 60,
      radius: 20,
      dockScale: 100,
      dockGap: 8,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'champagne',
    label: 'Champagne Blades',
    labelAr: 'تيتانيوم شامبانيا',
    swatch: '#d8c3a5',
    secondary: '#6b5c49',
    theme: {
      accent: '#d8c3a5',
      violet: '#a89274',
      surface: 'titanium',
      wallpaperId: 'titanium',
      bgMode: 'wallpaper',
      bgColor: '#12100d',
      bgColor2: '#2c2319',
      iconStyle: 'mono',
      iconShape: 'hexagon',
      iconSize: 46,
      iconBgColor: '#1d1914',
      iconGlyphColor: '#f6ede0',
      iconOpacity: 76,
      clockThemeId: 'royal-gold',
      clockShape: 'circle',
      clockColor: '#f6f2ec',
      clockBgColor: '#12100d',
      clockBgOpacity: 18,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 54,
      blur: 32,
      borderAlpha: 15,
      shadowAlpha: 62,
      radius: 18,
      dockScale: 100,
      dockGap: 8,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'horizon',
    label: 'Navy Optical',
    labelAr: 'كحلي بصري',
    swatch: '#38bdf8',
    secondary: '#8b5cf6',
    theme: {
      accent: '#38bdf8',
      violet: '#8b5cf6',
      surface: 'navy',
      wallpaperId: 'navy2050',
      bgMode: 'wallpaper',
      bgColor: '#060c18',
      bgColor2: '#112240',
      iconStyle: 'color',
      iconShape: 'square',
      iconSize: 46,
      iconBgColor: '#0e172a',
      iconGlyphColor: '#e2e8f0',
      iconOpacity: 95,
      clockThemeId: 'neon-pulse',
      clockShape: 'circle',
      clockColor: '#eef3fb',
      clockBgColor: '#0a111e',
      clockBgOpacity: 20,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 56,
      blur: 28,
      borderAlpha: 14,
      shadowAlpha: 50,
      radius: 18,
      dockScale: 100,
      dockGap: 8,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'emerald-obsidian',
    label: 'Emerald Obsidian',
    labelAr: 'زمرد أوبسيديان',
    swatch: '#34d399',
    secondary: '#e5c994',
    theme: {
      accent: '#34d399',
      violet: '#e5c994',
      surface: 'eclipse',
      wallpaperId: 'eclipse',
      bgMode: 'gradient',
      bgColor: '#040d0b',
      bgColor2: '#0d3128',
      iconStyle: 'mono',
      iconShape: 'hexagon',
      iconSize: 46,
      iconBgColor: '#071b16',
      iconGlyphColor: '#e9fff6',
      iconOpacity: 80,
      clockThemeId: 'eclipse-ring',
      clockShape: 'circle',
      clockColor: '#ecfdf5',
      clockBgColor: '#051511',
      clockBgOpacity: 32,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 48,
      blur: 36,
      borderAlpha: 16,
      shadowAlpha: 60,
      radius: 22,
      dockScale: 100,
      dockGap: 10,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'royal-plum',
    label: 'Velvet Amethyst',
    labelAr: 'جمشت مخملي',
    swatch: '#c4b5fd',
    secondary: '#e2e8f0',
    theme: {
      accent: '#c4b5fd',
      violet: '#e2e8f0',
      surface: 'pitch',
      wallpaperId: 'monolith',
      bgMode: 'gradient',
      bgColor: '#09060e',
      bgColor2: '#27153a',
      iconStyle: 'mono',
      iconShape: 'triangle',
      iconSize: 48,
      iconBgColor: '#191024',
      iconGlyphColor: '#f5f3ff',
      iconOpacity: 82,
      clockThemeId: 'obsidian-card',
      clockShape: 'circle',
      clockColor: '#f5f3ff',
      clockBgColor: '#120b1b',
      clockBgOpacity: 28,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 48,
      blur: 36,
      borderAlpha: 15,
      shadowAlpha: 62,
      radius: 24,
      dockScale: 100,
      dockGap: -4,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'rose-quartz',
    label: 'Rose Titanium',
    labelAr: 'تيتانيوم وردي',
    swatch: '#f2c6c2',
    secondary: '#c9a39b',
    theme: {
      accent: '#f2c6c2',
      violet: '#c9a39b',
      surface: 'titanium',
      wallpaperId: 'titanium',
      bgMode: 'gradient',
      bgColor: '#0e090a',
      bgColor2: '#2c191e',
      iconStyle: 'mono',
      iconShape: 'circle',
      iconSize: 46,
      iconBgColor: '#1e1315',
      iconGlyphColor: '#fdf2f1',
      iconOpacity: 76,
      clockThemeId: 'eclipse-ring',
      clockShape: 'circle',
      clockColor: '#fff1f0',
      clockBgColor: '#160d0f',
      clockBgOpacity: 26,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 50,
      blur: 34,
      borderAlpha: 16,
      shadowAlpha: 56,
      radius: 24,
      dockScale: 100,
      dockGap: 10,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'solar-amber',
    label: 'Solar Obsidian',
    labelAr: 'عنبر ليلي',
    swatch: '#f59e0b',
    secondary: '#fef3c7',
    theme: {
      accent: '#f59e0b',
      violet: '#e5c16c',
      surface: 'pitch',
      wallpaperId: 'eclipse',
      bgMode: 'gradient',
      bgColor: '#080705',
      bgColor2: '#2a1b08',
      iconStyle: 'mono',
      iconShape: 'octagon',
      iconSize: 46,
      iconBgColor: '#181209',
      iconGlyphColor: '#fffbeb',
      iconOpacity: 82,
      clockThemeId: 'royal-gold',
      clockShape: 'square',
      clockColor: '#fef3c7',
      clockBgColor: '#120d06',
      clockBgOpacity: 46,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 50,
      blur: 34,
      borderAlpha: 16,
      shadowAlpha: 64,
      radius: 20,
      dockScale: 100,
      dockGap: 10,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'arctic-glass',
    label: 'Arctic Sapphire',
    labelAr: 'ياقوت جليدي',
    swatch: '#0284c7',
    secondary: '#1e293b',
    theme: {
      accent: '#0284c7',
      violet: '#475569',
      surface: 'frost',
      wallpaperId: 'daylight',
      bgMode: 'gradient',
      bgColor: '#eef5fc',
      bgColor2: '#bfd9f2',
      iconStyle: 'mono',
      iconShape: 'circle',
      iconSize: 46,
      iconBgColor: '#f8fbff',
      iconGlyphColor: '#0f172a',
      iconOpacity: 86,
      clockThemeId: 'porcelain-day',
      clockShape: 'circle',
      clockColor: '#0f172a',
      clockBgColor: '#ffffff',
      clockBgOpacity: 50,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 72,
      blur: 30,
      borderAlpha: 14,
      shadowAlpha: 16,
      radius: 22,
      dockScale: 100,
      dockGap: 10,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'jade-porcelain',
    label: 'Jade Porcelain',
    labelAr: 'يشم بورسلان',
    swatch: '#0f766e',
    secondary: '#334155',
    theme: {
      accent: '#0f766e',
      violet: '#475569',
      surface: 'frost',
      wallpaperId: 'daylight',
      bgMode: 'gradient',
      bgColor: '#edf5f2',
      bgColor2: '#c1dfd4',
      iconStyle: 'mono',
      iconShape: 'hexagon',
      iconSize: 46,
      iconBgColor: '#f4fbf8',
      iconGlyphColor: '#134e4a',
      iconOpacity: 88,
      clockThemeId: 'porcelain-day',
      clockShape: 'square',
      clockColor: '#134e4a',
      clockBgColor: '#ffffff',
      clockBgOpacity: 58,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 72,
      blur: 30,
      borderAlpha: 14,
      shadowAlpha: 16,
      radius: 22,
      dockScale: 100,
      dockGap: 10,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'frost',
    label: 'Porcelain Daylight',
    labelAr: 'نهاري مصنفر',
    swatch: '#0f172a',
    secondary: '#64748b',
    theme: {
      accent: '#0f172a',
      violet: '#64748b',
      surface: 'frost',
      wallpaperId: 'daylight',
      bgMode: 'wallpaper',
      bgColor: '#edf2f7',
      bgColor2: '#d5e0ec',
      iconStyle: 'mono',
      iconShape: 'circle',
      iconSize: 46,
      iconBgColor: '#eef2f6',
      iconGlyphColor: '#0f172a',
      iconOpacity: 82,
      clockThemeId: 'porcelain-day',
      clockShape: 'circle',
      clockColor: '#0f172a',
      clockBgColor: '#ffffff',
      clockBgOpacity: 32,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 68,
      blur: 28,
      borderAlpha: 12,
      shadowAlpha: 14,
      radius: 20,
      dockScale: 100,
      dockGap: 8,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'anime-sakura',
    label: 'Anime · Sakura Night',
    labelAr: 'أنمي · ليلة الساكورا',
    swatch: '#ff9ec4',
    secondary: '#a678ff',
    theme: {
      accent: '#ff9ec4',
      violet: '#a678ff',
      surface: 'eclipse',
      wallpaperId: 'anime-sakura',
      bgMode: 'wallpaper',
      bgColor: '#0d0b24',
      bgColor2: '#33205a',
      iconStyle: 'mono',
      iconShape: 'circle',
      iconSize: 46,
      iconBgColor: '#2a1a44',
      iconGlyphColor: '#ffffff',
      iconOpacity: 80,
      clockThemeId: 'eclipse-ring',
      clockShape: 'signature',
      clockColor: '#ffffff',
      clockBgColor: '#2a1a44',
      clockBgOpacity: 0,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 64,
      blur: 30,
      borderAlpha: 14,
      shadowAlpha: 34,
      radius: 22,
      dockScale: 100,
      dockGap: 8,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'anime-neon',
    label: 'Anime · Neon Rain',
    labelAr: 'أنمي · مطر النيون',
    swatch: '#36e0ff',
    secondary: '#ff4fa3',
    theme: {
      accent: '#36e0ff',
      violet: '#ff4fa3',
      surface: 'eclipse',
      wallpaperId: 'anime-neon',
      bgMode: 'wallpaper',
      bgColor: '#070a24',
      bgColor2: '#2b1a5e',
      iconStyle: 'mono',
      iconShape: 'circle',
      iconSize: 46,
      iconBgColor: '#141033',
      iconGlyphColor: '#ffffff',
      iconOpacity: 80,
      clockThemeId: 'eclipse-ring',
      clockShape: 'signature',
      clockColor: '#ffffff',
      clockBgColor: '#141033',
      clockBgOpacity: 0,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 64,
      blur: 30,
      borderAlpha: 14,
      shadowAlpha: 34,
      radius: 22,
      dockScale: 100,
      dockGap: 8,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'anime-summer',
    label: 'Anime · Summer Sky',
    labelAr: 'أنمي · سماء الصيف',
    swatch: '#ffe08a',
    secondary: '#57a8ee',
    theme: {
      accent: '#ffe08a',
      violet: '#57a8ee',
      surface: 'eclipse',
      wallpaperId: 'anime-summer',
      bgMode: 'wallpaper',
      bgColor: '#1d5fbf',
      bgColor2: '#57a8ee',
      iconStyle: 'mono',
      iconShape: 'circle',
      iconSize: 46,
      iconBgColor: '#143a5e',
      iconGlyphColor: '#ffffff',
      iconOpacity: 80,
      clockThemeId: 'eclipse-ring',
      clockShape: 'signature',
      clockColor: '#ffffff',
      clockBgColor: '#143a5e',
      clockBgOpacity: 0,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 64,
      blur: 30,
      borderAlpha: 14,
      shadowAlpha: 34,
      radius: 22,
      dockScale: 100,
      dockGap: 8,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'anime-torii',
    label: 'Anime · Torii Sunset',
    labelAr: 'أنمي · غروب التوري',
    swatch: '#ffc27d',
    secondary: '#ff6f91',
    theme: {
      accent: '#ffc27d',
      violet: '#ff6f91',
      surface: 'eclipse',
      wallpaperId: 'anime-torii',
      bgMode: 'wallpaper',
      bgColor: '#2b1c55',
      bgColor2: '#a8467a',
      iconStyle: 'mono',
      iconShape: 'circle',
      iconSize: 46,
      iconBgColor: '#2a1238',
      iconGlyphColor: '#ffffff',
      iconOpacity: 80,
      clockThemeId: 'eclipse-ring',
      clockShape: 'signature',
      clockColor: '#ffffff',
      clockBgColor: '#2a1238',
      clockBgOpacity: 0,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 64,
      blur: 30,
      borderAlpha: 14,
      shadowAlpha: 34,
      radius: 22,
      dockScale: 100,
      dockGap: 8,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'calm-moonlake',
    label: 'Calm · Moon Lake',
    labelAr: 'هادئ · بحيرة القمر',
    swatch: '#bcd0ff',
    secondary: '#6f8fd0',
    theme: {
      accent: '#bcd0ff',
      violet: '#6f8fd0',
      surface: 'eclipse',
      wallpaperId: 'calm-moonlake',
      bgMode: 'wallpaper',
      bgColor: '#070b1f',
      bgColor2: '#3d5c94',
      iconStyle: 'mono',
      iconShape: 'circle',
      iconSize: 46,
      iconBgColor: '#16264c',
      iconGlyphColor: '#ffffff',
      iconOpacity: 80,
      clockThemeId: 'eclipse-ring',
      clockShape: 'signature',
      clockColor: '#ffffff',
      clockBgColor: '#16264c',
      clockBgOpacity: 0,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 64,
      blur: 30,
      borderAlpha: 14,
      shadowAlpha: 34,
      radius: 22,
      dockScale: 100,
      dockGap: 8,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'calm-sakurapond',
    label: 'Calm · Sakura Dusk',
    labelAr: 'هادئ · غروب الساكورا',
    swatch: '#ffc4d8',
    secondary: '#f2a98f',
    theme: {
      accent: '#ffc4d8',
      violet: '#f2a98f',
      surface: 'eclipse',
      wallpaperId: 'calm-sakurapond',
      bgMode: 'wallpaper',
      bgColor: '#1a1438',
      bgColor2: '#b0628c',
      iconStyle: 'mono',
      iconShape: 'circle',
      iconSize: 46,
      iconBgColor: '#3a2150',
      iconGlyphColor: '#ffffff',
      iconOpacity: 80,
      clockThemeId: 'eclipse-ring',
      clockShape: 'signature',
      clockColor: '#ffffff',
      clockBgColor: '#3a2150',
      clockBgOpacity: 0,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 64,
      blur: 30,
      borderAlpha: 14,
      shadowAlpha: 34,
      radius: 22,
      dockScale: 100,
      dockGap: 8,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'calm-aurora',
    label: 'Calm · Aurora Forest',
    labelAr: 'هادئ · غابة الشفق',
    swatch: '#7dffc4',
    secondary: '#6fb8ff',
    theme: {
      accent: '#7dffc4',
      violet: '#6fb8ff',
      surface: 'eclipse',
      wallpaperId: 'calm-aurora',
      bgMode: 'wallpaper',
      bgColor: '#030817',
      bgColor2: '#16475a',
      iconStyle: 'mono',
      iconShape: 'circle',
      iconSize: 46,
      iconBgColor: '#0c2334',
      iconGlyphColor: '#ffffff',
      iconOpacity: 80,
      clockThemeId: 'eclipse-ring',
      clockShape: 'signature',
      clockColor: '#ffffff',
      clockBgColor: '#0c2334',
      clockBgOpacity: 0,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 64,
      blur: 30,
      borderAlpha: 14,
      shadowAlpha: 34,
      radius: 22,
      dockScale: 100,
      dockGap: 8,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'calm-cloudsea',
    label: 'Calm · Sea of Clouds',
    labelAr: 'هادئ · بحر الغيوم',
    swatch: '#ffe0b8',
    secondary: '#e6a6a4',
    theme: {
      accent: '#ffe0b8',
      violet: '#e6a6a4',
      surface: 'eclipse',
      wallpaperId: 'calm-cloudsea',
      bgMode: 'wallpaper',
      bgColor: '#2c3f78',
      bgColor2: '#e6a6a4',
      iconStyle: 'mono',
      iconShape: 'circle',
      iconSize: 46,
      iconBgColor: '#3a3b6c',
      iconGlyphColor: '#ffffff',
      iconOpacity: 80,
      clockThemeId: 'eclipse-ring',
      clockShape: 'signature',
      clockColor: '#ffffff',
      clockBgColor: '#3a3b6c',
      clockBgOpacity: 0,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 64,
      blur: 30,
      borderAlpha: 14,
      shadowAlpha: 34,
      radius: 22,
      dockScale: 100,
      dockGap: 8,
      dockPosition: 'bottom',
    },
  },
  {
    id: 'calm-starhill',
    label: 'Calm · Starry Hill',
    labelAr: 'هادئ · تل النجوم',
    swatch: '#ffe6a0',
    secondary: '#a99bff',
    theme: {
      accent: '#ffe6a0',
      violet: '#a99bff',
      surface: 'eclipse',
      wallpaperId: 'calm-starhill',
      bgMode: 'wallpaper',
      bgColor: '#05061a',
      bgColor2: '#3d3570',
      iconStyle: 'mono',
      iconShape: 'circle',
      iconSize: 46,
      iconBgColor: '#1b1b42',
      iconGlyphColor: '#ffffff',
      iconOpacity: 80,
      clockThemeId: 'eclipse-ring',
      clockShape: 'signature',
      clockColor: '#ffffff',
      clockBgColor: '#1b1b42',
      clockBgOpacity: 0,
      clockScale: 100,
      clockPosition: 'center',
      opacity: 64,
      blur: 30,
      borderAlpha: 14,
      shadowAlpha: 34,
      radius: 22,
      dockScale: 100,
      dockGap: 8,
      dockPosition: 'bottom',
    },
  },
];

const BASE_EXTRA_THEME = {
  clockMode: 'standard' as ClockDisplayMode,
  alarmEnabled: false,
  alarmTime: '00:00:00',
  alarmTone: 'crystal' as AlarmToneType,
  showClockButton: true,
  clockAutoColors: false,
  clockClarity: 60,
  clockSeconds: true,
  clockHour24: false,
  clockDateStyle: 'full' as ClockDateStyle,
  clockFont: 'sans' as ClockFont,
  clockWeight: 400,
  clockHidden: false,
  timerDurationSec: 0,
  timerTone: 'horizon' as AlarmToneType,
  layoutLocked: false,
  dockArrangement: 'smile' as DockArrangement,
  showBackground: true,
  dockRotation: 0,
  dockCurve: 100,
  clockTimezone: 'auto',
  sectionHover: false,
  appearance: 'dark' as const,
  uiFont: 'default' as const,
};

/** The look a new installation starts with. */
export const DEFAULT_PRESET_ID = 'calm-sakurapond';

export const DEFAULT_THEME: VyronTheme = {
  ...BASE_EXTRA_THEME,
  ...PRESETS.find((p) => p.id === DEFAULT_PRESET_ID)!.theme,
};

export const DEFAULT_CHROME: VyronChromeVisibility = {
  topBar: true,
  dock: true,
  taskbar: false,
  launcher: false,
};

export function hexToRgbString(hex: string): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return '232, 216, 190';
  return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
}

export function getReadableOnAccent(hex: string): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return '#07080b';
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.58 ? '#07080b' : '#f8fafc';
}

export const STUDIO_COPY = {
  en: {
    title: 'Customize',
    cleanPreview: 'Clean View',
    tabIcons: 'Icons',
    tabClock: 'Clock',
    tabThemes: 'Themes',
    tabLayout: 'Layout',
    dockArrangement: 'Arrangement',
    arrStraight: 'Straight',
    arrSmile: 'Smile',
    arrArch: 'Arch',
    arrCrescent: 'Crescent',
    resetDockPos: 'Snap Dock to Edge',
    resetLogoPos: 'Reset Logo Spot',
    layoutLockTitle: 'Mouse Move & Pin',
    layoutUnlocked: 'Unlocked — Drag anything freely',
    layoutLocked: 'Pinned — All items locked in place',
    lockAll: 'Pin / Lock All',
    unlockAll: 'Unlock & Move',
    clockMode: 'Clock Mode',
    cmStandard: 'HH:MM',
    cmSeconds: 'Seconds',
    cmAnalog: 'Analog',
    cmAlarm: 'Alarm',
    cmTimer: 'Timer',
    cmStopwatch: 'Stopwatch',
    alarmSection: 'Alarm Chime',
    alarmEnable: 'Alarm Active',
    alarmTime: 'Alarm Time',
    alarmTone: 'Melody',
    toneCrystal: 'Crystal',
    toneHorizon: 'Horizon',
    toneCelestial: 'Celestial',
    tonePulse: 'Pulse',
    toneMarimba: 'Marimba',
    toneZen: 'Zen Bell',
    alarmTest: 'Test Chime',
    alarmStop: 'Stop',
    alarmSnooze: 'Snooze 5m',
    timerSection: 'Countdown Timer',
    timerDuration: 'Duration',
    timerHours: 'H',
    timerMinutes: 'M',
    timerSeconds: 'S',
    timerTone: 'Timer Ringtone',
    timerStart: 'Start',
    timerPause: 'Pause',
    timerReset: 'Reset',
    timerTest: 'Test Timer Tone',
    timerFinished: 'Timer Finished',
    timerRestart: 'Restart',
    stopwatchSection: 'Stopwatch',
    swStart: 'Start',
    swPause: 'Pause',
    swReset: 'Reset',
    presets: 'Editions',
    wallpaper: 'Environment',
    bgMode: 'Background Type',
    bgWallpaper: 'Photo',
    bgSolid: 'Color',
    bgGradient: 'Gradient',
    bgColor1: 'Background Color',
    bgColor2: 'Secondary Glow',
    showBgToggle: 'Show Background',
    toolsOnlyNote: 'Background hidden — only floating tools remain.',
    surface: 'Material & Icons',
    iconStyle: 'Icon Finish',
    iconMono: 'Lenses',
    iconColor: 'Color',
    iconShape: 'Icon Shape',
    iconSize: 'Shape Size',
    shapeCircle: 'Circle',
    shapeSquare: 'Square',
    shapeTriangle: 'Triangle',
    shapeHexagon: 'Hexagon',
    shapeOctagon: 'Octagon',
    iconBg: 'Lens Fill Color',
    iconGlyph: 'Icon Color',
    iconOpacity: 'Icon Opacity',
    clockSection: 'Horizon Clock',
    clockThemes: 'Clock Themes',
    clockShape: 'Clock Shape',
    clockCircle: 'Circle',
    clockSquare: 'Square',
    clockFrameless: 'Free',
    clockPos: 'Clock Position',
    clockLeft: 'Left',
    clockCenter: 'Center',
    clockRight: 'Right',
    clockFree: 'Drag Free',
    clockSize: 'Clock Size',
    clockTextColor: 'Clock Color',
    clockFillColor: 'Clock Background',
    clockFillOpacity: 'Clock Opacity',
    accent: 'Accent',
    secondary: 'Alloy Tint',
    glass: 'Optical Depth',
    opacity: 'Opacity',
    blur: 'Diffusion Blur',
    border: 'Rim Edge',
    shadow: 'Elevation',
    radius: 'Radius',
    dockLayout: 'Orbital Dock',
    dockSize: 'Scale',
    dockGap: 'Spacing',
    dockRotation: 'Icon Angle',
    dockCurve: 'Arc Depth',
    bottom: 'Bottom',
    left: 'Left',
    right: 'Right',
    top: 'Top',
    topLeft: 'Top-L',
    topRight: 'Top-R',
    bottomLeft: 'Bot-L',
    bottomRight: 'Bot-R',
    groups: 'Desktop Groups',
    addGroup: 'Add Group',
    shell: 'System Layers',
    tTopBar: 'Corner Controls',
    tDock: 'Horizon App Arc',
    tTaskbar: 'Win11 Taskbar',
    arrangeGrid: 'Re-Orbit',
    resetAll: 'Reset',
    exportTheme: 'Copy Config',
    downloadZip: 'Download Project (.zip)',
    noGroups: 'No orbital groups yet. Click Add Group.',
  },
  ar: {
    title: 'التخصيص',
    cleanPreview: 'إخفاء اللوحة',
    tabIcons: 'الأيقونات',
    tabClock: 'الساعة',
    tabThemes: 'الثيمات',
    tabLayout: 'التخطيط',
    dockArrangement: 'ترتيب الأيقونات',
    arrStraight: 'مستقيم',
    arrSmile: 'مبتسم',
    arrArch: 'قوس',
    arrCrescent: 'هلال',
    resetDockPos: 'إرجاع الشريط للحافة',
    resetLogoPos: 'إرجاع الشعار للأعلى',
    layoutLockTitle: 'التحريك والتثبيت بالماوس',
    layoutUnlocked: 'مفتوح — اسحب أي عنصر بحرية',
    layoutLocked: 'مثبّت — جميع العناصر مقفلة بمكانها',
    lockAll: 'تثبيت الكل',
    unlockAll: 'فك التثبيت للتحريك',
    clockMode: 'نمط الساعة',
    cmStandard: 'عادي',
    cmSeconds: 'بالثواني',
    cmAnalog: 'عقارب',
    cmAlarm: 'منبّه',
    cmTimer: 'مؤقت',
    cmStopwatch: 'ساعة جري',
    alarmSection: 'المنبّه والرنين',
    alarmEnable: 'تفعيل المنبّه',
    alarmTime: 'وقت المنبّه',
    alarmTone: 'نغمة المنبّه',
    toneCrystal: 'كريستال',
    toneHorizon: 'أفق هادئ',
    toneCelestial: 'سماوية',
    tonePulse: 'نبض رقمي',
    toneMarimba: 'ماريمبا',
    toneZen: 'جرس هادئ',
    alarmTest: 'تجربة المنبّه',
    alarmStop: 'إيقاف',
    alarmSnooze: 'غفوة 5 د',
    timerSection: 'المؤقت التنازلي',
    timerDuration: 'المدة الزمنية',
    timerHours: 'س',
    timerMinutes: 'د',
    timerSeconds: 'ث',
    timerTone: 'نغمة المؤقت',
    timerStart: 'ابدأ',
    timerPause: 'إيقاف مؤقت',
    timerReset: 'إعادة',
    timerTest: 'تجربة نغمة المؤقت',
    timerFinished: 'انتهى المؤقت',
    timerRestart: 'إعادة تشغيل',
    stopwatchSection: 'ساعة الجري',
    swStart: 'ابدأ',
    swPause: 'إيقاف مؤقت',
    swReset: 'تصفير',
    presets: 'الإصدارات والثيمات',
    wallpaper: 'البيئة البصرية',
    bgMode: 'نوع الخلفية',
    bgWallpaper: 'صورة',
    bgSolid: 'لون',
    bgGradient: 'تدرج',
    bgColor1: 'لون الخلفية',
    bgColor2: 'لون الإضاءة',
    showBgToggle: 'إظهار الخلفية',
    toolsOnlyNote: 'تم إخفاء الخلفية — تبقى الأدوات العائمة فقط.',
    surface: 'الخامة والأيقونات',
    iconStyle: 'نمط الأيقونات',
    iconMono: 'عدسات',
    iconColor: 'ملوّن',
    iconShape: 'شكل الأيقونات',
    iconSize: 'حجم الأشكال',
    shapeCircle: 'دائرة',
    shapeSquare: 'مربع',
    shapeTriangle: 'مثلث',
    shapeHexagon: 'سداسي',
    shapeOctagon: 'ثماني',
    iconBg: 'لون خلفية الأيقونة',
    iconGlyph: 'لون الرمز',
    iconOpacity: 'شفافية الأيقونات',
    clockSection: 'ساعة الأفق',
    clockThemes: 'ثيمات الساعة',
    clockShape: 'شكل الساعة',
    clockCircle: 'دائرة',
    clockSquare: 'مربع',
    clockFrameless: 'حرة',
    clockPos: 'مكان الساعة',
    clockLeft: 'يسار',
    clockCenter: 'وسط',
    clockRight: 'يمين',
    clockFree: 'سحب حر',
    clockSize: 'حجم الساعة',
    clockTextColor: 'لون الساعة',
    clockFillColor: 'لون خلفية الساعة',
    clockFillOpacity: 'شفافية الساعة',
    accent: 'لون التمييز',
    secondary: 'درجة المعدن',
    glass: 'العمق البصري',
    opacity: 'الشفافية',
    blur: 'الانتشار الزجاجي',
    border: 'لمعة الحافة',
    shadow: 'الارتفاع والظل',
    radius: 'انحناء الزوايا',
    dockLayout: 'قوس التطبيقات',
    dockSize: 'الحجم الكلي',
    dockGap: 'التقارب والتباعد',
    dockRotation: 'اتجاه وزاوية الأيقونات',
    dockCurve: 'شدة الانحناء / الهلال',
    bottom: 'أسفل',
    left: 'يسار',
    right: 'يمين',
    top: 'أعلى',
    topLeft: 'أعلى يسار',
    topRight: 'أعلى يمين',
    bottomLeft: 'أسفل يسار',
    bottomRight: 'أسفل يمين',
    groups: 'العقد المدارية',
    addGroup: 'إضافة عقدة',
    shell: 'طبقات النظام',
    tTopBar: 'أدوات الزاوية',
    tDock: 'قوس التطبيقات',
    tTaskbar: 'شريط ويندوز 11',
    arrangeGrid: 'إعادة المدار',
    resetAll: 'افتراضي',
    exportTheme: 'نسخ الإعدادات',
    downloadZip: 'تحميل المشروع (.zip)',
    noGroups: 'لا توجد عقد حالياً. اضغط إضافة عقدة.',
  },
} as const;
