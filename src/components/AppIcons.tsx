import {
  AppWindow,
  Folder,
  Box,
  Compass,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  Mail,
  Mic,
  Music2,
  NotebookPen,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wand2,
} from 'lucide-react';
import { hexToRgbString, type IconShape, type IconStyle } from '../types/vyron';

export type AppIconId =
  | 'vscode'
  | 'figma'
  | 'photoshop'
  | 'notion'
  | 'browser'
  | 'terminal'
  | 'obsidian'
  | 'blender'
  | 'mail'
  | 'music'
  | 'video'
  | 'files'
  | 'security'
  | 'sec-images'
  | 'sec-audio'
  | 'sec-videos'
  | 'sec-windows'
  | 'sec-ai'
  | 'sec-files';

export type AiToolId =
  | 'summarize'
  | 'enhance'
  | 'code'
  | 'voice'
  | 'search'
  | 'draft';

const POLY_CLIP: Partial<Record<IconShape, string>> = {
  triangle: 'polygon(50% 2%, 91.6% 74%, 8.4% 74%)',
  hexagon: 'polygon(50% 3%, 93% 26%, 93% 74%, 50% 97%, 7% 74%, 7% 26%)',
  octagon: 'polygon(30% 3%, 70% 3%, 97% 30%, 97% 70%, 70% 97%, 30% 97%, 3% 70%, 3% 30%)',
};

const POLY_OUTLINE: Partial<Record<IconShape, string>> = {
  triangle: '50,2 91.6,74 8.4,74',
  hexagon: '50,3 93,26 93,74 50,97 7,74 7,26',
  octagon: '30,3 70,3 97,30 97,70 70,97 30,97 3,70 3,30',
};

/**
 * 2050 Optical Lens App Icon:
 * Keeps the luminous glass lens finish while supporting full freedom over
 * shape (circle, square, triangle, hexagon, octagon), fill color, glyph color, and opacity.
 */
