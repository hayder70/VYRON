import { CloudSun, Eye, FolderInput, LayoutList, RotateCcw } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  Check,
  Download,
  ImagePlus,
  Lock,
  LayoutGrid,
  AlarmClock,
  Monitor,
  Pencil,
  Plus,
  SlidersHorizontal,
  Unlock,
} from 'lucide-react';
import { BrandLogo, type BrandingMode } from './BrandLogo';
import type { WindowPosition, WorkspaceZone } from '../types/vyron';

interface FloatingTopBarProps {
  onToggleWeather: () => void;
  openAll: boolean;
  onToggleOpenAll: () => void;
  onArrange: () => void;
  /** Installed program only: the person's desktop in sections, and the eye that moves VYRON away. */
  desktopFiles?: boolean;
  onToggleDesktopFiles?: () => void;
  onHide?: () => void;
  visible: boolean;
  zone: WorkspaceZone;
  accent: string;
  violet: string;
  isLight: boolean;
  studioOpen: boolean;
  editMode: boolean;
  layoutLocked: boolean;
  lang?: 'en' | 'ar';
  wallpaperHubOpen?: boolean;
  logoCustomPos?: WindowPosition;
  brandingMode: BrandingMode;
  onMoveLogoCustom: (pos: WindowPosition) => void;
  onToggleLock: () => void;
  onZoneChange: (zone: WorkspaceZone) => void;
  onOpenLauncher: () => void;
  onOpenWallpaperHub?: () => void;
  onAddGroup: () => void;
  onToggleEditMode: () => void;
  onToggleStudio: () => void;
  onDownloadProject: () => void;
  desktopView: boolean;
  onToggleDesktopView: () => void;
  onOpenLibrary: () => void;
  clocksOpen: boolean;
  clocksBusy: boolean;
  onToggleClocks: () => void;
}

/**
 * 2050 Whisper Corner Chrome:
 * Zero top bar slicing the horizon — URUK ARC-7 VYRON logo lockup (freely draggable when unlocked)
 * and ultra-quiet circular glass utility orbs dissolving into the right corner.
 */
