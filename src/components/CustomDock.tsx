import { useEffect, useRef, useState } from 'react';
import { Globe, GripVertical, Plus, X } from 'lucide-react';
import type {
  DockAppItem,
  DockArrangement,
  DockPosition,
  IconShape,
  IconStyle,
  WindowPosition,
} from '../types/vyron';
import { DOCK_DRAG_TYPE, DRAG_TYPE } from './SectionLibrary';
import { SquircleAppIcon } from './AppIcons';

interface CustomDockProps {
  visible: boolean;
  dockApps: DockAppItem[];
  position: DockPosition;
  arrangement: DockArrangement;
  dockRotation: number;
  dockCurve: number;
  dockCustomPos?: WindowPosition;
  dockRailPos?: number;
  layoutLocked: boolean;
  scale: number;
  gap: number;
  accent: string;
  iconStyle: IconStyle;
  iconShape: IconShape;
  iconSize: number;
  iconBgColor: string;
  iconGlyphColor: string;
  iconOpacity: number;
  isLight: boolean;
  editMode: boolean;
  launcherOpen: boolean;
  hasTaskbar: boolean;
  onMoveDockCustom: (pos: WindowPosition) => void;
  onMoveDockRail: (railRatio: number) => void;
  onToggleLauncher: () => void;
  onToggleStudio: () => void;
  onEditDockApps: () => void;
  onRemoveDockApp: (id: string) => void;
  onNotify: (msg: string) => void;
  /** Each circle is a section: no unpin buttons, and items can be dropped on it. */
  sectionMode?: boolean;
  onActivate: (app: DockAppItem) => void;
  onDropItems?: (app: DockAppItem, ids: string[]) => void;
  onHoverOpen?: (app: DockAppItem) => void;
  onReorder: (fromId: string, toId: string) => void;
  showNames?: boolean;
  onPickColor: (app: DockAppItem) => void;
  /** The globe at the end of the row. */
  onWeb: () => void;
}

const CORNER_POSITIONS = new Set<DockPosition>([
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
]);

interface RailMetrics {
  leftX: number;
  rightX: number;
  topY: number;
  bottomY: number;
  cornerR: number;
  lVert: number;
  lArc: number;
  lHoriz: number;
  totalLen: number;
  centerS: number;
}

function getRailMetrics(
  vw: number,
  vh: number,
  iconSize: number,
  scale: number,
  hasTaskbar: boolean,
): RailMetrics {
  const scaledIcon = iconSize * (scale / 100);
  const halfIcon = Math.max(20, scaledIcon / 2);
  const edgePad = halfIcon + 18;
  const leftX = edgePad;
  const rightX = Math.max(leftX + 120, vw - edgePad);
  const topY = Math.max(76, halfIcon + 64);
  const bottomY = Math.max(topY + 120, vh - (hasTaskbar ? 62 : 28) - halfIcon);
  const maxR = Math.min((rightX - leftX) * 0.25, (bottomY - topY) * 0.3);
  const cornerR = Math.max(46, Math.min(96, maxR, scaledIcon * 1.6));

  const lVert = Math.max(40, bottomY - cornerR - topY);
  const lArc = (Math.PI / 2) * cornerR;
  const lHoriz = Math.max(40, rightX - cornerR - (leftX + cornerR));
  const totalLen = lVert * 2 + lArc * 2 + lHoriz;
  const centerS = lVert + lArc + lHoriz / 2;

  return { leftX, rightX, topY, bottomY, cornerR, lVert, lArc, lHoriz, totalLen, centerS };
}

/**
 * Exact C¹-continuous U-shaped rounded perimeter rail:
 * s = 0          -> top-left wall
 * s = lVert      -> enters bottom-left quarter-circle bend
 * s = lVert+lArc -> enters bottom horizontal edge
 * ...            -> enters bottom-right quarter-circle bend
 * s = totalLen   -> top-right wall
 *
 * Returns exact (x, y), unit tangent direction, unit inward normal, and tangent angle in degrees.
 */
function sampleRail(
  sRaw: number,
  m: RailMetrics,
): { x: number; y: number; tx: number; ty: number; nx: number; ny: number; deg: number } {
  const s = Math.max(0, Math.min(m.totalLen, sRaw));

  // Segment 1: Left vertical wall (moving downward)
  if (s <= m.lVert) {
    return {
      x: m.leftX,
      y: m.topY + s,
      tx: 0,
      ty: 1,
      nx: 1, // inward points right
      ny: 0,
      deg: 90,
    };
  }

  // Segment 2: Bottom-left quarter-circle bend
  const s2 = s - m.lVert;
  if (s2 <= m.lArc) {
    const theta = Math.PI - s2 / m.cornerR; // PI -> PI/2
    const cx = m.leftX + m.cornerR;
    const cy = m.bottomY - m.cornerR;
    const x = cx + m.cornerR * Math.cos(theta);
    const y = cy + m.cornerR * Math.sin(theta);
    const tx = Math.sin(theta);
    const ty = -Math.cos(theta);
    // For moving down->right, inward normal points toward arc center (cx, cy)
    const nx = -Math.cos(theta);
    const ny = -Math.sin(theta);
    const deg = (Math.atan2(ty, tx) * 180) / Math.PI;
    return { x, y, tx, ty, nx, ny, deg };
  }

  // Segment 3: Bottom horizontal edge (moving right)
  const s3 = s2 - m.lArc;
  if (s3 <= m.lHoriz) {
    return {
      x: m.leftX + m.cornerR + s3,
      y: m.bottomY,
      tx: 1,
      ty: 0,
      nx: 0, // inward points up
      ny: -1,
      deg: 0,
    };
  }

  // Segment 4: Bottom-right quarter-circle bend
  const s4 = s3 - m.lHoriz;
  if (s4 <= m.lArc) {
    const theta = Math.PI / 2 - s4 / m.cornerR; // PI/2 -> 0
    const cx = m.rightX - m.cornerR;
    const cy = m.bottomY - m.cornerR;
    const x = cx + m.cornerR * Math.cos(theta);
    const y = cy + m.cornerR * Math.sin(theta);
    const tx = Math.sin(theta);
    const ty = -Math.cos(theta);
    const nx = -Math.cos(theta);
    const ny = -Math.sin(theta);
    const deg = (Math.atan2(ty, tx) * 180) / Math.PI;
    return { x, y, tx, ty, nx, ny, deg };
  }

  // Segment 5: Right vertical wall (moving upward)
  const s5 = Math.min(m.lVert, s4 - m.lArc);
  return {
    x: m.rightX,
    y: m.bottomY - m.cornerR - s5,
    tx: 0,
    ty: -1,
    nx: -1, // inward points left
    ny: 0,
    deg: -90,
  };
}