export function SquircleAppIcon({
  id,
  size = 44,
  style = 'mono',
  shape = 'circle',
  triangleInverted = false,
  glyphRotation = 0,
  bgColor,
  glyphColor,
  opacity = 72,
  isLight = false,
}: {
  id: AppIconId;
  size?: number;
  style?: IconStyle;
  shape?: IconShape;
  triangleInverted?: boolean;
  glyphRotation?: number;
  bgColor?: string;
  glyphColor?: string;
  opacity?: number;
  isLight?: boolean;
}) {
  const isMono = style === 'mono';
  const glyphScale = shape === 'triangle' ? 0.34 : 0.42;

  const colorConfigs: Record<
    AppIconId,
    { bg: string; fg: string; inner?: React.ReactNode }
  > = {
    vscode: {
      bg: 'linear-gradient(145deg, #1d4ed8 0%, #0ea5e9 100%)',
      fg: '#ffffff',
      inner: <FileCode2 style={{ width: size * glyphScale, height: size * glyphScale }} strokeWidth={1.6} />,
    },
    figma: {
      bg: 'linear-gradient(145deg, #1e293b 0%, #0f172a 100%)',
      fg: '#f8fafc',
      inner: isMono ? (
        <Layers style={{ width: size * glyphScale, height: size * glyphScale }} strokeWidth={1.55} />
      ) : (
        <svg width={size * (glyphScale + 0.02)} height={size * (glyphScale + 0.02)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="6" y="3" width="6" height="6" rx="3" fill="#f43f5e" />
          <rect x="12" y="3" width="6" height="6" rx="3" fill="#fb923c" />
          <rect x="6" y="9" width="6" height="6" rx="3" fill="#a78bfa" />
          <circle cx="15" cy="12" r="3" fill="#38bdf8" />
          <path d="M6 18a3 3 0 013-3h3v3a3 3 0 11-6 0z" fill="#34d399" />
        </svg>
      ),
    },
    photoshop: {
      bg: 'linear-gradient(145deg, #001e36 0%, #0c4a6e 100%)',
      fg: '#38bdf8',
      inner: (
        <span
          className="font-medium tracking-tight"
          style={{ fontSize: size * (shape === 'triangle' ? 0.25 : 0.31) }}
        >
          Ps
        </span>
      ),
    },
    notion: {
      bg: 'linear-gradient(145deg, #e2e8f0 0%, #cbd5e1 100%)',
      fg: '#0f172a',
      inner: <NotebookPen style={{ width: size * (glyphScale - 0.02), height: size * (glyphScale - 0.02) }} strokeWidth={1.6} />,
    },
    browser: {
      bg: 'linear-gradient(145deg, #0284c7 0%, #6366f1 100%)',
      fg: '#f8fafc',
      inner: <Compass style={{ width: size * (glyphScale + 0.01), height: size * (glyphScale + 0.01) }} strokeWidth={1.55} />,
    },
    terminal: {
      bg: 'linear-gradient(145deg, #1e293b 0%, #090d16 100%)',
      fg: '#e2e8f0',
      inner: <Terminal style={{ width: size * glyphScale, height: size * glyphScale }} strokeWidth={1.6} />,
    },
    obsidian: {
      bg: 'linear-gradient(145deg, #4c1d95 0%, #7c3aed 100%)',
      fg: '#f5f3ff',
      inner: <Layers style={{ width: size * glyphScale, height: size * glyphScale }} strokeWidth={1.6} />,
    },
    blender: {
      bg: 'linear-gradient(145deg, #ea580c 0%, #f59e0b 100%)',
      fg: '#ffffff',
      inner: <Box style={{ width: size * glyphScale, height: size * glyphScale }} strokeWidth={1.6} />,
    },
    mail: {
      bg: 'linear-gradient(145deg, #2563eb 0%, #38bdf8 100%)',
      fg: '#ffffff',
      inner: <Mail style={{ width: size * glyphScale, height: size * glyphScale }} strokeWidth={1.6} />,
    },
    music: {
      bg: 'linear-gradient(145deg, #4f46e5 0%, #8b5cf6 100%)',
      fg: '#ffffff',
      inner: <Music2 style={{ width: size * (glyphScale - 0.01), height: size * (glyphScale - 0.01) }} strokeWidth={1.6} />,
    },
    video: {
      bg: 'linear-gradient(145deg, #334155 0%, #475569 100%)',
      fg: '#e2e8f0',
      inner: <Film style={{ width: size * glyphScale, height: size * glyphScale }} strokeWidth={1.6} />,
    },
    files: {
      bg: 'linear-gradient(145deg, #d97706 0%, #fbbf24 100%)',
      fg: '#451a03',
      inner: isMono ? (
        <svg width={size * glyphScale} height={size * glyphScale} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
        </svg>
      ) : (
        <svg width={size * (glyphScale + 0.04)} height={size * (glyphScale + 0.04)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3 6.5A1.5 1.5 0 014.5 5h4.2l1.8 2H19.5A1.5 1.5 0 0121 8.5v9A1.5 1.5 0 0119.5 19h-15A1.5 1.5 0 013 17.5v-11z" fill="#78350f" fillOpacity="0.88" />
          <rect x="3" y="9" width="18" height="10" rx="1.5" fill="#fffbeb" fillOpacity="0.92" />
        </svg>
      ),
    },
    'sec-images': {
      bg: 'linear-gradient(145deg, #0369a1 0%, #38bdf8 100%)',
      fg: '#ffffff',
      inner: <ImageIcon style={{ width: size * glyphScale, height: size * glyphScale }} strokeWidth={1.6} />,
    },
    'sec-audio': {
      bg: 'linear-gradient(145deg, #4f46e5 0%, #8b5cf6 100%)',
      fg: '#ffffff',
      inner: <Music2 style={{ width: size * glyphScale, height: size * glyphScale }} strokeWidth={1.6} />,
    },
    'sec-videos': {
      bg: 'linear-gradient(145deg, #be123c 0%, #fb7185 100%)',
      fg: '#ffffff',
      inner: <Film style={{ width: size * glyphScale, height: size * glyphScale }} strokeWidth={1.6} />,
    },
    'sec-windows': {
      bg: 'linear-gradient(145deg, #1d4ed8 0%, #0ea5e9 100%)',
      fg: '#ffffff',
      inner: <AppWindow style={{ width: size * glyphScale, height: size * glyphScale }} strokeWidth={1.6} />,
    },
    'sec-ai': {
      bg: 'linear-gradient(145deg, #6d28d9 0%, #c084fc 100%)',
      fg: '#ffffff',
      inner: <Sparkles style={{ width: size * glyphScale, height: size * glyphScale }} strokeWidth={1.6} />,
    },
    'sec-files': {
      bg: 'linear-gradient(145deg, #b45309 0%, #fbbf24 100%)',
      fg: '#ffffff',
      inner: <Folder style={{ width: size * glyphScale, height: size * glyphScale }} strokeWidth={1.6} />,
    },
    security: {
      bg: 'linear-gradient(145deg, #0f766e 0%, #14b8a6 100%)',
      fg: '#f0fdfa',
      inner: <ShieldCheck style={{ width: size * glyphScale, height: size * glyphScale }} strokeWidth={1.6} />,
    },
  };

  const c = colorConfigs[id];
  const alpha = Math.max(0.08, Math.min(1, opacity / 100));
  const bgRgb = bgColor ? hexToRgbString(bgColor) : isLight ? '240, 244, 248' : '26, 24, 21';

  const lensBg = isLight
    ? `radial-gradient(circle at 30% 24%, rgba(255,255,255,${Math.min(1, alpha + 0.16)}) 0%, rgba(${bgRgb},${alpha * 0.85}) 68%, rgba(${bgRgb},${alpha}) 100%)`
    : `radial-gradient(circle at 30% 22%, rgba(255,252,245,${Math.min(0.45, alpha * 0.34)}) 0%, rgba(${bgRgb},${alpha * 0.82}) 52%, rgba(${bgRgb},${alpha}) 100%)`;

  const lensFg = glyphColor ?? (isLight ? '#0f172a' : 'rgba(248,244,237,0.94)');
  const polyClip =
    shape === 'triangle'
      ? triangleInverted
        ? 'polygon(8.4% 26%, 91.6% 26%, 50% 98%)'
        : 'polygon(50% 2%, 91.6% 74%, 8.4% 74%)'
      : POLY_CLIP[shape];
  const polyPoints =
    shape === 'triangle'
      ? triangleInverted
        ? '8.4,26 91.6,26 50,98'
        : '50,2 91.6,74 8.4,74'
      : POLY_OUTLINE[shape];
  const isPoly = Boolean(polyClip);

  const radius =
    shape === 'circle'
      ? '9999px'
      : shape === 'square'
        ? `${Math.round(size * 0.24)}px`
        : '0px';

  const strokeColor = isLight
    ? 'rgba(15,23,42,0.18)'
    : 'rgba(255,249,238,0.28)';

  const lensShadow = isLight
    ? '0 10px 22px -6px rgba(15,23,42,0.16), inset 0 1px 1px rgba(255,255,255,0.9), inset 0 -1px 2px rgba(15,23,42,0.08)'
    : '0 14px 28px -8px rgba(0,0,0,0.65), inset 0 1px 1px rgba(255,252,245,0.34), inset 0 -2px 5px rgba(0,0,0,0.45)';

  return (
    <div
      className="relative grid shrink-0 place-items-center transition-all duration-200"
      style={{
        width: size,
        height: size,
        filter: isPoly
          ? isLight
            ? 'drop-shadow(0 6px 10px rgba(15,23,42,0.16))'
            : 'drop-shadow(0 10px 16px rgba(0,0,0,0.58))'
          : undefined,
      }}
    >
      <div
        className="relative grid h-full w-full place-items-center overflow-hidden backdrop-blur-xl transition-all duration-200"
        style={{
          borderRadius: radius,
          clipPath: polyClip,
          background: isMono ? lensBg : c.bg,
          color: isMono ? lensFg : c.fg,
          opacity: isMono ? 1 : alpha,
          border: isPoly
            ? 'none'
            : isMono
              ? isLight
                ? '1px solid rgba(15,23,42,0.12)'
                : '1px solid rgba(255,249,238,0.18)'
              : '1px solid rgba(255,255,255,0.2)',
          boxShadow: isPoly
            ? 'none'
            : isMono
              ? lensShadow
              : '0 12px 24px -6px rgba(2,6,16,0.5), inset 0 1px 1px rgba(255,255,255,0.34)',
        }}
      >
        {/* Subtle concave zenith lens crescent highlight */}
        {isMono && !isLight && !isPoly && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-[3px] left-1/2 h-[34%] w-[64%] -translate-x-1/2 rounded-full"
            style={{
              background:
                'linear-gradient(180deg, rgba(255,252,245,0.22) 0%, transparent 100%)',
            }}
          />
        )}

        {/* Machined edge SVG outline for Triangle, Hexagon, Octagon */}
        {isPoly && polyPoints && (
          <svg
            viewBox="0 0 100 100"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <polygon
              points={polyPoints}
              fill="none"
              stroke={strokeColor}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
          </svg>
        )}

        <span
          className="relative z-10 grid place-items-center transition-transform duration-200"
          style={
            glyphRotation !== 0
              ? { transform: `rotate(${glyphRotation}deg)` }
              : undefined
          }
        >
          {c.inner}
        </span>
      </div>
    </div>
  );
}

export function FileTypeBadge({
  ext,
  style = 'mono',
  isLight = false,
}: {
  ext: string;
  style?: IconStyle;
  isLight?: boolean;
}) {
  const lower = ext.toLowerCase();
  let bg = 'rgba(56, 189, 248, 0.16)';
  let color = '#7dd3fc';
  let Icon = FileText;

  if (lower === 'fig' || lower === 'psd') {
    bg = 'rgba(139, 92, 246, 0.18)';
    color = '#c4b5fd';
    Icon = ImageIcon;
  } else if (lower === 'xlsx' || lower === 'csv') {
    bg = 'rgba(52, 211, 153, 0.16)';
    color = '#6ee7b7';
    Icon = FileSpreadsheet;
  } else if (lower === 'tsx' || lower === 'json') {
    bg = 'rgba(56, 189, 248, 0.18)';
    color = '#7dd3fc';
    Icon = FileCode2;
  } else if (lower === 'pdf') {
    bg = 'rgba(244, 114, 182, 0.16)';
    color = '#f9a8d4';
    Icon = FileText;
  }

  if (style === 'mono') {
    bg = isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,249,238,0.075)';
    color = isLight ? '#1e293b' : '#f2ede4';
  }

  return (
    <div
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
      style={{
        background:
          style === 'mono' && !isLight
            ? 'radial-gradient(circle at 30% 25%, rgba(255,252,245,0.16), rgba(255,252,245,0.04))'
            : bg,
        color,
        boxShadow: isLight
          ? 'inset 0 0 0 1px rgba(15,23,42,0.08)'
          : 'inset 0 1px 0 rgba(255,252,245,0.2)',
      }}
    >
      <Icon className="h-[14px] w-[14px]" strokeWidth={1.55} />
    </div>
  );
}

