import { useEffect, useId, useState } from 'react';

export type BrandingMode = 'auto' | 'full' | 'emblem' | 'hidden';

/** How long the automatic logo stays whole after it appears. */
const INTRO_MS = 5000;

/**
 * The VYRON emblem, same geometry as VyronMark, drawn for clarity: its own
 * silver instead of the desktop accent, a dark edge around the V so it stands
 * off the disc, heavier lines that survive small sizes, and very little glow.
 * The disc stays dark on light wallpapers too, so the silver always reads.
 */
export function BrandEmblem({ size = 43 }: { size?: number }) {
  const uid = useId().replace(/:/g, '');
  const url = (name: string) => `url(#${uid}${name})`;
  const metal = (name: string, x1: number, x2: number, stops: [number, string][]) => (
    <linearGradient id={uid + name} x1={x1} y1="24" x2={x2} y2="100" gradientUnits="userSpaceOnUse">
      {stops.map(([offset, color]) => <stop key={offset} offset={offset} stopColor={color} />)}
    </linearGradient>
  );
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      role="img"
      aria-label="VYRON logo"
      className="shrink-0"
      shapeRendering="geometricPrecision"
      style={{ filter: 'drop-shadow(0 2px 5px rgba(0,0,0,0.55))' }}
    >
      <defs>
        {metal('disc', 20, 100, [[0, '#1c212b'], [0.55, '#0c0f15'], [1, '#05060a']])}
        {metal('rim', 16, 104, [[0, '#ffffff'], [0.35, '#c3cad4'], [0.7, '#737c8a'], [1, '#aab2bd']])}
        {metal('left', 15, 60, [[0, '#ffffff'], [0.5, '#c5ccd6'], [1, '#848d9c']])}
        {metal('leftIn', 22, 60, [[0, '#8d95a3'], [0.55, '#4a515e'], [1, '#1d212a']])}
        {metal('right', 105, 60, [[0, '#ffffff'], [0.5, '#d3d9e1'], [1, '#98a1af']])}
        {metal('rightIn', 98, 60, [[0, '#f4f6f9'], [0.55, '#aab2be'], [1, '#6b7483']])}
        {metal('panel', 40, 80, [[0, '#e6eaf0'], [1, '#8a93a2']])}
        <radialGradient id={uid + 'tip'}>
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <clipPath id={uid + 'clip'}><circle cx="60" cy="60" r="55" /></clipPath>
      </defs>

      <circle cx="60" cy="60" r="55" fill={url('disc')} />
      <g clipPath={url('clip')}>
        <path d="M12 96C28 81 92 81 108 96" stroke="#c9d0da" strokeWidth="3" strokeLinecap="round" />
        <path d="M18 101C34 88 86 88 102 101" stroke="#8b94a3" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="60" cy="95" r="17" fill={url('tip')} />
      </g>

      <g transform="translate(60 58) scale(0.9) translate(-60 -58)" strokeLinejoin="round">
        <g fill={url('panel')}>
          <rect x="38" y="28" width="19.5" height="14.5" rx="2.5" />
          <rect x="62.5" y="28" width="19.5" height="14.5" rx="2.5" />
          <polygon points="44,47 57.5,47 57.5,64" />
          <polygon points="62.5,47 76,47 62.5,64" />
        </g>
        <path d="M15 27L33 39L60 79L87 39L105 27L60 97Z" stroke="#04050a" strokeWidth="5" />
        <polygon points="15,27 33,39 60,79 60,97" fill={url('left')} />
        <polygon points="15,27 60,97 60,86 30,42" fill={url('leftIn')} />
        <polygon points="105,27 87,39 60,79 60,97" fill={url('right')} />
        <polygon points="105,27 60,97 60,86 90,42" fill={url('rightIn')} />
        <path d="M15 27L60 97L105 27" stroke="#ffffff" strokeWidth="1.6" strokeOpacity="0.9" />
      </g>

      <circle cx="60" cy="60" r="55.5" stroke={url('rim')} strokeWidth="3.4" />
    </svg>
  );
}

/** Emblem, wordmark and attribution; the emblem alone; or automatic: whole at first, then the
 * emblem until the mouse is over it or the keyboard reaches it. */
export function BrandLogo({ mode, isLight }: { mode: BrandingMode; isLight: boolean }) {
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    if (mode !== 'auto') return;
    setIntro(true);
    const timer = window.setTimeout(() => setIntro(false), INTRO_MS);
    return () => window.clearTimeout(timer);
  }, [mode]);

  if (mode === 'hidden') return null;
  const auto = mode === 'auto';
  const rule = isLight ? 'rgba(15,23,42,0.4)' : 'rgba(203,210,221,0.55)';
  return (
    <div
      dir="ltr"
      tabIndex={auto ? 0 : undefined}
      className="group/brand flex items-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vyron-accent)]"
    >
      <BrandEmblem />
      {mode !== 'emblem' && (
        <div
          data-vyron-wordmark
          className={`flex items-center gap-3 overflow-hidden transition-[max-width,opacity] duration-500 ${
            !auto || intro
              ? 'max-w-[220px] opacity-100'
              : 'max-w-0 opacity-0 group-hover/brand:max-w-[220px] group-hover/brand:opacity-100 group-focus-visible/brand:max-w-[220px] group-focus-visible/brand:opacity-100'
          }`}
        >
          <span aria-hidden="true" className="ml-3 h-8 w-px shrink-0" style={{ background: `linear-gradient(180deg, transparent, ${rule}, transparent)` }} />
          <div className="flex flex-col items-center gap-[6px] leading-none" data-no-translate>
            <span
              className="pl-[0.32em] text-[18px] font-semibold tracking-[0.32em] whitespace-nowrap"
              style={{
                backgroundImage: isLight
                  ? 'linear-gradient(180deg, #0f172a, #2b3648)'
                  : 'linear-gradient(180deg, #ffffff 15%, #e3e8ee 55%, #b9c1cd)',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                filter: isLight ? undefined : 'drop-shadow(0 1px 2px rgba(0,0,0,0.85))',
              }}
            >
              VYRON
            </span>
            <span
              className="pl-[0.22em] text-[8.5px] font-semibold tracking-[0.22em] whitespace-nowrap uppercase"
              style={{ color: isLight ? '#334155' : '#b4bcc9', textShadow: isLight ? undefined : '0 1px 2px rgba(0,0,0,0.9)' }}
            >
              by URUK ARC-7
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