/**
 * 2050 Orbital App Arc:
 * - Supports ALL 8 screen anchors (Bottom, Top, Left, Right, and all 4 Corners)
 * - Supports ONE-BY-ONE silky smooth perimeter rail gliding!
 *   Drag left or right on the bottom dock (or the grip handle) and as the leading icon reaches
 *   either side edge, it bends gracefully around the rounded corner and climbs UPWARD one icon
 *   at a time — while the remaining icons glide right behind it along the smooth curve!
 * - All 4 arrangements (Straight, Smile, Arch, Crescent) + precision equilateral triangles
 *   aligned flush to the local tangent with upright counter-rotated glyphs.
 */
/** The circle's drawing: the person's own picture when there is one. */
function DockGlyph({ image, ...icon }: React.ComponentProps<typeof SquircleAppIcon> & { image?: string }) {
  if (!image) return <SquircleAppIcon {...icon} />;
  const size = icon.size ?? 40;
  return <img src={image} alt="" draggable={false} style={{ width: size, height: size }} className={`object-cover ${icon.shape === 'circle' ? 'rounded-full' : 'rounded-[22%]'}`} />;
}

export function CustomDock({
  visible,
  dockApps,
  position,
  arrangement,
  dockRotation,
  dockCurve,
  dockRailPos,
  layoutLocked,
  scale,
  gap,
  accent,
  iconStyle,
  iconShape,
  iconSize,
  iconBgColor,
  iconGlyphColor,
  iconOpacity,
  isLight,
  editMode,
  hasTaskbar,
  onMoveDockRail,
  onEditDockApps,
  onRemoveDockApp,
  onNotify,
  sectionMode = false,
  onActivate,
  onDropItems,
  onReorder,
  onHoverOpen,
  showNames = false,
  onPickColor,
  onWeb,
}: CustomDockProps) {
  const [dragRailS, setDragRailS] = useState<number | null>(null);
  const [isDraggingRail, setIsDraggingRail] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    vw: typeof window !== 'undefined' ? window.innerWidth : 1440,
    vh: typeof window !== 'undefined' ? window.innerHeight : 820,
  }));

  useEffect(() => {
    const onResize = () => {
      setViewport({ vw: window.innerWidth, vh: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const railDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startS: number;
    moved: boolean;
    activeSide: 'none' | 'left' | 'right';
    metrics: RailMetrics;
    halfSpan: number;
  } | null>(null);

  const suppressClickRef = useRef(false);

  // Resting on a circle for a moment opens it; passing over does nothing.
  const hoverTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  if (!visible) return null;

  // A circle can be dragged onto another to trade places; library items can be dropped on a section.
  const dropProps = (app: DockAppItem) => ({
    'data-dock-item': true,
    onMouseEnter: (e: React.MouseEvent) => {
      window.clearTimeout(hoverTimer.current);
      // Not while a button is held: that is a drag on its way past.
      if (onHoverOpen && !e.buttons) hoverTimer.current = window.setTimeout(() => onHoverOpen(app), 450);
    },
    onMouseLeave: () => window.clearTimeout(hoverTimer.current),
    onMouseDown: () => window.clearTimeout(hoverTimer.current),
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      onPickColor(app);
    },
    draggable: !layoutLocked,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData(DOCK_DRAG_TYPE, app.id);
      e.dataTransfer.effectAllowed = 'move';
    },
    onDragOver: (e: React.DragEvent) => {
      const types = e.dataTransfer.types;
      if (types.includes(DOCK_DRAG_TYPE) || (sectionMode && types.includes(DRAG_TYPE))) e.preventDefault();
    },
    onDrop: (e: React.DragEvent) => {
      const from = e.dataTransfer.getData(DOCK_DRAG_TYPE);
      const items = e.dataTransfer.getData(DRAG_TYPE);
      if (!from && !items) return;
      e.preventDefault();
      if (from) onReorder(from, app.id);
      else if (sectionMode) onDropItems?.(app, items.split(','));
    },
  });
  const nameStyle: React.CSSProperties = showNames
    ? { opacity: 1, width: 62, whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.15, fontSize: 10, padding: '2px 4px', borderRadius: 8 }
    : {};
  const addLabel = sectionMode ? 'Open the library' : 'Pin or remove horizon apps';

  const isCorner = CORNER_POSITIONS.has(position);
  const isBaseVertical = position === 'left' || position === 'right';
  const isTriangle = iconShape === 'triangle';
  const total = dockApps.length + 2; // the sections, the plus and the globe
  const mid = (total - 1) / 2;
  const curveFactor = dockCurve / 100;

  const orbBoxSize = Math.max(28, iconSize + 2);
  const addOrbSize = Math.max(32, Math.min(54, Math.round(iconSize * 0.88)));
  const effectiveGap = isTriangle && gap < -12 ? -12 : gap;
  const scaledIconStep = Math.max(
    26,
    (orbBoxSize + effectiveGap) * (scale / 100),
  );

  // Use the silky-smooth continuous U-rail whenever:
  // 1) User is actively dragging along the rail, OR
  // 2) A saved dockRailPos exists, OR
  // 3) Dock is anchored on the bottom edge (ready for instant one-by-one corner climbing!)
  const usePerimeterRail =
    position === 'bottom' ||
    dockRailPos !== undefined ||
    dragRailS !== null;

  // ==================== MODE 1: SILKY ONE-BY-ONE PERIMETER RAIL (BOTTOM / CLIMBING LEFT & RIGHT!) ====================
  if (usePerimeterRail && !isCorner) {
    const { vw, vh } = viewport;
    const metrics = getRailMetrics(vw, vh, iconSize, scale, hasTaskbar);
    const halfSpan = Math.min(metrics.totalLen * 0.48, ((total - 1) * scaledIconStep) / 2);
    const minS = halfSpan;
    const maxS = Math.max(minS, metrics.totalLen - halfSpan);

    const savedS =
      dockRailPos !== undefined
        ? minS + dockRailPos * (maxS - minS)
        : metrics.centerS;
    const currentS = Math.max(minS, Math.min(maxS, dragRailS ?? savedS));

    const handleRailPointerDown = (e: React.PointerEvent<HTMLElement>) => {
      if (layoutLocked || e.button !== 0) return;
      // Unpin buttons and circles (which are dragged to trade places) do not move the whole dock
      if ((e.target as HTMLElement).closest('[data-unpin-btn], [data-dock-item]')) return;
      suppressClickRef.current = false;
      railDragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startS: currentS,
        moved: false,
        activeSide: 'none',
        metrics,
        halfSpan,
      };
      // Capture only once drag threshold is passed so normal clicks fire cleanly
      // (the handle is too small for that: a quick drag would leave it before any move is seen).
      if ((e.target as Element).closest('[data-dock-grip]')) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
    };

    const handleRailPointerMove = (e: React.PointerEvent<HTMLElement>) => {
      const st = railDragRef.current;
      if (!st || e.pointerId !== st.pointerId) return;

      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      if (!st.moved) {
        if (Math.hypot(dx, dy) < 6) return;
        st.moved = true;
        suppressClickRef.current = true;
        setIsDraggingRail(true);
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }

      // Convert mouse movement seamlessly into arc-length `s` along the U-rail!
      // - Moving RIGHT increases `s` (pushes icons right -> bends around bottom-right -> climbs RIGHT wall up!)
      // - Moving LEFT decreases `s` (pushes icons left -> bends around bottom-left -> climbs LEFT wall up!)
      // - Moving UP on the right wall continues climbing UP (`-dy` adds to `s`)
      // - Moving UP on the left wall continues climbing UP (`dy` subtracts from `s`, i.e. `s` moves toward 0!)
      const m = st.metrics;
      const minBound = st.halfSpan;
      const maxBound = Math.max(minBound, m.totalLen - st.halfSpan);

      const roughS = st.startS + dx;
      const inLeftWall =
        roughS < m.lVert + m.lArc * 0.65 ||
        st.startS < m.lVert + m.lArc * 0.35;
      const inRightWall =
        roughS > m.lVert + m.lArc + m.lHoriz + m.lArc * 0.35 ||
        st.startS > m.lVert + m.lArc + m.lHoriz + m.lArc * 0.65;

      let deltaS = dx;
      if (inRightWall) {
        // On right wall: dragging right OR dragging up pushes smoothly upward one icon at a time!
        deltaS = dx - dy * 0.9;
      } else if (inLeftWall) {
        // On left wall: dragging left OR dragging up pushes smoothly upward toward s=0 one icon at a time!
        deltaS = dx + dy * 0.9;
      }

      const nextS = Math.max(minBound, Math.min(maxBound, st.startS + deltaS));
      setDragRailS(nextS);
    };

    const handleRailPointerUp = (e: React.PointerEvent<HTMLElement>) => {
      const st = railDragRef.current;
      if (!st || e.pointerId !== st.pointerId) return;
      if (st.moved) {
        try {
          (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        const m = st.metrics;
        const minBound = st.halfSpan;
        const maxBound = Math.max(minBound, m.totalLen - st.halfSpan);
        const finalS = Math.max(minBound, Math.min(maxBound, dragRailS ?? st.startS));
        const ratio =
          maxBound > minBound ? (finalS - minBound) / (maxBound - minBound) : 0.5;
        onMoveDockRail(Number(ratio.toFixed(4)));
        setDragRailS(null);
        setIsDraggingRail(false);
        // Reset suppressClick shortly after mouseup finishes
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 60);
      }
      railDragRef.current = null;
    };

    // Normalize local tangent angle smoothly so triangles stay flush & symmetrical around corners
    const normalizeRailAngle = (tangentDeg: number): number => {
      let a = tangentDeg;
      while (a > 90) a -= 180;
      while (a < -90) a += 180;
      return Math.round(a);
    };

    const getCurveOffset = (idx: number): number => {
      if (arrangement === 'straight') return 0;
      const d = mid > 0 ? (idx - mid) / mid : 0;
      const d2 = d * d;
      if (arrangement === 'smile') {
        const amp = 24 * curveFactor;
        return Math.round(Math.max(0, -amp) + d2 * amp);
      }
      if (arrangement === 'arch') {
        const amp = 24 * curveFactor;
        return Math.round(Math.max(0, -amp) + (1 - d2) * amp);
      }
      // crescent
      const amp = 38 * curveFactor;
      return Math.round(Math.max(0, -amp) + d2 * amp);
    };

    const centerSample = sampleRail(currentS, metrics);

    return (
      <nav
        aria-label="VYRON Orbital Perimeter Rail"
        onPointerDown={handleRailPointerDown}
        onPointerMove={handleRailPointerMove}
        onPointerUp={handleRailPointerUp}
        onPointerCancel={handleRailPointerUp}
        className={`fixed inset-0 z-36 pointer-events-none select-none ${
          isDraggingRail ? 'cursor-grabbing' : ''
        }`}
      >

        {/* Subtle center grip handle riding cleanly alongside the dock */}
        {!layoutLocked && (
          <div
            data-dock-grip
            title="Drag this handle to move the whole dock"
            className="pointer-events-auto fixed z-37 flex h-6 w-6 cursor-grab items-center justify-center rounded-full opacity-40 backdrop-blur-md transition-opacity duration-200 hover:!opacity-100 active:cursor-grabbing"
            style={{
              left: `${centerSample.x - centerSample.nx * (orbBoxSize * 0.68)}px`,
              top: `${centerSample.y - centerSample.ny * (orbBoxSize * 0.68)}px`,
              transform: 'translate(-50%, -50%)',
              background: 'rgba(var(--vyron-elev-rgb), 0.22)',
              color: isLight ? '#0f172a' : '#f8fafc',
            }}
          >
            <GripVertical
              className="h-3.5 w-3.5"
              style={{ transform: `rotate(${centerSample.deg}deg)` }}
            />
          </div>
        )}

        {/* Each individual icon travels independently along the exact rounded U-rail! */}
        {dockApps.map((app, idx) => {
          const itemS = currentS + (idx - mid) * scaledIconStep;
          const pt = sampleRail(itemS, metrics);
          const normalOffset = getCurveOffset(idx);
          const px = pt.x + pt.nx * normalOffset;
          const py = pt.y + pt.ny * normalOffset;

          const baseTilt = isTriangle
            ? normalizeRailAngle(pt.deg)
            : arrangement === 'crescent'
              ? Math.round((mid > 0 ? (idx - mid) / mid : 0) * 10 * curveFactor)
              : 0;
          const itemAngle = baseTilt + dockRotation;

          const dNorm = mid > 0 ? (idx - mid) / mid : 0;
          const scaleBias =
            arrangement === 'crescent'
              ? 1 + (1 - dNorm * dNorm) * 0.08 * Math.min(1.5, Math.abs(curveFactor))
              : 1;
          const finalScale = (scale / 100) * scaleBias;

          // Position tooltip strictly inward toward the screen center
          const tooltipShiftX = pt.nx * (orbBoxSize * 0.72 + 12);
          const tooltipShiftY = pt.ny * (orbBoxSize * 0.72 + (showNames ? 16 : 10));

          return (
            <div
              key={app.id}
              style={{
                position: 'fixed',
                left: `${px}px`,
                top: `${py}px`,
                transform: `translate(-50%, -50%) scale(${finalScale.toFixed(3)}) rotate(${itemAngle}deg)`,
              }}
              className={`group/dock pointer-events-auto hover:z-20 ${
                isDraggingRail ? 'transition-none' : 'transition-[left,top,transform] duration-200 ease-out'
              }`}
            >
              <span
                className="pointer-events-none absolute top-1/2 left-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-medium opacity-0 backdrop-blur-xl transition-opacity duration-150 group-hover/dock:opacity-100"
                style={{
                  background: isLight
                    ? 'rgba(255,255,255,0.92)'
                    : 'rgba(10,11,14,0.88)',
                  color: isLight ? '#0f172a' : '#f7f4ee',
                  boxShadow: '0 8px 22px rgba(0,0,0,0.45)',
                  transform: `translate(-50%, -50%) rotate(${-itemAngle}deg) translate(${tooltipShiftX}px, ${tooltipShiftY}px)`,
                  ...nameStyle,
                }}
              >
                {showNames ? (app.short ?? app.label) : app.label}
              </span>

              <button
                type="button"
                data-help="dock"
                aria-label={app.label}
                {...dropProps(app)}
                onClick={() => {
                  if (suppressClickRef.current) return;
                  onActivate(app);
                }}
                style={{ width: orbBoxSize, height: orbBoxSize }}
                className="vyron-arc-lens relative grid cursor-pointer place-items-center"
              >
                <DockGlyph
                  image={app.image}
                  id={app.icon}
                  size={iconSize}
                  style={iconStyle}
                  shape={iconShape}
                  triangleInverted={idx % 2 === 0}
                  glyphRotation={-itemAngle}
                  bgColor={app.color ?? iconBgColor}
                  glyphColor={app.color ? '#ffffff' : iconGlyphColor}
                  opacity={app.color ? Math.max(iconOpacity ?? 72, 88) : iconOpacity}
                  isLight={isLight}
                />
                {app.active && (
                  <span
                    aria-hidden="true"
                    className="absolute h-[2px] w-2.5 rounded-full"
                    style={{
                      bottom: '-6px',
                      backgroundColor: accent,
                      boxShadow: `0 0 12px ${accent}`,
                    }}
                  />
                )}
              </button>

              {!sectionMode && <button
                type="button"
                data-unpin-btn
                title={`Unpin ${app.label}`}
                aria-label={`Unpin ${app.label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveDockApp(app.id);
                }}
                className={`absolute -top-1 -right-1 z-30 grid h-4 w-4 cursor-pointer place-items-center rounded-full bg-black/90 text-slate-200 transition-opacity hover:bg-rose-500 hover:text-white ${
                  editMode ? 'opacity-100' : 'opacity-0 group-hover/dock:opacity-100'
                }`}
              >
                <X className="h-2.5 w-2.5" />
              </button>}
            </div>
          );
        })}

        {/* Add Orb riding smoothly as the trailing pearl on the perimeter rail */}
        {(() => {
          const idx = dockApps.length;
          const itemS = currentS + (idx - mid) * scaledIconStep;
          const pt = sampleRail(itemS, metrics);
          const normalOffset = getCurveOffset(idx);
          const px = pt.x + pt.nx * normalOffset;
          const py = pt.y + pt.ny * normalOffset;
          return (
            <button
              type="button"
              data-help="dock-add"
              aria-label="Edit pinned apps"
              onClick={() => {
                if (suppressClickRef.current) return;
                onEditDockApps();
              }}
              style={{
                position: 'fixed',
                left: `${px}px`,
                top: `${py}px`,
                width: addOrbSize,
                height: addOrbSize,
                transform: `translate(-50%, -50%) scale(${scale / 100})`,
              }}
              className={`vyron-arc-lens vyron-fluid-node vyron-text-muted hover:vyron-text-primary pointer-events-auto grid cursor-pointer place-items-center rounded-full ${
                isDraggingRail ? 'transition-none' : 'transition-[left,top,transform] duration-200 ease-out'
              }`}
            >
              <Plus className="h-4 w-4" strokeWidth={1.6} />
            </button>
          );
        })()}
        {(() => {
          const idx = dockApps.length + 1;
          const itemS = currentS + (idx - mid) * scaledIconStep;
          const pt = sampleRail(itemS, metrics);
          const normalOffset = getCurveOffset(idx);
          const px = pt.x + pt.nx * normalOffset;
          const py = pt.y + pt.ny * normalOffset;
          return (
            <button
              type="button"
              data-vyron-web
              title="Web"
              aria-label="Web pictures"
              onClick={() => {
                if (suppressClickRef.current) return;
                onWeb();
              }}
              style={{
                position: 'fixed',
                left: `${px}px`,
                top: `${py}px`,
                width: addOrbSize,
                height: addOrbSize,
                transform: `translate(-50%, -50%) scale(${scale / 100})`,
              }}
              className={`vyron-arc-lens vyron-fluid-node vyron-text-muted hover:vyron-text-primary pointer-events-auto grid cursor-pointer place-items-center rounded-full ${
                isDraggingRail ? 'transition-none' : 'transition-[left,top,transform] duration-200 ease-out'
              }`}
            >
              <Globe className="h-4 w-4" strokeWidth={1.6} />
            </button>
          );
        })()}
      </nav>
    );
  }

  // ==================== MODE 2: CORNER ANCHORS (ORDERLY, FAR FROM CLOCK, & SYMMETRICAL IN ALL 4 CORNERS!) ====================
  if (isCorner) {
    const { vw, vh } = viewport;
    const sScale = scale / 100;
    const halfIcon = (iconSize * sScale) / 2;
    const isLeftCorner = position === 'top-left' || position === 'bottom-left';
    const isTopCorner = position === 'top-left' || position === 'top-right';

    // Exact safe wall pads (top corners always clear VYRON logo & right utility orbs!)
    const padX = Math.max(28, halfIcon + 14);
    const padY = isTopCorner
      ? Math.max(76, 62 + halfIcon)
      : Math.max(hasTaskbar ? 62 : 28, (hasTaskbar ? 52 : 16) + halfIcon);

    // True inner corner vertex in viewport pixels
    const ox = isLeftCorner ? padX : vw - padX;
    const oy = isTopCorner ? padY : vh - padY;

    // Unit axes pointing FROM corner INTO the screen
    const dx = isLeftCorner ? 1 : -1;
    const dy = isTopCorner ? 1 : -1;
    const nx = dx * Math.SQRT1_2;
    const ny = dy * Math.SQRT1_2;
    const tx = -ny;
    const ty = nx;

    // Keep corners comfortably far from the clock center on every viewport size
    const clockCenterX = vw / 2;
    const clockCenterY = vh * 0.44;
    const clockVisualR = 188;
    const cornerToClock = Math.hypot(clockCenterX - ox, clockCenterY - oy);
    const maxSafeExtent = Math.max(
      145,
      Math.min(
        vw * 0.34,
        vh * 0.43,
        cornerToClock - clockVisualR * 0.55 - halfIcon,
      ),
    );

    // User-driven spacing, cleanly capped only if the viewport pocket runs out of room
    const rawPitch = isTriangle
      ? Math.max(iconSize * 0.52, iconSize * 0.78 + effectiveGap * 0.8)
      : Math.max(iconSize * 0.86, iconSize + effectiveGap);
    const scaledPitch = rawPitch * sScale;

    // Concave quarter-circle crescent radius (hugs snugly around the corner — FAR from clock!)
    const neededArcR = ((total - 1) * scaledPitch) / (Math.PI / 2);
    const arcR = Math.max(
      125,
      Math.min(Math.min(265, maxSafeExtent), neededArcR),
    );

    // Balanced diagonal chord distance from (ox, oy) so Straight/Smile/Arch stay crisp & unclipped
    const neededBase = ((total - 1) * scaledPitch) / 2;
    const straightBase = Math.max(
      125,
      Math.min(maxSafeExtent * 0.82, neededBase),
    );
    const diagPitch = Math.min(
      scaledPitch,
      (straightBase * 2) / Math.max(1, total - 1),
    );

    const maxCurve = Math.max(18, Math.min(38, straightBase * 0.24));
    const curveAmp = maxCurve * curveFactor;

    const getCornerRawPoint = (idx: number) => {
      const clampedIdx = Math.max(0, Math.min(total - 1, idx));
      const frac = total > 1 ? clampedIdx / (total - 1) : 0.5;
      const d = (frac - 0.5) * 2; // -1 .. +1
      const d2 = d * d;

      if (arrangement === 'crescent') {
        // True concave crescent centered at (ox + dx*arcR, oy + dy*arcR), sweeping 90° wall-to-wall!
        // Blending between the wall-to-wall chord and the concave quarter-circle guarantees zero wall clipping
        // at ANY Arc Depth (-100% convex -> 0% straight -> 100% crisp corner crescent!).
        const theta = frac * (Math.PI / 2);
        const arcX = ox + dx * arcR - dx * arcR * Math.cos(theta);
        const arcY = oy + dy * arcR - dy * arcR * Math.sin(theta);
        const chordX = ox + dx * arcR * frac;
        const chordY = oy + dy * arcR * (1 - frac);
        const blend = Math.max(-0.85, Math.min(1, curveFactor));
        return {
          x: chordX + blend * (arcX - chordX),
          y: chordY + blend * (arcY - chordY),
        };
      }

      const u = (clampedIdx - mid) * diagPitch;
      if (arrangement === 'straight') {
        return {
          x: ox + nx * straightBase + tx * u,
          y: oy + ny * straightBase + ty * u,
        };
      }
      if (arrangement === 'smile') {
        // Concave smile: center tucks closest to corner; ends curve inward into the screen.
        const r = straightBase + Math.max(0, -curveAmp) + d2 * curveAmp;
        return {
          x: ox + nx * r + tx * u,
          y: oy + ny * r + ty * u,
        };
      }
      // Convex arch (exact mirror opposite of smile!): ends stay anchored near corner; center bows inward.
      const r = straightBase + Math.max(0, -curveAmp) + (1 - d2) * curveAmp;
      return {
        x: ox + nx * r + tx * u,
        y: oy + ny * r + ty * u,
      };
    };

    // Exact inward unit normal at any index — zero 180° wrap flips!
    const getCornerSample = (idx: number) => {
      const p = getCornerRawPoint(idx);
      let inx = nx;
      let iny = ny;

      if (arrangement === 'crescent' && curveFactor >= 1) {
        const cx = ox + dx * arcR;
        const cy = oy + dy * arcR;
        const len = Math.hypot(cx - p.x, cy - p.y) || 1;
        inx = (cx - p.x) / len;
        iny = (cy - p.y) / len;
      } else if (arrangement !== 'straight') {
        const pPrev = getCornerRawPoint(Math.max(0, idx - 1));
        const pNext = getCornerRawPoint(Math.min(total - 1, idx + 1));
        const vx = pNext.x - pPrev.x;
        const vy = pNext.y - pPrev.y;
        const len = Math.hypot(vx, vy) || 1;
        inx = -vy / len;
        iny = vx / len;
        if (inx * nx + iny * ny < 0) {
          inx = -inx;
          iny = -iny;
        }
      }

      // Wrap smoothly relative to the corner's center diagonal angle so CSS never spins 270°
      const centerAngle = (Math.atan2(ny, nx) * 180) / Math.PI + 90;
      let baseAngle = (Math.atan2(iny, inx) * 180) / Math.PI + 90;
      while (baseAngle - centerAngle > 180) baseAngle -= 360;
      while (baseAngle - centerAngle < -180) baseAngle += 360;

      return { x: p.x, y: p.y, inx, iny, baseAngle: Math.round(baseAngle) };
    };

    return (
      <nav
        aria-label="VYRON Corner Arc"
        className="pointer-events-none fixed inset-0 z-36 select-none"
      >
        {dockApps.map((app, idx) => {
          const { x, y, inx, iny, baseAngle } = getCornerSample(idx);
          const itemAngle = isTriangle
            ? baseAngle + dockRotation
            : dockRotation;
          const tooltipShiftX = inx * (orbBoxSize * 0.72 + 16);
          const tooltipShiftY = iny * (orbBoxSize * 0.72 + 14);

          return (
            <div
              key={app.id}
              style={{
                position: 'fixed',
                left: `${x}px`,
                top: `${y}px`,
                transform: `translate(-50%, -50%) scale(${sScale.toFixed(3)}) rotate(${itemAngle}deg)`,
              }}
              className="group/dock pointer-events-auto transition-[left,top,transform] duration-200 ease-out hover:z-20"
            >
              <span
                className="pointer-events-none absolute top-1/2 left-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-medium opacity-0 backdrop-blur-xl transition-opacity duration-150 group-hover/dock:opacity-100"
                style={{
                  background: isLight
                    ? 'rgba(255,255,255,0.92)'
                    : 'rgba(10,11,14,0.88)',
                  color: isLight ? '#0f172a' : '#f7f4ee',
                  boxShadow: '0 8px 22px rgba(0,0,0,0.45)',
                  transform: `translate(-50%, -50%) rotate(${-itemAngle}deg) translate(${tooltipShiftX}px, ${tooltipShiftY}px)`,
                  ...nameStyle,
                }}
              >
                {showNames ? (app.short ?? app.label) : app.label}
              </span>

              <button
                type="button"
                title={app.label}
                aria-label={app.label}
                {...dropProps(app)}
                onClick={() => onActivate(app)}
                style={{ width: orbBoxSize, height: orbBoxSize }}
                className="vyron-arc-lens relative grid cursor-pointer place-items-center"
              >
                <DockGlyph
                  image={app.image}
                  id={app.icon}
                  size={iconSize}
                  style={iconStyle}
                  shape={iconShape}
                  triangleInverted={idx % 2 === 0}
                  glyphRotation={-itemAngle}
                  bgColor={app.color ?? iconBgColor}
                  glyphColor={app.color ? '#ffffff' : iconGlyphColor}
                  opacity={app.color ? Math.max(iconOpacity ?? 72, 88) : iconOpacity}
                  isLight={isLight}
                />
                {app.active && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-[6px] h-[2px] w-2.5 rounded-full"
                    style={{
                      backgroundColor: accent,
                      boxShadow: `0 0 12px ${accent}`,
                    }}
                  />
                )}
              </button>

              {!sectionMode && <button
                type="button"
                aria-label={`Unpin ${app.label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveDockApp(app.id);
                }}
                className={`absolute -top-1 -right-1 z-30 grid h-4 w-4 cursor-pointer place-items-center rounded-full bg-black/90 text-slate-200 transition-opacity hover:bg-rose-500 hover:text-white ${
                  editMode ? 'opacity-100' : 'opacity-0 group-hover/dock:opacity-100'
                }`}
              >
                <X className="h-2.5 w-2.5" />
              </button>}
            </div>
          );
        })}

        {(() => {
          const { x, y } = getCornerSample(dockApps.length);
          return (
            <button
              type="button"
              title={addLabel}
              aria-label="Edit pinned apps"
              onClick={onEditDockApps}
              style={{
                position: 'fixed',
                left: `${x}px`,
                top: `${y}px`,
                width: addOrbSize,
                height: addOrbSize,
                transform: `translate(-50%, -50%) scale(${sScale.toFixed(3)})`,
              }}
              className="vyron-arc-lens vyron-fluid-node vyron-text-muted hover:vyron-text-primary pointer-events-auto grid cursor-pointer place-items-center rounded-full transition-[left,top,transform] duration-200 ease-out"
            >
              <Plus className="h-4 w-4" strokeWidth={1.6} />
            </button>
          );
        })()}
        {(() => {
          const { x, y } = getCornerSample(dockApps.length + 1);
          return (
            <button
              type="button"
              data-vyron-web
              title="Web"
              aria-label="Web pictures"
              onClick={onWeb}
              style={{
                position: 'fixed',
                left: `${x}px`,
                top: `${y}px`,
                width: addOrbSize,
                height: addOrbSize,
                transform: `translate(-50%, -50%) scale(${sScale.toFixed(3)})`,
              }}
              className="vyron-arc-lens vyron-fluid-node vyron-text-muted hover:vyron-text-primary pointer-events-auto grid cursor-pointer place-items-center rounded-full transition-[left,top,transform] duration-200 ease-out"
            >
              <Globe className="h-4 w-4" strokeWidth={1.6} />
            </button>
          );
        })()}
      </nav>
    );
  }

  // ==================== MODE 3: TOP / LEFT / RIGHT FIXED EDGES ====================
  const isVertical = isBaseVertical;
  const isRightSide = position === 'right';
  const wrapperClass =
    position === 'top'
      ? 'top-[62px] left-1/2 origin-top'
      : position === 'right'
        ? 'top-1/2 right-6 origin-right'
        : 'top-1/2 left-6 origin-left';

  const tooltipClass =
    position === 'left'
      ? 'left-[58px] top-1/2 -translate-y-1/2'
      : position === 'right'
        ? 'right-[58px] top-1/2 -translate-y-1/2'
        : 'top-[54px] left-1/2 -translate-x-1/2';

  const getItemAngle = (idx: number): number => {
    const baseTriAngle = isTriangle && isVertical ? 90 : 0;
    if (arrangement === 'crescent') {
      const d = mid > 0 ? (idx - mid) / mid : 0;
      const tilt = isTriangle
        ? Math.round(d * 8 * curveFactor)
        : Math.round(d * 14 * curveFactor);
      return baseTriAngle + tilt + dockRotation;
    }
    return baseTriAngle + dockRotation;
  };

  const curveTransform = (idx: number): string => {
    const itemRot = getItemAngle(idx);
    if (arrangement === 'straight') {
      return itemRot !== 0 ? `rotate(${itemRot}deg)` : '';
    }
    const d = mid > 0 ? (idx - mid) / mid : 0;
    const d2 = d * d;
    if (arrangement === 'smile') {
      const amp = 26 * curveFactor;
      const mag = Math.round(Math.max(0, -amp) + d2 * amp);
      const tx = isRightSide ? -mag : mag;
      return isVertical
        ? `translateX(${tx}px) rotate(${itemRot}deg)`
        : `translateY(${mag}px) rotate(${itemRot}deg)`;
    }
    if (arrangement === 'arch') {
      const amp = 26 * curveFactor;
      const mag = Math.round(Math.max(0, -amp) + (1 - d2) * amp);
      const tx = isRightSide ? -mag : mag;
      return isVertical
        ? `translateX(${tx}px) rotate(${itemRot}deg)`
        : `translateY(${mag}px) rotate(${itemRot}deg)`;
    }
    const lift = Math.round(d2 * 40 * curveFactor);
    const scaleBias =
      1 + (1 - d2) * 0.08 * Math.min(1.5, Math.abs(curveFactor));
    const tx = isRightSide ? -lift : lift;
    return isVertical
      ? `translateX(${tx}px) rotate(${itemRot}deg) scale(${scaleBias.toFixed(2)})`
      : `translateY(${lift}px) rotate(${itemRot}deg) scale(${scaleBias.toFixed(2)})`;
  };

  const spacingStyle = (idx: number): React.CSSProperties => {
    if (idx === 0) return {};
    return isVertical
      ? { marginTop: `${effectiveGap}px` }
      : { marginLeft: `${effectiveGap}px` };
  };

  return (
    <nav
      aria-label="VYRON Horizon App Arc"
      style={{
        transform: isVertical
          ? `translateY(-50%) scale(${scale / 100})`
          : `translateX(-50%) scale(${scale / 100})`,
      }}
      className={`group/dockwrap fixed z-36 transition-all duration-200 ${wrapperClass}`}
    >
      <div
        className={`relative flex items-end ${
          isVertical ? 'flex-col items-center' : 'flex-row'
        }`}
      >
        {dockApps.map((app, idx) => {
          const itemAngle = getItemAngle(idx);
          return (
            <div
              key={app.id}
              style={{
                ...spacingStyle(idx),
                transform: curveTransform(idx),
              }}
              className="group/dock relative transition-all duration-200 hover:z-20"
            >
              <span
                className={`pointer-events-none absolute whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-medium opacity-0 backdrop-blur-xl transition-all duration-150 group-hover/dock:opacity-100 ${tooltipClass}`}
                style={{
                  background: isLight
                    ? 'rgba(255,255,255,0.92)'
                    : 'rgba(10,11,14,0.88)',
                  color: isLight ? '#0f172a' : '#f7f4ee',
                  boxShadow: '0 8px 22px rgba(0,0,0,0.45)',
                  transform: itemAngle !== 0 ? `rotate(${-itemAngle}deg)` : undefined,
                  ...(isVertical ? { opacity: showNames ? 1 : undefined } : nameStyle),
                }}
              >
                {showNames ? (app.short ?? app.label) : app.label}
              </span>

              <button
                type="button"
                title={app.label}
                aria-label={app.label}
                {...dropProps(app)}
                onClick={() => onActivate(app)}
                style={{ width: orbBoxSize, height: orbBoxSize }}
                className="vyron-arc-lens relative grid cursor-pointer place-items-center"
              >
                <DockGlyph
                  image={app.image}
                  id={app.icon}
                  size={iconSize}
                  style={iconStyle}
                  shape={iconShape}
                  triangleInverted={idx % 2 === 0}
                  glyphRotation={-itemAngle}
                  bgColor={app.color ?? iconBgColor}
                  glyphColor={app.color ? '#ffffff' : iconGlyphColor}
                  opacity={app.color ? Math.max(iconOpacity ?? 72, 88) : iconOpacity}
                  isLight={isLight}
                />
                {app.active && (
                  <span
                    aria-hidden="true"
                    className={
                      position === 'left'
                        ? 'absolute -left-[6px] h-2 w-[2px] rounded-full'
                        : position === 'right'
                          ? 'absolute -right-[6px] h-2 w-[2px] rounded-full'
                          : 'absolute -bottom-[7px] h-[2px] w-2.5 rounded-full'
                    }
                    style={{
                      backgroundColor: accent,
                      boxShadow: `0 0 12px ${accent}`,
                    }}
                  />
                )}
              </button>

              {!sectionMode && <button
                type="button"
                title={`Unpin ${app.label}`}
                aria-label={`Unpin ${app.label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveDockApp(app.id);
                }}
                className={`absolute -top-1 -right-1 z-30 grid h-4 w-4 cursor-pointer place-items-center rounded-full bg-black/90 text-slate-200 transition-opacity hover:bg-rose-500 hover:text-white ${
                  editMode ? 'opacity-100' : 'opacity-0 group-hover/dock:opacity-100'
                }`}
              >
                <X className="h-2.5 w-2.5" />
              </button>}
            </div>
          );
        })}

        <div
          style={{
            marginLeft: isVertical ? undefined : `${Math.max(10, effectiveGap)}px`,
            marginTop: isVertical ? `${Math.max(10, effectiveGap)}px` : undefined,
            transform: curveTransform(dockApps.length),
          }}
        >
          <button
            type="button"
            title={addLabel}
            aria-label="Edit pinned apps"
            onClick={onEditDockApps}
            style={{ width: addOrbSize, height: addOrbSize }}
            className="vyron-arc-lens vyron-fluid-node vyron-text-muted hover:vyron-text-primary grid cursor-pointer place-items-center rounded-full"
          >
            <Plus className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>
        <div
          style={{
            marginLeft: isVertical ? undefined : `${Math.max(10, effectiveGap)}px`,
            marginTop: isVertical ? `${Math.max(10, effectiveGap)}px` : undefined,
            transform: curveTransform(dockApps.length + 1),
          }}
        >
          <button
            type="button"
            title="Web"
            data-vyron-web
            aria-label="Web pictures"
            onClick={onWeb}
            style={{ width: addOrbSize, height: addOrbSize }}
            className="vyron-arc-lens vyron-fluid-node vyron-text-muted hover:vyron-text-primary grid cursor-pointer place-items-center rounded-full"
          >
            <Globe className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>
      </div>
    </nav>
  );
}