export function AiToolIcon({
  id,
  style = 'mono',
  isLight = false,
}: {
  id: AiToolId;
  style?: IconStyle;
  isLight?: boolean;
}) {
  const map: Record<AiToolId, { bg: string; color: string; Icon: typeof Sparkles }> = {
    summarize: { bg: 'rgba(56, 189, 248, 0.16)', color: '#38bdf8', Icon: FileText },
    enhance: { bg: 'rgba(139, 92, 246, 0.18)', color: '#a78bfa', Icon: Wand2 },
    code: { bg: 'rgba(148, 163, 184, 0.18)', color: '#e2e8f0', Icon: FileCode2 },
    voice: { bg: 'rgba(45, 212, 191, 0.16)', color: '#2dd4bf', Icon: Mic },
    search: { bg: 'rgba(96, 165, 250, 0.18)', color: '#60a5fa', Icon: ScanSearch },
    draft: { bg: 'rgba(167, 139, 250, 0.16)', color: '#c4b5fd', Icon: Sparkles },
  };

  const item = map[id] ?? map.draft;
  const Icon = item.Icon;
  const isMono = style === 'mono';

  return (
    <div
      className="grid h-7 w-7 shrink-0 place-items-center rounded-full"
      style={{
        background: isMono
          ? isLight
            ? 'rgba(15,23,42,0.06)'
            : 'radial-gradient(circle at 30% 25%, rgba(255,252,245,0.18), rgba(255,252,245,0.04))'
          : item.bg,
        color: isMono ? (isLight ? '#0f172a' : '#f5f0e7') : item.color,
        boxShadow: isLight
          ? 'inset 0 0 0 1px rgba(15,23,42,0.08)'
          : 'inset 0 1px 0 rgba(255,252,245,0.22)',
      }}
    >
      <Icon className="h-[13.5px] w-[13.5px]" strokeWidth={1.6} />
    </div>
  );
}