export function FloatingTopBar({
  onToggleWeather,
  openAll,
  onToggleOpenAll,
  onArrange,
  desktopFiles,
  onToggleDesktopFiles,
  onHide,
  visible,
  accent,
  violet,
  isLight,
  studioOpen,
  editMode,
  layoutLocked,
  lang = 'en',
  wallpaperHubOpen = false,
  logoCustomPos,
  brandingMode,
  onMoveLogoCustom,
  onToggleLock,
  onOpenWallpaperHub,
  onAddGroup,
  onToggleEditMode,
  onToggleStudio,
  onDownloadProject,
  desktopView,
  onToggleDesktopView,
  onOpenLibrary,
  clocksOpen,
  clocksBusy,
  onToggleClocks,
}: FloatingTopBarProps) {
  const [dragPos, setDragPos] = useState<WindowPosition | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  if (!visible) return null;

  const handleLogoDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (layoutLocked || e.button !== 0) return;
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };
  };

  const handleLogoMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st) return;
    setDragPos({
      x: Math.max(12, Math.min(window.innerWidth - 180, st.origX + (e.clientX - st.startX))),
      y: Math.max(10, Math.min(window.innerHeight - 60, st.origY + (e.clientY - st.startY))),
    });
  };

  const handleLogoUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    dragRef.current = null;
    if (dragPos) {
      onMoveLogoCustom(dragPos);
      setDragPos(null);
    }
  };

  const activeLogoPos = dragPos ?? logoCustomPos;

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-end px-7 py-5">
      {/* URUK ARC-7 VYRON emblem & wordmark lockup — freely draggable when unlocked */}
      <div
        onPointerDown={handleLogoDown}
        onPointerMove={handleLogoMove}
        onPointerUp={handleLogoUp}
        title={layoutLocked ? 'VYRON (Pinned)' : 'Drag logo anywhere'}
        style={
          activeLogoPos
            ? {
                left: `${activeLogoPos.x}px`,
                top: `${activeLogoPos.y}px`,
              }
            : { left: '28px', top: '20px' }
        }
        className={`pointer-events-auto fixed flex shrink-0 items-center gap-3 opacity-92 transition-opacity hover:opacity-100 ${
          layoutLocked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        <BrandLogo mode={brandingMode} isLight={isLight} />
      </div>

      {/* Right: Quiet translucent corner action orbs */}
      <div className="pointer-events-auto flex max-w-[calc(100vw-250px)] flex-wrap items-center justify-end gap-1.5 opacity-92 transition-opacity hover:opacity-100">
        {onHide && (
          <button
            type="button"
            onClick={onHide}
            title={lang === 'ar' ? 'أنزل VYRON وأظهر سطح المكتب الحقيقي' : 'Move VYRON down and show the real desktop'}
            aria-label={lang === 'ar' ? 'إظهار سطح المكتب الحقيقي' : 'Show the real desktop'}
            className="vyron-fluid-node vyron-text-primary grid h-8 w-8 cursor-pointer place-items-center rounded-full hover:bg-white/10"
          >
            <Eye className="h-4 w-4" style={{ color: accent }} />
          </button>
        )}

        {desktopFiles !== undefined && (
          <button
            type="button"
            onClick={onToggleDesktopFiles}
            aria-pressed={desktopFiles}
            title={lang === 'ar' ? 'عرض ملفات سطح المكتب مرتبة في أقسام' : 'Show your desktop, sorted into sections'}
            className={`vyron-fluid-node flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-medium ${
              desktopFiles ? 'vyron-accent-ring vyron-accent-soft' : 'vyron-text-primary hover:bg-white/10'
            }`}
          >
            <FolderInput className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
            <span className="whitespace-nowrap">{lang === 'ar' ? 'ملفاتي' : 'My files'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleOpenAll}
          aria-pressed={openAll}
          title={lang === 'ar' ? 'إظهار محتويات كل قسم أو إرجاعها دوائر' : 'Show what is inside every section, or go back to circles'}
          className={`vyron-fluid-node flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-medium ${
            openAll ? 'vyron-accent-ring vyron-accent-soft' : 'vyron-text-primary hover:bg-white/10'
          }`}
        >
          <LayoutList className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
          <span className="whitespace-nowrap">{lang === 'ar' ? 'إظهار الكل' : 'Show all'}</span>
        </button>

        <button
          type="button"
          onClick={onArrange}
          title={lang === 'ar' ? 'إرجاع الأقسام إلى أماكنها الأصلية' : 'Put the sections back in their places'}
          className="vyron-fluid-node vyron-text-primary flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-medium hover:bg-white/10"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
          <span className="whitespace-nowrap">{lang === 'ar' ? 'ترتيب' : 'Arrange'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleWeather}
          title={lang === 'ar' ? 'الطقس: مطر وثلج وبرق' : 'Weather: rain, snow and lightning'}
          className="vyron-fluid-node vyron-text-primary flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-medium hover:bg-white/10"
        >
          <CloudSun className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
          <span className="whitespace-nowrap">{lang === 'ar' ? 'الطقس' : 'Weather'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleDesktopView}
          aria-pressed={desktopView}
          title={lang === 'ar' ? 'إخفاء خلفية البرنامج وإبقاء الأدوات' : 'Hide the program background, keep the tools'}
          className={`vyron-fluid-node flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-medium ${
            desktopView ? 'vyron-accent-ring vyron-accent-soft' : 'vyron-text-primary hover:bg-white/10'
          }`}
        >
          <Monitor className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
          <span className="whitespace-nowrap">
            {desktopView ? (lang === 'ar' ? 'إظهار الخلفية' : 'Show background') : lang === 'ar' ? 'وضع سطح المكتب' : 'Desktop view'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleClocks}
          aria-pressed={clocksOpen}
          className={`vyron-fluid-node flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-medium ${
            clocksOpen ? 'vyron-accent-ring vyron-accent-soft' : 'vyron-text-primary hover:bg-white/10'
          }`}
        >
          <AlarmClock className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
          <span className="whitespace-nowrap">{lang === 'ar' ? 'الساعات' : 'Clocks'}</span>
          {clocksBusy && <span aria-label={lang === 'ar' ? 'تعمل' : 'running'} className="h-1.5 w-1.5 rounded-full" style={{ background: accent }} />}
        </button>

        <button
          type="button"
          onClick={onOpenLibrary}
          className="vyron-fluid-node vyron-text-primary flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-medium hover:bg-white/10"
        >
          <LayoutGrid className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
          <span className="whitespace-nowrap">{lang === 'ar' ? 'المكتبة' : 'Library'}</span>
        </button>

        {onOpenWallpaperHub && (
          <button
            type="button"
            onClick={onOpenWallpaperHub}
            title={lang === 'ar' ? 'صور وويب' : 'Images & Web'}
            aria-label={lang === 'ar' ? 'صور وويب' : 'Images & Web'}
            className={`vyron-fluid-node flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-medium transition-all ${
              wallpaperHubOpen
                ? 'vyron-accent-ring vyron-accent-soft'
                : 'vyron-text-primary hover:bg-white/10'
            }`}
          >
            <ImagePlus className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
            <span className="whitespace-nowrap">
              {lang === 'ar' ? 'صور وويب' : 'Images & Web'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onAddGroup}
          title="Add Orbital Group"
          aria-label="Add Orbital Group"
          className="vyron-fluid-node vyron-text-muted hover:vyron-text-primary grid h-8 w-8 cursor-pointer place-items-center rounded-full"
        >
          <Plus className="h-3.5 w-3.5" style={{ color: accent }} />
        </button>

        <button
          type="button"
          onClick={onToggleLock}
          title={layoutLocked ? 'Unlock to move everything' : 'Pin / Lock all positions'}
          aria-label={layoutLocked ? 'Unlock Layout' : 'Pin Layout'}
          className={`vyron-fluid-node grid h-8 w-8 cursor-pointer place-items-center rounded-full ${
            layoutLocked
              ? 'vyron-accent-ring vyron-accent-soft'
              : 'vyron-text-muted hover:vyron-text-primary'
          }`}
        >
          {layoutLocked ? (
            <Lock className="h-3 w-3" style={{ color: accent }} />
          ) : (
            <Unlock className="h-3 w-3" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleEditMode}
          title={editMode ? 'Done Editing' : 'Edit Orbits'}
          aria-label={editMode ? 'Done Editing' : 'Edit Orbits'}
          className={`vyron-fluid-node grid h-8 w-8 cursor-pointer place-items-center rounded-full ${
            editMode
              ? 'vyron-accent-ring vyron-accent-soft'
              : 'vyron-text-muted hover:vyron-text-primary'
          }`}
        >
          {editMode ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <Pencil className="h-3 w-3" />
          )}
        </button>

        <button
          type="button"
          onClick={onDownloadProject}
          title="Download Project ZIP"
          aria-label="Download Project ZIP"
          className="vyron-fluid-node vyron-text-muted hover:vyron-text-primary hidden h-8 w-8 cursor-pointer place-items-center rounded-full sm:grid"
        >
          <Download className="h-3 w-3" />
        </button>

        <button
          type="button"
          onClick={onToggleStudio}
          title="Customize 2050 Space"
          aria-label="Customize Appearance"
          className={`vyron-fluid-node grid h-8 w-8 cursor-pointer place-items-center rounded-full ${
            studioOpen
              ? 'vyron-accent-ring vyron-accent-soft'
              : 'vyron-text-primary'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: accent }} />
        </button>
      </div>
    </header>
  );
}