/**
 * Precision 2050 circular optical VYRON emblem
 */
export function VyronMark({
  accent = '#2F8CFF',
  violet = '#C8D0DC',
  size = 34,
  isLight = false,
}: {
  accent?: string;
  violet?: string;
  size?: number;
  isLight?: boolean;
}) {
  const glowRgb = hexToRgbString(accent);
  const bgTop = isLight ? '#eef3f9' : '#141923';
  const bgMid = isLight ? '#d8e2ef' : '#090d16';
  const bgBot = isLight ? '#c2d0e3' : '#05070c';
  const metalHighlight = isLight ? '#334155' : '#F5F7FA';
  const metalMid = isLight ? '#64748b' : violet;
  const metalDeep = isLight ? '#1e293b' : '#3c485c';

  return (
    <div
      className="relative grid shrink-0 place-items-center overflow-visible"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="VYRON logo"
        style={{
          filter: isLight
            ? `drop-shadow(0 4px 10px rgba(${glowRgb},0.22)) drop-shadow(0 6px 14px rgba(15,23,42,0.18))`
            : `drop-shadow(0 4px 14px rgba(${glowRgb},0.34)) drop-shadow(0 8px 18px rgba(0,0,0,0.48))`,
        }}
      >
        <defs>
          <linearGradient id="vyronSqBg" x1="16" y1="8" x2="104" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={bgTop} />
            <stop offset="50%" stopColor={bgMid} />
            <stop offset="100%" stopColor={bgBot} />
          </linearGradient>
          <linearGradient id="vyronRim" x1="14" y1="8" x2="106" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={metalHighlight} stopOpacity="0.9" />
            <stop offset="30%" stopColor={accent} stopOpacity="0.72" />
            <stop offset="62%" stopColor={violet} stopOpacity="0.52" />
            <stop offset="100%" stopColor={isLight ? '#475569' : '#0B1018'} stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id="vyronGlassSheen" x1="18" y1="10" x2="72" y2="70" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity={isLight ? 0.5 : 0.22} />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="vyronTopFlare" cx="50%" cy="6%" r="38%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
            <stop offset="26%" stopColor={accent} stopOpacity="0.72" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
          <radialGradient id="vyronTipFlare" cx="50%" cy="84%" r="36%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="28%" stopColor={accent} stopOpacity="0.82" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="vyronPanelAccent" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity="0.92" />
            <stop offset="58%" stopColor={accent} stopOpacity="0.52" />
            <stop offset="100%" stopColor={bgBot} stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="vyronMetalL" x1="18" y1="26" x2="60" y2="98" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={metalHighlight} />
            <stop offset="46%" stopColor={metalMid} />
            <stop offset="100%" stopColor={metalDeep} />
          </linearGradient>
          <linearGradient id="vyronMetalLInner" x1="22" y1="30" x2="60" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={metalMid} />
            <stop offset="55%" stopColor={metalDeep} />
            <stop offset="100%" stopColor={bgBot} />
          </linearGradient>
          <linearGradient id="vyronMetalR" x1="102" y1="26" x2="60" y2="98" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={metalHighlight} />
            <stop offset="44%" stopColor={metalMid} />
            <stop offset="100%" stopColor={metalDeep} />
          </linearGradient>
          <linearGradient id="vyronMetalRInner" x1="98" y1="30" x2="60" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="52%" stopColor={metalMid} />
            <stop offset="100%" stopColor={accent} />
          </linearGradient>
          <clipPath id="vyronCircleClip">
            <circle cx="60" cy="60" r="54" />
          </clipPath>
        </defs>

        <g clipPath="url(#vyronCircleClip)">
          <circle cx="60" cy="60" r="54" fill="url(#vyronSqBg)" />
          <path d="M4 4H78L30 116H4V4Z" fill="url(#vyronGlassSheen)" />

          <ellipse cx="60" cy="116" rx="64" ry="30" fill={isLight ? '#dbe6f5' : '#080c14'} />
          <path
            d="M12 96C28 81 92 81 108 96"
            stroke={accent}
            strokeWidth="2.8"
            strokeLinecap="round"
            opacity="0.95"
          />
          <path
            d="M18 99C34 86 86 86 102 99"
            stroke={metalHighlight}
            strokeWidth="1.15"
            strokeLinecap="round"
            opacity="0.58"
          />
          <circle cx="60" cy="94" r="32" fill="url(#vyronTipFlare)" />
          <circle cx="60" cy="8" r="34" fill="url(#vyronTopFlare)" />

          <g transform="translate(60 58) scale(0.88) translate(-60 -58)">
            <g stroke={accent} strokeWidth="1.25" strokeOpacity="0.9">
              <rect x="38" y="29" width="19.5" height="14" rx="2.5" fill="url(#vyronPanelAccent)" />
              <rect x="62.5" y="29" width="19.5" height="14" rx="2.5" fill="url(#vyronPanelAccent)" />
              <polygon points="44,47 57.5,47 57.5,64" fill="url(#vyronPanelAccent)" strokeLinejoin="round" />
              <polygon points="62.5,47 76,47 62.5,64" fill="url(#vyronPanelAccent)" strokeLinejoin="round" />
            </g>

            <polygon points="15,27 33,39 60,79 60,97" fill="url(#vyronMetalL)" />
            <polygon points="15,27 60,97 60,86 30,42" fill="url(#vyronMetalLInner)" />
            <polyline points="15,27 60,97" stroke={metalHighlight} strokeWidth="1.2" strokeOpacity="0.85" />

            <polygon points="105,27 87,39 60,79 60,97" fill="url(#vyronMetalR)" />
            <polygon points="105,27 60,97 60,86 90,42" fill="url(#vyronMetalRInner)" />
            <polyline points="105,27 60,97" stroke="#FFFFFF" strokeWidth="1.4" strokeOpacity="0.92" />

            <line x1="15" y1="27" x2="33" y2="39" stroke="#FFFFFF" strokeWidth="1" strokeOpacity="0.75" />
            <line x1="105" y1="27" x2="87" y2="39" stroke="#FFFFFF" strokeWidth="1" strokeOpacity="0.75" />
          </g>
        </g>

        <circle
          cx="60"
          cy="60"
          r="50.5"
          stroke={accent}
          strokeWidth="0.6"
          strokeOpacity={isLight ? 0.25 : 0.22}
        />
        <circle
          cx="60"
          cy="60"
          r="54"
          stroke="url(#vyronRim)"
          strokeWidth="2.6"
        />
      </svg>
    </div>
  );
}
